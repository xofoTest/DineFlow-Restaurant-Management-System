# Dineflow — Restaurant Management

Dineflow is an admin-only restaurant operations application built with React, an Express/Node.js API, and PostgreSQL. It preserves the approved v1 login, dashboard, menu, orders, and order-detail interface while persisting administrator, menu, order, and ordered-item records in PostgreSQL.

## Requirements

- Node.js 20.19+ (or 22.12+) and npm
- PostgreSQL
- A configured runtime environment containing `DATABASE_URL`, `JWT_SECRET` (at least 32 characters), `ADMIN_EMAIL`, and `ADMIN_PASSWORD` (at least 12 characters); `ADMIN_NAME` and `PORT` are optional. For local setup, copy `.env.example` to `.env` and replace every placeholder with your own values. The scripts load `.env` automatically; never commit it. The database URL must include the PostgreSQL username and password when the server uses password authentication. URL-encode special characters in the password.

## Setup

1. Install dependencies with `npm install`.
2. Copy `.env.example` to a local `.env`, replace its placeholders with your PostgreSQL connection details and a unique admin credential, and create the database named in `DATABASE_URL`. Use a URL such as `postgresql://USER:URL_ENCODED_PASSWORD@HOST:5432/DATABASE` when password authentication is enabled.
3. Run `npm run db:migrate` to create the schema. If PostgreSQL reports `client password must be a string`, the URL is missing a password; correct `DATABASE_URL` in the local environment and rerun.
4. Run `npm run db:seed` to securely hash the configured administrator password and create the initial menu and order sample records. Seeding can be repeated safely; it updates the configured admin and avoids duplicate sample records.
5. Run `npm run dev` for the Vite frontend. The development server proxies `/api` requests to port 3002, the default API port; run `npm start` in a separate terminal for the API. If you change `PORT` in `.env`, update the Vite proxy target in `vite.config.js` to match.
6. For production, run `npm run build`, then `npm start`. Express serves the built frontend and API on the configured port.

## Verification

- `npm test` runs the Vitest/Testing Library suite once.
- `npm run lint` checks the JavaScript source.
- `npm run build` creates the production frontend bundle.

Administrator access is seeded from environment configuration. There is no customer authentication, ordering, payment, reservation, or registration flow in this version.
