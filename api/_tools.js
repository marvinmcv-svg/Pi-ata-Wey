/* Piñat-IA · deterministic tools. The model proposes; this file validates and executes.
 * Every price, total, hour and order is computed here from js/data.js. */
"use strict";
const crypto = require("crypto");
const P = require("../js/data.js");

const CAT = P.catalog();
const C = P.config;
const BRANCH = P.branches[0];
const DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const SVC_LABEL = { delivery: "Delivery", pickup: "Para llevar" };

/* ---------------- text helpers ---------------- */
const norm = (s) => String(s || "").replace(/½/g, " medio ").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ñ ]+/g, " ").replace(/\s+/g, " ").trim();
const money = (n) => `${C.currency} ${Math.round(n * 100) / 100}`;

/* Bolivian / Mexican / English / slang → menu words. A word with a synonym is replaced by it. */
const SYNONYMS = {
  "sin carne": "vegetariano", vegano: "vegetariano", vegana: "vegetariano", veggie: "vegetariano", vegetariana: "vegetariano", vegetarian: "vegetariano",
  gaseosa: "soda", refresco: "soda", coca: "soda", pepsi: "soda", "7up": "soda", soda: "soda", sodas: "soda", bebida: "bebida", bebidas: "bebida", tomar: "bebida", drink: "bebida",
  agua: "fresca", aguas: "fresca", "agua fresca": "fresca",
  chancho: "cerdo", puerco: "cerdo", pork: "cerdo", cochinita: "cochinitas", cochinilla: "cochinitas", cochinillas: "cochinitas",
  camarones: "camaron", shrimp: "camaron", pescado: "surubi", fish: "surubi", calamares: "calamar",
  papas: "papas", papitas: "papas", fries: "papas", totopos: "nachos", nacho: "nachos",
  sandwich: "torta", sanguche: "torta", sanduche: "torta", tortas: "torta", hamburguesa: "torta",
  burrito: "burrito", burritos: "burrito", quesadilla: "quesadillas",
  picante: "picante", picoso: "picante", spicy: "picante", salsa: "salsa", salsas: "salsa",
  pizza: "pizza", carne: "carne", res: "carne", beef: "carne", asada: "asada", pollo: "pollo", chicken: "pollo",
  lengua: "barbacha", taco: "taco", tacos: "taco",
};
const STOP = new Set(["de", "la", "el", "los", "las", "un", "una", "unos", "unas", "con", "y", "o", "para", "por", "quiero", "dame", "me", "mi", "que", "algo", "tienen", "hay", "porfa", "favor", "a", "al", "del", "en"]);

function tokenize(q) {
  let s = norm(q);
  const without = [];
  s = s.replace(/\b(sin|without|no)\s+([a-zñ]+)/g, (m, w, x) => { if (x === "carne") return "vegetariano"; without.push(SYNONYMS[x] || x); return " "; });
  // two-word synonyms consume their words
  Object.keys(SYNONYMS).filter((k) => k.includes(" ")).forEach((k) => { if (s.includes(k)) s = s.replace(k, ` ${SYNONYMS[k]} `); });
  const words = s.split(" ").filter((w) => w && !STOP.has(w)).map((w) => SYNONYMS[w] || w);
  return { words, without };
}
const wordHit = (hay, w) => new RegExp(`(^|\\s)${w.replace(/[^a-z0-9ñ]/g, "")}`).test(hay);

function itemText(it) {
  const opts = (it.choices || []).flatMap((c) => c.options).join(" ");
  const kind = { drink: "bebida soda fresca", sauce: "salsa extra", side: "extra acompañamiento" }[it.kind] || "";
  return { name: norm(it.name), desc: norm(`${it.desc} ${kind} ${it.veg ? "vegetariano" : ""} ${it.cat}`), opts: norm(opts) };
}
const KIND_RANK = { main: 0, drink: 1, side: 2, sauce: 3 };

