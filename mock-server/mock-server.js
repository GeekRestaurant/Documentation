'use strict';

// Mock of the Grazia restaurant API for working at home.
// In memory, no dependencies, same endpoints and error codes as the real system.
// The staff keys below are fake and only work on this mock.

const http = require('http');

const PORT = Number(process.env.PORT || 3001);
const CASHIER_KEY = process.env.CASHIER_KEY || 'cashier-test';
const KITCHEN_KEY = process.env.KITCHEN_KEY || 'kitchen-test';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
  'Access-Control-Allow-Headers': 'Accept, Content-Type, Authorization, X-Staff-Key, X-Staff-Name',
};

// Sample menu. Prices are sample values, not the real ERPNext prices.
const MENU = [
  { id: 'BBQ Chicken', name: 'BBQ Chicken', category: 'Pizzas', price: 200, image: null },
  { id: 'Cheese', name: 'Cheese', category: 'Pizzas', price: 150, image: null },
  { id: 'Hawaiian', name: 'Hawaiian', category: 'Pizzas', price: 175, image: null },
  { id: 'Margherita', name: 'Margherita', category: 'Pizzas', price: 170, image: null },
  { id: 'Pepperoni', name: 'Pepperoni', category: 'Pizzas', price: 190, image: null },
  { id: 'Cheesy Garlic Bread', name: 'Cheesy Garlic Bread', category: 'Sides', price: 70, image: null },
  { id: 'Cheesecake', name: 'Cheesecake', category: 'Desserts', price: 150, image: null },
  { id: 'Chocolate Chip Cookies', name: 'Chocolate Chip Cookies', category: 'Desserts', price: 50, image: null },
  { id: 'Churros', name: 'Churros', category: 'Desserts', price: 70, image: null },
  { id: 'Fudge Brownie', name: 'Fudge Brownie', category: 'Desserts', price: 50, image: null },
  { id: 'Coca-Cola', name: 'Coca-Cola', category: 'Drinks', price: 40, image: null },
  { id: 'Iced Tea', name: 'Iced Tea', category: 'Drinks', price: 40, image: null },
  { id: 'Sprite', name: 'Sprite', category: 'Drinks', price: 40, image: null },
];

let counter = 1000;
let orders = {};

function buildItems(lines) {
  return lines.map(l => {
    const m = MENU.find(x => x.id === l[0]);
    return { id: m.id, name: m.name, quantity: l[1], unit_price: m.price, line_total: m.price * l[1] };
  });
}

function addOrder(items, ps, fs, minutesAgo) {
  counter += 1;
  const at = new Date(Date.now() - (minutesAgo || 0) * 60000).toISOString();
  const total = items.reduce((s, i) => s + i.line_total, 0);
  const o = {
    order_no: 'A' + counter,
    source: 'kiosk',
    payment_status: ps,
    fulfillment_status: fs,
    items,
    total,
    payment: null,
    created_at: at,
    updated_at: at,
  };
  if (ps === 'PAID') {
    o.payment = { method: 'CASH', amount_due: total, amount_received: total, change: 0, paid_at: at, cashier: 'cashier:sample' };
  }
  orders[o.order_no] = o;
  return o;
}

function seed() {
  counter = 1000;
  orders = {};
  addOrder(buildItems([['Cheese', 1], ['Sprite', 2]]), 'PENDING', 'RECEIVED', 6);
  addOrder(buildItems([['Hawaiian', 1], ['Iced Tea', 1]]), 'PAID', 'RECEIVED', 5);
  addOrder(buildItems([['BBQ Chicken', 2]]), 'PAID', 'PREPARING', 4);
  addOrder(buildItems([['Churros', 1], ['Coca-Cola', 1]]), 'PAID', 'READY', 2);
}

seed();

function displayColumn(o) {
  if (o.fulfillment_status === 'COMPLETED' || o.fulfillment_status === 'CANCELLED') return null;
  if (o.payment_status === 'PENDING') return 'PAYMENT';
  if (o.payment_status === 'PAID' && o.fulfillment_status === 'READY') return 'READY';
  if (o.payment_status === 'PAID') return 'PREPARING';
  return null;
}

