import { createServer as createHttpServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
]);

const seedOrders = [
  { id: 'OD-1001', product: 'Canvas tote', city: 'Dhaka', total: 650, status: 'pending' },
  { id: 'OD-1002', product: 'Desk lamp', city: 'Chattogram', total: 1850, status: 'packed' },
  { id: 'OD-1003', product: 'Ceramic mug set', city: 'Sylhet', total: 980, status: 'shipped' },
  { id: 'OD-1004', product: 'Notebook bundle', city: 'Khulna', total: 720, status: 'delivered' },
  { id: 'OD-1005', product: 'Bamboo wall clock', city: 'Rajshahi', total: 1450, status: 'pending' },
  { id: 'OD-1006', product: 'Cotton table runner', city: 'Barishal', total: 890, status: 'packed' },
];

const nextStatus = new Map([
  ['pending', 'packed'],
  ['packed', 'shipped'],
  ['shipped', 'delivered'],
]);

const statuses = new Set(['pending', 'packed', 'shipped', 'delivered']);
const maxBodyBytes = 2048;

function reply(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(payload));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let length = 0;
    const chunks = [];
    req.on('data', chunk => {
      length += chunk.length;
      if (length > maxBodyBytes) {
        reject(Object.assign(new Error('Request body is too large.'), { status: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (length > maxBodyBytes) return;
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('Request body must be valid JSON.'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function badMethod(res, allowed) {
  res.setHeader('Allow', allowed);
  reply(res, 405, { error: `Method not allowed. Use ${allowed}.` });
}

export function createServer() {
  const orders = new Map(seedOrders.map(order => [order.id, { ...order }]));

  return createHttpServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');

    try {
      const { pathname } = new URL(req.url, 'http://localhost');
      const method = req.method;

      if (pathname === '/api/orders') {
        if (method !== 'GET') return badMethod(res, 'GET');
        return reply(res, 200, { orders: [...orders.values()] });
      }

      const match = /^\/api\/orders\/([^/]+)$/.exec(pathname);
      if (match) {
        if (method !== 'PATCH') return badMethod(res, 'PATCH');
        if (req.headers['content-type']?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
          return reply(res, 415, { error: 'Use the application/json content type.' });
        }
        const order = orders.get(match[1]);
        if (!order) return reply(res, 404, { error: 'Order not found.' });
        const payload = await readJson(req);
        if (!payload || typeof payload !== 'object' || Array.isArray(payload) || !statuses.has(payload.status)) {
          return reply(res, 400, { error: 'Provide a valid order status.' });
        }
        if (nextStatus.get(order.status) !== payload.status) {
          return reply(res, 409, { error: 'Orders can only move to the next fulfillment step.' });
        }
        order.status = payload.status;
        return reply(res, 200, { order });
      }

      const asset = assets.get(pathname);
      if (!asset) return reply(res, 404, { error: 'Page not found.' });
      if (method !== 'GET' && method !== 'HEAD') return badMethod(res, 'GET, HEAD');
      const [file, type] = asset;
      const body = await readFile(new URL(file, import.meta.url));
      res.writeHead(200, {
        'Content-Type': type,
        'Content-Length': body.length,
        'Cache-Control': 'no-cache',
        'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      });
      res.end(method === 'HEAD' ? undefined : body);
    } catch (error) {
      if (!res.headersSent) {
        if (error.status) return reply(res, error.status, { error: error.message });
        return reply(res, 500, { error: 'The demo could not complete this request.' });
      }
      res.end();
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be an integer from 1 to 65535.');
  createServer().listen(port, '127.0.0.1', () => {
    console.log(`OrderDesk BD is listening at http://127.0.0.1:${port}`);
  });
}
