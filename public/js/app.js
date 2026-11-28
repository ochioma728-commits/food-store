import { api } from './api.js';
import { escapeHtml, formatCurrency, formatShortDate, formatTime12h, showToast } from './utils.js';

const STORAGE_CART_KEY = 'saffron_hearth_cart_v1';
const STORAGE_LAST_ORDER_KEY = 'saffron_hearth_last_order_v1';

const ORDER_STEPS = [
  { key: 'received', label: 'Order Received' },
  { key: 'preparing', label: 'Kitchen Prep' },
  { key: 'firing', label: 'On the Hearth' },
  { key: 'ready', label: 'Ready' },
  { key: 'completed', label: 'Completed' }
];

const state = {
  menu: [],
  menuFilters: {
    category: 'All',
    dietary: 'All',
    search: '',
    sort: 'featured'
  },
  cart: loadCart(),
  fulfillmentType: 'pickup',
  promo: null,
  tipPercent: 15,
  customTip: null,
  activeDish: null,
  dishModalQty: 1,
  reservationAvailability: null,
  selectedZoneId: 'main',
  selectedTime: null,
  trackerOrderId: localStorage.getItem(STORAGE_LAST_ORDER_KEY) || 'SH-1001',
  trackerPollTimer: null,
  portalTab: 'orders',
  paymentMethod: 'card',
  checkoutDraft: null
};

function loadCart() {
  try {
    const raw = localStorage.getItem(STORAGE_CART_KEY);
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCart() {
  localStorage.setItem(STORAGE_CART_KEY, JSON.stringify(state.cart));
  renderCart();
}

async function init() {
  bindNavigation();
  bindMenuControls();
  bindCartAndCheckout();
  bindReservationControls();
  bindReviewAndNewsletter();
  bindModalsAndPortal();

  const today = new Date().toISOString().slice(0, 10);
  const resDateInput = document.getElementById('resDate');
  resDateInput.min = today;
  resDateInput.value = today;

  await Promise.all([
    loadMenu(),
    loadAvailability(),
    loadReviews(),
    refreshPortalBadge()
  ]);

  renderCart();
}

/* ---------------- Navigation & Header ---------------- */
function bindNavigation() {
  const mobileBtn = document.getElementById('mobileMenuBtn');
  const mobileNav = document.getElementById('mobileNav');

  mobileBtn.addEventListener('click', () => {
    const isHidden = mobileNav.hasAttribute('hidden');
    if (isHidden) {
      mobileNav.removeAttribute('hidden');
      mobileBtn.setAttribute('aria-expanded', 'true');
    } else {
      mobileNav.setAttribute('hidden', '');
      mobileBtn.setAttribute('aria-expanded', 'false');
    }
  });

  mobileNav.querySelectorAll('a, button').forEach((el) => {
    el.addEventListener('click', () => {
      mobileNav.setAttribute('hidden', '');
      mobileBtn.setAttribute('aria-expanded', 'false');
    });
  });

  document.querySelectorAll('[data-copy-promo]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const code = btn.dataset.copyPromo;
      try {
        await navigator.clipboard.writeText(code);
      } catch {
        // Clipboard may be restricted; still copy into promo input
      }
      const promoInput = document.getElementById('promoInput');
      if (promoInput) promoInput.value = code;
      showToast(`Promo code ${code} ready to apply in your cart!`);
    });
  });
}

/* ---------------- Menu & Dish Customizer ---------------- */
function bindMenuControls() {
  document.getElementById('categoryTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-category]');
    if (!btn) return;
    state.menuFilters.category = btn.dataset.category;
    document.querySelectorAll('#categoryTabs .filter-tab').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    loadMenu();
  });

  document.getElementById('dietaryPills').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-dietary]');
    if (!btn) return;
    state.menuFilters.dietary = btn.dataset.dietary;
    document.querySelectorAll('#dietaryPills .diet-pill').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    loadMenu();
  });

  let searchTimer = null;
  document.getElementById('menuSearchInput').addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.menuFilters.search = e.target.value;
      loadMenu();
    }, 180);
  });

  document.getElementById('menuSortSelect').addEventListener('change', (e) => {
    state.menuFilters.sort = e.target.value;
    loadMenu();
  });

  document.getElementById('menuGrid').addEventListener('click', (e) => {
    const customizeBtn = e.target.closest('[data-customize-id]');
    if (customizeBtn) {
      openDishModal(customizeBtn.dataset.customizeId);
      return;
    }
    const quickBtn = e.target.closest('[data-quick-add-id]');
    if (quickBtn) {
      const dish = state.menu.find((m) => m.id === quickBtn.dataset.quickAddId);
      if (dish && dish.inStock) {
        addToCart(dish, [], 1, '');
        showToast(`Added ${dish.name} to order`);
      }
    }
  });
}

async function loadMenu() {
  const grid = document.getElementById('menuGrid');
  try {
    const data = await api.getMenu(state.menuFilters);
    state.menu = data.items || [];
    renderMenuGrid();
  } catch (err) {
    grid.innerHTML = `<div class="empty-state">Unable to load menu: ${escapeHtml(err.message)}</div>`;
  }
}

