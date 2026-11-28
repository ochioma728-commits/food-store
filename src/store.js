import fs from 'node:fs';
import path from 'node:path';
import { INITIAL_MENU, INITIAL_REVIEWS, PROMO_CODES, SEATING_ZONES, TIME_SLOTS } from './seed.js';

const ORDER_STATUS_FLOW = ['received', 'preparing', 'firing', 'ready', 'completed'];

export class RestaurantStore {
  constructor(dataFilePath) {
    this.dataFilePath = dataFilePath;
    this.state = this._loadOrInitialize();
    this.pendingPayments = new Map();
  }

  _defaultState() {
    const today = new Date().toISOString().slice(0, 10);
    return {
      menu: structuredClone(INITIAL_MENU),
      orders: [
        {
          id: 'SH-1001',
          customerName: 'Clara Morales',
          customerEmail: 'clara@example.com',
          customerPhone: '(555) 234-8910',
          fulfillmentType: 'pickup',
          deliveryAddress: '',
          scheduledTime: 'ASAP',
          items: [
            {
              menuId: 'saffron-tagliatelle',
              name: 'Handmade Saffron & Wild Mushroom Tagliatelle',
              unitPrice: 27.50,
              quantity: 1,
              selectedAddons: [],
              notes: ''
            },
            {
              menuId: 'basque-cheesecake',
              name: 'Burnt Basque Saffron Cheesecake',
              unitPrice: 14.50,
              quantity: 1,
              selectedAddons: [],
              notes: ''
            }
          ],
          promoCode: null,
          subtotal: 42.00,
          discount: 0,
          tax: 3.57,
          deliveryFee: 0,
          tip: 6.30,
          total: 51.87,
          status: 'preparing',
          estimatedMinutes: 18,
          createdAt: new Date(Date.now() - 8 * 60 * 1000).toISOString(),
          updatedAt: new Date(Date.now() - 4 * 60 * 1000).toISOString()
        }
      ],
      reservations: [
        {
          code: 'RES-4102',
          guestName: 'Julian Sterling',
          guestEmail: 'julian@example.com',
          guestPhone: '(555) 812-3304',
          date: today,
          time: '19:30',
          guests: 4,
          zoneId: 'main',
          zoneName: 'Main Dining Room',
          occasion: 'Anniversary',
          notes: 'Corner table if available',
          status: 'confirmed',
          createdAt: new Date(Date.now() - 3600 * 1000).toISOString()
        }
      ],
      reviews: structuredClone(INITIAL_REVIEWS),
      newsletter: [],
      counters: {
        orderSeq: 1002,
        reservationSeq: 4103
      }
    };
  }

