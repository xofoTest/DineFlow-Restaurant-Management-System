import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { CATEGORIES, ORDER_STATUSES, validateMenuItem } from './validation.js';

const COOKIE = 'dineflow_session';
const cleanMenu = (row) => ({ id: row.id, name: row.name, description: row.description, category: row.category, price: Number(row.price), available: row.available, added: row.created_at });
const cleanOrder = (row) => ({ id: row.id, customer: row.customer_name, date: row.placed_at, time: row.placed_at, total: Number(row.total_amount), status: row.status, items: row.items || [] });

export function createApp({ pool, jwtSecret }) {
  if (!pool) throw new Error('A PostgreSQL pool is required');
  const app = express();
  const loginAttempts = new Map();
  const loginWindowMs = 15 * 60 * 1000;
  const maxLoginAttempts = 10;
  app.use(express.json({ limit: '32kb' }));
  const issueCookie = (res, admin) => {
    const token = jwt.sign({ sub: admin.id, email: admin.email, name: admin.name }, jwtSecret, { expiresIn: '8h' });
    res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', maxAge: 8 * 60 * 60 * 1000, path: '/' });
  };
  const authenticate = (req, res, next) => {
    try {
      const token = req.cookies?.[COOKIE] || req.headers.authorization?.replace(/^Bearer\s+/i, '');
      if (!token) return res.status(401).json({ error: 'Please sign in to continue.' });
      req.admin = jwt.verify(token, jwtSecret);
      next();
    } catch { return res.status(401).json({ error: 'Your session has expired. Please sign in again.' }); }
  };
  // Parse cookies without requiring a stateful session store.
  app.use((req, _res, next) => {
    const raw = req.headers.cookie || '';
    req.cookies = Object.fromEntries(raw.split(';').map((part) => part.trim().split('=').map(decodeURIComponent)).filter((part) => part.length === 2));
    next();
  });
  app.post('/api/auth/login', (req, res, next) => {
    const now = Date.now();
    const key = req.ip;
    let attempt = loginAttempts.get(key);
    if (attempt && attempt.resetAt <= now) { loginAttempts.delete(key); attempt = null; }
    if (attempt?.count >= maxLoginAttempts) {
      res.set('Retry-After', String(Math.ceil((attempt.resetAt - now) / 1000)));
      return res.status(429).json({ error: 'Too many sign-in attempts. Please wait before trying again.' });
    }
    loginAttempts.set(key, attempt ? { ...attempt, count: attempt.count + 1 } : { count: 1, resetAt: now + loginWindowMs });
    if (loginAttempts.size > 500) for (const [ip, entry] of loginAttempts) if (entry.resetAt <= now) loginAttempts.delete(ip);
    next();
  }, async (req, res, next) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');
      if (!email || !password) return res.status(400).json({ error: 'Enter your email address and password to continue.' });
      const { rows } = await pool.query('SELECT id, email, name, password_hash FROM admins WHERE email = $1', [email]);
      const admin = rows[0];
      if (!admin || !(await bcrypt.compare(password, admin.password_hash))) return res.status(401).json({ error: 'That email and password don’t match. Try again.' });
      loginAttempts.delete(req.ip);
      issueCookie(res, admin);
      return res.json({ admin: { email: admin.email, name: admin.name } });
    } catch (error) { next(error); }
  });
  app.post('/api/auth/logout', (_req, res) => res.clearCookie(COOKIE, { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/' }).json({ ok: true }));
  app.get('/api/auth/me', authenticate, (req, res) => res.json({ admin: { email: req.admin.email, name: req.admin.name } }));

  app.get('/api/dashboard', authenticate, async (_req, res, next) => {
    try {
      const [menu, orders] = await Promise.all([
        pool.query('SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE available)::int AS available, COUNT(*) FILTER (WHERE NOT available)::int AS unavailable FROM menu_items'),
        pool.query('SELECT COUNT(*)::int AS total FROM orders'),
      ]);
      const recent = await pool.query('SELECT id, customer_name, placed_at, total_amount, status FROM orders ORDER BY placed_at DESC LIMIT 5');
      res.json({ menu: menu.rows[0], totalOrders: orders.rows[0].total, recentOrders: recent.rows.map((row) => cleanOrder(row)) });
    } catch (error) { next(error); }
  });

  app.get('/api/menu', authenticate, async (req, res, next) => {
    try {
      const values = [];
      const where = [];
      if (req.query.search) { values.push(`%${String(req.query.search).trim()}%`); where.push(`name ILIKE $${values.length}`); }
      if (req.query.category && CATEGORIES.includes(req.query.category)) { values.push(req.query.category); where.push(`category = $${values.length}`); }
      if (req.query.available === 'true' || req.query.available === 'false') { values.push(req.query.available === 'true'); where.push(`available = $${values.length}`); }
      const result = await pool.query(`SELECT * FROM menu_items ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at DESC, id DESC`, values);
      res.json(result.rows.map(cleanMenu));
    } catch (error) { next(error); }
  });
  app.post('/api/menu', authenticate, async (req, res, next) => {
    try {
      const error = validateMenuItem(req.body || {});
      if (error) return res.status(400).json({ error });
      const { name, description, category, price } = req.body;
      const result = await pool.query('INSERT INTO menu_items (name, description, category, price) VALUES ($1, $2, $3, $4) RETURNING *', [name.trim(), description.trim(), category, Number(price)]);
      res.status(201).json(cleanMenu(result.rows[0]));
    } catch (error) { next(error); }
  });
  app.put('/api/menu/:id', authenticate, async (req, res, next) => {
    try {
      const error = validateMenuItem(req.body || {});
      if (error) return res.status(400).json({ error });
      const { name, description, category, price } = req.body;
      const result = await pool.query('UPDATE menu_items SET name=$1, description=$2, category=$3, price=$4, updated_at=NOW() WHERE id=$5 RETURNING *', [name.trim(), description.trim(), category, Number(price), req.params.id]);
      if (!result.rows[0]) return res.status(404).json({ error: 'Menu item not found.' });
      res.json(cleanMenu(result.rows[0]));
    } catch (error) { next(error); }
  });
  app.patch('/api/menu/:id/availability', authenticate, async (req, res, next) => {
    try {
      if (typeof req.body?.available !== 'boolean') return res.status(400).json({ error: 'Choose an availability status.' });
      const result = await pool.query('UPDATE menu_items SET available=$1, updated_at=NOW() WHERE id=$2 RETURNING *', [req.body.available, req.params.id]);
      if (!result.rows[0]) return res.status(404).json({ error: 'Menu item not found.' });
      res.json(cleanMenu(result.rows[0]));
    } catch (error) { next(error); }
  });
  app.delete('/api/menu/:id', authenticate, async (req, res, next) => {
    try {
      const result = await pool.query('DELETE FROM menu_items WHERE id=$1 RETURNING id', [req.params.id]);
      if (!result.rows[0]) return res.status(404).json({ error: 'Menu item not found.' });
      res.status(204).end();
    } catch (error) { next(error); }
  });

  app.get('/api/orders', authenticate, async (req, res, next) => {
    try {
      const values = [];
      const where = [];
      if (req.query.search) { values.push(`%${String(req.query.search).trim()}%`); where.push(`(o.id ILIKE $${values.length} OR o.customer_name ILIKE $${values.length})`); }
      if (req.query.status && ORDER_STATUSES.includes(req.query.status)) { values.push(req.query.status); where.push(`o.status = $${values.length}`); }
      const result = await pool.query(`SELECT o.*, COALESCE(json_agg(json_build_object('name', oi.item_name, 'qty', oi.quantity, 'price', oi.unit_price)) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items FROM orders o LEFT JOIN order_items oi ON oi.order_id=o.id ${where.length ? `WHERE ${where.join(' AND ')}` : ''} GROUP BY o.id ORDER BY o.placed_at DESC`, values);
      res.json(result.rows.map(cleanOrder));
    } catch (error) { next(error); }
  });
  app.get('/api/orders/:id', authenticate, async (req, res, next) => {
    try {
      const result = await pool.query('SELECT o.*, COALESCE(json_agg(json_build_object(\'name\', oi.item_name, \'qty\', oi.quantity, \'price\', oi.unit_price)) FILTER (WHERE oi.id IS NOT NULL), \'[]\') AS items FROM orders o LEFT JOIN order_items oi ON oi.order_id=o.id WHERE o.id=$1 GROUP BY o.id', [req.params.id]);
      if (!result.rows[0]) return res.status(404).json({ error: 'Order not found.' });
      res.json(cleanOrder(result.rows[0]));
    } catch (error) { next(error); }
  });
  app.patch('/api/orders/:id/status', authenticate, async (req, res, next) => {
    try {
      if (!ORDER_STATUSES.includes(req.body?.status)) return res.status(400).json({ error: 'Choose a valid order status.' });
      const result = await pool.query('UPDATE orders SET status=$1, updated_at=NOW() WHERE id=$2 RETURNING *', [req.body.status, req.params.id]);
      if (!result.rows[0]) return res.status(404).json({ error: 'Order not found.' });
      res.json(cleanOrder(result.rows[0]));
    } catch (error) { next(error); }
  });
  app.use((error, _req, res, _next) => {
    console.error(error);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  });
  return app;
}
