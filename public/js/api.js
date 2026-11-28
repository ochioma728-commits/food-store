async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || data.message || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getMenu(params = {}) {
    const qs = new URLSearchParams();
    if (params.category && params.category !== 'All') qs.set('category', params.category);
    if (params.dietary && params.dietary !== 'All') qs.set('dietary', params.dietary);
    if (params.search) qs.set('search', params.search);
    if (params.sort) qs.set('sort', params.sort);
    const query = qs.toString();
    return request(`/api/menu${query ? `?${query}` : ''}`);
  },
  toggleDishStock(menuId, inStock) {
    return request(`/api/menu/${encodeURIComponent(menuId)}/stock`, {
      method: 'PATCH',
      body: JSON.stringify({ inStock })
    });
  },
  validatePromo(code, subtotal) {
    return request('/api/promo/validate', {
      method: 'POST',
      body: JSON.stringify({ code, subtotal })
    });
  },
  authorizePayment(payload) {
    return request('/api/payments/authorize', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },
  createOrder(payload) {
    return request('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },
  getOrders() {
    return request('/api/orders');
  },
  getOrder(orderId) {
    return request(`/api/orders/${encodeURIComponent(orderId)}`);
  },
  updateOrderStatus(orderId, status) {
    return request(`/api/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
  },
  getAvailability(date, guests) {
    return request(`/api/reservations/availability?date=${encodeURIComponent(date)}&guests=${encodeURIComponent(guests)}`);
  },
  createReservation(payload) {
    return request('/api/reservations', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },
  getReservations(date = '') {
    const q = date ? `?date=${encodeURIComponent(date)}` : '';
    return request(`/api/reservations${q}`);
  },
  getReservation(code) {
    return request(`/api/reservations/${encodeURIComponent(code)}`);
  },
  updateReservationStatus(code, status) {
    return request(`/api/reservations/${encodeURIComponent(code)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
  },
  getReviews() {
    return request('/api/reviews');
  },
  createReview(payload) {
    return request('/api/reviews', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },
  subscribeNewsletter(email) {
    return request('/api/newsletter', {
      method: 'POST',
      body: JSON.stringify({ email })
    });
  }
};
