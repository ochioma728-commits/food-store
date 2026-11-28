import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../server.js';

function startTestServer() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'saffron-hearth-test-'));
  const dataFilePath = path.join(tempDir, 'restaurant-data.json');
  const { server } = createAppServer({ dataFilePath });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise((done) => {
            server.close(() => {
              fs.rmSync(tempDir, { recursive: true, force: true });
              done();
            });
          })
      });
    });
  });
}

test('GET /api/menu filters by category, dietary tag, and search', async () => {
  const ctx = await startTestServer();
  try {
    const allRes = await fetch(`${ctx.baseUrl}/api/menu`);
    assert.equal(allRes.status, 200);
    const allData = await allRes.json();
    assert.ok(allData.items.length >= 12);

    const gfRes = await fetch(`${ctx.baseUrl}/api/menu?dietary=GF`);
    const gfData = await gfRes.json();
    assert.ok(gfData.items.length > 0);
    assert.ok(gfData.items.every((item) => item.dietary.includes('GF')));

    const searchRes = await fetch(`${ctx.baseUrl}/api/menu?search=lamb`);
    const searchData = await searchRes.json();
    assert.equal(searchData.items.length, 1);
    assert.equal(searchData.items[0].id, 'hearth-lamb');
  } finally {
    await ctx.close();
  }
});

test('POST /api/orders requires payment first, calculates totals server-side, applies promo, and updates status', async () => {
  const ctx = await startTestServer();
  try {
    const basePayload = {
      customerName: 'Samira Patel',
      customerEmail: 'samira@example.com',
      customerPhone: '555-390-1122',
      fulfillmentType: 'delivery',
      deliveryAddress: '742 Evergreen Terrace, Apt 4B',
      promoCode: 'HEARTH10',
      tipPercent: 15,
      items: [
        {
          menuId: 'hearth-lamb',
          quantity: 1,
          addonIds: ['extra-jus'],
          notes: 'No garlic on carrots'
        }
      ]
    };

    // Unpaid order must be rejected
    const unpaidRes = await fetch(`${ctx.baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(basePayload)
    });
    assert.equal(unpaidRes.status, 400);

    // Authorize payment for expected total: 39 - 3.90 = 35.10; tax 2.98; delivery 4.99; tip 5.27 => 48.34
    const payRes = await fetch(`${ctx.baseUrl}/api/payments/authorize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        method: 'wallet',
        walletType: 'Apple Pay',
        amount: 48.34
      })
    });
    assert.equal(payRes.status, 200);
    const { payment } = await payRes.json();
    assert.ok(payment.paymentToken);

    const orderRes = await fetch(`${ctx.baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...basePayload, paymentToken: payment.paymentToken })
    });

    assert.equal(orderRes.status, 201);
    const { order } = await orderRes.json();
    assert.match(order.id, /^SH-\d+$/);
    assert.equal(order.subtotal, 39.0);
    assert.equal(order.discount, 3.9);
    assert.equal(order.deliveryFee, 4.99);
    assert.equal(order.payment.status, 'paid');
    assert.equal(order.status, 'received');

    // Numeric shorthand lookup works
    const numericId = order.id.replace('SH-', '');
    const lookupRes = await fetch(`${ctx.baseUrl}/api/orders/${numericId}`);
    assert.equal(lookupRes.status, 200);

    const patchRes = await fetch(`${ctx.baseUrl}/api/orders/${order.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'firing' })
    });
    assert.equal(patchRes.status, 200);
    const patched = await patchRes.json();
    assert.equal(patched.order.status, 'firing');
  } finally {
    await ctx.close();
  }
});

test('Reservations check availability, book a table, and free capacity on cancel', async () => {
  const ctx = await startTestServer();
  try {
    const date = '2026-12-15';
    const availBefore = await fetch(`${ctx.baseUrl}/api/reservations/availability?date=${date}&guests=6`).then((r) =>
      r.json()
    );
    const counterBefore = availBefore.zones.find((z) => z.id === 'counter').slots.find((s) => s.time === '19:00');
    assert.equal(counterBefore.remainingSeats, 8);
    assert.equal(counterBefore.available, true);

    const bookRes = await fetch(`${ctx.baseUrl}/api/reservations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        guestName: 'Devon Brooks',
        guestEmail: 'devon@example.com',
        guestPhone: '555-777-1234',
        date,
        time: '19:00',
        guests: 6,
        zoneId: 'counter',
        occasion: 'Birthday'
      })
    });
    assert.equal(bookRes.status, 201);
    const { reservation } = await bookRes.json();
    assert.match(reservation.code, /^RES-\d+$/);

    const availDuring = await fetch(`${ctx.baseUrl}/api/reservations/availability?date=${date}&guests=4`).then((r) =>
      r.json()
    );
    const counterDuring = availDuring.zones.find((z) => z.id === 'counter').slots.find((s) => s.time === '19:00');
    assert.equal(counterDuring.remainingSeats, 2);
    assert.equal(counterDuring.available, false);

    const cancelRes = await fetch(`${ctx.baseUrl}/api/reservations/${reservation.code}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'cancelled' })
    });
    assert.equal(cancelRes.status, 200);

    const availAfter = await fetch(`${ctx.baseUrl}/api/reservations/availability?date=${date}&guests=4`).then((r) =>
      r.json()
    );
    const counterAfter = availAfter.zones.find((z) => z.id === 'counter').slots.find((s) => s.time === '19:00');
    assert.equal(counterAfter.remainingSeats, 8);
    assert.equal(counterAfter.available, true);
  } finally {
    await ctx.close();
  }
});

test('Reviews and newsletter endpoints validate and persist entries', async () => {
  const ctx = await startTestServer();
  try {
    const revRes = await fetch(`${ctx.baseUrl}/api/reviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        author: 'Leo Chen',
        rating: 5,
        favoriteDish: 'Ember-Roasted Mediterranean Sea Bass',
        comment: 'Crispy skin, bright salsa verde, and attentive service all night.'
      })
    });
    assert.equal(revRes.status, 201);
    const revData = await revRes.json();
    assert.equal(revData.summary.count, 4);

    const newsRes = await fetch(`${ctx.baseUrl}/api/newsletter`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'chef.fan@example.com' })
    });
    assert.equal(newsRes.status, 200);
    const newsData = await newsRes.json();
    assert.equal(newsData.alreadySubscribed, false);
  } finally {
    await ctx.close();
  }
});
