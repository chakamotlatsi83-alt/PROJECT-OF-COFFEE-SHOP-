import "dotenv/config";
import express from "express";
import cors from "cors";
import crypto from "node:crypto";
import fs from "node:fs";
import Redis from "ioredis";

const PORT = process.env.PORT || 4000;
const SECRET = process.env.TOKEN_SECRET || "dev-secret-change-me";
const STAFF_PASSWORD = process.env.STAFF_PASSWORD || "Motlatsi123";
const ORIGINS = (process.env.CORS_ORIGIN || "*").split(",").map((s) => s.trim());
const STATUSES = ["Pending", "Preparing", "Ready", "Collected"];
const CATEGORIES = ["Coffee", "Tea", "Cold Drinks", "Pastries", "Other"];

/* ---------- Key-value store: Redis (persistent) or JSON file (local dev) ---------- */
function redisStore(url) {
  const r = new Redis(url);
  return {
    kind: "redis",
    set: (k, v) => r.set(k, JSON.stringify(v)),
    get: async (k) => { const v = await r.get(k); return v ? JSON.parse(v) : null; },
    del: (k) => r.del(k),
    list: async (p) => {
      const keys = await r.keys(p + "*");
      return keys.length ? (await r.mget(keys)).map((v) => JSON.parse(v)) : [];
    },
  };
}
function fileStore(file) {
  const d = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  const save = () => fs.writeFileSync(file, JSON.stringify(d, null, 2));
  return {
    kind: "file",
    set: async (k, v) => { d[k] = v; save(); },
    get: async (k) => d[k] ?? null,
    del: async (k) => { const had = k in d; delete d[k]; save(); return had ? 1 : 0; },
    list: async (p) => Object.keys(d).filter((k) => k.startsWith(p)).map((k) => d[k]),
  };
}
const store = process.env.REDIS_URL ? redisStore(process.env.REDIS_URL) : fileStore(process.env.DATA_FILE || "./data.json");

/* ---------- Helpers ---------- */
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const round = (n) => Math.round(n * 100) / 100;
const sha = (s) => crypto.createHash("sha256").update(String(s)).digest();
const sign = (s) => crypto.createHmac("sha256", SECRET).update(s).digest("hex");

function cleanItem(b = {}) {
  const name = String(b.name ?? "").trim();
  const price = Number(b.price);
  if (!name) throw new HttpError(400, "Name is required");
  if (!Number.isFinite(price) || price < 0) throw new HttpError(400, "Price must be a number of 0 or more");
  if (!CATEGORIES.includes(b.category)) throw new HttpError(400, "Category must be one of: " + CATEGORIES.join(", "));
  return {
    name, price: round(price), category: b.category,
    description: String(b.description ?? "").trim(),
    available: b.available !== false,
    special: b.special === true,
    image: String(b.image ?? "").trim(),
  };
}

const staffOnly = (req, res, next) => {
  const [exp, sig] = (req.headers.authorization || "").replace("Bearer ", "").split(".");
  const ok = sig && Number(exp) > Date.now() && sig.length === 64 &&
    crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(sign(exp)));
  return ok ? next() : next(new HttpError(401, "Staff login required"));
};

/* ---------- App ---------- */
const app = express();
app.use(cors({ origin: ORIGINS.includes("*") ? true : ORIGINS }));
app.use(express.json());

app.get("/api/health", (req, res) => res.json({ status: "ok", db: store.kind, time: new Date().toISOString() }));

app.post("/api/auth/login", (req, res, next) => {
  if (!crypto.timingSafeEqual(sha(req.body?.password ?? ""), sha(STAFF_PASSWORD))) return next(new HttpError(401, "Wrong password"));
  const exp = String(Date.now() + 8 * 3600e3);
  res.json({ token: `${exp}.${sign(exp)}` });
});

/* Menu */
app.get("/api/menu", wrap(async (req, res) => {
  const items = await store.list("menu:");
  res.json(items.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name)));
}));
app.get("/api/menu/:id", wrap(async (req, res) => {
  const item = await store.get("menu:" + req.params.id);
  if (!item) throw new HttpError(404, "Menu item not found");
  res.json(item);
}));
app.post("/api/menu", staffOnly, wrap(async (req, res) => {
  const item = { id: crypto.randomUUID(), ...cleanItem(req.body) };
  await store.set("menu:" + item.id, item);
  res.status(201).json(item);
}));
app.put("/api/menu/:id", staffOnly, wrap(async (req, res) => {
  if (!(await store.get("menu:" + req.params.id))) throw new HttpError(404, "Menu item not found");
  const item = { id: req.params.id, ...cleanItem(req.body) };
  await store.set("menu:" + item.id, item);
  res.json(item);
}));
app.delete("/api/menu/:id", staffOnly, wrap(async (req, res) => {
  if (!(await store.del("menu:" + req.params.id))) throw new HttpError(404, "Menu item not found");
  res.status(204).end();
}));