function renderMenuGrid() {
  const grid = document.getElementById('menuGrid');
  if (!state.menu.length) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <h3>No dishes match those filters</h3>
        <p>Try clearing your search or switching dietary tags.</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = state.menu
    .map((dish) => {
      const badges = (dish.dietary || [])
        .map((tag) => `<span class="tag-badge tag-${escapeHtml(tag)}">${escapeHtml(tag)}</span>`)
        .join('');
      const allergens = dish.allergens && dish.allergens.length ? `Contains: ${dish.allergens.join(', ')}` : 'Allergen-friendly';

      return `
        <article class="dish-card">
          <div class="dish-media">
            <img src="${escapeHtml(dish.image)}" alt="${escapeHtml(dish.name)}" loading="lazy" />
            <div class="dish-badges">${badges}</div>
            <span class="prep-badge">${dish.prepMinutes}m prep</span>
            ${dish.inStock ? '' : '<div class="sold-out-overlay">Sold Out Today</div>'}
          </div>
          <div class="dish-body">
            <div class="dish-meta-row">
              <span class="dish-category">${escapeHtml(dish.category)}</span>
              <span class="dish-price">${formatCurrency(dish.price)}</span>
            </div>
            <h3>${escapeHtml(dish.name)}</h3>
            <p class="dish-desc">${escapeHtml(dish.description)}</p>
            <div class="dish-footer">
              <span class="dish-allergens">${escapeHtml(allergens)}</span>
              <div class="dish-actions">
                <button type="button" class="btn btn-outline btn-sm" data-customize-id="${escapeHtml(dish.id)}" ${dish.inStock ? '' : 'disabled'}>
                  Customize
                </button>
                <button type="button" class="btn btn-primary btn-add-square" data-quick-add-id="${escapeHtml(dish.id)}" aria-label="Add ${escapeHtml(dish.name)} to order" title="Add to order" ${dish.inStock ? '' : 'disabled'}>
                  <span class="add-plus" aria-hidden="true">+</span>
                  <span class="add-label">Add</span>
                </button>
              </div>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

function openDishModal(dishId) {
  const dish = state.menu.find((m) => m.id === dishId);
  if (!dish) return;
  state.activeDish = dish;
  state.dishModalQty = 1;

  const addonsHtml = (dish.addons || []).length
    ? `
      <div>
        <strong style="font-size:0.9rem;">Customize &amp; Add-Ons</strong>
        <div class="addon-list">
          ${dish.addons
            .map(
              (a) => `
            <label class="addon-option">
              <span>
                <input type="checkbox" class="dish-addon-cb" value="${escapeHtml(a.id)}" data-price="${a.price}" />
                ${escapeHtml(a.name)}
              </span>
              <span>${a.price >= 0 ? `+${formatCurrency(a.price)}` : formatCurrency(a.price)}</span>
            </label>
          `
            )
            .join('')}
        </div>
      </div>
    `
    : '';

  const body = document.getElementById('dishModalBody');
  body.innerHTML = `
    <div class="dish-modal-grid">
      <div>
        <img src="${escapeHtml(dish.image)}" alt="${escapeHtml(dish.name)}" />
        <p class="muted-text" style="margin-top:0.75rem;font-size:0.84rem;">
          ${dish.calories} kcal &bull; ~${dish.prepMinutes} min prep &bull;
          ${dish.allergens.length ? `Allergens: ${escapeHtml(dish.allergens.join(', '))}` : 'No common allergens'}
        </p>
      </div>
      <div>
        <span class="eyebrow">${escapeHtml(dish.category)}</span>
        <h2 id="dishModalTitle" style="font-size:1.9rem;">${escapeHtml(dish.name)}</h2>
        <p class="muted-text">${escapeHtml(dish.description)}</p>
        ${addonsHtml}
        <div class="field">
          <label for="dishNotesInput">Special Kitchen Instructions (Optional)</label>
          <input type="text" id="dishNotesInput" placeholder="e.g., Sauce on side, extra crispy" />
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:1rem;margin-top:1.2rem;flex-wrap:wrap;">
          <div class="qty-stepper">
            <button type="button" id="modalQtyMinus" aria-label="Decrease quantity">-</button>
            <span id="modalQtyVal">1</span>
            <button type="button" id="modalQtyPlus" aria-label="Increase quantity">+</button>
          </div>
          <button type="button" class="btn btn-primary btn-square-corners" id="modalAddBtn">
            Add to Order &bull; <span id="modalTotalVal">${formatCurrency(dish.price)}</span>
          </button>
        </div>
      </div>
    </div>
  `;

  const updateModalPrice = () => {
    let addonSum = 0;
    body.querySelectorAll('.dish-addon-cb:checked').forEach((cb) => {
      addonSum += Number(cb.dataset.price || 0);
    });
    const unit = Math.max(1, dish.price + addonSum);
    document.getElementById('modalQtyVal').textContent = String(state.dishModalQty);
    document.getElementById('modalTotalVal').textContent = formatCurrency(unit * state.dishModalQty);
  };

  body.querySelectorAll('.dish-addon-cb').forEach((cb) => cb.addEventListener('change', updateModalPrice));
  document.getElementById('modalQtyMinus').addEventListener('click', () => {
    if (state.dishModalQty > 1) {
      state.dishModalQty--;
      updateModalPrice();
    }
  });
  document.getElementById('modalQtyPlus').addEventListener('click', () => {
    if (state.dishModalQty < 20) {
      state.dishModalQty++;
      updateModalPrice();
    }
  });
  document.getElementById('modalAddBtn').addEventListener('click', () => {
    const selectedAddonIds = [...body.querySelectorAll('.dish-addon-cb:checked')].map((cb) => cb.value);
    const notes = document.getElementById('dishNotesInput').value.trim();
    addToCart(dish, selectedAddonIds, state.dishModalQty, notes);
    closeModal('dishModal');
    showToast(`Added ${state.dishModalQty}x ${dish.name}`);
  });

  openModal('dishModal');
}

/* ---------------- Cart & Checkout ---------------- */
function addToCart(dish, addonIds, quantity, notes) {
  const selectedAddons = (dish.addons || []).filter((a) => addonIds.includes(a.id));
  const addonKey = selectedAddons.map((a) => a.id).sort().join('|');
  const signature = `${dish.id}::${addonKey}::${notes}`;

  const existing = state.cart.find((c) => c.signature === signature);
  if (existing) {
    existing.quantity += quantity;
  } else {
    const addonTotal = selectedAddons.reduce((sum, a) => sum + a.price, 0);
    state.cart.push({
      signature,
      menuId: dish.id,
      name: dish.name,
      unitPrice: Math.max(1, Math.round((dish.price + addonTotal) * 100) / 100),
      quantity,
      addonIds: selectedAddons.map((a) => a.id),
      addonNames: selectedAddons.map((a) => a.name),
      notes
    });
  }
  saveCart();
}

function bindCartAndCheckout() {
  const drawer = document.getElementById('cartDrawer');
  document.getElementById('openCartBtn').addEventListener('click', () => {
    drawer.removeAttribute('hidden');
  });
  document.getElementById('closeCartBtn').addEventListener('click', () => {
    drawer.setAttribute('hidden', '');
  });
  drawer.addEventListener('click', (e) => {
    if (e.target === drawer) drawer.setAttribute('hidden', '');
  });

  document.querySelectorAll('[data-fulfillment]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.fulfillmentType = btn.dataset.fulfillment;
      document.querySelectorAll('[data-fulfillment]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const addrField = document.getElementById('deliveryAddressField');
      if (state.fulfillmentType === 'delivery') {
        addrField.removeAttribute('hidden');
      } else {
        addrField.setAttribute('hidden', '');
      }
      renderCartTotals();
    });
  });

  document.getElementById('cartItemsList').addEventListener('click', (e) => {
    const minus = e.target.closest('[data-cart-minus]');
    const plus = e.target.closest('[data-cart-plus]');
    const remove = e.target.closest('[data-cart-remove]');

    if (minus) {
      const idx = Number(minus.dataset.cartMinus);
      if (state.cart[idx].quantity > 1) {
        state.cart[idx].quantity -= 1;
      } else {
        state.cart.splice(idx, 1);
      }
      saveCart();
    } else if (plus) {
      const idx = Number(plus.dataset.cartPlus);
      state.cart[idx].quantity += 1;
      saveCart();
    } else if (remove) {
      const idx = Number(remove.dataset.cartRemove);
      state.cart.splice(idx, 1);
      saveCart();
    }
  });

  document.getElementById('applyPromoBtn').addEventListener('click', async () => {
    const code = document.getElementById('promoInput').value.trim();
    const feedback = document.getElementById('promoFeedback');
    const subtotal = computeCartSubtotal();
    try {
      const res = await api.validatePromo(code, subtotal);
      state.promo = res;
      feedback.textContent = `Applied ${res.code}: ${res.label}`;
      feedback.style.color = '#9be0a1';
      renderCartTotals();
    } catch (err) {
      state.promo = null;
      feedback.textContent = err.message;
      feedback.style.color = '#f69696';
      renderCartTotals();
    }
  });

  document.querySelectorAll('.tip-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tipPercent = Number(btn.dataset.tip);
      state.customTip = null;
      document.getElementById('customTipInput').value = '';
      document.querySelectorAll('.tip-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderCartTotals();
    });
  });

  document.getElementById('customTipInput').addEventListener('input', (e) => {
    const val = e.target.value;
    if (val === '') {
      state.customTip = null;
    } else {
      state.customTip = Math.max(0, Number(val) || 0);
      document.querySelectorAll('.tip-pill').forEach((b) => b.classList.remove('active'));
    }
    renderCartTotals();
  });

  document.getElementById('checkoutForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const feedback = document.getElementById('checkoutFeedback');
    feedback.textContent = '';
    feedback.className = 'form-feedback';

    const customerName = document.getElementById('checkoutName').value.trim();
    const customerEmail = document.getElementById('checkoutEmail').value.trim();
    const customerPhone = document.getElementById('checkoutPhone').value.trim();
    const deliveryAddress = document.getElementById('checkoutAddress').value.trim();

    if (!customerName) {
      feedback.textContent = 'Please enter your full name.';
      feedback.className = 'form-feedback error';
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
      feedback.textContent = 'Please enter a valid email address.';
      feedback.className = 'form-feedback error';
      return;
    }
    if (customerPhone.length < 7) {
      feedback.textContent = 'Please enter a valid phone number.';
      feedback.className = 'form-feedback error';
      return;
    }
    if (state.fulfillmentType === 'delivery' && deliveryAddress.length < 6) {
      feedback.textContent = 'Please enter your delivery street address.';
      feedback.className = 'form-feedback error';
      return;
    }

    state.checkoutDraft = {
      customerName,
      customerEmail,
      customerPhone,
      fulfillmentType: state.fulfillmentType,
      deliveryAddress,
      scheduledTime: document.getElementById('checkoutSchedule').value,
      promoCode: state.promo ? state.promo.code : '',
      tipPercent: state.tipPercent,
      customTip: state.customTip,
      items: state.cart.map((item) => ({
        menuId: item.menuId,
        quantity: item.quantity,
        addonIds: item.addonIds,
        notes: item.notes
      }))
    };

    const holderInput = document.getElementById('payCardHolder');
    if (!holderInput.value.trim()) holderInput.value = customerName;

    document.getElementById('checkoutForm').setAttribute('hidden', '');
    document.getElementById('paymentForm').removeAttribute('hidden');
    updatePaymentButtonLabel();
  });

  document.getElementById('backToDetailsBtn').addEventListener('click', () => {
    document.getElementById('paymentForm').setAttribute('hidden', '');
    document.getElementById('checkoutForm').removeAttribute('hidden');
  });

  document.querySelectorAll('[data-pay-method]').forEach((tab) => {
    tab.addEventListener('click', () => {
      state.paymentMethod = tab.dataset.payMethod;
      document.querySelectorAll('[data-pay-method]').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      if (state.paymentMethod === 'card') {
        document.getElementById('cardPaymentFields').removeAttribute('hidden');
        document.getElementById('walletPaymentFields').setAttribute('hidden', '');
      } else {
        document.getElementById('cardPaymentFields').setAttribute('hidden', '');
        document.getElementById('walletPaymentFields').removeAttribute('hidden');
      }
    });
  });

  document.getElementById('payCardNumber').addEventListener('input', (e) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 16);
    e.target.value = digits.replace(/(\d{4})(?=\d)/g, '$1 ');
    let brand = '';
    if (digits.startsWith('4')) brand = 'Visa';
    else if (/^5[1-5]/.test(digits)) brand = 'Mastercard';
    else if (/^3[47]/.test(digits)) brand = 'Amex';
    document.getElementById('detectedCardBrand').textContent = brand ? `(${brand})` : '';
  });

  document.getElementById('payExpiry').addEventListener('input', (e) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
    e.target.value = digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
  });

  document.getElementById('fillDemoCardBtn').addEventListener('click', () => {
    const nameVal = document.getElementById('checkoutName').value.trim() || 'Samira Patel';
    document.getElementById('payCardHolder').value = nameVal;
    document.getElementById('payCardNumber').value = '4242 4242 4242 4242';
    document.getElementById('payExpiry').value = '12/28';
    document.getElementById('payCvc').value = '842';
    document.getElementById('detectedCardBrand').textContent = '(Visa)';
  });

  document.getElementById('paymentForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const feedback = document.getElementById('paymentFeedback');
    const btn = document.getElementById('confirmPayBtn');
    feedback.textContent = '';
    feedback.className = 'form-feedback';

    const { total } = computeCartBreakdown();
    const paymentPayload =
      state.paymentMethod === 'card'
        ? {
            method: 'card',
            cardHolder: document.getElementById('payCardHolder').value,
            cardNumber: document.getElementById('payCardNumber').value,
            expiry: document.getElementById('payExpiry').value,
            cvc: document.getElementById('payCvc').value,
            amount: total
          }
        : {
            method: 'wallet',
            walletType: document.getElementById('payWalletType').value,
            amount: total
          };

    try {
      btn.disabled = true;
      btn.textContent = 'Authorizing Payment...';
      const { payment } = await api.authorizePayment(paymentPayload);

      btn.textContent = 'Sending Paid Order to Kitchen...';
      const orderPayload = {
        ...(state.checkoutDraft || {}),
        promoCode: state.promo ? state.promo.code : '',
        tipPercent: state.tipPercent,
        customTip: state.customTip,
        items: state.cart.map((item) => ({
          menuId: item.menuId,
          quantity: item.quantity,
          addonIds: item.addonIds,
          notes: item.notes
        })),
        paymentToken: payment.paymentToken
      };
      const { order } = await api.createOrder(orderPayload);

      state.cart = [];
      state.promo = null;
      state.checkoutDraft = null;
      document.getElementById('promoInput').value = '';
      document.getElementById('promoFeedback').textContent = '';
      document.getElementById('paymentForm').reset();
      document.getElementById('detectedCardBrand').textContent = '';
      document.getElementById('paymentForm').setAttribute('hidden', '');
      document.getElementById('checkoutForm').removeAttribute('hidden');
      saveCart();

      state.trackerOrderId = order.id;
      localStorage.setItem(STORAGE_LAST_ORDER_KEY, order.id);

      drawer.setAttribute('hidden', '');
      showToast(`Payment approved (${payment.transactionId}) — Order ${order.id} placed!`);
      await refreshPortalBadge();
      openOrderTracker(order.id);
    } catch (err) {
      feedback.textContent = err.message;
      feedback.className = 'form-feedback error';
    } finally {
      btn.disabled = false;
      updatePaymentButtonLabel();
    }
  });
}

function computeCartSubtotal() {
  return state.cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
}

function computeCartBreakdown() {
  const subtotal = computeCartSubtotal();
  let discount = 0;
  if (state.promo) {
    if (state.promo.code === 'HEARTH10') discount = Math.round(subtotal * 0.1 * 100) / 100;
    else if (state.promo.code === 'WELCOME15' && subtotal >= 40) discount = Math.round(subtotal * 0.15 * 100) / 100;
    else if (state.promo.code === 'DATE5' && subtotal >= 25) discount = Math.min(subtotal, 5);
  }
  const taxable = Math.max(0, subtotal - discount);
  const tax = Math.round(taxable * 0.085 * 100) / 100;
  const deliveryFee = state.fulfillmentType === 'delivery' ? (subtotal >= 60 ? 0 : 4.99) : 0;
  const tip =
    state.customTip !== null
      ? state.customTip
      : Math.round(taxable * ((state.tipPercent || 0) / 100) * 100) / 100;
  const total = Math.round((taxable + tax + deliveryFee + tip) * 100) / 100;
  return { subtotal, discount, tax, deliveryFee, tip, total };
}

function updatePaymentButtonLabel() {
  const { total } = computeCartBreakdown();
  const payBtn = document.getElementById('confirmPayBtn');
  if (payBtn) payBtn.textContent = `Pay ${formatCurrency(total)} & Place Order`;
  const proceedBtn = document.getElementById('proceedToPayBtn');
  if (proceedBtn) proceedBtn.textContent = `Continue to Payment • ${formatCurrency(total)}`;
}

function renderCart() {
  const totalCount = state.cart.reduce((sum, item) => sum + item.quantity, 0);
  document.getElementById('headerCartCount').textContent = String(totalCount);

  const listEl = document.getElementById('cartItemsList');
  const extrasEl = document.getElementById('cartCheckoutExtras');
  const subtitleEl = document.getElementById('cartSubtitle');

  if (!state.cart.length) {
    subtitleEl.textContent = 'Your cart is currently empty';
    listEl.innerHTML = `
      <div class="empty-state">
        <p>Add wood-fired dishes, handmade pasta, or craft drinks from the menu to begin.</p>
        <a href="#menu" class="btn btn-outline btn-sm" onclick="document.getElementById('cartDrawer').setAttribute('hidden','')">Browse Menu</a>
      </div>
    `;
    extrasEl.setAttribute('hidden', '');
    return;
  }

  subtitleEl.textContent = `${totalCount} item${totalCount > 1 ? 's' : ''} ready for the hearth`;
  extrasEl.removeAttribute('hidden');

  listEl.innerHTML = state.cart
    .map(
      (item, idx) => `
      <div class="cart-item">
        <div class="cart-item-top">
          <strong>${escapeHtml(item.name)}</strong>
          <span>${formatCurrency(item.unitPrice * item.quantity)}</span>
        </div>
        ${
          item.addonNames.length
            ? `<div class="cart-item-addons">+ ${escapeHtml(item.addonNames.join(', '))}</div>`
            : ''
        }
        ${item.notes ? `<div class="cart-item-addons">Note: ${escapeHtml(item.notes)}</div>` : ''}
        <div class="cart-item-controls">
          <div class="qty-stepper">
            <button type="button" data-cart-minus="${idx}" aria-label="Decrease quantity">-</button>
            <span>${item.quantity}</span>
            <button type="button" data-cart-plus="${idx}" aria-label="Increase quantity">+</button>
          </div>
          <button type="button" class="text-link-btn" data-cart-remove="${idx}" style="font-size:0.82rem;color:#f39a9a;">
            Remove
          </button>
        </div>
      </div>
    `
    )
    .join('');

  renderCartTotals();
}

function renderCartTotals() {
  const { subtotal, discount, tax, deliveryFee, tip, total } = computeCartBreakdown();

  document.getElementById('cartTotalsBox').innerHTML = `
    <div class="totals-row"><span>Subtotal</span><span>${formatCurrency(subtotal)}</span></div>
    ${discount > 0 ? `<div class="totals-row" style="color:#9be0a1;"><span>Promo (${escapeHtml(state.promo.code)})</span><span>-${formatCurrency(discount)}</span></div>` : ''}
    <div class="totals-row"><span>Estimated Tax (8.5%)</span><span>${formatCurrency(tax)}</span></div>
    <div class="totals-row"><span>${state.fulfillmentType === 'delivery' ? 'Delivery Fee' : 'Pickup'}</span><span>${deliveryFee === 0 ? 'Free' : formatCurrency(deliveryFee)}</span></div>
    <div class="totals-row"><span>Tip</span><span>${formatCurrency(tip)}</span></div>
    <div class="totals-row total-final"><span>Total</span><span>${formatCurrency(total)}</span></div>
  `;
  updatePaymentButtonLabel();
}

/* ---------------- Reservations ---------------- */
function bindReservationControls() {
  document.getElementById('resDate').addEventListener('change', loadAvailability);
  document.getElementById('resGuests').addEventListener('change', loadAvailability);

  document.getElementById('zoneSelector').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-zone-id]');
    if (!btn) return;
    state.selectedZoneId = btn.dataset.zoneId;
    state.selectedTime = null;
    renderAvailability();
  });

  document.getElementById('timeSlotGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-slot-time]');
    if (!btn || btn.disabled) return;
    state.selectedTime = btn.dataset.slotTime;
    document.querySelectorAll('#timeSlotGrid .slot-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
  });

  document.getElementById('reservationForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const feedback = document.getElementById('resFeedback');
    feedback.textContent = '';
    feedback.className = 'form-feedback';

    if (!state.selectedTime) {
      feedback.textContent = 'Please select an available dining time slot.';
      feedback.className = 'form-feedback error';
      return;
    }

    const payload = {
      date: document.getElementById('resDate').value,
      guests: Number(document.getElementById('resGuests').value),
      occasion: document.getElementById('resOccasion').value,
      zoneId: state.selectedZoneId,
      time: state.selectedTime,
      guestName: document.getElementById('resName').value,
      guestEmail: document.getElementById('resEmail').value,
      guestPhone: document.getElementById('resPhone').value,
      notes: document.getElementById('resNotes').value
    };

    try {
      const { reservation } = await api.createReservation(payload);
      feedback.innerHTML = `Confirmed! Your code is <strong>${escapeHtml(reservation.code)}</strong> for ${reservation.guests} guests on ${escapeHtml(reservation.date)} at ${formatTime12h(reservation.time)} (${escapeHtml(reservation.zoneName)}).`;
      feedback.className = 'form-feedback success';
      document.getElementById('lookupCodeInput').value = reservation.code;
      showToast(`Table reserved! Code: ${reservation.code}`);
      await loadAvailability();
      lookupReservation(reservation.code);
    } catch (err) {
      feedback.textContent = err.message;
      feedback.className = 'form-feedback error';
    }
  });

  document.getElementById('reservationLookupForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const code = document.getElementById('lookupCodeInput').value.trim();
    if (code) lookupReservation(code);
  });
}

async function loadAvailability() {
  const date = document.getElementById('resDate').value || new Date().toISOString().slice(0, 10);
  const guests = document.getElementById('resGuests').value || '2';
  try {
    state.reservationAvailability = await api.getAvailability(date, guests);
    renderAvailability();
  } catch (err) {
    document.getElementById('availabilityHint').textContent = err.message;
  }
}

function renderAvailability() {
  const data = state.reservationAvailability;
  if (!data) return;

  const zoneEl = document.getElementById('zoneSelector');
  zoneEl.innerHTML = data.zones
    .map(
      (z) => `
      <button type="button" class="zone-btn ${z.id === state.selectedZoneId ? 'active' : ''}" data-zone-id="${escapeHtml(z.id)}">
        <strong>${escapeHtml(z.name)}</strong>
        <span>${escapeHtml(z.description)}</span>
      </button>
    `
    )
    .join('');

  const activeZone = data.zones.find((z) => z.id === state.selectedZoneId) || data.zones[0];
  if (!state.selectedTime) {
    const firstOpen = activeZone.slots.find((s) => s.available);
    state.selectedTime = firstOpen ? firstOpen.time : null;
  }

  document.getElementById('availabilityHint').textContent = `(${activeZone.name} for ${data.guests} guests)`;
  const slotEl = document.getElementById('timeSlotGrid');
  slotEl.innerHTML = activeZone.slots
    .map(
      (s) => `
      <button type="button" class="slot-btn ${s.time === state.selectedTime && s.available ? 'active' : ''}" data-slot-time="${escapeHtml(s.time)}" ${s.available ? '' : 'disabled'}>
        <strong>${formatTime12h(s.time)}</strong>
        <small>${s.available ? `${s.remainingSeats} seats left` : 'Full'}</small>
      </button>
    `
    )
    .join('');
}

async function lookupReservation(code) {
  const box = document.getElementById('lookupResult');
  box.removeAttribute('hidden');
  try {
    const { reservation } = await api.getReservation(code);
    const canCancel = reservation.status !== 'cancelled';
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.5rem;">
        <strong>${escapeHtml(reservation.code)}</strong>
        <span class="status-pill status-${escapeHtml(reservation.status)}">${escapeHtml(reservation.status)}</span>
      </div>
      <div>${escapeHtml(reservation.guestName)} &bull; ${reservation.guests} Guests</div>
      <div class="muted-text">${escapeHtml(reservation.date)} at ${formatTime12h(reservation.time)}</div>
      <div class="muted-text">${escapeHtml(reservation.zoneName)} (${escapeHtml(reservation.occasion)})</div>
      ${
        canCancel
          ? `<button type="button" class="btn btn-danger-outline btn-sm btn-block" style="margin-top:0.75rem;" id="cancelLookupResBtn">Cancel Reservation</button>`
          : ''
      }
    `;
    const cancelBtn = document.getElementById('cancelLookupResBtn');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', async () => {
        await api.updateReservationStatus(reservation.code, 'cancelled');
        showToast(`Reservation ${reservation.code} cancelled.`);
        await loadAvailability();
        lookupReservation(reservation.code);
      });
    }
  } catch (err) {
    box.innerHTML = `<span style="color:#f69696;">${escapeHtml(err.message)}</span>`;
  }
}

