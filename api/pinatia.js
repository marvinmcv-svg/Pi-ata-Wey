/* Piñat-IA · assistant endpoint (Vercel Node function). POST { messages, state, channel } → NDJSON event stream. */
"use strict";
const T = require("./_tools.js");
const { STATIC, live } = require("./_prompt.js");
const backend = require("./_backend.js");
const P = require("../js/data.js");

const MAX_ROUNDS = 6;
const hits = new Map(); // best-effort per-IP rate limit (per warm instance)
function limited(ip) {
  const now = Date.now(); const arr = (hits.get(ip) || []).filter((t) => now - t < 60000);
  arr.push(now); hits.set(ip, arr); if (hits.size > 5000) hits.clear();
  return arr.length > 15;
}
function provider() {
  const forced = (process.env.PINATIA_PROVIDER || "").toLowerCase();
  if (forced === "nvidia" && process.env.NVIDIA_API_KEY) return "nvidia";
  if (forced === "anthropic" && process.env.ANTHROPIC_API_KEY) return "anthropic";
  if (process.env.NVIDIA_API_KEY) return "nvidia";
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  return null;
}

/* "sí" detection for the server-side confirmation guard */
function isYes(text) {
  const t = String(text || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
  if (!t || t.length > 60) return false;
  if (/\b(no|pero|cambi|quita|saca|agrega|suma|espera|mejor|antes|otro|otra|menos|mas)\b/.test(t)) return false;
  return /\b(si|sip|sii+|dale|ok|okay|okey|listo|confirm\w*|de una|claro|va|vamos|perfecto|correcto|exacto|enviar|envialo|mandalo|yes|sale|orale|simon)\b/.test(t) || /✅|👍/.test(text);
}

function cleanMessages(raw) {
  const out = [];
  (Array.isArray(raw) ? raw : []).slice(-16).forEach((m) => {
    if (!m || !["user", "assistant"].includes(m.role)) return;
    const content = String(m.content || "").slice(0, 1200).trim(); if (!content) return;
    if (out.length && out[out.length - 1].role === m.role) out[out.length - 1].content += `\n${content}`;
    else out.push({ role: m.role, content });
  });
  while (out.length && out[0].role !== "user") out.shift();
  return out;
}

async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") { try { return JSON.parse(req.body); } catch (e) { return {}; } }
  let data = ""; for await (const c of req) { data += c; if (data.length > 200000) break; }
  try { return JSON.parse(data || "{}"); } catch (e) { return {}; }
}

/* Applies a successful place_order: records it in the backend, updates state, emits the order event. */
async function finalizePlacement(state, res, emit, log) {
  if (res.duplicate && state.placed) { emitOrder(state, emit, null); return { ok: true, id: state.placed.id, total: state.placed.total, duplicate: true }; }
  const placed = res._placed, entry = res._entry;
  const db = await backend.placeOrder(res._backend);
  if (db && db.error) {
    const code = db.error; const so = code.match(/^sold_out:(.+)$/);
    const reason = so ? `Se acabó ${so[1]} por hoy.` : ({ store_paused: "El local pausó los pedidos por un rato.", delivery_unavailable: "El delivery no está disponible ahora.", pickup_unavailable: "Para llevar no está disponible ahora.", invalid_phone: "El número de WhatsApp no es válido.", missing_address: "Falta la dirección.", rate_limited: "Hay demasiados pedidos seguidos de este número.", customer_blocked: "No se pudo registrar el pedido; tiene que hablar con el local." }[code] || "No se pudo registrar el pedido.");
    log({ evt: "pinatia_order_rejected", code });
    return { ok: false, error: `${reason} Ofrecé una alternativa.` };
  }
  if (db && db.ok && db.code) {
    placed.id = db.code; entry.id = db.code; placed.total = Number(db.total) || placed.total;
    placed.track = db.tracking_token; entry.track = db.tracking_token;
    placed.url = T.waUrl(P.config.ordersWhatsapp, T.waText(state, db.code, backend.trackUrl(db.tracking_token)));
  } else if (db && db.offline && db.reason !== "not_configured") log({ evt: "pinatia_backend_offline", id: placed.id });
  state.placed = placed; state.stage = "placed"; state.token = null;
  state.history = [entry, ...state.history.filter((h) => h.id !== entry.id)].slice(0, 3);
  emitOrder(state, emit, entry);
  return { ok: true, id: placed.id, total: placed.total, note: "Pedido listo: el cliente tiene que tocar el botón verde para enviarlo por WhatsApp." };
}
function emitOrder(state, emit, entry) {
  const p = state.placed;
  emit({ type: "order", id: p.id, url: p.url, track: p.track ? backend.trackUrl(p.track) : null, branch: `Piñata Wey ${P.branches[0].name}`, total: p.total, entry });
}

