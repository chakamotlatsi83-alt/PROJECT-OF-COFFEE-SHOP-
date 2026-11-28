import { useCallback, useEffect, useState } from "react";
import { Link, NavLink, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { api, CATS, EMOJI, money, saveOrder, savedOrders, STATUSES } from "./api.js";
import Staff from "./Staff.jsx";

export function Thumb({ item }) {
  return item.image
    ? <img className="thumb" src={item.image} alt={item.name} />
    : <div className="thumb emoji">{EMOJI[item.category] || "☕"}</div>;
}

export default function App() {
  const [menu, setMenu] = useState([]);
  const [error, setError] = useState("");
  const [cart, setCart] = useState(() => JSON.parse(localStorage.getItem("cart") || "{}"));
  const loadMenu = useCallback(() => api("/api/menu").then(setMenu).catch((e) => setError(e.message)), []);
  useEffect(() => { loadMenu(); }, [loadMenu]);
  useEffect(() => localStorage.setItem("cart", JSON.stringify(cart)), [cart]);
  const count = Object.values(cart).reduce((a, b) => a + b, 0);

  return (
    <>
      <header className="nav">
        <Link to="/" className="logo">LoGo</Link>
        <nav>
          <NavLink to="/" end>Home</NavLink>
          <NavLink to="/menu">Menu</NavLink>
          <NavLink to="/orders">My Orders</NavLink>
          <NavLink to="/staff">Staff</NavLink>
        </nav>
        <Link to="/menu" className="btn">🛒 Cart ({count})</Link>
      </header>
      {error && <p className="error center">Could not reach the server: {error}</p>}
      <Routes>
        <Route path="/" element={<Home menu={menu} />} />
        <Route path="/menu" element={<Menu menu={menu} cart={cart} setCart={setCart} />} />
        <Route path="/order/:id" element={<OrderView />} />
        <Route path="/orders" element={<MyOrders />} />
        <Route path="/staff" element={<Staff reloadMenu={loadMenu} />} />
        <Route path="*" element={<main className="page"><h2>Page not found</h2></main>} />
      </Routes>
      <footer>© Coffee Shop · Open every morning</footer>
    </>
  );
}

function Home({ menu }) {
  const popular = menu.filter((m) => m.available).slice(0, 3);
  const special = menu.filter((m) => m.special && m.available);
  return (
    <>
      <section className="hero">
        <div>
          <p>We’ve got your morning covered with</p>
          <h1>Coffee</h1>
          <p className="lead">It is best to start your day with a cup of coffee. Discover the best flavours coffee you will ever have. We provide the best for our customers.</p>
          <Link to="/menu" className="btn">Order Now</Link>
        </div>
      </section>
      <main className="page">
        {special.length > 0 && (
          <>
            <h2 className="u">Chef’s Special</h2>
            <div className="special">
              {special.map((m) => (
                <Link to="/menu" key={m.id} className="card sp">
                  <Thumb item={m} />
                  <div>
                    <span className="badge">⭐ Special</span>
                    <h3>{m.name}</h3>
                    <p>{m.description}</p>
                    <b>{money(m.price)}</b>
                  </div>
                </Link>
              ))}
            </div>
          </>
        )}
        <h2 className="u">Popular Now</h2>
        <div className="cards band">
          {popular.map((m) => (
            <Link to="/menu" key={m.id} className="card">
              <Thumb item={m} />
              <div className="row"><h3>{m.name}</h3><b>{money(m.price)}</b></div>
            </Link>
          ))}
        </div>
        <h2 className="u">Our service</h2>
        <div className="services">
          <div><span>🚚</span><b>We deliver it to you</b><small>Choose delivery service</small></div>
          <div><span>☕</span><b>Enjoy your coffee</b><small>Order, wait, collect</small></div>
        </div>
        <section className="about">
          <h2>About us</h2>
          <p>We provide quality coffee, and ready to deliver. We make delicious drinks and pastries from a secret recipe, fresh every day.</p>
          <Link to="/menu" className="btn dark">Get your coffee</Link>
        </section>
      </main>
    </>
  );
}

function Menu({ menu, cart, setCart }) {
  const nav = useNavigate();
  const [cat, setCat] = useState("All");
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const lines = Object.entries(cart).map(([id, q]) => ({ item: menu.find((m) => m.id === id), q })).filter((l) => l.item);
  const total = lines.reduce((s, l) => s + l.item.price * l.q, 0);
  const setQty = (id, q) => setCart((c) => { const n = { ...c }; if (q > 0) n[id] = Math.min(q, 20); else delete n[id]; return n; });

  async function place() {
    setErr("");
    if (!name.trim()) return setErr("Please enter your name.");
    setBusy(true);
    try {
      const o = await api("/api/orders", { method: "POST", body: { customerName: name, notes, items: lines.map((l) => ({ id: l.item.id, quantity: l.q })) } });
      saveOrder(o.id); setCart({}); nav("/order/" + o.id);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }

  return (
    <main className="page two">
      <section>
        <h2 className="u">Menu</h2>
        <div className="tabs">{["All", ...CATS].map((c) => <button key={c} className={c === cat ? "on" : ""} onClick={() => setCat(c)}>{c}</button>)}</div>
        <div className="cards">
          {menu.filter((m) => cat === "All" || m.category === cat).map((m) => (
            <div key={m.id} className={"card" + (m.available ? "" : " off")}>
              <Thumb item={m} />
              {m.special && <span className="badge">⭐ Special</span>}
              <div className="row"><h3>{m.name}</h3><b>{money(m.price)}</b></div>
              <small>{m.description}</small>
              <div className="row">
                <span className={m.available ? "ok" : "bad"}>{m.available ? "Available" : "Sold out"}</span>
                <button className="round" disabled={!m.available} onClick={() => setQty(m.id, (cart[m.id] || 0) + 1)} aria-label={"Add " + m.name}>🛒</button>
              </div>
            </div>
          ))}
          {!menu.length && <p>No menu items yet.</p>}
        </div>
      </section>
      <aside className="cart">
        <h3>Your cart</h3>
        {!lines.length && <p><small>Your cart is empty. Add something tasty!</small></p>}
        {lines.map(({ item, q }) => (
          <div key={item.id} className="line">
            <span>{item.name}</span>
            <span className="qty"><button onClick={() => setQty(item.id, q - 1)}>−</button>{q}<button onClick={() => setQty(item.id, q + 1)}>+</button></span>
            <b>{money(item.price * q)}</b>
          </div>
        ))}
        {!!lines.length && (
          <>
            <p className="row"><span>Total</span><b>{money(total)}</b></p>
            <input placeholder="Your name *" value={name} onChange={(e) => setName(e.target.value)} />
            <textarea placeholder="Order notes (optional): e.g. no sugar" value={notes} onChange={(e) => setNotes(e.target.value)} />
            {err && <p className="error">{err}</p>}
            <button className="btn full" disabled={busy} onClick={place}>{busy ? "Placing…" : "Place order"}</button>
          </>
        )}
      </aside>
    </main>
  );
}

function OrderView() {
  const { id } = useParams();
  const [o, setO] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    const load = () => api("/api/orders/" + id).then((d) => { setO(d); setErr(""); }).catch((e) => setErr(e.message));
    load(); const t = setInterval(load, 8000); return () => clearInterval(t);
  }, [id]);
  if (err) return <main className="page"><p className="error">{err}</p><Link to="/orders">Back</Link></main>;
  if (!o) return <main className="page">Loading…</main>;
  const step = STATUSES.indexOf(o.status);
  return (
    <main className="page narrow">
      <h2>Thank you, {o.customerName}!</h2>
      <p>Your order number is <b className="big">{o.id}</b>. Keep it to check your order any time.</p>
      <div className="steps">{STATUSES.map((s, i) => <div key={s} className={i <= step ? "done" : ""}>{s}</div>)}</div>
      <div className="panel">
        {o.items.map((l) => <div className="row" key={l.id}><span>{l.quantity} × {l.name}</span><span>{money(l.price * l.quantity)}</span></div>)}
        <hr /><div className="row"><b>Total</b><b>{money(o.total)}</b></div>
        {o.notes && <small>Note: {o.notes}</small>}
      </div>
      <h3>Messages from our staff</h3>
      {o.feedback.length ? o.feedback.map((f, i) => <div key={i} className="msg">💬 {f.message}<small> {new Date(f.at).toLocaleTimeString()}</small></div>) : <small>No messages yet. This page updates automatically.</small>}
    </main>
  );
}

function MyOrders() {
  const nav = useNavigate();
  const [code, setCode] = useState("");
  return (
    <main className="page narrow">
      <h2 className="u">My Orders</h2>
      <div className="row gap"><input placeholder="Enter order number e.g. CS-1A2B3C" value={code} onChange={(e) => setCode(e.target.value)} /><button className="btn" onClick={() => code.trim() && nav("/order/" + code.trim())}>Find</button></div>
      <h3>Recent on this device</h3>
      {savedOrders().length ? savedOrders().map((id) => <p key={id}><Link to={"/order/" + id}>{id}</Link></p>) : <small>No orders yet.</small>}
    </main>
  );
}