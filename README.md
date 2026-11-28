# Coffee Shop Management System

React (Vite) + Express.js + Redis (key-value NoSQL) · Fetch API · GitHub · Vercel/Netlify + Render

## Features
- **Customer:** home page, menu by category (name, description, price, availability), cart with quantities, place order with name/notes, order confirmation with unique number (`CS-XXXXXX`), live order tracking page, "My Orders" lookup, and staff messages (feedback) shown on the order.
- **Staff (password protected):** add / edit / delete menu items and prices, mark sold out, view all orders, set status (Pending → Preparing → Ready → Collected), send feedback messages to customers, daily summary (orders, revenue, per-status counts).
- **Data:** menu and orders stored as JSON values under keys `menu:<uuid>` and `order:<CS-ID>` in Redis (persistent). Without `REDIS_URL` the API falls back to a local `data.json` file so you can develop offline.

## Structure
```
backend/   Express REST API (index.js)
frontend/   React app (src/App.jsx customer pages, src/Staff.jsx dashboard, src/api.js Fetch helper)
CONTRIBUTING.md   step-by-step change workflow
```

## Run locally
```bash
# 1. API
cd backend && cp .env.example .env && npm install && npm run dev      # http://localhost:4000/api/health
# 2. Web (new terminal)
cd frontend && cp .env.example .env && npm install && npm run dev      # http://localhost:5173
```
Staff login: `/staff`, password = `STAFF_PASSWORD` in `backend/.env` (default for dev: `barista123`).

## API
| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | /api/health | public | Backend availability |
| POST | /api/auth/login | public | Staff login → token |
| GET | /api/menu, /api/menu/:id | public | List / get menu items |
| POST / PUT / DELETE | /api/menu, /api/menu/:id | staff | Add / update / delete item |
| POST | /api/orders | public | Place an order (prices calculated by the server) |
| GET | /api/orders/:id | public | Track an order (needs the order number) |
| GET | /api/orders | staff | All orders (`?status=Pending`) |
| PATCH | /api/orders/:id/status | staff | Set status |
| POST | /api/orders/:id/feedback | staff | Send message to customer |
| GET | /api/summary | staff | Today's totals |

Errors return `{ "error": "message" }` with 400 / 401 / 404 / 500.

## Deployment
1. **Redis:** create a persistent Redis (Upstash free tier, or Render Key Value with persistence). Copy its `rediss://…` URL.
2. **Backend on Render:** New → Web Service → repo, root dir `backend`, build `npm install`, start `npm start`. Env vars: `REDIS_URL`, `STAFF_PASSWORD`, `TOKEN_SECRET`, `CORS_ORIGIN` (your frontend URL). Check `https://<api>/api/health`.
3. **Frontend on Vercel/Netlify:** root dir `frontend`, build `npm run build`, output `dist`. Env var `VITE_API_URL=https://<api>.onrender.com`. Redeploy after setting it.
4. Update `CORS_ORIGIN` on Render with the final frontend URL.

## Submission links (fill in before submitting)
| Item | URL |
|---|---|
| GitHub repository | https://github.com/<username>/<repo> |
| Frontend (Vercel/Netlify) | https://<your-site>.vercel.app |
| Backend API (Render) | https://<your-api>.onrender.com |
| Health check | https://<your-api>.onrender.com/api/health |

Staff login for markers: `/staff` (password supplied separately in the report).

## Assignment checklist
Screenshots of the app and Redis records · member contribution report · demo: add menu item → place order → update status.