/* ---------------- providers ---------------- */
const toolsAnthropic = () => T.TOOLS.map((t) => ({ ...t, eager_input_streaming: true }));
const toolsOpenAI = () => T.TOOLS.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.input_schema } }));

async function loopAnthropic({ messages, system2, channel, exec, emitText, newRound }) {
  const Anthropic = require("@anthropic-ai/sdk");
  const client = new Anthropic();
  const model = channel === "voice" ? process.env.PINATIA_VOICE_MODEL || "claude-haiku-5-5" : process.env.PINATIA_MODEL || "claude-sonnet-5-5";
  const msgs = messages.map((m) => ({ role: m.role, content: m.content }));
  const tools = toolsAnthropic();
  const params = {
    model, max_tokens: 2048, tools,
    system: [{ type: "text", text: STATIC, cache_control: { type: "ephemeral" } }, { type: "text", text: system2 }],
    output_config: { effort: "low" },
  };
  // Server-side refusal fallback on the models that support it.
  const fb = /^claude-(sonnet-5-5|opus-5-5|fable)/.test(model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {};
  let jsonRetries = 0;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    newRound();
    const stream = client.beta.messages.stream({ ...params, ...fb, messages: msgs });
    stream.on("text", (d) => emitText(d));
    let msg;
    try { msg = await stream.finalMessage(); jsonRetries = 0; }
    catch (err) { if (err instanceof Anthropic.APIError || jsonRetries++ >= 1) throw err; continue; }
    if (msg.stop_reason === "refusal" || msg.stop_reason === "max_tokens") break;
    const uses = msg.content.filter((b) => b.type === "tool_use");
    if (msg.stop_reason !== "tool_use" || !uses.length) break;
    msgs.push({ role: "assistant", content: msg.content });
    const results = [];
    for (const u of uses) {
      const ok = u.input && typeof u.input === "object" && !Array.isArray(u.input);
      const out = ok ? await exec(u.name, u.input) : { error: "INVALID_JSON" };
      results.push({ type: "tool_result", tool_use_id: u.id, content: JSON.stringify(out), ...(out && out.error ? { is_error: true } : {}) });
    }
    msgs.push({ role: "user", content: results });
  }
}

async function loopNvidia({ messages, system2, exec, emitText, newRound }) {
  const OpenAI = require("openai");
  const client = new OpenAI({ apiKey: process.env.NVIDIA_API_KEY, baseURL: "https://integrate.api.nvidia.com/v1" });
  const model = process.env.PINATIA_NVIDIA_MODEL || "nvidia/nemotron-3-ultra-550b-a55b";
  const msgs = [{ role: "system", content: `${STATIC}\n\n${system2}` }, ...messages.map((m) => ({ role: m.role, content: m.content }))];
  for (let round = 0; round < MAX_ROUNDS; round++) {
    newRound();
    const stream = await client.chat.completions.create({ model, messages: msgs, tools: toolsOpenAI(), tool_choice: "auto", stream: true, temperature: 0.3, max_tokens: 1024 });
    const calls = []; let text = "";
    for await (const chunk of stream) {
      const d = chunk.choices && chunk.choices[0] && chunk.choices[0].delta; if (!d) continue;
      if (d.content) { text += d.content; emitText(d.content); }
      (d.tool_calls || []).forEach((tc) => {
        const c = calls[tc.index] || (calls[tc.index] = { id: "", name: "", args: "" });
        if (tc.id) c.id = tc.id; if (tc.function && tc.function.name) c.name += tc.function.name; if (tc.function && tc.function.arguments) c.args += tc.function.arguments;
      });
    }
    const real = calls.filter(Boolean);
    if (!real.length) break;
    msgs.push({ role: "assistant", content: text || null, tool_calls: real.map((c, i) => ({ id: c.id || `call_${round}_${i}`, type: "function", function: { name: c.name, arguments: c.args || "{}" } })) });
    for (const [i, c] of real.entries()) {
      let input; try { input = JSON.parse(c.args || "{}"); } catch (e) { input = null; }
      const out = input ? await exec(c.name, input) : { error: "INVALID_JSON" };
      msgs.push({ role: "tool", tool_call_id: c.id || `call_${round}_${i}`, content: JSON.stringify(out) });
    }
  }
}