function search(query, limit = 6) {
  const { words, without } = tokenize(query);
  if (!words.length && !without.length) return [];
  const res = [];
  Object.values(CAT).forEach((it) => {
    const t = itemText(it);
    let score = 0;
    for (const w of words) {
      if (w === "vegetariano") { score += it.veg ? 6 : -50; continue; }
      if (wordHit(t.name, w)) score += 4; else if (wordHit(t.opts, w)) score += 2; else if (wordHit(t.desc, w)) score += 1;
    }
    for (const x of without) if (wordHit(t.name, x) || wordHit(t.desc, x)) score -= 6;
    if (score > 0) res.push({ it, score });
  });
  res.sort((a, b) => b.score - a.score || KIND_RANK[a.it.kind] - KIND_RANK[b.it.kind] || a.it.price - b.it.price);
  return res.slice(0, limit);
}

/* ---------------- hours (restaurant timezone, injectable clock) ---------------- */
function localNow(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: C.timezone, weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const g = (t) => parts.find((p) => p.type === t).value;
  const h = Number(g("hour")) % 24;
  return { day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(g("weekday")), min: h * 60 + Number(g("minute")), hhmm: `${String(h).padStart(2, "0")}:${g("minute")}`, date: `${g("year")}-${g("month")}-${g("day")}` };
}
const toMin = (t) => { const [h, m] = String(t).split(":").map(Number); return h * 60 + m; };
const fmtT = (t) => (t === "24:00" ? "medianoche" : t);
function openAt(day, min) { return (BRANCH.hours[day] || []).some(([o, c]) => min >= toMin(o) && min < toMin(c)); }
function branchStatus(now) {
  const n = localNow(now);
  for (const [o, c] of BRANCH.hours[n.day] || []) {
    if (n.min >= toMin(o) && n.min < toMin(c)) return { open: true, closing_soon: toMin(c) - n.min <= 30, text: `Abierto hasta ${fmtT(c)}` };
  }
  const next = (BRANCH.hours[n.day] || []).find(([o]) => toMin(o) > n.min);
  if (next) return { open: false, text: `Cerrado ahora; abre hoy a las ${next[0]}`, opens_at: next[0] };
  for (let i = 1; i <= 7; i++) { const d = (n.day + i) % 7; const h = BRANCH.hours[d]; if (h && h.length) return { open: false, text: `Cerrado ahora; vuelve ${i === 1 ? "mañana" : `el ${DAYS[d]}`} a las ${h[0][0]}` }; }
  return { open: false, text: "Cerrado" };
}
const hoursTable = () => [1, 2, 3, 4, 5, 6, 0].map((d) => `${DAYS[d]}: ${(BRANCH.hours[d] || []).map(([o, c]) => `${o}–${fmtT(c)}`).join(" y ") || "cerrado"}`);

/* ---------------- cart keys ---------------- */
function resolveOptions(it, given) {
  if (!it.choices) return { opts: [] };
  const want = (given || []).map(norm).filter(Boolean);
  const opts = it.choices.map((g) => {
    const hit = g.options.find((o) => want.some((w) => norm(o) === w || norm(o).startsWith(w) || w.startsWith(norm(o)) || norm(o).split(" ").includes(w)));
    return hit || null;
  });
  const missing = it.choices.filter((g, i) => !opts[i]);
  return { opts, missing };
}
function resolveItem(ref) {
  if (!ref) return { error: "missing_item" };
  if (CAT[ref]) return { it: CAT[ref] };
  const r = search(ref, 4);
  if (!r.length) return { error: "not_found" };
  const exact = r.find((x) => norm(x.it.name) === norm(ref));
  if (exact) return { it: exact.it };
  if (r.length > 1 && r[0].score === r[1].score) return { ambiguous: r.filter((x) => x.score === r[0].score).map((x) => ({ id: x.it.id, name: x.it.name, price: x.it.price })) };
  return { it: r[0].it };
}
const keyOf = (id, opts) => [id, ...(opts || [])].join("~");
function lines(cart) {
  return Object.entries(cart || {}).map(([key, qty]) => { const { id } = P.parseKey(key); const it = CAT[id]; return { key, id, name: P.keyLabel(key), qty, unit: it.price, total: it.price * qty }; });
}
const total = (cart) => lines(cart).reduce((a, l) => a + l.total, 0);
function cartView(state) { const ls = lines(state.cart); return { lines: ls.map(({ key, name, qty, unit, total: t }) => ({ key, name, qty, unit, total: t })), total: total(state.cart), count: ls.reduce((a, l) => a + l.qty, 0) }; }