function publicView(o) {
  return {
    order_no: o.order_no,
    payment_status: o.payment_status,
    fulfillment_status: o.fulfillment_status,
    display_column: displayColumn(o),
    items: o.items,
    total: o.total,
    created_at: o.created_at,
  };
}

function kitchenView(o) {
  return {
    order_no: o.order_no,
    fulfillment_status: o.fulfillment_status,
    items: o.items.map(i => ({ name: i.name, quantity: i.quantity })),
    created_at: o.created_at,
  };
}

function send(res, status, body) {
  res.writeHead(status, Object.assign({ 'Content-Type': 'application/json' }, CORS));
  res.end(JSON.stringify(body));
}

function fail(res, status, code, message) {
  send(res, status, { error: { code, message } });
}

function readBody(req) {
  return new Promise(resolve => {
    let raw = '';
    req.on('data', c => {
      raw += c;
      if (raw.length > 100000) req.destroy();
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        resolve(null);
      }
    });
  });
}

function auth(req, res, roles) {
  const key = req.headers['x-staff-key'] || '';
  let role = null;
  if (key && key === CASHIER_KEY) role = 'cashier';
  else if (key && key === KITCHEN_KEY) role = 'kitchen';
  if (!role) {
    fail(res, 401, 'UNAUTHORIZED', 'A valid X-Staff-Key header is required.');
    return null;
  }
  if (!roles.includes(role)) {
    fail(res, 403, 'FORBIDDEN', 'This role cannot perform this action.');
    return null;
  }
  return role;
}

