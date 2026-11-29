# Piñata Wey · sitio web + Piñat-IA

Sitio de **Piñata Wey**, restaurante y bar mexicano en Barrio Equipetrol, Santa Cruz de la Sierra.
*Sin piñata no hay celebración. ¡Vamos a romperla!*

## Stack

- Static site with **no build step**: `index.html`, `css/styles.css`, `js/app.js`.
- **All content lives in `js/data.js`**: the menu, prices, hours, WhatsApp numbers and reels. Every fact has a source comment. The site, the assistant and any future DB seed read the same `catalog()`, so they always agree on ids and prices.
- **Piñat-IA**, the AI ordering assistant: a Vercel serverless function at `api/pinatia.js`. It streams NDJSON and runs deterministic tools from `api/_tools.js`.
- `sigue-tu-pedido/`: public order-tracking page. It turns on once a Supabase backend is configured.
- Node ≥ 20, `npm test` (node:test, 23 tests).

## Features

- Promo ticker. A header with a pill menu that turns into a solid bar on scroll and recolours over light banners. Phone header with a burger menu.
- **Hero carousel with 5 banners**: tacos Bs 14, Taco Pizza Bs 55, Nachos Supremos Bs 65 with the "No solo mires" reel, a birthday banner, and Torta Piñata Bs 55. It has autoplay, swipe, keyboard and dot controls, a reduced-motion mode, and a WhatsApp QR card.
- "¿Cómo querés tu pedido?" box (delivery / pickup / booking) with live **open / closed** status in the La Paz timezone.
- Favourites rail, ratings strip, and a full **menu** with tabs and an **options picker** (filling, tortilla, side).
- Cumples & reservas: indoor room with AC or terrace, linked to their own booking pages.
- Reels, the local section with per-day hours, the story, the Instagram grid and the footer.
- **4-step WhatsApp funnel** with a live phone preview. Delivery and pickup orders go to **7603-0200**; bookings and questions go to **7800-0428**.
- Shared cart (`localStorage`) that the assistant edits live. **Mi Pedido** keeps the last 3 orders on the device.

## Piñat-IA (assistant)

| Event | Client does |
|---|---|
| `text` | streamed bubble (bold + lists) |
| `cart` | replaces the site cart (drawer, badge, mobile bar, funnel) |
| `options` | quick-reply chips |
| `readback` | order summary + "Sí, confirmar / Cambiar algo" |
| `location` | "📍 Compartir mi ubicación" button |
| `order` | green "Enviar por WhatsApp" card (+ tracking when there's a backend) |
| `track` / `handoff` | tracking / talk-to-a-person buttons |
| `state` / `error` | persists state / friendly error |

Guards: the **server** places the order only after an explicit "sí" to the read-back, checked against the token taken at the start of the turn. The model never computes money: every total comes from the tools. Links travel only as buttons (`https://wa.me/…`).

Voice: Web Speech API. It has push-to-talk and hands-free mode, barge-in, the es-BO voice, "Bs 55" spoken as "55 bolivianos", and a screen wake lock.

### Environment variables (Vercel → Settings → Environment Variables, then redeploy)

| Variable | Purpose |
|---|---|
| `ANTHROPIC_API_KEY` | Claude key (default provider) |
| `PINATIA_MODEL` / `PINATIA_VOICE_MODEL` | optional overrides (default `claude-sonnet-5-5` / `claude-haiku-5-5`) |
| `NVIDIA_API_KEY` | alternative: NVIDIA NIM |
| `PINATIA_NVIDIA_MODEL` | NIM model (must support tool calling) |
| `PINATIA_PROVIDER` | forces `anthropic` or `nvidia` |

Without a key the chat shows a "coming soon" message and offers WhatsApp, so the site can go live without one.

**Teaching it new words:** search the function logs for `{"evt":"pinatia_miss"}`, add the word to `SYNONYMS` in `api/_tools.js`, and add a test.

## Running locally

```bash
npm install
```

```bash
npm test
```

```bash
npx vercel dev
```

## Updating content

Edit `js/data.js`: prices, items, hours, numbers. If you change a price shown in a hero banner, also update the banner text in `index.html`. Reels: `assets/video/<slug>.mp4` + `.webp` (540×960, no audio, ≤12 s).

## Needs owner input (not on the site because it isn't public)

- **Taco Tuesday / all-you-can-eat tacos**: only third-party sites (Wanderlog) mention it. If it's still running, send the day, price and conditions so it goes in `weekly` and in the ticker.
- **Bar / drinks menu**: the digital menu only lists aguas frescas and sodas. The cocktails, beers and margaritas, with prices, are missing.
- **Address**: the website says *Calle Las Azucenas #123*, while OlaClick says *Las Azucenas 137-47*. Confirm which one is correct.
- **Hours**: OlaClick was used (e.g. Thu 18:00–midnight). Google shows slightly different hours.
- **Delivery**: the digital menu says "entrega gratuita". Confirm the coverage area and the minimum order.
- **Payment methods** (cash, QR, card), **allergens**, and the **fillings for the Burrito Mexicano** and sides for tacos especiales / de mariscos.
- Which birthday **surprises** are included.
- Photo of **Taco Carne Especial**: the one on OlaClick shows egg-and-chorizo tacos, so a typographic card is shown instead.

## Roadmap

- **Backend (Supabase)**: orders, CRM, `place_order`/`track_order` RPCs, and the `/admin` backoffice (live kanban board, 86 items, reports). The site and assistant already call those RPCs when `js/config.js` has `supabaseUrl` + the publishable key, and fall back to WhatsApp otherwise.
- Payments by QR in the chat, rewards ("every 10 tacos…"), and the WhatsApp Business API.