/* ---------------- state sanitising (never trust the client) ---------------- */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function cleanCart(c) {
  const out = {}; let n = 0;
  for (const [k, q] of Object.entries(c && typeof c === "object" ? c : {})) {
    if (n >= 30) break;
    if (P.validKey(k)) { out[k] = Math.max(1, Math.min(50, Math.round(Number(q) || 1))); n++; }
  }
  return out;
}
const str = (v, max = 160) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : undefined);
function normPhone(v) {
  let d = String(v || "").replace(/\D/g, "");
  if (d.startsWith(C.phonePrefix) && d.length === C.phonePrefix.length + C.phoneDigits) d = d.slice(C.phonePrefix.length);
  return d.length === C.phoneDigits && /^[67]/.test(d) ? d : null;
}
function sanitizeState(s) {
  s = s && typeof s === "object" ? s : {};
  const o = s.order && typeof s.order === "object" ? s.order : {};
  const order = {};
  if (["delivery", "pickup"].includes(o.service)) order.service = o.service;
  ["address", "reference", "name", "notes", "payment"].forEach((k) => { const v = str(o[k]); if (v) order[k] = v; });
  if (o.when === "asap" || (/^\d{2}:\d{2}$/.test(o.when || "") && toMin(o.when) < 1440)) order.when = o.when;
  const ph = normPhone(o.phone); if (ph) order.phone = ph;
  if (o.location && Number.isFinite(+o.location.lat) && Number.isFinite(+o.location.lng) && Math.abs(o.location.lat) <= 90 && Math.abs(o.location.lng) <= 180) order.location = { lat: +(+o.location.lat).toFixed(6), lng: +(+o.location.lng).toFixed(6) };
  const history = (Array.isArray(s.history) ? s.history : []).slice(0, 3).map((h) => ({
    id: str(h && h.id, 20) || "", at: Number(h && h.at) || 0, service: ["delivery", "pickup"].includes(h && h.service) ? h.service : "delivery",
    cart: cleanCart(h && h.cart), track: h && UUID.test(h.track || "") ? h.track : null,
  })).filter((h) => Object.keys(h.cart).length);
  return {
    cart: cleanCart(s.cart), prevCart: s.prevCart ? cleanCart(s.prevCart) : null, order,
    stage: ["browsing", "awaiting_confirmation", "placed"].includes(s.stage) ? s.stage : "browsing",
    token: typeof s.token === "string" && /^[a-f0-9]{16}$/.test(s.token) ? s.token : null,
    placed: s.placed && typeof s.placed === "object" && /^[a-f0-9]{16}$/.test(s.placed.token || "") ? { token: s.placed.token, id: str(s.placed.id, 20), url: typeof s.placed.url === "string" && s.placed.url.startsWith("https://wa.me/") ? s.placed.url.slice(0, 4000) : null, total: Number(s.placed.total) || 0, track: UUID.test(s.placed.track || "") ? s.placed.track : null } : null,
    upsold: !!s.upsold, newsShown: !!s.newsShown, history,
  };
}