  _loadOrInitialize() {
    try {
      if (fs.existsSync(this.dataFilePath)) {
        const raw = fs.readFileSync(this.dataFilePath, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.menu)) {
          return parsed;
        }
      }
    } catch {
      // Fall back to fresh default state if data file is corrupted
    }
    const fresh = this._defaultState();
    this._persist(fresh);
    return fresh;
  }

  _persist(stateToSave = this.state) {
    const dir = path.dirname(this.dataFilePath);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.dataFilePath, JSON.stringify(stateToSave, null, 2), 'utf-8');
  }

  getMenu({ category, dietary, search, sort } = {}) {
    let items = [...this.state.menu];

    if (category && category !== 'All') {
      items = items.filter((item) => item.category.toLowerCase() === category.toLowerCase());
    }
    if (dietary && dietary !== 'All') {
      items = items.filter((item) => item.dietary.includes(dietary));
    }
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      items = items.filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
      );
    }

    if (sort === 'price-asc') {
      items.sort((a, b) => a.price - b.price);
    } else if (sort === 'price-desc') {
      items.sort((a, b) => b.price - a.price);
    } else if (sort === 'popular') {
      items.sort((a, b) => b.popular - a.popular);
    } else {
      items.sort((a, b) => Number(b.featured) - Number(a.featured) || b.popular - a.popular);
    }

    return items;
  }

  toggleDishStock(menuId, inStock) {
    const dish = this.state.menu.find((m) => m.id === menuId);
    if (!dish) return null;
    dish.inStock = typeof inStock === 'boolean' ? inStock : !dish.inStock;
    this._persist();
    return dish;
  }

  validatePromo(code, subtotal) {
    if (!code) return { valid: false, message: 'Enter a promo code.' };
    const normalized = String(code).trim().toUpperCase();
    const promo = PROMO_CODES[normalized];
    if (!promo) {
      return { valid: false, message: `Promo code "${normalized}" is not valid. Try HEARTH10 or WELCOME15.` };
    }
    if (subtotal < promo.minSubtotal) {
      return {
        valid: false,
        message: `${promo.code} requires a minimum subtotal of $${promo.minSubtotal.toFixed(2)}.`
      };
    }
    const discount = promo.discountPercent
      ? roundMoney(subtotal * (promo.discountPercent / 100))
      : Math.min(subtotal, promo.discountFixed || 0);
    return {
      valid: true,
      code: promo.code,
      label: promo.label,
      discount
    };
  }

  authorizePayment(payload) {
    const { method = 'card', cardHolder = '', cardNumber = '', expiry = '', cvc = '', walletType = 'Apple Pay', amount = 0 } = payload || {};
    const numAmount = roundMoney(Number(amount) || 0);
    if (numAmount <= 0) {
      throw new ValidationError('Payment amount must be greater than $0.00.');
    }

    let brand = 'Card';
    let last4 = '0000';

    if (method === 'card') {
      if (!String(cardHolder).trim()) {
        throw new ValidationError('Cardholder name is required.');
      }
      const digits = String(cardNumber).replace(/\D/g, '');
      if (digits.length < 13 || digits.length > 19 || !isValidLuhn(digits)) {
        throw new ValidationError('Please enter a valid card number.');
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(String(expiry).trim())) {
        throw new ValidationError('Expiry must be in MM/YY format.');
      }
      const [mm, yy] = String(expiry).trim().split('/').map(Number);
      const now = new Date();
      const expYear = 2000 + yy;
      const expMonth = mm;
      if (expYear < now.getFullYear() || (expYear === now.getFullYear() && expMonth < now.getMonth() + 1)) {
        throw new ValidationError('This card is expired.');
      }
      if (!/^\d{3,4}$/.test(String(cvc).trim())) {
        throw new ValidationError('Enter a valid 3 or 4 digit security code (CVC).');
      }
      last4 = digits.slice(-4);
      if (digits.startsWith('4')) brand = 'Visa';
      else if (/^5[1-5]/.test(digits)) brand = 'Mastercard';
      else if (/^3[47]/.test(digits)) brand = 'Amex';
      else brand = 'Card';
    } else if (method === 'wallet') {
      brand = String(walletType || 'Digital Wallet').trim();
      last4 = 'PAY';
    } else {
      throw new ValidationError('Unsupported payment method.');
    }

    const paymentToken = `pay_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const transactionId = `TXN-${Math.floor(100000 + Math.random() * 900000)}`;
    const record = {
      paymentToken,
      transactionId,
      method,
      brand,
      last4,
      amount: numAmount,
      paidAt: new Date().toISOString()
    };
    this.pendingPayments.set(paymentToken, record);
    return record;
  }

  createOrder(payload) {
    const {
      customerName,
      customerEmail,
      customerPhone,
      fulfillmentType = 'pickup',
      deliveryAddress = '',
      scheduledTime = 'ASAP',
      items = [],
      promoCode = '',
      tipPercent = 15,
      customTip = null,
      paymentToken = ''
    } = payload || {};

    if (!paymentToken || !this.pendingPayments.has(paymentToken)) {
      throw new ValidationError('Payment must be completed before placing an order.');
    }
    const paymentRecord = this.pendingPayments.get(paymentToken);

    if (!customerName || !String(customerName).trim()) {
      throw new ValidationError('Customer name is required.');
    }
    if (!customerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(customerEmail).trim())) {
      throw new ValidationError('A valid email address is required.');
    }
    if (!customerPhone || String(customerPhone).trim().length < 7) {
      throw new ValidationError('A valid phone number is required.');
    }
    if (!['pickup', 'delivery'].includes(fulfillmentType)) {
      throw new ValidationError('Fulfillment type must be pickup or delivery.');
    }
    if (fulfillmentType === 'delivery' && String(deliveryAddress).trim().length < 6) {
      throw new ValidationError('Delivery address is required for delivery orders.');
    }
    if (!Array.isArray(items) || items.length === 0) {
      throw new ValidationError('Your cart is empty.');
    }

    const normalizedItems = [];
    let subtotal = 0;
    let maxPrepMinutes = 10;

    for (const rawItem of items) {
      const dish = this.state.menu.find((m) => m.id === rawItem.menuId);
      if (!dish) {
        throw new ValidationError(`Menu item "${rawItem.menuId}" not found.`);
      }
      if (!dish.inStock) {
        throw new ValidationError(`"${dish.name}" is currently sold out.`);
      }
      const qty = Number(rawItem.quantity);
      if (!Number.isInteger(qty) || qty < 1 || qty > 25) {
        throw new ValidationError(`Invalid quantity for "${dish.name}".`);
      }

      const selectedAddonIds = Array.isArray(rawItem.addonIds) ? rawItem.addonIds : [];
      const selectedAddons = [];
      let addonTotal = 0;
      for (const addonId of selectedAddonIds) {
        const addon = (dish.addons || []).find((a) => a.id === addonId);
        if (addon) {
          selectedAddons.push({ id: addon.id, name: addon.name, price: addon.price });
          addonTotal += addon.price;
        }
      }

      const unitPrice = roundMoney(Math.max(1, dish.price + addonTotal));
      subtotal = roundMoney(subtotal + unitPrice * qty);
      maxPrepMinutes = Math.max(maxPrepMinutes, dish.prepMinutes);

      normalizedItems.push({
        menuId: dish.id,
        name: dish.name,
        unitPrice,
        quantity: qty,
        selectedAddons,
        notes: String(rawItem.notes || '').slice(0, 200).trim()
      });
    }

    let appliedPromo = null;
    let discount = 0;
    if (promoCode && String(promoCode).trim()) {
      const promoResult = this.validatePromo(promoCode, subtotal);
      if (!promoResult.valid) {
        throw new ValidationError(promoResult.message);
      }
      appliedPromo = promoResult.code;
      discount = promoResult.discount;
    }

    const taxableAmount = Math.max(0, subtotal - discount);
    const tax = roundMoney(taxableAmount * 0.085);
    const deliveryFee = fulfillmentType === 'delivery' ? (subtotal >= 60 ? 0 : 4.99) : 0;

    let tip = 0;
    if (customTip !== null && customTip !== undefined && customTip !== '') {
      const parsedCustom = Number(customTip);
      if (Number.isNaN(parsedCustom) || parsedCustom < 0 || parsedCustom > 500) {
        throw new ValidationError('Invalid custom tip amount.');
      }
      tip = roundMoney(parsedCustom);
    } else {
      const pct = Math.max(0, Math.min(50, Number(tipPercent) || 0));
      tip = roundMoney(taxableAmount * (pct / 100));
    }

    const total = roundMoney(taxableAmount + tax + deliveryFee + tip);
    if (Math.abs(paymentRecord.amount - total) > 0.05) {
      throw new ValidationError('Authorized payment amount does not match order total.');
    }
    this.pendingPayments.delete(paymentToken);

    const id = `SH-${this.state.counters.orderSeq++}`;
    const now = new Date().toISOString();

    const order = {
      id,
      customerName: String(customerName).trim(),
      customerEmail: String(customerEmail).trim(),
      customerPhone: String(customerPhone).trim(),
      fulfillmentType,
      deliveryAddress: fulfillmentType === 'delivery' ? String(deliveryAddress).trim() : '',
      scheduledTime: String(scheduledTime || 'ASAP'),
      items: normalizedItems,
      promoCode: appliedPromo,
      subtotal,
      discount,
      tax,
      deliveryFee,
      tip,
      total,
      payment: {
        status: 'paid',
        method: paymentRecord.method,
        brand: paymentRecord.brand,
        last4: paymentRecord.last4,
        transactionId: paymentRecord.transactionId,
        paidAt: paymentRecord.paidAt
      },
      status: 'received',
      estimatedMinutes: maxPrepMinutes + (fulfillmentType === 'delivery' ? 18 : 6),
      createdAt: now,
      updatedAt: now
    };

    this.state.orders.unshift(order);
    this._persist();
    return order;
  }

  getOrders() {
    return this.state.orders;
  }

  getOrderById(id) {
    let normalized = String(id || '').trim().toUpperCase();
    if (/^\d+$/.test(normalized)) {
      normalized = `SH-${normalized}`;
    }
    return this.state.orders.find((o) => o.id.toUpperCase() === normalized) || null;
  }

  updateOrderStatus(id, nextStatus) {
    if (!ORDER_STATUS_FLOW.includes(nextStatus)) {
      throw new ValidationError(`Invalid order status "${nextStatus}".`);
    }
    const order = this.getOrderById(id);
    if (!order) return null;
    order.status = nextStatus;
    order.updatedAt = new Date().toISOString();
    this._persist();
    return order;
  }

  getAvailability(date, guests = 2) {
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new ValidationError('Valid date (YYYY-MM-DD) is required.');
    }
    const partySize = Number(guests);
    if (!Number.isInteger(partySize) || partySize < 1 || partySize > 12) {
      throw new ValidationError('Party size must be between 1 and 12 guests.');
    }

    const activeOnDate = this.state.reservations.filter(
      (r) => r.date === date && r.status !== 'cancelled'
    );

    const zones = SEATING_ZONES.map((zone) => {
      const slots = TIME_SLOTS.map((time) => {
        const bookedGuests = activeOnDate
          .filter((r) => r.zoneId === zone.id && r.time === time)
          .reduce((sum, r) => sum + r.guests, 0);
        const remainingSeats = Math.max(0, zone.capacityPerSlot - bookedGuests);
        return {
          time,
          remainingSeats,
          available: remainingSeats >= partySize
        };
      });
      return {
        ...zone,
        slots
      };
    });

    return { date, guests: partySize, zones };
  }

  createReservation(payload) {
    const {
      guestName,
      guestEmail,
      guestPhone,
      date,
      time,
      guests,
      zoneId = 'main',
      occasion = 'Dining',
      notes = ''
    } = payload || {};

    if (!guestName || !String(guestName).trim()) {
      throw new ValidationError('Guest name is required.');
    }
    if (!guestEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(guestEmail).trim())) {
      throw new ValidationError('A valid email address is required.');
    }
    if (!guestPhone || String(guestPhone).trim().length < 7) {
      throw new ValidationError('A valid phone number is required.');
    }
    if (!TIME_SLOTS.includes(time)) {
      throw new ValidationError('Please choose a valid dining time slot.');
    }

    const availability = this.getAvailability(date, guests);
    const zone = availability.zones.find((z) => z.id === zoneId);
    if (!zone) {
      throw new ValidationError('Invalid seating zone selected.');
    }
    const slot = zone.slots.find((s) => s.time === time);
    if (!slot || !slot.available) {
      throw new ValidationError(
        `No tables left in ${zone.name} at ${time} for ${availability.guests} guests.`
      );
    }

    const code = `RES-${this.state.counters.reservationSeq++}`;
    const reservation = {
      code,
      guestName: String(guestName).trim(),
      guestEmail: String(guestEmail).trim(),
      guestPhone: String(guestPhone).trim(),
      date,
      time,
      guests: availability.guests,
      zoneId: zone.id,
      zoneName: zone.name,
      occasion: String(occasion || 'Dining').trim(),
      notes: String(notes || '').slice(0, 240).trim(),
      status: 'confirmed',
      createdAt: new Date().toISOString()
    };

    this.state.reservations.unshift(reservation);
    this._persist();
    return reservation;
  }

  getReservations(date) {
    if (date) {
      return this.state.reservations.filter((r) => r.date === date);
    }
    return this.state.reservations;
  }

  getReservationByCode(code) {
    return (
      this.state.reservations.find((r) => r.code.toUpperCase() === String(code).trim().toUpperCase()) ||
      null
    );
  }

  updateReservationStatus(code, status) {
    if (!['confirmed', 'seated', 'cancelled'].includes(status)) {
      throw new ValidationError('Invalid reservation status.');
    }
    const reservation = this.getReservationByCode(code);
    if (!reservation) return null;
    reservation.status = status;
    this._persist();
    return reservation;
  }

  getReviews() {
    const reviews = this.state.reviews;
    const count = reviews.length;
    const averageRating = count
      ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / count).toFixed(2))
      : 5;
    return { averageRating, count, reviews };
  }

  createReview(payload) {
    const { author, rating, favoriteDish = '', comment } = payload || {};
    if (!author || !String(author).trim()) {
      throw new ValidationError('Please enter your name.');
    }
    const numRating = Number(rating);
    if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
      throw new ValidationError('Rating must be between 1 and 5 stars.');
    }
    if (!comment || String(comment).trim().length < 8) {
      throw new ValidationError('Please write a brief review (at least 8 characters).');
    }

    const review = {
      id: `rev-${Date.now()}`,
      author: String(author).trim().slice(0, 60),
      rating: numRating,
      favoriteDish: String(favoriteDish || '').trim().slice(0, 100),
      comment: String(comment).trim().slice(0, 500),
      createdAt: new Date().toISOString()
    };

    this.state.reviews.unshift(review);
    this._persist();
    return { review, summary: this.getReviews() };
  }

  subscribeNewsletter(email) {
    const normalized = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      throw new ValidationError('Please enter a valid email address.');
    }
    if (this.state.newsletter.some((entry) => entry.email === normalized)) {
      return { alreadySubscribed: true, email: normalized };
    }
    this.state.newsletter.push({
      email: normalized,
      subscribedAt: new Date().toISOString()
    });
    this._persist();
    return { alreadySubscribed: false, email: normalized };
  }
}

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
    this.statusCode = 400;
  }
}

function roundMoney(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function isValidLuhn(digits) {
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (shouldDouble) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}
