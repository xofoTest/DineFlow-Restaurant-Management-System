import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { seed } from '../seed.js';

const { Pool } = pg;
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const schema = `dineflow_test_${randomBytes(8).toString('hex')}`;
const adminEmail = `admin-${randomBytes(6).toString('hex')}@example.test`;
const adminPassword = randomBytes(32).toString('hex');
let adminPool;
let pool;
let app;

const integration = testDatabaseUrl ? describe : describe.skip;
integration('PostgreSQL-backed admin API', () => {
  beforeAll(async () => {
    adminPool = new Pool({ connectionString: testDatabaseUrl });
    await adminPool.query(`CREATE SCHEMA "${schema}"`);
    pool = new Pool({ connectionString: testDatabaseUrl, options: `-c search_path=${schema}` });
    const migration = await readFile(new URL('../migrations/001_initial.sql', import.meta.url), 'utf8');
    await pool.query(migration);
    await seed(pool, { email: adminEmail, password: adminPassword, name: 'Test Admin' });
    app = createApp({ pool, jwtSecret: randomBytes(48).toString('hex') });
  }, 30000);

  afterAll(async () => {
    await pool?.end();
    if (adminPool) {
      await adminPool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await adminPool.end();
    }
  });

  async function login() {
    const response = await request(app).post('/api/auth/login').send({ email: adminEmail, password: adminPassword });
    expect(response.status).toBe(200);
    return response.headers['set-cookie'];
  }

  it('applies migrations and seeds records idempotently in a transaction', async () => {
    await seed(pool, { email: adminEmail, password: adminPassword, name: 'Test Admin' });
    const counts = await pool.query(`SELECT
      (SELECT COUNT(*)::int FROM admins) AS admins,
      (SELECT COUNT(*)::int FROM menu_items) AS menu_items,
      (SELECT COUNT(*)::int FROM orders) AS orders,
      (SELECT COUNT(*)::int FROM order_items) AS order_items`);
    expect(counts.rows[0]).toMatchObject({ admins: 1, menu_items: 8, orders: 8, order_items: 22 });
  });

  it('requires authentication and accepts the seeded administrator', async () => {
    const unauthorized = await request(app).get('/api/menu');
    expect(unauthorized.status).toBe(401);
    const cookie = await login();
    expect(cookie[0]).toContain('HttpOnly');
    const dashboard = await request(app).get('/api/dashboard').set('Cookie', cookie);
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.menu).toEqual({ total: 8, available: 6, unavailable: 2 });
    expect(dashboard.body.totalOrders).toBe(8);
    expect(dashboard.body.recentOrders).toHaveLength(5);
  });

  it('creates, searches, updates, toggles, and deletes persisted menu items', async () => {
    const cookie = await login();
    const created = await request(app).post('/api/menu').set('Cookie', cookie).send({ name: 'Integration soup', description: 'Seasonal vegetables', category: 'Starters', price: 9.5 });
    expect(created.status).toBe(201);
    const id = created.body.id;
    const listed = await request(app).get('/api/menu?search=Integration&category=Starters&available=true').set('Cookie', cookie);
    expect(listed.body).toHaveLength(1);
    expect(listed.body[0]).toMatchObject({ id, name: 'Integration soup', available: true });

    const updated = await request(app).put(`/api/menu/${id}`).set('Cookie', cookie).send({ name: 'Updated soup', description: 'Fresh seasonal vegetables', category: 'Main Course', price: 12 });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({ name: 'Updated soup', category: 'Main Course', price: 12 });

    const unavailable = await request(app).patch(`/api/menu/${id}/availability`).set('Cookie', cookie).send({ available: false });
    expect(unavailable.status).toBe(200);
    expect(unavailable.body.available).toBe(false);
    const persisted = await pool.query('SELECT name, available FROM menu_items WHERE id=$1', [id]);
    expect(persisted.rows[0]).toEqual({ name: 'Updated soup', available: false });

    const removed = await request(app).delete(`/api/menu/${id}`).set('Cookie', cookie);
    expect(removed.status).toBe(204);
    expect((await request(app).delete(`/api/menu/${id}`).set('Cookie', cookie)).status).toBe(404);
  });

  it('validates writes and persists order status, search, and detail data', async () => {
    const cookie = await login();
    const invalidMenu = await request(app).post('/api/menu').set('Cookie', cookie).send({ name: '', description: '', category: 'Other', price: 0 });
    expect(invalidMenu.status).toBe(400);
    const updated = await request(app).patch('/api/orders/DF-2084/status').set('Cookie', cookie).send({ status: 'Ready' });
    expect(updated.status).toBe(200);
    expect(updated.body.status).toBe('Ready');
    const list = await request(app).get('/api/orders?search=Amelia&status=Ready').set('Cookie', cookie);
    expect(list.body).toHaveLength(1);
    expect(list.body[0].id).toBe('DF-2084');
    const detail = await request(app).get('/api/orders/DF-2084').set('Cookie', cookie);
    expect(detail.body).toMatchObject({ customer: 'Amelia Brooks', total: 68, status: 'Ready' });
    expect(detail.body.items).toHaveLength(4);
  });

  it('limits repeated failed login attempts and supplies a retry delay', async () => {
    let last;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      last = await request(app).post('/api/auth/login').send({ email: 'unknown@example.test', password: adminPassword });
      expect(last.status).toBe(401);
    }
    const blocked = await request(app).post('/api/auth/login').send({ email: 'unknown@example.test', password: adminPassword });
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
  });
});
