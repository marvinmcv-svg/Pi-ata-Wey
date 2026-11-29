/* Calls the public Supabase RPCs with the publishable key (no-op when no backend is configured). */
"use strict";
const CFG = require("../js/config.js");
const enabled = () => !!(CFG.supabaseUrl && CFG.supabaseKey);
async function rpc(fn, body, ms = 6000) {
  if (!enabled()) return { offline: true, reason: "not_configured" };
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/${fn}`, { method: "POST", signal: ctrl.signal, headers: { "Content-Type": "application/json", apikey: CFG.supabaseKey, Authorization: `Bearer ${CFG.supabaseKey}` }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { error: String(j.message || j.code || r.status) };
    return j;
  } catch (e) { return { offline: true, reason: e.name }; } finally { clearTimeout(t); }
}
module.exports = { enabled, placeOrder: (payload) => rpc("place_order", { payload }), trackOrder: (token) => rpc("track_order", { token }), trackUrl: (token) => `${CFG.siteUrl}${CFG.trackPath}?t=${token}` };
