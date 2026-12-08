import { useCallback, useEffect, useState } from 'react';

const categories = ['Starters', 'Main Course', 'Desserts', 'Beverages'];
const statuses = ['Pending', 'Confirmed', 'Preparing', 'Ready', 'Delivered', 'Cancelled'];
const money = (value) => `$${Number(value).toFixed(2)}`;
const statusClass = (status) => String(status || '').toLowerCase().replaceAll(' ', '-');
const initials = (name = '') => name.split(' ').map((part) => part[0]).join('').slice(0, 2);
const dateText = (date) => new Date(date).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
const timeText = (date) => new Date(date).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

async function api(url, options = {}) {
  const response = await fetch(url, { credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...options.headers }, ...options });
  if (response.status === 204) return null;
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || 'Something went wrong. Please try again.');
  return body;
}

export default function App() {
  const [admin, setAdmin] = useState(null);
  const [checked, setChecked] = useState(false);
  const route = window.location.pathname;
  const [toast, setToast] = useState('');
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(false);
  const page = route.endsWith('menu') ? 'menu' : route.endsWith('orders') ? 'orders' : route.endsWith('order') ? 'detail' : 'dashboard';
  const orderId = new URLSearchParams(window.location.search).get('id') || 'DF-2084';
  const notify = useCallback((message) => { setToast(message); window.setTimeout(() => setToast(''), 2600); }, []);

  useEffect(() => {
    if (route === '/login') { setChecked(true); return; }
    let live = true;
    api('/api/auth/me', { signal: AbortSignal.timeout(8000) }).then((result) => { if (live) { setAdmin(result.admin); setChecked(true); } }).catch(() => { if (live) { setAdmin(null); setChecked(true); } });
    return () => { live = false; };
  }, [route]);

  if (route === '/login' || (checked && !admin)) return <Login onLogin={(value) => { setAdmin(value); window.location.assign('/'); }} />;
  if (!checked) return <main className="loading-screen" aria-live="polite">Checking your workspace…</main>;

  return <Shell page={page} admin={admin} onLogout={async () => { await api('/api/auth/logout', { method: 'POST' }).catch(() => {}); window.location.assign('/login'); }} toast={toast}>
    {loadError && <p className="form-error page-error" role="alert">{loadError}</p>}
    {page === 'dashboard' && <Dashboard admin={admin} setLoadError={setLoadError} />}
    {page === 'menu' && <Menu setLoading={setLoading} notify={notify} setLoadError={setLoadError} />}
    {page === 'orders' && <Orders setLoading={setLoading} notify={notify} setLoadError={setLoadError} />}
    {page === 'detail' && <OrderDetails id={orderId} setLoading={setLoading} notify={notify} setLoadError={setLoadError} />}
    {loading && <div className="loading-indicator fixed" role="status">Saving…</div>}
  </Shell>;
}

export function Login({ onLogin }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get('email') || '').trim();
    const password = String(data.get('password') || '');
    if (!email || !password) { setError('Enter your email address and password to continue.'); return; }
    setBusy(true); setError('');
    try { const result = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }); onLogin(result.admin); }
    catch (failure) { setError(failure.message); } finally { setBusy(false); }
  }
  return <main className="login-page min-h-screen"><div className="login-layout">
    <section className="login-story" aria-label="Dineflow introduction"><a className="brand brand-light" href="/login" aria-label="Dineflow home"><span className="brand-mark">d</span><span>Dineflow</span></a><div className="story-copy"><p className="eyebrow eyebrow-light">RESTAURANT OPERATIONS, IN RHYTHM</p><h1>Make every service<br/><em>flow beautifully.</em></h1><p className="story-subtitle">Your dining room, menu, and orders — all in one calm place.</p></div><div className="story-bottom"><span className="status-dot"/> Your kitchen is ready when you are <span className="story-divider">·</span> <span>EST. 2024</span></div><div className="story-art" aria-hidden="true"><div className="art-ring ring-one"/><div className="art-ring ring-two"/><div className="art-plate"><span/></div></div></section>
    <section className="login-panel"><div className="login-form-wrap"><p className="eyebrow">WELCOME BACK</p><h2>Sign in to your<br/>workspace</h2><p className="muted login-intro">A good service starts with a clear view.</p><form className="form-stack" onSubmit={submit} noValidate><label htmlFor="email">Email address</label><input id="email" name="email" type="email" autoComplete="username" placeholder="you@restaurant.com" required/><div className="label-row"><label htmlFor="password">Password</label></div><input id="password" name="password" type="password" autoComplete="current-password" placeholder="Enter your password" required/>{error && <p className="form-error" role="alert">{error}</p>}<button className="button button-primary button-wide" type="submit" disabled={busy}>{busy ? 'Signing in…' : <>Sign in <span aria-hidden="true">↗</span></>}</button></form><div className="demo-note"><span className="demo-icon">i</span><p><strong>Administrator access</strong><br/>Use the account configured for this installation.</p></div><p className="login-foot">Dineflow Admin <span>·</span> A little more in sync, every day.</p></div></section>
  </div></main>;
}

