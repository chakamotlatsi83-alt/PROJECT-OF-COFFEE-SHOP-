import { useEffect, useState } from "react";
import { api, CATS, money, STATUSES } from "./api.js";

export default function Staff({ reloadMenu }) {
  const [token, setToken] = useState(localStorage.getItem("staffToken") || "");
  const [tab, setTab] = useState("orders");
  const logout = () => { localStorage.removeItem("staffToken"); setToken(""); };
  if (!token) return <Login onLogin={(t) => { localStorage.setItem("staffToken", t); setToken(t); }} />;
  return (
    <main className="page">
      <div className="row"><h2 className="u">Staff dashboard</h2><button className="btn dark" onClick={logout}>Log out</button></div>
      <div className="tabs"><button className={tab === "orders" ? "on" : ""} onClick={() => setTab("orders")}>Orders & feedback</button><button className={tab === "menu" ? "on" : ""} onClick={() => setTab("menu")}>Menu & prices</button></div>
      {tab === "orders" ? <Orders logout={logout} /> : <MenuManager logout={logout} reloadMenu={reloadMenu} />}
    </main>
  );
}

function Login({ onLogin }) {
  const [pw, setPw] = useState(""); const [err, setErr] = useState("");
  const go = async () => { try { onLogin((await api("/api/auth/login", { method: "POST", body: { password: pw } })).token); } catch (e) { setErr(e.message); } };
  return (
    <main className="page narrow">
      <h2 className="u">Staff login</h2>
      <input type="password" placeholder="Staff password" value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} />
      {err && <p className="error">{err}</p>}
      <button className="btn" onClick={go}>Log in</button>
    </main>
  );
}

// Runs an API action; logs out on 401, shows other errors
const useAct = (logout, setErr) => async (fn) => {
  try { setErr(""); await fn(); } catch (e) { e.status === 401 ? logout() : setErr(e.message); }
};

function Orders({ logout }) {
  const [orders, setOrders] = useState([]); const [sum, setSum] = useState(null);
  const [msgs, setMsgs] = useState({}); const [err, setErr] = useState("");
  const act = useAct(logout, setErr);
  const load = () => act(async () => { setOrders(await api("/api/orders")); setSum(await api("/api/summary")); });
  useEffect(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, []);
  const setStatus = (id, status) => act(async () => { await api(`/api/orders/${id}/status`, { method: "PATCH", body: { status } }); await load(); });
  const send = (id) => msgs[id]?.trim() && act(async () => { await api(`/api/orders/${id}/feedback`, { method: "POST", body: { message: msgs[id] } }); setMsgs({ ...msgs, [id]: "" }); await load(); });
  return (
    <>
      {err && <p className="error">{err}</p>}
      {sum && <div className="stats"><div><b>{sum.orders}</b>Orders today</div><div><b>{money(sum.revenue)}</b>Revenue today</div>{STATUSES.map((s) => <div key={s}><b>{sum.byStatus[s]}</b>{s}</div>)}</div>}
      {orders.map((o) => (
        <div className="panel" key={o.id}>
          <div className="row"><b>{o.id} · {o.customerName}</b><span className={"pill " + o.status}>{o.status}</span></div>
          <small>{new Date(o.createdAt).toLocaleString()}</small>
          {o.items.map((l) => <div key={l.id}>{l.quantity} × {l.name}</div>)}
          {o.notes && <small>Note: {o.notes}</small>}
          <div className="row"><b>Total {money(o.total)}</b>
            <span>{STATUSES.map((s) => <button key={s} className={"chip" + (s === o.status ? " on" : "")} onClick={() => setStatus(o.id, s)}>{s}</button>)}</span></div>
          {o.feedback.map((f, i) => <div key={i} className="msg">💬 {f.message}</div>)}
          <div className="row gap"><input placeholder="Message to customer (e.g. Your latte is almost ready)" value={msgs[o.id] || ""} onChange={(e) => setMsgs({ ...msgs, [o.id]: e.target.value })} /><button className="btn" onClick={() => send(o.id)}>Send</button></div>
        </div>
      ))}
      {!orders.length && <p>No orders yet.</p>}
    </>
  );
}

const blank = { name: "", description: "", price: "", category: "Coffee", available: true, special: false, image: "" };
function MenuManager({ logout, reloadMenu }) {
  const [items, setItems] = useState([]); const [f, setF] = useState(blank); const [err, setErr] = useState("");
  const act = useAct(logout, setErr);
  const load = () => api("/api/menu").then(setItems);
  useEffect(() => { load(); }, []);
  const refresh = async () => { await load(); reloadMenu(); };
  const save = () => act(async () => {
    const body = { ...f, price: Number(f.price) };
    await api(f.id ? "/api/menu/" + f.id : "/api/menu", { method: f.id ? "PUT" : "POST", body });
    setF(blank); await refresh();
  });
  const toggle = (m) => act(async () => { await api("/api/menu/" + m.id, { method: "PUT", body: { ...m, available: !m.available } }); await refresh(); });
  const del = (m) => confirm(`Delete ${m.name}?`) && act(async () => { await api("/api/menu/" + m.id, { method: "DELETE" }); await refresh(); });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  return (
    <>
      <div className="panel">
        <h3>{f.id ? "Edit item" : "Add menu item"}</h3>
        <div className="grid">
          <input placeholder="Name *" value={f.name} onChange={set("name")} />
          <input placeholder="Price *" type="number" min="0" step="0.5" value={f.price} onChange={set("price")} />
          <select value={f.category} onChange={set("category")}>{CATS.map((c) => <option key={c}>{c}</option>)}</select>
          <input placeholder="Image URL (optional)" value={f.image} onChange={set("image")} />
        </div>
        <input placeholder="Description" value={f.description} onChange={set("description")} />
        <label><input type="checkbox" checked={f.available} onChange={set("available")} /> Available</label>
        <label><input type="checkbox" checked={!!f.special} onChange={set("special")} /> Chef’s special (shown on the home page)</label>
        {err && <p className="error">{err}</p>}
        <div className="row gap"><button className="btn" onClick={save}>{f.id ? "Save changes" : "Add item"}</button>{f.id && <button className="btn dark" onClick={() => setF(blank)}>Cancel</button>}</div>
      </div>
      {items.map((m) => (
        <div className="panel row" key={m.id}>
          <span><b>{m.name}</b>{m.special && " ⭐"} · {m.category} · {money(m.price)}<br /><small>{m.description}</small></span>
          <span><button className="chip" onClick={() => toggle(m)}>{m.available ? "Mark sold out" : "Mark available"}</button><button className="chip" onClick={() => { setF(m); window.scrollTo(0, 0); }}>Edit</button><button className="chip" onClick={() => del(m)}>Delete</button></span>
        </div>
      ))}
    </>
  );
}