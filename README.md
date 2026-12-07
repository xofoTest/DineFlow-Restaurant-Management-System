# Dineflow — Restaurant Management

Dineflow is an admin-only restaurant operations application built with React, an Express/Node.js API, and PostgreSQL. It preserves the approved v1 login, dashboard, menu, orders, and order-detail interface while persisting administrator, menu, order, and ordered-item records in PostgreSQL.

## Requirements

- Node.js 20.19+ (or 22.12+) and npm
- PostgreSQL
- A configured runtime environment containing `DATABASE_URL`, `JWT_SECRET` (at least 32 characters), `ADMIN_EMAIL`, and `ADMIN_PASSWORD` (at least 12 characters); `ADMIN_NAME` and `PORT` are optional. See `.env.example` for the variable descriptions. Provide values through your environment manager; do not commit credentials.

## Setup

1. Install dependencies with `npm install`.
2. Set the required environment variables and create the PostgreSQL database named in `DATABASE_URL`.
3. Run `npm run db:migrate` to create the schema.
4. Run `npm run db:seed` to securely hash the configured administrator password and create the initial menu and order sample records. Seeding can be repeated safely; it updates the configured admin and avoids duplicate sample records.
5. Run `npm run dev` for the Vite frontend. The development server proxies `/api` requests to port 3001; run `npm start` in a separate terminal for the API, or set `PORT` to a different API port and update `vite.config.js` accordingly.
6. For production, run `npm run build`, then `npm start`. Express serves the built frontend and API on the configured port.

## Verification

- `npm test` runs the Vitest/Testing Library suite once.
- `npm run lint` checks the JavaScript source.
- `npm run build` creates the production frontend bundle.

Administrator access is seeded from environment configuration. There is no customer authentication, ordering, payment, reservation, or registration flow in this version.