function Shell({ page, admin, onLogout, toast, children }) {
  const title = page === 'menu' ? 'Menu management' : page === 'orders' || page === 'detail' ? 'Orders' : 'Dashboard';
  const date = new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return <div className="app-page"><div className="app-shell"><aside className="sidebar"><a className="brand" href="/"><span className="brand-mark">d</span><span>Dineflow</span></a><p className="nav-caption">WORKSPACE</p><nav className="side-nav" aria-label="Main navigation"><a className={`nav-link ${page === 'dashboard' ? 'active' : ''}`} href="/"><span className="nav-icon">◫</span>Dashboard</a><a className={`nav-link ${page === 'menu' ? 'active' : ''}`} href="/menu"><span className="nav-icon">◉</span>Menu management</a><a className={`nav-link ${page === 'orders' || page === 'detail' ? 'active' : ''}`} href="/orders"><span className="nav-icon">▤</span>Orders</a></nav><div className="sidebar-bottom"><div className="sidebar-help"><span className="help-spark">✳</span><strong>Here to help</strong><span>Make today a little smoother.</span><a href="#help" onClick={(event) => event.preventDefault()}>Visit help center <span>↗</span></a></div><div className="sidebar-version">DINEFLOW ADMIN <span>·</span> V1.0</div></div></aside><div className="main-column"><header className="topbar"><div className="breadcrumb">Workspace <span>/</span> <strong>{title}</strong></div><div className="topbar-right"><span className="top-date">{date}</span><span className="top-divider"/><div className="profile"><span className="avatar">{initials(admin?.name)}</span><span className="profile-copy"><strong>{admin?.name}</strong><small>Administrator</small></span><span className="chevron">⌄</span></div><button className="logout-link" onClick={onLogout} aria-label="Log out" title="Log out">↗</button></div></header><main className="content">{children}</main></div></div><div className={`toast ${toast ? 'visible' : ''}`} role="status" aria-live="polite">{toast}</div></div>;
}

function Dashboard({ admin, setLoadError }) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setFailed(false);
    try { setData(await api('/api/dashboard')); setLoadError(''); }
    catch (error) { setFailed(true); setLoadError(error.message); }
  }, [setLoadError]);
  useEffect(() => { load(); }, [load]);
  return <><div className="welcome-row"><div><p className="eyebrow">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase()}</p><h1>Good morning, {admin?.name?.split(' ')[0] || 'there'} <span className="wave">✳</span></h1><p className="muted">Here’s the shape of your restaurant today.</p></div><a className="button button-primary" href="/menu">＋ <span>Add menu item</span></a></div>
    <section className="stats-grid" aria-label="Restaurant overview"><Stat label="Total menu items" value={data?.menu.total ?? '—'} icon="◉" tone="mint" foot="Your full restaurant menu"/><Stat label="Available today" value={data?.menu.available ?? '—'} icon="✓" tone="green" foot="Ready to order"/><Stat label="Unavailable" value={data?.menu.unavailable ?? '—'} icon="⊘" tone="sand" foot="Temporarily off the menu"/><Stat label="Total orders" value={data?.totalOrders ?? '—'} icon="▤" tone="lavender" foot="All recorded orders"/></section>
    <section className="panel recent-panel"><div className="panel-heading"><div><p className="eyebrow">SERVICE AT A GLANCE</p><h2>Recent orders</h2></div><a className="text-link" href="/orders">View all orders <span>→</span></a></div><div className="table-wrap"><table><thead><tr><th>ORDER</th><th>CUSTOMER</th><th>DATE</th><th>TOTAL</th><th>STATUS</th><th/></tr></thead><tbody>{failed ? <tr><td colSpan="6" className="table-empty">Unable to load recent orders. <button className="text-link" onClick={load}>Try again</button></td></tr> : !data ? <LoadingRow columns={6}/> : data.recentOrders.length ? data.recentOrders.map((order) => <tr key={order.id}><td><a className="table-id" href={`/order?id=${encodeURIComponent(order.id)}`}>{order.id}</a></td><td><Customer name={order.customer}/></td><td>{dateText(order.date)}</td><td className="money-cell">{money(order.total)}</td><td><Badge status={order.status}/></td><td><a className="row-arrow" href={`/order?id=${encodeURIComponent(order.id)}`} aria-label={`View ${order.id}`}>↗</a></td></tr>) : <tr><td colSpan="6" className="table-empty">No orders yet.</td></tr>}</tbody></table></div><div className="panel-bottom-note"><span className="tiny-status"/> Live service snapshot <span>·</span> Updated just now</div></section><footer className="page-footer">Made for the people who make every meal matter <span>✳</span></footer></>;
}
function Stat({ label, value, icon, tone, foot }) { return <article className="stat-card"><div className="stat-top"><span>{label}</span><span className={`stat-icon ${tone}`}>{icon}</span></div><strong className="stat-value">{value}</strong><div className="stat-foot">{foot}</div></article>; }
function Customer({ name }) { return <span className="customer-cell"><span className="mini-avatar">{initials(name)}</span>{name}</span>; }
function Badge({ status }) { return <span className={`badge badge-${statusClass(status)}`}>{status}</span>; }
function LoadingRow({ columns }) { return <tr><td className="table-empty" colSpan={columns}>Loading your data…</td></tr>; }