/* ---------------- order helpers ---------------- */
function tokenFor(state) { return crypto.createHash("sha256").update(JSON.stringify({ c: Object.entries(state.cart).sort(), o: state.order })).digest("hex").slice(0, 16); }
function codeFor(token) { const A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; const b = crypto.createHash("sha256").update("code" + token).digest(); let s = "PW-"; for (let i = 0; i < 5; i++) s += A[b[i] % A.length]; return s; }
function missingDetails(state, now) {
  const o = state.order, m = [];
  if (!Object.keys(state.cart).length) m.push("cart");
  if (!o.service) m.push("service");
  if (o.service === "delivery" && !o.address && !o.location) m.push("address");
  if (!o.when) m.push("when");
  if (!o.name) m.push("name");
  if (!o.phone) m.push("phone");
  return m;
}
function whenProblem(when, now) {
  const n = localNow(now);
  if (when === "asap") { const st = branchStatus(now); return st.open ? null : `${st.text}. Podés programar para cuando abramos.`; }
  const t = toMin(when);
  if (t <= n.min) return "Esa hora ya pasó hoy.";
  if (!openAt(n.day, t)) return `A las ${when} estamos cerrados hoy. Horario de hoy: ${(BRANCH.hours[n.day] || []).map(([o, c]) => `${o}–${fmtT(c)}`).join(" y ") || "cerrado"}.`;
  return null;
}
function waText(state, code, trackUrl) {
  const o = state.order, L = [`¡Hola Piñata Wey! 🌮 Quiero hacer un pedido`, `*${SVC_LABEL[o.service]}* · Pedido *${code}*`, ""];
  lines(state.cart).forEach((l) => L.push(`${l.qty}× ${l.name} — ${money(l.total)}`));
  L.push("", `*Total: ${money(total(state.cart))}*`, "", `👤 ${o.name}`, `📱 ${o.phone}`);
  if (o.service === "delivery") {
    if (o.address) L.push(`🏠 ${o.address}${o.reference ? ` (ref.: ${o.reference})` : ""}`);
    if (o.location) L.push(`📍 https://maps.google.com/?q=${o.location.lat},${o.location.lng}`);
  }
  L.push(`🕐 ${o.when === "asap" ? "Lo antes posible" : `Para las ${o.when}`}`);
  if (o.payment) L.push(`💵 ${o.payment}`);
  if (o.notes) L.push(`📝 ${o.notes}`);
  L.push("", "(Pedido armado con Piñat-IA)");
  if (trackUrl) L.push(`Seguí tu pedido: ${trackUrl}`);
  return L.join("\n");
}
const waUrl = (num, text) => `https://wa.me/${num}?text=${encodeURIComponent(text)}`;

