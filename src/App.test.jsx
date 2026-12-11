import { randomBytes } from 'node:crypto';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App, { Login } from './App.jsx';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('administrator sign-in', () => {
  it('shows login when the session check returns unauthorized', async () => {
    window.history.replaceState({}, '', '/');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({ error: 'Unauthorized' }) }));
    render(<App/>);
    expect(await screen.findByLabelText('Email address')).toBeInTheDocument();
  });

  it('shows required-field feedback without sending an incomplete form', async () => {
    const onLogin = vi.fn();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<Login onLogin={onLogin}/>);
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/enter your email address and password/i);
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('shows a recoverable dashboard error instead of leaving recent orders loading', async () => {
    window.history.replaceState({}, '', '/');
    const response = (body) => ({ ok: true, json: async () => body });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ admin: { email: 'admin@example.test', name: 'Test Admin' } }))
      .mockRejectedValueOnce(new Error('Dashboard unavailable'))
      .mockResolvedValueOnce(response({ menu: { total: 0, available: 0, unavailable: 0 }, totalOrders: 0, recentOrders: [] }));
    vi.stubGlobal('fetch', fetchMock);
    render(<App/>);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Dashboard unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No orders yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('shows a server credential error and keeps the sign-in form available', async () => {
    const onLogin = vi.fn();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({ error: 'That email and password don’t match. Try again.' }) }));
    render(<Login onLogin={onLogin}/>);
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'admin@example.test' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: randomBytes(24).toString('hex') } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/don’t match/i);
    expect(onLogin).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('validates and saves a menu item through the admin workflow', async () => {
    window.history.replaceState({}, '', '/menu');
    const item = { id: '9', name: 'Roasted tomato soup', description: 'Slow-roasted tomatoes', category: 'Starters', price: 12, available: true, added: '2025-01-05T00:00:00Z' };
    const response = (body) => ({ ok: true, status: 200, json: async () => body });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ admin: { email: 'admin@example.test', name: 'Test Admin' } }))
      .mockResolvedValueOnce(response([]))
      .mockResolvedValueOnce(response(item))
      .mockResolvedValueOnce(response([item]));
    vi.stubGlobal('fetch', fetchMock);
    render(<App/>);

    fireEvent.click(await screen.findByRole('button', { name: /add menu item/i }));
    fireEvent.submit(screen.getByRole('button', { name: 'Save item' }).closest('form'));
    expect(await screen.findByRole('alert')).toHaveTextContent(/add a name, description, category, and price/i);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fireEvent.change(screen.getByLabelText('Item name'), { target: { value: item.name } });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: item.description } });
    fireEvent.change(document.getElementById('item-category'), { target: { value: item.category } });
    fireEvent.change(screen.getByLabelText('Price'), { target: { value: '12' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Save item' }).closest('form'));

    expect(await screen.findByText('Roasted tomato soup')).toBeInTheDocument();
    expect(await screen.findByRole('status')).toHaveTextContent('Menu item added.');
    expect(fetchMock.mock.calls[2][1]).toMatchObject({ method: 'POST' });
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toMatchObject({ name: item.name, price: 12 });
  });

  it('filters persisted orders and updates their status', async () => {
    window.history.replaceState({}, '', '/orders');
    const order = { id: 'DF-2084', customer: 'Jordan Miller', date: '2025-01-05T12:00:00Z', total: 68.5, status: 'Ready', items: [{ name: 'Soup', qty: 1, price: 12 }] };
    const response = (body) => ({ ok: true, status: 200, json: async () => body });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ admin: { email: 'admin@example.test', name: 'Test Admin' } }))
      .mockResolvedValueOnce(response([order]))
      .mockResolvedValueOnce(response([order]))
      .mockResolvedValueOnce(response({ ...order, status: 'Delivered' }))
      .mockResolvedValueOnce(response([{ ...order, status: 'Delivered' }]));
    vi.stubGlobal('fetch', fetchMock);
    render(<App/>);

    expect(await screen.findByText('DF-2084')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Order status'), { target: { value: 'Ready' } });
    await screen.findByRole('option', { name: 'Ready', selected: true });
    expect(fetchMock.mock.calls[2][0]).toBe('/api/orders?status=Ready');
    fireEvent.change(screen.getByLabelText('Status for DF-2084'), { target: { value: 'Delivered' } });
    await screen.findByRole('status');
    expect(fetchMock.mock.calls[3][1]).toMatchObject({ method: 'PATCH' });
    expect(JSON.parse(fetchMock.mock.calls[3][1].body)).toEqual({ status: 'Delivered' });
    expect(await screen.findByRole('status')).toHaveTextContent('DF-2084 moved to delivered.');
  });
});