/* ---------------- handler ---------------- */
module.exports = async function handler(req, res) {
  if (req.method !== "POST") { res.statusCode = 405; res.setHeader("Allow", "POST"); return res.end(JSON.stringify({ error: "method_not_allowed" })); }
  const prov = provider();
  if (!prov) { res.statusCode = 503; res.setHeader("Content-Type", "application/json"); return res.end(JSON.stringify({ error: "not_configured" })); }
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "?").split(",")[0].trim();
  if (limited(ip)) { res.statusCode = 429; res.setHeader("Content-Type", "application/json"); return res.end(JSON.stringify({ error: "rate_limited" })); }

  const body = await readBody(req);
  const messages = cleanMessages(body.messages);
  if (!messages.length) { res.statusCode = 400; return res.end(JSON.stringify({ error: "no_messages" })); }
  const channel = body.channel === "voice" ? "voice" : "text";
  const state = T.sanitizeState(body.state);
  const now = new Date();
  const log = (o) => console.log(JSON.stringify(o));

  res.statusCode = 200;
  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  const emit = (ev) => { try { res.write(JSON.stringify(ev) + "\n"); } catch (e) {} };

  // Text streaming with a paragraph break between tool rounds (only after a finished sentence).
  let lastChar = "", roundHasText = false, anyText = false;
  const newRound = () => { roundHasText = false; };
  const emitText = (d) => {
    if (!d) return;
    if (!roundHasText && anyText && /[.!?…)]$/.test(lastChar)) emit({ type: "text", text: "\n\n" });
    roundHasText = true; anyText = true; lastChar = d.trim().slice(-1) || lastChar;
    emit({ type: "text", text: d });
  };

  // Guard 1: confirmation is enforced by the server.
  const tokenAtStart = state.stage === "awaiting_confirmation" ? state.token : null;
  const lastUser = [...messages].reverse().find((m) => m.role === "user");
  const yes = !!tokenAtStart && isYes(lastUser && lastUser.content);
  const extra = [];
  if (yes) {
    const r = T.run("place_order", { token: tokenAtStart }, { state, now, emit, allowPlace: true, log });
    if (r.ok) {
      const fin = await finalizePlacement(state, r, emit, log);
      extra.push(fin.ok ? `El pedido ${fin.id} YA está armado (total Bs ${fin.total}). Decile en una oración que toque el botón verde para enviarlo por WhatsApp. No llames place_order.` : `No se pudo registrar el pedido: ${fin.error}`);
    } else extra.push(`No se pudo enviar: ${r.error}`);
  } else if (state.stage === "placed" && state.placed) {
    extra.push(`Pedido ${state.placed.id} ya enviado. Si quiere otro pedido, empezá de nuevo; si pregunta por el estado, usá get_order_status.`);
  }

  const exec = async (name, input) => {
    const ctx = { state, now, emit, log, allowPlace: yes && state.token === tokenAtStart };
    const r = T.run(name, input, ctx);
    if (name === "place_order" && r.ok && r._placed) {
      const fin = await finalizePlacement(state, r, emit, log);
      if (!fin.ok) { state.stage = "awaiting_confirmation"; return { error: fin.error }; }
      return fin;
    }
    if (name === "place_order" && r.duplicate) return { ok: true, duplicate: true, id: r.id };
    if (name === "get_order_status" && r.track) {
      const st = await backend.trackOrder(r.track);
      if (st && st.code) { emit({ type: "track", url: backend.trackUrl(r.track), code: st.code }); return { id: st.code, status: st.status, service: st.service, store: st.store && st.store.name, events: st.events }; }
      return { id: r.id, note: "No pude consultar el estado en vivo. Ofrecé el botón para preguntarle al local." };
    }
    const { _placed, _entry, _backend, ...clean } = r;
    return clean;
  };

  try {
    const args = { messages, system2: live(state, now, extra), channel, exec, emitText, newRound };
    if (prov === "nvidia") await loopNvidia(args); else await loopAnthropic(args);
    if (!anyText) emit({ type: "text", text: yes && state.placed ? "¡Listo! Tocá el botón verde para enviarlo por WhatsApp 🎉" : "¿Te ayudo con algo más del pedido?" });
  } catch (e) {
    log({ evt: "pinatia_error", msg: String(e && e.message).slice(0, 300), status: e && e.status });
    emit({ type: "error", kind: e && (e.status === 401 || e.status === 403) ? "not_configured" : "upstream" });
  }
  emit({ type: "state", state });
  res.end();
};
module.exports.isYes = isYes;
module.exports.cleanMessages = cleanMessages;
