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
});