/* Orders */
app.post("/api/orders", wrap(async (req, res) => {
  const { customerName, notes, items } = req.body || {};
  if (!String(customerName || "").trim()) throw new HttpError(400, "Customer name is required");
  if (!Array.isArray(items) || !items.length) throw new HttpError(400, "Order must contain at least one item");
  const lines = [];
  for (const { id, quantity } of items) {
    const q = Number(quantity);
    if (!Number.isInteger(q) || q < 1 || q > 20) throw new HttpError(400, "Quantity must be between 1 and 20");
    const m = await store.get("menu:" + id);
    if (!m) throw new HttpError(400, "Unknown menu item: " + id);
    if (!m.available) throw new HttpError(400, m.name + " is currently unavailable");
    lines.push({ id, name: m.name, price: m.price, quantity: q }); // price taken from server, never from client
  }
  let id;
  do { id = "CS-" + crypto.randomBytes(3).toString("hex").toUpperCase(); } while (await store.get("order:" + id));
  const now = new Date().toISOString();
  const order = {
    id, customerName: String(customerName).trim(), notes: String(notes || "").trim().slice(0, 300),
    items: lines, total: round(lines.reduce((s, l) => s + l.price * l.quantity, 0)),
    status: "Pending", feedback: [], createdAt: now, updatedAt: now,
  };
  await store.set("order:" + id, order);
  res.status(201).json(order);
}));
app.get("/api/orders", staffOnly, wrap(async (req, res) => {
  let orders = await store.list("order:");
  if (req.query.status) orders = orders.filter((o) => o.status === req.query.status);
  res.json(orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
}));
app.get("/api/orders/:id", wrap(async (req, res) => {
  const o = await store.get("order:" + req.params.id.toUpperCase());
  if (!o) throw new HttpError(404, "Order not found");
  res.json(o);
}));
app.patch("/api/orders/:id/status", staffOnly, wrap(async (req, res) => {
  const o = await store.get("order:" + req.params.id);
  if (!o) throw new HttpError(404, "Order not found");
  if (!STATUSES.includes(req.body?.status)) throw new HttpError(400, "Status must be one of: " + STATUSES.join(", "));
  const updated = { ...o, status: req.body.status, updatedAt: new Date().toISOString() };
  await store.set("order:" + o.id, updated);
  res.json(updated);
}));
/* Staff feedback / message shown to the customer on their order page */
app.post("/api/orders/:id/feedback", staffOnly, wrap(async (req, res) => {
  const o = await store.get("order:" + req.params.id);
  if (!o) throw new HttpError(404, "Order not found");
  const message = String(req.body?.message ?? "").trim();
  if (!message || message.length > 300) throw new HttpError(400, "Message must be 1-300 characters");
  const updated = { ...o, feedback: [...o.feedback, { message, at: new Date().toISOString() }] };
  await store.set("order:" + o.id, updated);
  res.status(201).json(updated);
}));
/* Daily summary (UTC day) */
app.get("/api/summary", staffOnly, wrap(async (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const orders = (await store.list("order:")).filter((o) => o.createdAt.startsWith(today));
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, orders.filter((o) => o.status === s).length]));
  res.json({ date: today, orders: orders.length, revenue: round(orders.reduce((s, o) => s + o.total, 0)), byStatus });
}));

app.use((req, res, next) => next(new HttpError(404, "Route not found")));
app.use((err, req, res, next) => {
  if (!err.status) console.error(err);
  res.status(err.status || 500).json({ error: err.status ? err.message : "Internal server error" });
});

/* Seed a starter menu the first time */
const SEED = [
 ["Vanilla Latte", "Espresso, steamed milk and vanilla", 21, "Coffee", "/images/vanilla-latte.jpg"],
["Coffee Ice Cream", "Coffee with ice cream and vanilla", 12, "Cold Drinks", "/images/coffee-ice-cream.jpg"],
  ["Espresso", "Rich, double shot", 12, "Coffee", "/images/espresso-coffee.jpg"],
  ["Hazelnut Latte", "Smooth latte with hazelnut syrup", 23, "Coffee", "/images/hazelnut-latte.jpg"],
  ["Hot Milk", "Warm milk with a little sugar", 12, "Other", "/images/hot-milk.jpg"],
  ["Green Tea", "Fresh brewed green tea", 10, "Tea", "/images/green-tea.jpg"],
  ["Butter Croissant", "Baked fresh every morning", 15, "Pastries", "/images/butter-croissant.jpg"],
  ["Waffle Ice Cream", "Warm waffle with ice cream", 25, "Pastries", "/images/waffle-ice-cream.jpg"],
];
if (!(await store.list("menu:")).length) {
  for (const [name, description, price, category, image] of SEED) {
    const id = crypto.randomUUID();
    await store.set("menu:" + id, { id, name, description, price, category, available: true, image });
  }
}
app.listen(PORT, () => console.log(`API on :${PORT} (db: ${store.kind})`));