function Menu({ setLoading, notify, setLoadError }) {
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [availability, setAvailability] = useState('');
  const [dialog, setDialog] = useState(false);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const load = useCallback(async () => {
    setBusy(true); setLoadError('');
    const params = new URLSearchParams(); if (query) params.set('search', query); if (category) params.set('category', category); if (availability) params.set('available', availability === 'Available' ? 'true' : 'false');
    try { setItems(await api(`/api/menu?${params}`)); } catch (failure) { setLoadError(failure.message); } finally { setBusy(false); }
  }, [query, category, availability, setLoadError]);
  useEffect(() => { load(); }, [load]);
  const openEditor = (item = null) => { setEditing(item); setError(''); setDialog(true); };
  const save = async (event) => {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    const payload = { name: String(data.get('name') || '').trim(), description: String(data.get('description') || '').trim(), category: data.get('category'), price: Number(data.get('price')) };
    if (!payload.name || !payload.description || !payload.category || !payload.price || payload.price <= 0) { setError('Add a name, description, category, and price greater than $0.'); return; }
    setLoading(true); setError('');
    try { await api(editing ? `/api/menu/${editing.id}` : '/api/menu', { method: editing ? 'PUT' : 'POST', body: JSON.stringify(payload) }); setDialog(false); await load(); notify(editing ? 'Menu item updated.' : 'Menu item added.'); }
    catch (failure) { setError(failure.message); } finally { setLoading(false); }
  };
  const toggle = async (item) => { setLoading(true); try { await api(`/api/menu/${item.id}/availability`, { method: 'PATCH', body: JSON.stringify({ available: !item.available }) }); await load(); notify(`${item.name} marked ${item.available ? 'unavailable' : 'available'}.`); } catch (failure) { setLoadError(failure.message); } finally { setLoading(false); } };
  const remove = async (item) => { if (!window.confirm(`Delete “${item.name}” from your menu?`)) return; setLoading(true); try { await api(`/api/menu/${item.id}`, { method: 'DELETE' }); await load(); notify('Menu item deleted.'); } catch (failure) { setLoadError(failure.message); } finally { setLoading(false); } };
  return <><div className="page-title-row"><div><p className="eyebrow">YOUR KITCHEN, YOUR CALL</p><h1>Menu management</h1><p className="muted">Keep your menu fresh and ready for service.</p></div><button className="button button-primary" id="add-menu-item" onClick={() => openEditor()}>＋ <span>Add menu item</span></button></div>
    <section className="menu-toolbar panel"><label className="search-box"><span>⌕</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search menu items…" aria-label="Search menu items"/></label><label className="filter-label">Category<select value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All categories</option>{categories.map((name) => <option key={name}>{name}</option>)}</select></label><label className="filter-label">Availability<select value={availability} onChange={(event) => setAvailability(event.target.value)}><option value="">All items</option><option>Available</option><option>Unavailable</option></select></label><span className="result-count">{items.length} {items.length === 1 ? 'item' : 'items'}</span></section>
    <section className="panel table-panel"><div className="table-wrap"><table><thead><tr><th>ITEM</th><th>CATEGORY</th><th>PRICE</th><th>AVAILABILITY</th><th>ADDED</th><th/></tr></thead><tbody>{busy ? <LoadingRow columns={6}/> : items.map((item) => <tr key={item.id}><td><div className="menu-name">{item.name}</div><div className="menu-description">{item.description}</div></td><td><span className="category-label">{item.category}</span></td><td className="money-cell">{money(item.price)}</td><td><button className={`availability-toggle ${item.available ? 'is-available' : ''}`} onClick={() => toggle(item)} aria-pressed={item.available}><span className="toggle-track"><i/></span>{item.available ? 'Available' : 'Unavailable'}</button></td><td>{dateText(item.added)}</td><td><div className="row-actions"><button className="subtle-action" onClick={() => openEditor(item)}>Edit</button><button className="more-action" onClick={() => remove(item)} aria-label={`Delete ${item.name}`}>•••</button></div></td></tr>)}</tbody></table></div>{!busy && !items.length && <div className="empty-state"><span className="empty-illustration">◉</span><strong>No menu items found</strong><span>Try another search or adjust your filters.</span></div>}</section><footer className="page-footer">A thoughtful menu makes a memorable table <span>✳</span></footer>
    {dialog && <dialog className="edit-dialog" open><form onSubmit={save}><div className="dialog-head"><div><p className="eyebrow">MENU EDITOR</p><h2>{editing ? 'Edit menu item' : 'Add menu item'}</h2></div><button className="icon-button" type="button" onClick={() => setDialog(false)} aria-label="Close">×</button></div><p className="muted">A few details and it’s ready for your menu.</p><label htmlFor="item-name">Item name</label><input id="item-name" name="name" defaultValue={editing?.name || ''} placeholder="e.g. Roasted tomato soup" required/><label htmlFor="item-description">Description</label><textarea id="item-description" name="description" defaultValue={editing?.description || ''} placeholder="A short description for your team…" required/><div className="form-two-col"><div><label htmlFor="item-category">Category</label><select id="item-category" name="category" defaultValue={editing?.category || ''} required><option value="">Choose category</option>{categories.map((name) => <option key={name}>{name}</option>)}</select></div><div><label htmlFor="item-price">Price</label><div className="price-input"><span>$</span><input id="item-price" name="price" type="number" min="0.01" step="0.01" defaultValue={editing?.price || ''} placeholder="0.00" required/></div></div></div>{error && <p className="form-error" role="alert">{error}</p>}<div className="dialog-actions"><button className="button button-secondary" type="button" onClick={() => setDialog(false)}>Cancel</button><button className="button button-primary" type="submit">Save item</button></div></form></dialog>}
  </>;
}