/* ---------------- Reviews & Newsletter ---------------- */
function bindReviewAndNewsletter() {
  document.getElementById('reviewForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const feedback = document.getElementById('reviewFeedback');
    feedback.textContent = '';
    try {
      const res = await api.createReview({
        author: document.getElementById('revAuthor').value,
        rating: Number(document.getElementById('revRating').value),
        favoriteDish: document.getElementById('revDish').value,
        comment: document.getElementById('revComment').value
      });
      e.target.reset();
      feedback.textContent = 'Thank you! Your review has been published.';
      feedback.className = 'form-feedback success';
      renderReviews(res.summary);
      showToast('Review posted!');
    } catch (err) {
      feedback.textContent = err.message;
      feedback.className = 'form-feedback error';
    }
  });

  document.getElementById('newsletterForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const feedback = document.getElementById('newsletterFeedback');
    const emailInput = document.getElementById('newsletterEmail');
    try {
      const res = await api.subscribeNewsletter(emailInput.value);
      feedback.textContent = res.alreadySubscribed
        ? 'You are already subscribed to our seasonal supper club!'
        : `Welcome! ${res.email} is subscribed for chef dinner invitations.`;
      feedback.className = 'form-feedback success';
      if (!res.alreadySubscribed) emailInput.value = '';
    } catch (err) {
      feedback.textContent = err.message;
      feedback.className = 'form-feedback error';
    }
  });
}

