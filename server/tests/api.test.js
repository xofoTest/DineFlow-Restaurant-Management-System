import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';

let app;
let pool;
let generatedPassword;

beforeAll(async () => {
  generatedPassword = randomBytes(32).toString('hex');
  const passwordHash = await bcrypt.hash(generatedPassword, 4);
  pool = { query: vi.fn(async (sql, values = []) => {
    if (sql.includes('FROM admins')) return { rows: values[0] === 'admin@example.test' ? [{ id: 1, email: 'admin@example.test', name: 'Test Admin', password_hash: passwordHash }] : [] };
    if (sql.includes('COUNT(*) FILTER')) return { rows: [{ total: 8, available: 6, unavailable: 2 }] };
    if (sql.includes('COUNT(*)::int AS total FROM orders')) return { rows: [{ total: 8 }] };
    if (sql.includes('FROM orders o LEFT JOIN order_items')) return { rows: [{ id: 'DF-0001', customer_name: 'Guest', placed_at: '2024-06-18T12:00:00Z', total_amount: '19.50', status: 'Preparing', items: [{ name: 'Soup', qty: 1, price: '19.50' }] }] };
    if (sql.includes('FROM orders ORDER BY')) return { rows: [] };
    if (sql.startsWith('INSERT INTO menu_items')) return { rows: [{ id: 21, name: 'Seasonal soup', description: 'Today’s garden vegetables', category: 'Starters', price: '9.50', available: true, created_at: '2024-06-18T12:00:00Z' }], rowCount: 1 };
    if (sql.startsWith('UPDATE menu_items SET available')) return { rows: [{ id: values[1], name: 'Seasonal soup', description: 'Today’s garden vegetables', category: 'Starters', price: '9.50', available: values[0], created_at: '2024-06-18T12:00:00Z' }], rowCount: 1 };
    if (sql.startsWith('UPDATE orders SET status')) return { rows: [{ id: 'DF-0001', customer_name: 'Guest', placed_at: '2024-06-18T12:00:00Z', total_amount: '19.50', status: values[0] }], rowCount: 1 };
    return { rows: [], rowCount: 0 };
  }) };
  app = createApp({ pool, jwtSecret: randomBytes(48).toString('hex') });
});

describe('admin API', () => {
  it('rejects unauthenticated access to management endpoints', async () => {
    const response = await request(app).get('/api/menu');
    expect(response.status).toBe(401);
    expect(response.body.error).toMatch(/sign in/i);
  });

  it('validates missing credentials and rejects an unknown account', async () => {
    const missing = await request(app).post('/api/auth/login').send({ email: '', password: '' });
    expect(missing.status).toBe(400);
    const invalid = await request(app).post('/api/auth/login').send({ email: 'no-account@example.test', password: generatedPassword });
    expect(invalid.status).toBe(401);
  });

  it('issues an HTTP-only session after valid credentials and protects data with it', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: 'ADMIN@example.test', password: generatedPassword });
    expect(login.status).toBe(200);
    expect(login.headers['set-cookie'][0]).toContain('HttpOnly');
    const dashboard = await request(app).get('/api/dashboard').set('Cookie', login.headers['set-cookie']);
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.menu).toEqual({ total: 8, available: 6, unavailable: 2 });
    expect(dashboard.body.totalOrders).toBe(8);
  });

  it('persists valid menu items and applies menu search/filter parameters', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: 'admin@example.test', password: generatedPassword });
    const cookie = login.headers['set-cookie'];
    const created = await request(app).post('/api/menu').set('Cookie', cookie).send({ name: 'Seasonal soup', description: 'Today’s garden vegetables', category: 'Starters', price: 9.5 });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ name: 'Seasonal soup', price: 9.5, available: true });
    const list = await request(app).get('/api/menu?search=Risotto&category=Main%20Course&available=false').set('Cookie', cookie);
    expect(list.status).toBe(200);
    const query = pool.query.mock.calls.at(-1);
    expect(query[0]).toContain('name ILIKE $1');
    expect(query[1]).toEqual(['%Risotto%', 'Main Course', false]);
  });

  it('persists valid order status changes', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: 'admin@example.test', password: generatedPassword });
    const response = await request(app).patch('/api/orders/DF-0001/status').set('Cookie', login.headers['set-cookie']).send({ status: 'Ready' });
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('Ready');
    expect(pool.query.mock.calls.at(-1)[1]).toEqual(['Ready', 'DF-0001']);
  });

  it('returns searchable order results and individual order details', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: 'admin@example.test', password: generatedPassword });
    const cookie = login.headers['set-cookie'];
    const list = await request(app).get('/api/orders?search=DF-0001&status=Preparing').set('Cookie', cookie);
    expect(list.status).toBe(200);
    expect(list.body[0]).toMatchObject({ id: 'DF-0001', status: 'Preparing', items: [{ name: 'Soup', qty: 1 }] });
    expect(pool.query.mock.calls.at(-1)[1]).toEqual(['%DF-0001%', 'Preparing']);
    const detail = await request(app).get('/api/orders/DF-0001').set('Cookie', cookie);
    expect(detail.status).toBe(200);
    expect(detail.body.total).toBe(19.5);
  });

  it('validates menu payloads and order status before database writes', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: 'admin@example.test', password: generatedPassword });
    const cookie = login.headers['set-cookie'];
    const before = pool.query.mock.calls.length;
    const menu = await request(app).post('/api/menu').set('Cookie', cookie).send({ name: ' ', description: '', category: 'Other', price: 0 });
    const order = await request(app).patch('/api/orders/DF-0001/status').set('Cookie', cookie).send({ status: 'Cooking' });
    expect(menu.status).toBe(400);
    expect(order.status).toBe(400);
    expect(pool.query.mock.calls.length).toBe(before);
  });
});
