import bcrypt from 'bcryptjs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const menu = [
  ['Burrata & heirloom tomato', 'Creamy burrata, late-summer tomatoes, basil oil', 'Starters', 14, true],
  ['Crispy calamari', 'Lemon, parsley, and a bright saffron aioli', 'Starters', 16, true],
  ['Wild mushroom risotto', 'Arborio rice, forest mushrooms, aged parmesan', 'Main Course', 27, true],
  ['Herb-roasted chicken', 'Free-range chicken, crisp potatoes, pan jus', 'Main Course', 29, false],
  ['Ricotta gnocchi', 'Pillowy gnocchi, brown butter, garden sage', 'Main Course', 25, true],
  ['Olive oil cake', 'Citrus cream, berries, a little sea salt', 'Desserts', 12, true],
  ['Dark chocolate tart', '70% chocolate, hazelnut praline, crème fraîche', 'Desserts', 13, true],
  ['Blood orange spritz', 'Blood orange, sparkling wine, rosemary', 'Beverages', 11, false],
];
const orders = [
  ['DF-2084','Amelia Brooks','2024-06-18T12:42:00Z',68,'Preparing',[['Wild mushroom risotto',1,27],['Crispy calamari',1,16],['Olive oil cake',1,12],['Blood orange spritz',1,13]]],
  ['DF-2083','Noah Bennett','2024-06-18T12:31:00Z',54,'Ready',[['Herb-roasted chicken',1,29],['Burrata & heirloom tomato',1,14],['Olive oil cake',1,11]]],
  ['DF-2082','Sofia Martinez','2024-06-18T12:18:00Z',79,'Confirmed',[['Ricotta gnocchi',2,25],['Crispy calamari',1,16],['Blood orange spritz',1,13]]],
  ['DF-2081','Ethan Chen','2024-06-18T11:56:00Z',42,'Pending',[['Burrata & heirloom tomato',1,14],['Wild mushroom risotto',1,28]]],
  ['DF-2080','Olivia James','2024-06-18T11:39:00Z',66,'Delivered',[['Herb-roasted chicken',1,29],['Ricotta gnocchi',1,25],['Blood orange spritz',1,12]]],
  ['DF-2079','Lucas Rivera','2024-06-18T11:12:00Z',39,'Preparing',[['Crispy calamari',1,16],['Ricotta gnocchi',1,23]]],
  ['DF-2078','Grace Wilson','2024-06-18T10:54:00Z',51,'Cancelled',[['Burrata & heirloom tomato',1,14],['Herb-roasted chicken',1,27],['Olive oil cake',1,10]]],
  ['DF-2077','Mason Patel','2024-06-18T10:27:00Z',34,'Delivered',[['Wild mushroom risotto',1,23],['Blood orange spritz',1,11]]],
];

export async function seed(clientPool, { email, password, name = 'Jordan Miller' }) {
  const normalizedEmail = email?.trim().toLowerCase();
  if (!normalizedEmail || !password || password.length < 12) throw new Error('Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters before seeding.');
  const client = await clientPool.connect();
  let transactionStarted = false;
  try {
    await client.query('BEGIN');
    transactionStarted = true;
    const passwordHash = await bcrypt.hash(password, 12);
    await client.query('INSERT INTO admins(email, name, password_hash) VALUES ($1,$2,$3) ON CONFLICT(email) DO UPDATE SET name=EXCLUDED.name, password_hash=EXCLUDED.password_hash', [normalizedEmail, name, passwordHash]);
    for (const [itemName, description, category, price, available] of menu) {
      await client.query('INSERT INTO menu_items(name,description,category,price,available) SELECT $1,$2,$3,$4,$5 WHERE NOT EXISTS (SELECT 1 FROM menu_items WHERE name=$1)', [itemName,description,category,price,available]);
    }
    for (const [id, customer, date, total, status, lines] of orders) {
      await client.query('INSERT INTO orders(id,customer_name,placed_at,total_amount,status) VALUES($1,$2,$3,$4,$5) ON CONFLICT(id) DO NOTHING', [id,customer,date,total,status]);
      const present = await client.query('SELECT 1 FROM order_items WHERE order_id=$1 LIMIT 1', [id]);
      if (!present.rowCount) for (const [itemName, quantity, unitPrice] of lines) await client.query('INSERT INTO order_items(order_id,item_name,quantity,unit_price) VALUES($1,$2,$3,$4)', [id,itemName,quantity,unitPrice]);
    }
    await client.query('COMMIT');
    transactionStarted = false;
  } catch (error) {
    if (transactionStarted) await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { explainConnectionError, pool } = await import('./db.js');
  try {
    await seed(pool, { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD, name: process.env.ADMIN_NAME || 'Jordan Miller' });
    console.log('Admin account and sample restaurant records are ready.');
  } catch (error) {
    console.error(explainConnectionError(error));
    process.exitCode = 1;
  } finally { await pool.end(); }
}