async function loadReviews() {
  try {
    const summary = await api.getReviews();
    renderReviews(summary);
  } catch {
    // Non-fatal
  }
}

function renderReviews(summary) {
  document.getElementById('avgRatingNum').textContent = summary.averageRating.toFixed(1);
  document.getElementById('reviewCountLabel').textContent = `${summary.count} verified reviews`;
  document.getElementById('heroRatingVal').textContent = `${summary.averageRating.toFixed(1)} ★`;
  document.getElementById('heroRatingCount').textContent = `${summary.count} Guest Reviews`;

  document.getElementById('reviewsGrid').innerHTML = summary.reviews
    .slice(0, 6)
    .map((rev) => {
      const stars = '★'.repeat(rev.rating) + '☆'.repeat(5 - rev.rating);
      return `
        <article class="review-card">
          <div class="review-head">
            <strong>${escapeHtml(rev.author)}</strong>
            <span style="color:var(--accent-hover);">${stars}</span>
          </div>
          ${rev.favoriteDish ? `<span class="review-dish">Favorite: ${escapeHtml(rev.favoriteDish)}</span>` : ''}
          <p>${escapeHtml(rev.comment)}</p>
          <small class="muted-inline" style="display:block;margin-top:0.65rem;">${formatShortDate(rev.createdAt)}</small>
        </article>
      `;
    })
    .join('');
}