const STEPS = {
  preparing: ['RECEIVED', 'PREPARING'],
  ready: ['PREPARING', 'READY'],
  complete: ['READY', 'COMPLETED'],
};

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS);
    return res.end();
  }

  const url = new URL(req.url, 'http://localhost');
  const path = url.pathname.replace(/\/+$/, '');
  const m = req.method;

  if (m === 'GET' && (path === '/api/v1/health' || path === '/health')) {
    return send(res, 200, { status: 'ok' });
  }

  if (m === 'GET' && path === '/api/v1/menu') {
    return send(res, 200, { data: MENU });
  }

  if (m === 'POST' && path === '/api/v1/mock/reset') {
    seed();
    return send(res, 200, { data: { reset: true } });
  }

  if (m === 'POST' && path === '/api/v1/orders') {
    const body = await readBody(req);
    if (body === null) return fail(res, 400, 'BAD_JSON', 'The request body is not valid JSON.');
    if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 50) {
      return fail(res, 400, 'EMPTY_CART', 'Send between 1 and 50 items.');
    }
    const wanted = new Map();
    for (const line of body.items) {
      const id = line && typeof line.id === 'string' ? line.id : '';
      const q = line ? Number(line.quantity) : NaN;
      if (!id || !Number.isInteger(q) || q < 1 || q > 20) {
        return fail(res, 400, 'INVALID_ITEM', 'Each item needs an id and a whole quantity from 1 to 20.');
      }
      if (!MENU.find(x => x.id === id)) {
        return fail(res, 400, 'UNKNOWN_ITEM', '"' + id + '" is not on the menu.');
      }
      wanted.set(id, (wanted.get(id) || 0) + q);
    }
    const order = addOrder(buildItems(Array.from(wanted.entries())), 'PENDING', 'RECEIVED', 0);
    if (body.source === 'cashier') order.source = 'cashier';
    return send(res, 201, { data: publicView(order) });
  }

  if (m === 'GET' && path === '/api/v1/orders') {
    if (!auth(req, res, ['cashier'])) return;
    const ps = url.searchParams.get('payment_status');
    const fs = url.searchParams.get('fulfillment_status');
    const list = Object.values(orders)
      .filter(o => !ps || o.payment_status === ps.toUpperCase())
      .filter(o => !fs || o.fulfillment_status === fs.toUpperCase())
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    return send(res, 200, { data: list });
  }

  if (m === 'GET' && path === '/api/v1/kitchen/orders') {
    if (!auth(req, res, ['kitchen', 'cashier'])) return;
    const list = Object.values(orders)
      .filter(o => o.payment_status === 'PAID' && ['RECEIVED', 'PREPARING', 'READY'].includes(o.fulfillment_status))
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map(kitchenView);
    return send(res, 200, { data: list });
  }

  if (m === 'GET' && path === '/api/v1/display/orders') {
    const data = Object.values(orders)
      .map(o => ({ order_no: o.order_no, column: displayColumn(o), created_at: o.created_at }))
      .filter(o => o.column)
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map(o => ({ order_no: o.order_no, column: o.column }));
    return send(res, 200, { data, updated_at: new Date().toISOString() });
  }

  const one = path.match(/^\/api\/v1\/orders\/([^/]+)$/);
  if (m === 'GET' && one) {
    const order = orders[decodeURIComponent(one[1]).toUpperCase()];
    if (!order) return fail(res, 404, 'ORDER_NOT_FOUND', 'No order with that number.');
    return send(res, 200, { data: publicView(order) });
  }

  const act = path.match(/^\/api\/v1\/orders\/([^/]+)\/(payment|preparing|ready|complete|cancel)$/);
  if (act && (m === 'POST' || m === 'PATCH')) {
    const action = act[2];
    const roles = action === 'payment' || action === 'cancel' ? ['cashier'] : ['kitchen', 'cashier'];
    const role = auth(req, res, roles);
    if (!role) return;
    const actor = role + ':' + String(req.headers['x-staff-name'] || 'unknown').slice(0, 40);
    const order = orders[decodeURIComponent(act[1]).toUpperCase()];
    if (!order) return fail(res, 404, 'ORDER_NOT_FOUND', 'No order with that number.');

    if (action === 'payment') {
      if (order.payment_status === 'PAID') return fail(res, 409, 'ALREADY_PAID', 'This order is already paid.');
      if (order.payment_status !== 'PENDING') return fail(res, 409, 'NOT_PAYABLE', 'This order cannot be paid.');
      const body = (await readBody(req)) || {};
      const received = body.amount_received === undefined ? order.total : Number(body.amount_received);
      if (!Number.isFinite(received) || received < order.total) {
        return fail(res, 400, 'INSUFFICIENT_PAYMENT', 'Amount received must be at least ' + order.total + '.');
      }
      const at = new Date().toISOString();
      order.payment = {
        method: String(body.method || 'CASH').toUpperCase().slice(0, 20),
        amount_due: order.total,
        amount_received: received,
        change: Math.round((received - order.total) * 100) / 100,
        paid_at: at,
        cashier: actor,
      };
      order.payment_status = 'PAID';
      order.updated_at = at;
      return send(res, 200, { data: publicView(order) });
    }

    if (action === 'cancel') {
      if (order.fulfillment_status === 'COMPLETED' || order.fulfillment_status === 'CANCELLED') {
        return fail(res, 409, 'WRONG_STATE', 'Order is already ' + order.fulfillment_status + '.');
      }
      order.payment_status = 'CANCELLED';
      order.fulfillment_status = 'CANCELLED';
      order.updated_at = new Date().toISOString();
      return send(res, 200, { data: publicView(order) });
    }

    const step = STEPS[action];
    if (order.payment_status !== 'PAID') return fail(res, 409, 'NOT_PAID', 'Unpaid orders cannot enter the kitchen.');
    if (order.fulfillment_status !== step[0]) {
      return fail(res, 409, 'WRONG_STATE', 'Order is ' + order.fulfillment_status + '; expected ' + step[0] + '.');
    }
    order.fulfillment_status = step[1];
    order.updated_at = new Date().toISOString();
    return send(res, 200, { data: publicView(order) });
  }

  return fail(res, 404, 'NOT_FOUND', 'No such endpoint.');
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('Grazia MOCK API listening on port ' + PORT);
  console.log('Cashier key: ' + CASHIER_KEY + '   Kitchen key: ' + KITCHEN_KEY + '   (fake keys, mock only)');
});
