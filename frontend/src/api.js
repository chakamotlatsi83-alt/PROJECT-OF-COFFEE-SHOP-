// Backend URL comes from an environment variable (Vercel/Netlify: set VITE_API_URL)
const BASE = import.meta.env.VITE_API_URL || "http://localhost:4000";
export const STATUSES = ["Pending", "Preparing", "Ready", "Collected"];
export const CATS = ["Coffee", "Tea", "Cold Drinks", "Pastries", "Other"];
export const EMOJI = { Coffee: "☕", Tea: "🍵", "Cold Drinks": "🧋", Pastries: "🥐", Other: "🍽️" };
export const money = (n) => "M" + Number(n).toFixed(2); // Maloti; change the symbol here

export async function api(path, { method = "GET", body } = {}) {
  const token = localStorage.getItem("staffToken");
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "Request failed"), { status: res.status });
  return data;
}
export const savedOrders = () => JSON.parse(localStorage.getItem("myOrders") || "[]");
export const saveOrder = (id) => localStorage.setItem("myOrders", JSON.stringify([id, ...savedOrders().filter((x) => x !== id)]));