/* ---------------- Modals, Order Tracker & Kitchen Portal ---------------- */
function bindModalsAndPortal() {
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });

  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal(backdrop.id);
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop:not([hidden])').forEach((m) => closeModal(m.id));
      document.getElementById('cartDrawer').setAttribute('hidden', '');
    }
  });

  ['openTrackerTopBtn', 'openTrackerNavBtn', 'openTrackerMobileBtn', 'openTrackerFooterBtn'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', () => openOrderTracker(state.trackerOrderId));
  });

  ['openPortalTopBtn', 'openPortalNavBtn', 'openPortalMobileBtn', 'openPortalFooterBtn'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', openKitchenPortal);
  });

  document.getElementById('trackerSearchForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const rawId = document.getElementById('trackerOrderIdInput').value.trim().toUpperCase();
    if (!rawId) return;
    const normalizedId = /^\d+$/.test(rawId) ? `SH-${rawId}` : rawId;
    document.getElementById('trackerOrderIdInput').value = normalizedId;
    state.trackerOrderId = normalizedId;

    const btn = document.getElementById('trackerSubmitBtn');
    btn.disabled = true;
    btn.textContent = 'Tracking...';
    await fetchAndRenderTracker(normalizedId, { manual: true });
    btn.disabled = false;
    btn.textContent = 'Track';
  });

  document.querySelectorAll('[data-portal-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.portalTab = btn.dataset.portalTab;
      document.querySelectorAll('[data-portal-tab]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderPortalTab();
    });
  });
}