/* ---------------- tool implementations ---------------- */
function run(name, input, ctx) {
  const state = ctx.state; const now = ctx.now || new Date();
  const emit = ctx.emit || (() => {});
  input = input && typeof input === "object" ? input : {};
  const cartChanged = () => { if (state.stage === "awaiting_confirmation") { state.stage = "browsing"; state.token = null; } emit({ type: "cart", cart: state.cart }); };
  const snapshot = () => { state.prevCart = { ...state.cart }; };
  switch (name) {
    case "search_menu": {
      const q = str(input.query, 120) || "";
      const r = search(q, 8);
      if (!r.length) { ctx.log && ctx.log({ evt: "pinatia_miss", q }); return { results: [], note: "Nada coincide. Ofrecé ver categorías: tacos, taco pizza, tortas, burritos, para picar, bebidas." }; }
      return { results: r.map(({ it }) => ({ id: it.id, name: it.name, price: it.price, kind: it.kind, veg: it.veg || undefined, choices: it.choices ? it.choices.map((c) => `${c.label}: ${c.options.join(" / ")}`) : undefined })) };
    }
    case "get_item_details": {
      const r = resolveItem(str(input.item, 120));
      if (r.ambiguous) return { ambiguous: r.ambiguous };
      if (!r.it) return { error: "No encontré ese producto en el menú." };
      const it = r.it;
      return { id: it.id, name: it.name, price: it.price, ingredients: it.desc, veg: it.veg, choices: it.choices || undefined, allergens: "No tenemos información de alérgenos: hay que consultarlo directamente con el local antes de pedir." };
    }
    case "get_whats_new": {
      state.newsShown = true;
      return {
        favorites: Object.values(CAT).filter((i) => i.star).map((i) => ({ id: i.id, name: i.name, price: i.price })),
        promos: "Ahora no hay promos ni combos publicados en el menú digital.",
        birthdays: "Los cumpleaños se festejan en Piñata Wey: las sorpresas de cumple se piden por WhatsApp.",
      };
    }
    case "get_branches": {
      const st = branchStatus(now);
      return { name: `Piñata Wey ${BRANCH.name}`, address: `${BRANCH.address}, ${P.city}`, now: localNow(now).hhmm, ...st, hours: hoursTable(), services: "Delivery, para llevar y en el local (salón con AC o terraza)", delivery: P.delivery, orders_whatsapp: C.ordersWhatsapp, reservations_whatsapp: C.callCenter };
    }
    case "get_deals": {
      return { deals: [], note: "No hay promos, combos ni descuentos publicados ahora. No inventes ninguno.", cheapest: [CAT["taco-autentico"], CAT["soda"]].map((i) => ({ id: i.id, name: i.name, price: i.price })), cart_total: total(state.cart) };
    }
    case "cart_add": {
      const items = Array.isArray(input.items) ? input.items.slice(0, 10) : [];
      const added = [], problems = [];
      snapshot();
      for (const raw of items) {
        const r = resolveItem(str(raw && raw.item, 120));
        if (r.ambiguous) { problems.push({ item: raw.item, ambiguous: r.ambiguous }); continue; }
        if (!r.it) { problems.push({ item: raw && raw.item, error: "no está en el menú" }); continue; }
        const { opts, missing } = resolveOptions(r.it, raw.options);
        if (missing && missing.length) { problems.push({ item: r.it.name, id: r.it.id, needs: missing.map((g) => ({ choice: g.label, options: g.options })) }); continue; }
        if (Object.keys(state.cart).length >= 30) { problems.push({ item: r.it.name, error: "máximo 30 líneas" }); continue; }
        const key = keyOf(r.it.id, opts.length ? opts : null);
        const qty = Math.max(1, Math.min(50, Math.round(Number(raw.qty) || 1)));
        state.cart[key] = Math.min(50, (state.cart[key] || 0) + qty);
        added.push({ name: P.keyLabel(key), qty });
      }
      if (added.length) cartChanged();
      return { added, problems: problems.length ? problems : undefined, cart: cartView(state) };
    }
    case "cart_remove": {
      const key = findLine(state, input.item);
      if (!key) return { error: "Eso no está en el pedido.", cart: cartView(state) };
      snapshot(); delete state.cart[key]; cartChanged();
      return { removed: P.keyLabel(key), cart: cartView(state) };
    }
    case "cart_set_qty": {
      const key = findLine(state, input.item);
      if (!key) return { error: "Eso no está en el pedido.", cart: cartView(state) };
      const q = Math.round(Number(input.qty));
      snapshot();
      if (!(q > 0)) delete state.cart[key]; else state.cart[key] = Math.min(50, q);
      cartChanged(); return { cart: cartView(state) };
    }
    case "cart_clear": { snapshot(); state.cart = {}; cartChanged(); return { cart: cartView(state) }; }
    case "cart_view": return { cart: cartView(state) };
    case "cart_undo": {
      if (!state.prevCart) return { error: "No hay nada para deshacer." };
      state.cart = { ...state.prevCart }; state.prevCart = null; cartChanged(); return { cart: cartView(state) };
    }
    case "suggest_upsell": {
      if (state.upsold) return { suggestion: null, note: "Ya sugeriste algo en esta conversación." };
      const ls = lines(state.cart); if (!ls.length) return { suggestion: null };
      state.upsold = true;
      const hasDrink = ls.some((l) => CAT[l.id].kind === "drink");
      if (!hasDrink) { const d = CAT.horchata; return { suggestion: { id: d.id, name: d.name, price: d.price, why: "bebida para acompañar", total_if_accepted: total(state.cart) + d.price } }; }
      const hasSide = ls.some((l) => ["side", "sauce"].includes(CAT[l.id].kind));
      if (!hasSide) { const s = CAT["salsa-extra"]; return { suggestion: { id: s.id, name: s.name, price: s.price, why: "salsa extra", total_if_accepted: total(state.cart) + s.price } }; }
      return { suggestion: null };
    }
    case "get_my_orders": return { orders: state.history.map((h, i) => ({ index: i, id: h.id, service: h.service, items: lines(h.cart).map((l) => `${l.qty}× ${l.name}`), total: total(h.cart) })) };
    case "reorder": {
      const h = state.history[Math.max(0, Math.min(2, Number(input.index) || 0))];
      if (!h) return { error: "No hay pedidos anteriores en este dispositivo." };
      snapshot(); state.cart = { ...h.cart }; state.order.service = h.service; cartChanged();
      return { loaded: h.id, service: h.service, cart: cartView(state) };
    }
    case "set_order_details": {
      const o = state.order, errors = [];
      if (input.service !== undefined) { if (["delivery", "pickup"].includes(input.service)) o.service = input.service; else errors.push("service: solo delivery o pickup (para llevar). Las reservas van por WhatsApp."); }
      if (input.branch !== undefined && norm(input.branch) && !norm(input.branch).includes("equipetrol") && !norm(input.branch).includes("pinata")) errors.push(`Solo tenemos un local: ${BRANCH.name}.`);
      ["address", "reference", "name", "notes", "payment"].forEach((k) => { if (input[k] !== undefined) { const v = str(input[k]); if (v) o[k] = v; else delete o[k]; } });
      if (input.phone !== undefined) { const p = normPhone(input.phone); if (p) o.phone = p; else errors.push("phone: tiene que ser un celular boliviano de 8 dígitos (7XXXXXXX o 6XXXXXXX)."); }
      if (input.when !== undefined) {
        const w = String(input.when).trim().toLowerCase();
        const when = ["asap", "ya", "ahora", "lo antes posible"].includes(w) ? "asap" : /^\d{1,2}:\d{2}$/.test(w) ? w.padStart(5, "0") : null;
        if (!when) errors.push("when: usá 'asap' o una hora HH:MM.");
        else { const p = whenProblem(when, now); if (p) errors.push(`when: ${p}`); else o.when = when; }
      }
      if (state.stage === "awaiting_confirmation") { state.stage = "browsing"; state.token = null; }
      return { saved: { ...o }, errors: errors.length ? errors : undefined, missing: missingDetails(state, now) };
    }
    case "request_location": { emit({ type: "location" }); return { ok: true, note: "Se mostró el botón para compartir la ubicación." }; }
    case "prepare_order": {
      const miss = missingDetails(state, now);
      if (miss.length) return { ready: false, missing: miss };
      const p = whenProblem(state.order.when, now);
      if (p) return { ready: false, problem: p };
      state.stage = "awaiting_confirmation"; state.token = tokenFor(state);
      const o = state.order;
      const summary = { lines: lines(state.cart).map((l) => ({ name: l.name, qty: l.qty, total: l.total })), total: total(state.cart), service: SVC_LABEL[o.service], branch: `Piñata Wey ${BRANCH.name}`, when: o.when === "asap" ? "Lo antes posible" : `Para las ${o.when}`, address: o.service === "delivery" ? (o.address || "📍 ubicación compartida") : null, name: o.name, phone: o.phone };
      emit({ type: "readback", summary });
      return { ready: true, readback_shown: true, total: summary.total, note: "Se mostró el resumen con botones. Pedí confirmación y TERMINÁ el turno. No digas que está confirmado." };
    }
    case "place_order": {
      if (!ctx.allowPlace) return { error: "Todavía no: el cliente tiene que confirmar con un sí explícito al resumen." };
      if (state.placed && state.placed.token === input.token) return { ok: true, duplicate: true, id: state.placed.id, total: state.placed.total };
      if (state.stage !== "awaiting_confirmation" || !state.token || input.token !== state.token || tokenFor(state) !== state.token) return { error: "El pedido cambió desde el resumen. Volvé a preparar el pedido." };
      const code = codeFor(state.token);
      const text = waText(state, code);
      const entry = { id: code, at: now.getTime(), branch: BRANCH.id, service: state.order.service, cart: { ...state.cart }, track: null };
      const placed = { token: state.token, id: code, url: waUrl(C.ordersWhatsapp, text), total: total(state.cart), track: null };
      return { ok: true, id: code, total: placed.total, _placed: placed, _entry: entry, _backend: backendPayload(state, `pinatia-${state.token}-${state.order.phone}`) };
    }
    case "get_order_status": {
      const last = state.placed || (state.history[0] ? { id: state.history[0].id, track: state.history[0].track } : null);
      if (!last) return { error: "No veo pedidos hechos desde este dispositivo." };
      emit({ type: "handoff", url: waUrl(C.ordersWhatsapp, `Hola Piñata Wey, consulto por mi pedido ${last.id}`), to: "Piñata Wey" });
      return { id: last.id, track: last.track || null, note: last.track ? "Consultá el estado en vivo." : "No hay seguimiento en línea para este pedido. Ofrecé el botón para preguntarle al local por WhatsApp; no inventes estados ni tiempos." };
    }
    case "request_reservation": {
      const bits = [`¡Hola Piñata Wey! 🎉 Quiero reservar`];
      if (str(input.date)) bits.push(`📅 ${str(input.date)}${str(input.time) ? ` a las ${str(input.time)}` : ""}`);
      if (Number(input.people) > 0) bits.push(`👥 ${Math.min(200, Math.round(input.people))} personas`);
      if (str(input.space)) bits.push(`📍 ${str(input.space)}`);
      if (str(input.occasion)) bits.push(`🎈 ${str(input.occasion)}`);
      if (str(input.name)) bits.push(`👤 ${str(input.name)}`);
      emit({ type: "handoff", url: waUrl(C.callCenter, bits.join("\n")), to: "Reservas" });
      return { ok: true, note: "Se mostró el botón de WhatsApp de reservas con los datos. También se puede reservar en pinatawey.com (salón con AC o terraza)." };
    }
    case "handoff_to_human": {
      const t = `Hola Piñata Wey 👋 ${str(input.reason, 200) || "Necesito ayuda"}${str(input.summary, 400) ? `\n${str(input.summary, 400)}` : ""}`;
      emit({ type: "handoff", url: waUrl(C.callCenter, t), to: "Piñata Wey" });
      return { ok: true };
    }
    case "show_options": {
      const opts = (Array.isArray(input.options) ? input.options : []).map((o) => str(o, 40)).filter(Boolean).slice(0, 4);
      if (opts.length >= 2) emit({ type: "options", options: opts });
      return { ok: true };
    }
    case "log_miss": { ctx.log && ctx.log({ evt: "pinatia_miss", text: str(input.text, 200), reason: str(input.reason, 120) }); return { ok: true }; }
    default: return { error: `Herramienta desconocida: ${name}` };
  }
}
function findLine(state, ref) {
  const keys = Object.keys(state.cart); if (!ref) return null;
  if (state.cart[ref]) return ref;
  const n = norm(ref);
  return keys.find((k) => P.parseKey(k).id === ref) || keys.find((k) => norm(P.keyLabel(k)).includes(n)) || (() => { const r = resolveItem(ref); return r.it ? keys.find((k) => P.parseKey(k).id === r.it.id) : null; })();
}
function backendPayload(state, clientRef) {
  const o = state.order;
  return { client_ref: clientRef, channel: "pinatia", store: BRANCH.id, service: o.service, customer_name: o.name, customer_phone: o.phone, address: o.address || null, reference: o.reference || null, lat: o.location ? o.location.lat : null, lng: o.location ? o.location.lng : null, scheduled_for: o.when === "asap" ? null : o.when, notes: o.notes || null, items: lines(state.cart).map((l) => ({ id: l.id, qty: l.qty, notes: P.parseKey(l.key).opts.join(", ") || null })) };
}

