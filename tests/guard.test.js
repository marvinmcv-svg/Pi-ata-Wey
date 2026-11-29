"use strict";
/* Simulated-model tests for the agent loop: a fake Anthropic SDK replays scripted turns. */
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

const sdkPath = require.resolve("@anthropic-ai/sdk");
let script = [];
class FakeAnthropic {
  constructor() { this.beta = { messages: { stream: (params) => this._stream(params) } }; }
  _stream(params) {
    const step = script.shift() || { text: "ok", stop: "end_turn" };
    const handlers = {};
    return {
      on(ev, fn) { handlers[ev] = fn; return this; },
      async finalMessage() {
        if (step.text && handlers.text) handlers.text(step.text);
        const content = [];
        if (step.text) content.push({ type: "text", text: step.text });
        (step.tools || []).forEach(([name, input], i) => content.push({ type: "tool_use", id: `tu_${i}`, name, input: typeof input === "function" ? input(params) : input }));
        return { content, stop_reason: step.stop || (step.tools ? "tool_use" : "end_turn") };
      },
    };
  }
}
FakeAnthropic.APIError = class extends Error {};
require.cache[sdkPath] = { id: sdkPath, filename: sdkPath, loaded: true, exports: FakeAnthropic };
const handler = require(path.join("..", "api", "pinatia.js"));

async function call(messages, state) {
  process.env.ANTHROPIC_API_KEY = "test";
  const chunks = [];
  const res = { statusCode: 0, setHeader() {}, write(c) { chunks.push(c); }, end(c) { if (c) chunks.push(c); } };
  await handler({ method: "POST", headers: { "x-forwarded-for": `10.0.0.${Math.floor(Math.random() * 250)}` }, body: { messages, state } }, res);
  return chunks.join("").split("\n").filter(Boolean).map((l) => JSON.parse(l));
}
// Fill the cart and details so prepare_order succeeds at any hour: schedule is irrelevant if the branch is closed,
// so we only assert on the guard behaviour, which doesn't depend on the clock when prepare fails.
const filled = {
  cart: { "jamaica": 1 },
  order: { service: "pickup", name: "Ana", phone: "71234567", when: "asap" },
};

test("guard: the model cannot prepare and place in the same turn", async () => {
  script = [
    { tools: [["prepare_order", {}]] },
    { tools: [["place_order", () => ({ token: "0000000000000000" })]] },
    { text: "¡Confirmado!" },
  ];
  const evs = await call([{ role: "user", content: "mandalo" }], filled);
  assert.equal(evs.filter((e) => e.type === "order").length, 0);
  const st = evs.find((e) => e.type === "state").state;
  assert.notEqual(st.stage, "placed");
});

test("guard: an explicit 'sí' after the read-back places exactly one order, a second 'sí' reuses it", async (t) => {
  // Prepare in turn 1 (only works while the branch is open or with a valid scheduled time)
  script = [{ tools: [["prepare_order", {}]] }, { text: "¿Confirmás?" }];
  let evs = await call([{ role: "user", content: "listo, eso es todo" }], filled);
  let st = evs.find((e) => e.type === "state").state;
  if (st.stage !== "awaiting_confirmation") { t.skip("branch closed at test time; covered by tools.test.js with a fixed clock"); return; }
  script = [{ text: "¡Tocá el botón verde!" }];
  evs = await call([{ role: "user", content: "listo" }, { role: "assistant", content: "¿Confirmás?" }, { role: "user", content: "sí" }], st);
  const orders = evs.filter((e) => e.type === "order");
  assert.equal(orders.length, 1);
  assert.ok(orders[0].url.startsWith("https://wa.me/59176030200?text="));
  st = evs.find((e) => e.type === "state").state;
  assert.equal(st.stage, "placed");
  script = [{ text: "Ya está 🎉" }];
  evs = await call([{ role: "user", content: "sí" }], st);
  assert.equal(evs.filter((e) => e.type === "order").length, 0);
});

test("loop: text from separate tool rounds is split into paragraphs after a full sentence", async () => {
  script = [{ text: "Te busco eso.", tools: [["search_menu", { query: "tacos" }]] }, { text: "Tenemos tacos desde Bs 14." }];
  const evs = await call([{ role: "user", content: "tacos?" }], {});
  const text = evs.filter((e) => e.type === "text").map((e) => e.text).join("");
  assert.equal(text, "Te busco eso.\n\nTenemos tacos desde Bs 14.");
});