function openModal(id) {
  document.getElementById(id).removeAttribute('hidden');
}

function closeModal(id) {
  document.getElementById(id).setAttribute('hidden', '');
  if (id === 'trackerModal' && state.trackerPollTimer) {
    clearInterval(state.trackerPollTimer);
    state.trackerPollTimer = null;
  }
}

async function openOrderTracker(orderId) {
  document.getElementById('trackerOrderIdInput').value = orderId || 'SH-1001';
  openModal('trackerModal');
  await renderTrackerQuickList();
  await fetchAndRenderTracker(orderId || 'SH-1001');

  clearInterval(state.trackerPollTimer);
  state.trackerPollTimer = setInterval(() => {
    if (!document.getElementById('trackerModal').hasAttribute('hidden')) {
      fetchAndRenderTracker(state.trackerOrderId);
    }
  }, 4000);
}

async function renderTrackerQuickList() {
  const quickEl = document.getElementById('trackerQuickList');
  if (!quickEl) return;
  try {
    const { orders } = await api.getOrders();
    if (!orders.length) {
      quickEl.innerHTML = '';
      return;
    }
    quickEl.innerHTML = `<span class="muted-text" style="font-size:0.8rem;">Recent orders:</span>${orders
      .slice(0, 5)
      .map(
        (o) =>
          `<button type="button" class="tracker-chip ${o.id === state.trackerOrderId ? 'active' : ''}" data-quick-track="${escapeHtml(o.id)}">${escapeHtml(o.id)}</button>`
      )
      .join('')}`;
    quickEl.querySelectorAll('[data-quick-track]').forEach((chip) => {
      chip.addEventListener('click', async () => {
        const id = chip.dataset.quickTrack;
        state.trackerOrderId = id;
        document.getElementById('trackerOrderIdInput').value = id;
        await fetchAndRenderTracker(id, { manual: true });
      });
    });
  } catch {
    quickEl.innerHTML = '';
  }
}