function Orders({ setLoading, notify, setLoadError }) {
  const [orders, setOrders] = useState([]); const [query, setQuery] = useState(''); const [status, setStatus] = useState(''); const [busy, setBusy] = useState(true);
  const load = useCallback(async () => { setBusy(true); const params = new URLSearchParams(); if (query) params.set('search', query); if (status) params.set('status', status); try { setOrders(await api(`/api/orders?${params}`)); setLoadError(''); } catch (error) { setLoadError(error.message); } finally { setBusy(false); } }, [query, status, setLoadError]);
  useEffect(() => { load(); }, [load]);
  const update = async (order, newStatus) => { setLoading(true); try { await api(`/api/orders/${encodeURIComponent(order.id)}/status`, { method: 'PATCH', body: JSON.stringify({ status: newStatus }) }); await load(); notify(`${order.id} moved to ${newStatus.toLowerCase()}.`); } catch (error) { setLoadError(error.message); } finally { setLoading(false); } };
  return <><div className="page-title-row"><div><p className="eyebrow">THE HEART OF SERVICE</p><h1>Orders</h1><p className="muted">Every order, from first ticket to the last plate.</p></div><div className="orders-today"><span className="orders-live-dot"/><strong>{orders.length}</strong><span>recent orders</span></div></div><section className="orders-toolbar panel"><label className="search-box"><span>⌕</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by order or customer…" aria-label="Search orders"/></label><label className="filter-label">Order status<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option>{statuses.map((name) => <option key={name}>{name}</option>)}</select></label><span className="result-count">{orders.length} {orders.length === 1 ? 'order' : 'orders'}</span></section><section className="panel table-panel"><div className="table-wrap"><table><thead><tr><th>ORDER</th><th>CUSTOMER</th><th>ORDER DATE</th><th>ITEMS</th><th>TOTAL</th><th>STATUS</th><th/></tr></thead><tbody>{busy ? <LoadingRow columns={7}/> : orders.map((order) => <tr key={order.id}><td><a className="table-id" href={`/order?id=${encodeURIComponent(order.id)}`}>{order.id}</a></td><td><Customer name={order.customer}/></td><td>{dateText(order.date)}<small className="table-subline">{timeText(order.date)}</small></td><td>{order.items.reduce((sum, item) => sum + item.qty, 0)} items</td><td className="money-cell">{money(order.total)}</td><td><select className={`status-select status-${statusClass(order.status)}`} value={order.status} onChange={(event) => update(order, event.target.value)} aria-label={`Status for ${order.id}`}>{statuses.map((name) => <option key={name}>{name}</option>)}</select></td><td><a className="row-arrow" href={`/order?id=${encodeURIComponent(order.id)}`} aria-label={`View ${order.id}`}>↗</a></td></tr>)}</tbody></table></div>{!busy && !orders.length && <div className="empty-state"><span className="empty-illustration">▤</span><strong>No orders found</strong><span>Try searching by a different name or order number.</span></div>}</section><footer className="page-footer">Great service is a hundred little moments <span>✳</span></footer></>;
}