/* ---------------- schemas (valid for Anthropic and OpenAI-style providers) ---------------- */
const obj = (properties, required = []) => ({ type: "object", properties, required, additionalProperties: false });
const S = { type: "string" };
const TOOLS = [
  ["search_menu", "Busca en el menú por nombre, ingrediente o tipo (ej. 'pastor', 'sin carne', 'bebidas'). Devuelve ids, precios y opciones.", obj({ query: S }, ["query"])],
  ["get_item_details", "Precio, ingredientes y opciones de un producto. Incluye siempre el aviso de alérgenos.", obj({ item: { type: "string", description: "id o nombre" } }, ["item"])],
  ["get_whats_new", "Favoritos de la casa y novedades (cumples). Usar solo si preguntan qué hay de nuevo o qué recomendás.", obj({})],
  ["get_branches", "Dirección, horario de hoy, si está abierto ahora, delivery y WhatsApps.", obj({ name: S })],
  ["get_deals", "Promos y combos vigentes (ahora no hay publicados).", obj({})],
  ["cart_add", "Agrega productos al pedido. Para productos con opciones (guiso, tortilla, acompañamiento) mandá options; si faltan, la herramienta devuelve qué preguntar.", obj({ items: { type: "array", items: obj({ item: { type: "string", description: "id o nombre" }, qty: { type: "integer" }, options: { type: "array", items: S } }, ["item"]) } }, ["items"])],
  ["cart_remove", "Quita una línea del pedido.", obj({ item: S }, ["item"])],
  ["cart_set_qty", "Cambia la cantidad de una línea (0 la quita).", obj({ item: S, qty: { type: "integer" } }, ["item", "qty"])],
  ["cart_clear", "Vacía el pedido.", obj({})],
  ["cart_view", "Muestra el pedido actual con total.", obj({})],
  ["cart_undo", "Deshace el último cambio del pedido.", obj({})],
  ["suggest_upsell", "Una sola sugerencia por conversación (bebida o salsa) con total_if_accepted.", obj({})],
  ["get_my_orders", "Últimos pedidos hechos desde este dispositivo ('lo de siempre').", obj({})],
  ["reorder", "Carga un pedido anterior en el carrito.", obj({ index: { type: "integer" } }, ["index"])],
  ["set_order_details", "Guarda y valida los datos del pedido. Devuelve qué falta.", obj({ service: { type: "string", enum: ["delivery", "pickup"] }, branch: S, address: S, reference: S, when: { type: "string", description: "'asap' o HH:MM de hoy" }, name: S, phone: S, payment: S, notes: S })],
  ["request_location", "Muestra el botón para compartir la ubicación (delivery).", obj({})],
  ["prepare_order", "Revisa que esté todo y muestra el resumen para confirmar. Después terminá el turno.", obj({})],
  ["place_order", "Envía el pedido. SOLO después de un sí explícito del cliente al resumen.", obj({ token: S }, ["token"])],
  ["get_order_status", "Estado del último pedido de este dispositivo.", obj({})],
  ["request_reservation", "Arma el WhatsApp de reservas / cumpleaños con los datos que haya.", obj({ date: S, time: S, people: { type: "integer" }, space: { type: "string", enum: ["Salón con aire acondicionado", "Terraza", "Me da igual"] }, occasion: S, name: S })],
  ["handoff_to_human", "Botón de WhatsApp con una persona del local (quejas, eventos grandes, alergias severas, o tras 2 intentos fallidos).", obj({ reason: S, summary: S }, ["reason"])],
  ["show_options", "Muestra 2 a 4 botones de respuesta rápida.", obj({ options: { type: "array", items: S } }, ["options"])],
  ["log_miss", "Registra algo que el cliente pidió y no existe o no entendiste.", obj({ text: S, reason: S }, ["text"])],
].map(([name, description, input_schema]) => ({ name, description, input_schema }));

module.exports = { run, TOOLS, sanitizeState, search, resolveItem, branchStatus, localNow, cartView, total, lines, tokenFor, codeFor, normPhone, waText, waUrl, hoursTable, CAT };