async function fetchAndRenderTracker(orderId, { manual = false } = {}) {
  const container = document.getElementById('trackerResult');
  try {
    const { order } = await api.getOrder(orderId);
    state.trackerOrderId = order.id;
    const activeIndex = ORDER_STEPS.findIndex((s) => s.key === order.status);
    const activeLabel = ORDER_STEPS[activeIndex]?.label || order.status;

    const stepsHtml = ORDER_STEPS.map((step, idx) => {
      let cls = '';
      if (idx < activeIndex) cls = 'done';
      else if (idx === activeIndex) cls = 'current';
      return `<div class="progress-step ${cls}">${step.label}</div>`;
    }).join('');

    const syncedTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const paymentSummary = order.payment
      ? `Paid (${escapeHtml(order.payment.brand)}${order.payment.last4 !== 'PAY' ? ` •••• ${escapeHtml(order.payment.last4)}` : ''})`
      : 'Paid';

    container.classList.remove('tracker-refresh-flash');
    void container.offsetWidth;
    if (manual) container.classList.add('tracker-refresh-flash');

    container.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;">
        <div>
          <strong>Order ${escapeHtml(order.id)}</strong> &bull;
          <span>${order.fulfillmentType === 'delivery' ? 'Delivery' : 'Curbside Pickup'} (${escapeHtml(order.scheduledTime)})</span>
        </div>
        <span class="status-pill status-${escapeHtml(order.status)}">${escapeHtml(activeLabel)}</span>
      </div>
      <div class="progress-steps">${stepsHtml}</div>
      <div class="totals-box">
        ${order.items
          .map(
            (i) => `
          <div class="totals-row">
            <span>${i.quantity}x ${escapeHtml(i.name)}</span>
            <span>${formatCurrency(i.unitPrice * i.quantity)}</span>
          </div>
        `
          )
          .join('')}
        <div class="totals-row">
          <span>Payment Status</span>
          <span style="color:#9be0a1;">${paymentSummary}</span>
        </div>
        <div class="totals-row total-final">
          <span>Total Paid</span>
          <span>${formatCurrency(order.total)}</span>
        </div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;">
        <p class="muted-text" style="font-size:0.82rem;margin:0;">
          Est. ${order.estimatedMinutes} mins &bull; Last checked ${syncedTime}
        </p>
        <button type="button" class="text-link-btn" id="trackerOpenKitchenBtn" style="font-size:0.84rem;">
          Open Kitchen Portal &rarr;
        </button>
      </div>
    `;

    document.getElementById('trackerOpenKitchenBtn')?.addEventListener('click', () => {
      closeModal('trackerModal');
      openKitchenPortal();
    });

    await renderTrackerQuickList();
    if (manual) {
      showToast(`Order ${order.id}: ${activeLabel}`);
    }
  } catch (err) {
    container.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
    if (manual) showToast(err.message);
  }
}

async function openKitchenPortal() {
  openModal('portalModal');
  await renderPortalTab();
}

async function refreshPortalBadge() {
  try {
    const { orders } = await api.getOrders();
    const activeCount = orders.filter((o) => o.status !== 'completed').length;
    document.getElementById('portalBadge').textContent = String(activeCount);
  } catch {
    // Non-fatal
  }
}

async function renderPortalTab() {
  const container = document.getElementById('portalContent');
  container.innerHTML = '<p class="muted-text">Loading...</p>';

  try {
    if (state.portalTab === 'orders') {
      const { orders } = await api.getOrders();
      await refreshPortalBadge();
      if (!orders.length) {
        container.innerHTML = '<div class="empty-state">No orders yet.</div>';
        return;
      }
      const nextStepMap = {
        received: { next: 'preparing', label: 'Start Prep' },
        preparing: { next: 'firing', label: 'Fire on Hearth' },
        firing: { next: 'ready', label: 'Mark Ready' },
        ready: { next: 'completed', label: 'Complete Order' }
      };

      container.innerHTML = `<div class="portal-list">${orders
        .map((order) => {
          const action = nextStepMap[order.status];
          return `
            <div class="portal-row">
              <div>
                <strong>${escapeHtml(order.id)}</strong> &bull; ${escapeHtml(order.customerName)}
                <span class="status-pill status-${escapeHtml(order.status)}" style="margin-left:0.5rem;">${escapeHtml(order.status)}</span>
                <div class="muted-text" style="font-size:0.85rem;margin-top:0.25rem;">
                  ${order.items.map((i) => `${i.quantity}x ${escapeHtml(i.name)}`).join(', ')} &bull; <strong>${formatCurrency(order.total)}</strong> (${escapeHtml(order.fulfillmentType)})
                </div>
              </div>
              <div style="display:flex;gap:0.5rem;align-items:center;">
                ${
                  action
                    ? `<button type="button" class="btn btn-primary btn-sm" data-advance-order="${escapeHtml(order.id)}" data-next-status="${action.next}">${action.label}</button>`
                    : '<span class="muted-text">Fulfilled</span>'
                }
              </div>
            </div>
          `;
        })
        .join('')}</div>`;

      container.querySelectorAll('[data-advance-order]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          await api.updateOrderStatus(btn.dataset.advanceOrder, btn.dataset.nextStatus);
          showToast(`Order ${btn.dataset.advanceOrder} moved to ${btn.dataset.nextStatus}`);
          renderPortalTab();
        });
      });
    } else if (state.portalTab === 'reservations') {
      const { reservations } = await api.getReservations();
      container.innerHTML = `<div class="portal-list">${reservations
        .map(
          (r) => `
          <div class="portal-row">
            <div>
              <strong>${escapeHtml(r.code)}</strong> &bull; ${escapeHtml(r.guestName)} (${r.guests} guests)
              <span class="status-pill status-${escapeHtml(r.status)}" style="margin-left:0.5rem;">${escapeHtml(r.status)}</span>
              <div class="muted-text" style="font-size:0.85rem;margin-top:0.25rem;">
                ${escapeHtml(r.date)} at ${formatTime12h(r.time)} &bull; ${escapeHtml(r.zoneName)}
              </div>
            </div>
            <div style="display:flex;gap:0.45rem;">
              ${r.status === 'confirmed' ? `<button type="button" class="btn btn-outline btn-sm" data-res-status="${escapeHtml(r.code)}" data-next="seated">Seat Guest</button>` : ''}
              ${r.status !== 'cancelled' ? `<button type="button" class="btn btn-danger-outline btn-sm" data-res-status="${escapeHtml(r.code)}" data-next="cancelled">Cancel</button>` : ''}
            </div>
          </div>
        `
        )
        .join('')}</div>`;

      container.querySelectorAll('[data-res-status]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          await api.updateReservationStatus(btn.dataset.resStatus, btn.dataset.next);
          showToast(`Reservation ${btn.dataset.resStatus} marked ${btn.dataset.next}`);
          await loadAvailability();
          renderPortalTab();
        });
      });
    } else {
      const { items } = await api.getMenu({});
      container.innerHTML = `<div class="portal-list">${items
        .map(
          (item) => `
          <div class="portal-row">
            <div>
              <strong>${escapeHtml(item.name)}</strong>
              <div class="muted-text" style="font-size:0.84rem;">${escapeHtml(item.category)} &bull; ${formatCurrency(item.price)}</div>
            </div>
            <button type="button" class="btn btn-sm ${item.inStock ? 'btn-danger-outline' : 'btn-primary'}" data-toggle-stock="${escapeHtml(item.id)}" data-next-stock="${!item.inStock}">
              ${item.inStock ? 'Mark Sold Out (86)' : 'Restore In Stock'}
            </button>
          </div>
        `
        )
        .join('')}</div>`;

      container.querySelectorAll('[data-toggle-stock]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const next = btn.dataset.nextStock === 'true';
          await api.toggleDishStock(btn.dataset.toggleStock, next);
          showToast(next ? 'Dish restored to menu' : 'Dish marked Sold Out');
          await loadMenu();
          renderPortalTab();
        });
      });
    }
  } catch (err) {
    container.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
  }
}

document.addEventListener('DOMContentLoaded', init);
