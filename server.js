import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RestaurantStore, ValidationError } from './src/store.js';
import { SEATING_ZONES, TIME_SLOTS } from './src/seed.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

export function createAppServer({
  dataFilePath = path.join(__dirname, 'data', 'restaurant-data.json'),
  publicDir = path.join(__dirname, 'public')
} = {}) {
  const store = new RestaurantStore(dataFilePath);

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      const pathname = decodeURIComponent(url.pathname);

      if (pathname.startsWith('/api/')) {
        await handleApiRequest(req, res, url, pathname, store);
        return;
      }

      serveStaticFile(pathname, publicDir, res);
    } catch (err) {
      if (err instanceof ValidationError) {
        sendJson(res, err.statusCode, { error: err.message });
        return;
      }
      if (err && err.message === 'INVALID_JSON') {
        sendJson(res, 400, { error: 'Invalid JSON request body.' });
        return;
      }
      console.error('Server error:', err);
      sendJson(res, 500, { error: 'Internal server error.' });
    }
  });

  return { server, store };
}

async function handleApiRequest(req, res, url, pathname, store) {
  const method = req.method.toUpperCase();

  if (method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, service: 'Saffron & Hearth API' });
  }

  if (method === 'GET' && pathname === '/api/meta') {
    return sendJson(res, 200, {
      seatingZones: SEATING_ZONES,
      timeSlots: TIME_SLOTS
    });
  }

  if (method === 'GET' && pathname === '/api/menu') {
    const items = store.getMenu({
      category: url.searchParams.get('category'),
      dietary: url.searchParams.get('dietary'),
      search: url.searchParams.get('search'),
      sort: url.searchParams.get('sort')
    });
    return sendJson(res, 200, { items });
  }

  const stockMatch = pathname.match(/^\/api\/menu\/([^/]+)\/stock$/);
  if (method === 'PATCH' && stockMatch) {
    const body = await readJsonBody(req);
    const updated = store.toggleDishStock(stockMatch[1], body.inStock);
    if (!updated) return sendJson(res, 404, { error: 'Dish not found.' });
    return sendJson(res, 200, { item: updated });
  }

  if (method === 'POST' && pathname === '/api/promo/validate') {
    const body = await readJsonBody(req);
    const result = store.validatePromo(body.code, Number(body.subtotal) || 0);
    return sendJson(res, result.valid ? 200 : 400, result);
  }

  if (method === 'POST' && pathname === '/api/payments/authorize') {
    const body = await readJsonBody(req);
    const payment = store.authorizePayment(body);
    return sendJson(res, 200, { payment });
  }

  if (method === 'GET' && pathname === '/api/orders') {
    return sendJson(res, 200, { orders: store.getOrders() });
  }

  if (method === 'POST' && pathname === '/api/orders') {
    const body = await readJsonBody(req);
    const order = store.createOrder(body);
    return sendJson(res, 201, { order });
  }

  const orderStatusMatch = pathname.match(/^\/api\/orders\/([^/]+)\/status$/);
  if (method === 'PATCH' && orderStatusMatch) {
    const body = await readJsonBody(req);
    const order = store.updateOrderStatus(orderStatusMatch[1], body.status);
    if (!order) return sendJson(res, 404, { error: 'Order not found.' });
    return sendJson(res, 200, { order });
  }

  const orderMatch = pathname.match(/^\/api\/orders\/([^/]+)$/);
  if (method === 'GET' && orderMatch) {
    const order = store.getOrderById(orderMatch[1]);
    if (!order) return sendJson(res, 404, { error: 'Order not found.' });
    return sendJson(res, 200, { order });
  }

  if (method === 'GET' && pathname === '/api/reservations/availability') {
    const date = url.searchParams.get('date');
    const guests = url.searchParams.get('guests') || '2';
    const availability = store.getAvailability(date, guests);
    return sendJson(res, 200, availability);
  }

  if (method === 'GET' && pathname === '/api/reservations') {
    const date = url.searchParams.get('date');
    return sendJson(res, 200, { reservations: store.getReservations(date) });
  }

  if (method === 'POST' && pathname === '/api/reservations') {
    const body = await readJsonBody(req);
    const reservation = store.createReservation(body);
    return sendJson(res, 201, { reservation });
  }

  const resStatusMatch = pathname.match(/^\/api\/reservations\/([^/]+)\/status$/);
  if (method === 'PATCH' && resStatusMatch) {
    const body = await readJsonBody(req);
    const reservation = store.updateReservationStatus(resStatusMatch[1], body.status);
    if (!reservation) return sendJson(res, 404, { error: 'Reservation not found.' });
    return sendJson(res, 200, { reservation });
  }

  const resCodeMatch = pathname.match(/^\/api\/reservations\/([^/]+)$/);
  if (method === 'GET' && resCodeMatch) {
    const reservation = store.getReservationByCode(resCodeMatch[1]);
    if (!reservation) return sendJson(res, 404, { error: 'Reservation not found.' });
    return sendJson(res, 200, { reservation });
  }

  if (method === 'GET' && pathname === '/api/reviews') {
    return sendJson(res, 200, store.getReviews());
  }

  if (method === 'POST' && pathname === '/api/reviews') {
    const body = await readJsonBody(req);
    const result = store.createReview(body);
    return sendJson(res, 201, result);
  }

  if (method === 'POST' && pathname === '/api/newsletter') {
    const body = await readJsonBody(req);
    const result = store.subscribeNewsletter(body.email);
    return sendJson(res, 200, result);
  }

  return sendJson(res, 404, { error: 'API endpoint not found.' });
}

function serveStaticFile(pathname, publicDir, res) {
  const safePath = pathname === '/' ? '/index.html' : pathname;
  const resolved = path.resolve(publicDir, '.' + safePath);
  const rootResolved = path.resolve(publicDir);

  if (!resolved.startsWith(rootResolved)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  let filePath = resolved;
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(rootResolved, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': contentType });
  fs.createReadStream(filePath).pipe(res);
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 1024 * 1024) {
        reject(new ValidationError('Payload too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf-8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const port = Number(process.env.PORT) || 3000;
  const { server } = createAppServer();
  server.listen(port, () => {
    console.log(`Saffron & Hearth server running at http://localhost:${port}`);
  });
}