function OrderDetails({ id, setLoading, notify, setLoadError }) {
  const [order, setOrder] = useState(null); const [status, setStatus] = useState(''); const [busy, setBusy] = useState(true);
  useEffect(() => { let live = true; setBusy(true); api(`/api/orders/${encodeURIComponent(id)}`).then((result) => { if (live) { setOrder(result); setStatus(result.status); setLoadError(''); } }).catch((error) => setLoadError(error.message)).finally(() => setBusy(false)); return () => { live = false; }; }, [id, setLoadError]);
  const save = async () => { setLoading(true); try { const result = await api(`/api/orders/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }); setOrder({ ...order, status: result.status }); notify(`${id} status updated to ${status.toLowerCase()}.`); } catch (error) { setLoadError(error.message); } finally { setLoading(false); } };
  return <>{!busy && !order ? <div className="empty-state"><strong>Order not found</strong><a className="text-link" href="/orders">Back to orders</a></div> : <><a className="back-link" href="/orders">← <span>Back to orders</span></a><div className="detail-heading"><div><p className="eyebrow">ORDER OVERVIEW</p><h1 id="detail-title">Order <span>#{order?.id || id}</span></h1><p className="muted">{order ? `${dateText(order.date)} at ${timeText(order.date)}` : 'Loading order details…'}</p></div>{order && <Badge status={status}/>}</div><div className="detail-grid"><section className="panel detail-items"><div className="panel-heading detail-panel-heading"><div><p className="eyebrow">THE GOOD STUFF</p><h2>Items ordered</h2></div><span className="item-count">{order?.items.reduce((sum, item) => sum + item.qty, 0) || 0} items</span></div><div className="detail-lines">{order?.items.map((item, index) => <div className="order-line" key={`${item.name}-${index}`}><span className="quantity-pill">{item.qty}×</span><span className="order-line-name">{item.name}</span><strong>{money(item.price)}</strong></div>)}</div><div className="total-row"><span>Total amount</span><strong>{order ? money(order.total) : '—'}</strong></div></section><aside className="detail-side"><section className="panel customer-card"><p className="eyebrow">GUEST DETAILS</p><h2>Customer</h2><div className="customer-profile"><span className="customer-avatar">{initials(order?.customer)}</span><div><strong>{order?.customer || '—'}</strong><span>Guest order</span></div></div><div className="detail-meta"><span>Order number</span><strong>{order?.id || id}</strong></div><div className="detail-meta"><span>Placed on</span><strong>{order ? `${dateText(order.date)} · ${timeText(order.date)}` : '—'}</strong></div></section><section className="panel status-card"><p className="eyebrow">KEEP IT MOVING</p><h2>Order status</h2><p className="muted">Update the kitchen and front of house.</p><label htmlFor="detail-status">Current status</label><select id="detail-status" value={status} onChange={(event) => setStatus(event.target.value)} disabled={!order}>{statuses.map((name) => <option key={name}>{name}</option>)}</select><button className="button button-primary button-wide" id="save-status" onClick={save} disabled={!order}>Update status</button></section></aside></div><footer className="page-footer">Good food deserves a smooth journey <span>✳</span></footer></>}</>;
}
