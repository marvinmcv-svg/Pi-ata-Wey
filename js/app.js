/* Piñata Wey · site logic (vanilla, no build step) */
(function () {
  "use strict";

  const P = window.PINATA;
  const CFG = window.PINATA_CONFIG || {};
  const CAT = P.catalog();
  const C = P.config;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => `${C.currency} ${Number(n).toLocaleString(C.locale, { maximumFractionDigits: 2 })}`;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
  const BRANCH = P.branches[0];
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };
  const imgSrc = (img) => (img ? `assets/img/menu/${img}.webp` : null);
  const initials = (name) => name.replace(/^(Taco|Torta|Burrito) (de |Pizza de )?/i, "").slice(0, 10);

  /* ================= time & open status (restaurant timezone) ================= */
  function nowLocal() {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: C.timezone, weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
    const g = (t) => parts.find((p) => p.type === t).value;
    const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(g("weekday"));
    const h = Number(g("hour")) % 24;
    return { day, min: h * 60 + Number(g("minute")), hhmm: `${String(h).padStart(2, "0")}:${g("minute")}` };
  }
  const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  const fmtT = (t) => (t === "24:00" ? "medianoche" : t);
  function status(b = BRANCH, n = nowLocal()) {
    const today = b.hours[n.day] || [];
    for (const [o, c] of today) {
      const om = toMin(o), cm = toMin(c);
      if (n.min >= om && n.min < cm) return cm - n.min <= 30 ? { k: "soon", label: `Cierra a las ${fmtT(c)}`, open: true } : { k: "open", label: `Abierto hasta ${fmtT(c)}`, open: true };
    }
    // after-midnight tail of yesterday is not needed (closes at 24:00 at the latest)
    const next = today.find(([o]) => toMin(o) > n.min);
    if (next) return { k: "later", label: `Abre hoy a las ${next[0]}`, open: false };
    for (let i = 1; i <= 7; i++) {
      const d = (n.day + i) % 7; const h = b.hours[d];
      if (h && h.length) return { k: "closed", label: i === 1 ? `Volvemos mañana a las ${h[0][0]}` : `Volvemos el ${DAYS[d].toLowerCase()} a las ${h[0][0]}`, open: false };
    }
    return { k: "closed", label: "Cerrado", open: false };
  }
  function paintStatus() {
    const s = status();
    const dotCls = s.k === "open" ? "dot" : s.k === "soon" ? "dot dot--amber" : "dot dot--off";
    $$("[data-openpill]").forEach((el) => (el.innerHTML = `<span class="${dotCls}"></span><span>${s.open ? "Abierto ahora" : "Cerrado ahora"}</span>`));
    $$("[data-statusline]").forEach((el) => (el.innerHTML = `<span class="${dotCls}"></span><span>${s.open ? `<b>Abierto ahora</b> · ${esc(s.label.toLowerCase())}` : esc(s.label)}</span>`));
    const np = $("#nowpill"); if (np) np.innerHTML = `<span class="${dotCls}"></span>${nowLocal().hhmm} en Santa Cruz · <b>${s.open ? "abierto" : "cerrado"}</b>`;
    renderLocal(s);
  }

  /* ================= toast ================= */
  let toastT;
  function toast(html) {
    const t = $("#toast"); t.innerHTML = html; t.classList.add("on");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 2600);
  }

  /* ================= cart (shared with the assistant) ================= */
  let cart = sanitizeCart(store.get("pw_cart", {}));
  function sanitizeCart(c) {
    const out = {};
    Object.entries(c || {}).forEach(([k, q]) => { if (P.validKey(k)) out[k] = Math.max(1, Math.min(50, Math.round(Number(q) || 1))); });
    return out;
  }
  const cartLines = () => Object.entries(cart).map(([key, qty]) => { const { id } = P.parseKey(key); const it = CAT[id]; return { key, qty, it, label: P.keyLabel(key), total: it.price * qty }; });
  const cartTotal = () => cartLines().reduce((a, l) => a + l.total, 0);
  const cartCount = () => Object.values(cart).reduce((a, b) => a + b, 0);
  function setCart(next, { silent } = {}) {
    cart = sanitizeCart(next); store.set("pw_cart", cart);
    renderCart(); renderMini(); updateWa();
    if (!silent) bumpCount();
  }
  function addToCart(key, qty = 1) {
    const next = { ...cart }; next[key] = (next[key] || 0) + qty; setCart(next);
    toast(`<span>🌮</span> <span><b>${esc(P.keyLabel(key))}</b> al pedido</span>`);
  }
  function bumpCount() { $$("[data-count]").forEach((b) => { b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump"); }); }
  function renderCart() {
    const n = cartCount();
    $$("[data-count]").forEach((b) => { b.textContent = n; b.hidden = !n; });
    $("#mbarcart").textContent = n ? `${n} · ${money(cartTotal())}` : "0";
    const body = $("#cartbody");
    const lines = cartLines();
    body.innerHTML = lines.length ? lines.map((l) => `
      <div class="cline">
        ${l.it.img ? `<img src="${imgSrc(l.it.img)}" alt="" width="56" height="56" loading="lazy">` : `<span class="ph">🌮</span>`}
        <div><b>${esc(l.label)}</b><small>${money(l.it.price)} c/u</small></div>
        <div class="qty"><button type="button" data-q="-1" data-key="${esc(l.key)}" aria-label="Quitar uno">−</button><span>${l.qty}</span><button type="button" data-q="1" data-key="${esc(l.key)}" aria-label="Agregar uno">+</button></div>
      </div>`).join("") : `<div class="empty"><img src="assets/img/logo-160.webp" alt="" width="120" height="120"><p><b>Tu piñata está vacía</b><br>Sumá unos tacos y la rompemos 🎉</p><a class="btn btn--sm" href="#menu" data-close-cart>Ver menú</a></div>`;
    $("#carttotal").textContent = money(cartTotal());
    $("#cartgo").disabled = !lines.length;
  }
  function changeQty(key, d) {
    const next = { ...cart }; next[key] = (next[key] || 0) + d;
    if (next[key] <= 0) delete next[key];
    setCart(next, { silent: true });
  }

  /* drawer + modal plumbing */
  let lastFocus = null;
  function openCart() { lastFocus = document.activeElement; $("#cart").classList.add("on"); $("#cart").setAttribute("aria-hidden", "false"); $("#scrim").classList.add("on"); setTimeout(() => $("#cart .xbtn").focus(), 50); syncBars(); }
  function closeCart() { $("#cart").classList.remove("on"); $("#cart").setAttribute("aria-hidden", "true"); $("#scrim").classList.remove("on"); if (lastFocus) lastFocus.focus(); syncBars(); }

  /* ================= options modal (guiso, tortilla…) ================= */
  let optItem = null, optSel = [];
  function askOptions(id) {
    const it = CAT[id]; if (!it) return;
    if (!it.choices) return addToCart(id);
    optItem = it; optSel = it.choices.map(() => null);
    $("#opt-title").textContent = `${it.name} · ${money(it.price)}`;
    $("#opt-desc").textContent = it.desc;
    $("#opt-groups").innerHTML = it.choices.map((g, gi) => `<div class="grp"><span>${esc(g.label)}</span><div class="chips">${g.options.map((o) => `<button type="button" data-g="${gi}" aria-pressed="false">${esc(o)}</button>`).join("")}</div></div>`).join("");
    lastFocus = document.activeElement;
    $("#optmodal").classList.add("on"); $("#optmodal").setAttribute("aria-hidden", "false"); $("#scrim").classList.add("on");
    setTimeout(() => { const b = $("#opt-groups button"); b && b.focus(); }, 60);
  }
  function closeOpt() { $("#optmodal").classList.remove("on"); $("#optmodal").setAttribute("aria-hidden", "true"); if (!$("#cart").classList.contains("on")) $("#scrim").classList.remove("on"); if (lastFocus) lastFocus.focus(); }
  $("#opt-groups").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-g]"); if (!b) return;
    const gi = Number(b.dataset.g);
    $$(`button[data-g="${gi}"]`, $("#opt-groups")).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    optSel[gi] = b.textContent;
  });
  $("#opt-ok").addEventListener("click", () => {
    const missing = optSel.findIndex((v) => !v);
    if (missing >= 0) { toast(`Elegí <b>${esc(optItem.choices[missing].label.toLowerCase())}</b>`); return; }
    const key = [optItem.id, ...optSel].join("~"); closeOpt(); addToCart(key);
  });

  /* ================= ticker ================= */
  function renderTicker() {
    const icon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 15a9 9 0 0 1 18 0z"/><path d="M7 12l1 1M12 10v1M16 12l-1 1"/></svg>`;
    const s = status();
    const items = [
      `Tacos auténticos desde <b>${money(14)}</b> · maíz o trigo`,
      `Taco Pizza de asada, pastor o cochinitas <b>${money(55)}</b>`,
      `¿Cumple a la vista? <b>Festejalo en Piñata Wey</b> 🎉`,
      `${s.open ? "<b>Abierto ahora</b>" : esc(s.label)} · Pedí por WhatsApp <b>7603-0200</b>`,
    ].map((t) => `<span class="ticker__item">${icon}<span>${t}</span></span>`).join("");
    $("#ticker").innerHTML = items + items.replace(/<span class="ticker__item">/g, '<span class="ticker__item" aria-hidden="true">');
  }

  /* ================= header ================= */
  const hdr = $("#hdr");
  function onScroll() {
    const tick = parseInt(getComputedStyle(document.documentElement).getPropertyValue("--tick"), 10) || 48;
    const solid = scrollY > tick;
    hdr.classList.toggle("solid", solid);
    hdr.classList.toggle("on-light", !solid && slides[cur] && slides[cur].dataset.tone === "light");
    syncBars();
  }
  const mp = $("#mpanel");
  function toggleMpanel(open) {
    if (open) { mp.hidden = false; requestAnimationFrame(() => mp.classList.add("open")); $("#burger").setAttribute("aria-expanded", "true"); setTimeout(() => $(".mpanel__close").focus(), 60); }
    else { mp.classList.remove("open"); $("#burger").setAttribute("aria-expanded", "false"); setTimeout(() => (mp.hidden = true), 450); }
  }
  $("#burger").addEventListener("click", () => toggleMpanel(true));

  /* ================= hero carousel ================= */
  const hero = $(".hero");
  const slides = $$(".slide", hero);
  const dots = $(".dots", hero);
  let cur = 0, timer = null, paused = false, heroVisible = true;
  dots.innerHTML = slides.map((s, i) => `<button type="button" role="tab" aria-label="${esc(s.getAttribute("aria-label"))}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}"></button>`).join("");
  function go(i) {
    cur = (i + slides.length) % slides.length;
    slides.forEach((s, k) => { const on = k === cur; s.classList.toggle("is-active", on); s.inert = !on; s.toggleAttribute("inert", !on); });
    $$("button", dots).forEach((d, k) => { d.setAttribute("aria-selected", String(k === cur)); d.tabIndex = k === cur ? 0 : -1; });
    const light = slides[cur].dataset.tone === "light";
    hdr.classList.toggle("on-light", light && !hdr.classList.contains("solid"));
    hero.classList.toggle("light-active", light);
    playHeroVideo();
  }
  function playHeroVideo() {
    slides.forEach((s, k) => $$("video", s).forEach((v) => {
      if (k === cur && heroVisible && !reduced) { if (!v.src && v.dataset.src) v.src = v.dataset.src; v.play().catch(() => {}); } else v.pause();
    }));
  }
  function start() { stop(); if (!reduced && !paused) timer = setInterval(() => go(cur + 1), 6500); }
  function stop() { clearInterval(timer); timer = null; }
  dots.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; go($$("button", dots).indexOf(b)); start(); });
  dots.addEventListener("keydown", (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { go(cur + (e.key === "ArrowRight" ? 1 : -1)); $$("button", dots)[cur].focus(); start(); } });
  hero.addEventListener("mouseenter", () => { paused = true; stop(); });
  hero.addEventListener("mouseleave", () => { paused = false; start(); });
  hero.addEventListener("focusin", () => { paused = true; stop(); });
  hero.addEventListener("focusout", () => { paused = false; start(); });
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
  let tx = null;
  hero.addEventListener("touchstart", (e) => (tx = e.touches[0].clientX), { passive: true });
  hero.addEventListener("touchend", (e) => { if (tx == null) return; const dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 50) { go(cur + (dx < 0 ? 1 : -1)); start(); } tx = null; });
  new IntersectionObserver(([en]) => { heroVisible = en.isIntersecting; playHeroVideo(); }, { threshold: 0.2 }).observe(hero);
  const qr = $("#qrcard");
  if (sessionStorage.getItem("pw_qr_off")) qr.remove(); else $("button", qr).addEventListener("click", () => { sessionStorage.setItem("pw_qr_off", "1"); qr.remove(); });

  /* ================= order box ================= */
  let intent = "delivery";
  $("#orderbox .seg").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-intent]"); if (!b) return;
    intent = b.dataset.intent; $$("#orderbox .seg button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  });
  $("#orderbox").addEventListener("submit", (e) => { e.preventDefault(); startFunnel(intent, cartCount() ? 2 : intent === "reserva" ? 2 : 2); });

  /* ================= favourites rail ================= */
  function renderFavs() {
    const favIds = ["taco-autentico", "tp-asada", "nachos-supremos", "torta-pinata", "burrito-mexicano", "taco-cochinitas", "quesadillas", "taco-surubi", "tp-pastor", "burrito-vegetariano"];
    const tags = { "taco-autentico": "La estrella", "tp-asada": "Solo acá", "nachos-supremos": "Para compartir", "torta-pinata": "La de la casa", "burrito-vegetariano": "Sin carne", "taco-surubi": "Del Oriente" };
    $("#favrail").innerHTML = favIds.map((id) => CAT[id]).filter(Boolean).map((it) => `
      <article class="fav">
        <div class="fav__img"><img src="${imgSrc(it.img)}" alt="${esc(it.name)}" width="600" height="600" loading="lazy">${tags[it.id] ? `<span class="fav__tag">${esc(tags[it.id])}</span>` : ""}</div>
        <div class="fav__body"><h3>${esc(it.name)}</h3><span class="fav__price">${money(it.price)}</span><button class="plus" type="button" data-add="${it.id}" aria-label="Agregar ${esc(it.name)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button></div>
      </article>`).join("");
    const rail = $("#favrail");
    const arrows = () => { $("[data-rail='-1']").hidden = rail.scrollLeft < 10; $("[data-rail='1']").hidden = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 10; };
    rail.addEventListener("scroll", arrows, { passive: true }); arrows();
    $$("[data-rail]").forEach((b) => b.addEventListener("click", () => rail.scrollBy({ left: Number(b.dataset.rail) * rail.clientWidth * 0.8, behavior: "smooth" })));
  }

  /* ================= proof ================= */
  function renderProof() {
    const r = P.ratings;
    $("#proof").innerHTML = [
      ...r.map((x) => `<div class="proof__item reveal"><b>${esc(x.score)}</b><span class="stars" aria-hidden="true">★★★★★</span><span>${esc(x.src)} · ${esc(x.count)}</span></div>`),
      `<div class="proof__item reveal"><b>${esc(C.igFollowers)}</b><span>seguidores en Instagram</span></div>`,
      `<div class="proof__item reveal"><b>7</b><span>guisos para tu taco</span></div>`,
    ].join("");
  }

  /* ================= menu ================= */
  /* Display groups: the 3 taco categories of the digital menu are shown together under "Tacos". */
  const GROUPS = [
    { id: "tacos", name: "Tacos", emoji: "🌮", cats: ["tacos", "especiales", "mariscos"] },
    { id: "tacopizza", name: "Taco Pizza", emoji: "🍕", cats: ["tacopizza"] },
    { id: "tortas", name: "Tortas del Chavo", emoji: "🥪", cats: ["tortas"] },
    { id: "burritos", name: "Burritos", emoji: "🌯", cats: ["burritos"] },
    { id: "picar", name: "Pica y comparte", emoji: "🧀", cats: ["picar"] },
    { id: "bebidas", name: "Aguas frescas y sodas", emoji: "🥤", cats: [] },
  ];
  const groupOf = (id) => GROUPS.find((g) => g.id === id || g.cats.includes(id));
  let tab = "tacos";
  function renderTabs() {
    $("#tabs").innerHTML = GROUPS.map((g) => `<button class="tab" type="button" role="tab" data-cat="${g.id}" aria-selected="${g.id === tab}"><span aria-hidden="true">${g.emoji}</span>${esc(g.name)}</button>`).join("");
  }
  function itemRow(it) {
    const tags = [it.star ? `<span class="tag tag--star">Favorito</span>` : "", it.veg ? `<span class="tag tag--veg">Sin carne</span>` : "", it.choices ? `<span class="tag">A elección</span>` : ""].join("");
    const pic = it.img ? `<span class="mitem__img"><img src="${imgSrc(it.img)}" alt="" width="84" height="84" loading="lazy"></span>` : `<span class="mitem__img mitem__img--type" aria-hidden="true">${esc(initials(it.name))}</span>`;
    return `<li class="mitem">${pic}<div><h3>${esc(it.name)} ${tags}</h3><p>${esc(it.desc)}</p></div>
      <div class="mitem__end"><span class="mitem__price"><small>${C.currency}</small> ${it.price}</span><button class="plus" type="button" data-add="${it.id}" aria-label="Agregar ${esc(it.name)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button></div></li>`;
  }
  function renderMenu() {
    const g = groupOf(tab);
    const items = g.id === "bebidas" ? P.drinks.map((d) => CAT[d.id]) : P.menu.filter((c) => g.cats.includes(c.id)).flatMap((c) => c.items.map((i) => CAT[i.id]));
    const list = $("#menulist"); list.classList.add("clamped");
    list.innerHTML = items.map(itemRow).join("");
    const more = $("#menumore"); more.textContent = `Ver los ${items.length} ↓`; more.hidden = items.length <= 6;
    $$("#tabs .tab").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.cat === tab)));
  }
  function setTab(id) { const g = groupOf(id); if (g) { tab = g.id; renderMenu(); } }
  $("#tabs").addEventListener("click", (e) => { const b = e.target.closest(".tab"); if (b) setTab(b.dataset.cat); });
  $("#menumore").addEventListener("click", () => $("#menulist").classList.remove("clamped"));
  function renderAddons() {
    const chip = (it) => `<button class="chip" type="button" data-add="${it.id}">${esc(it.name)} <b>${money(it.price)}</b><i aria-hidden="true">+</i></button>`;
    $("#addons").innerHTML = `
      <div class="acard reveal"><h3>Aguas frescas y sodas 🥤</h3><div class="chips">${P.drinks.map((d) => chip(CAT[d.id])).join("")}</div></div>
      <div class="acard reveal"><h3>Extras 🍟🥑🌶</h3><div class="chips">${P.addons[0].items.map((d) => chip(CAT[d.id])).join("")}</div></div>`;
  }

  /* ================= fiesta / reels / story / feed ================= */
  function renderSpaces() {
    $("#spaces").innerHTML = P.spaces.map((s) => `
      <a class="space reveal" href="${esc(s.href)}" target="_blank" rel="noopener">
        <img src="${esc(s.img)}" alt="${esc(s.name)} de Piñata Wey" width="1400" height="788" loading="lazy">
        <div class="space__txt"><div><span>Reservá en</span><h3>${esc(s.name)}</h3></div><span class="btn btn--accent btn--sm">Reservar ↗</span></div>
      </a>`).join("");
  }
  function renderReels() {
    $("#reelrail").innerHTML = P.reels.map((r) => `
      <a class="reel" href="${esc(r.url)}" target="_blank" rel="noopener" aria-label="Ver en Instagram: ${esc(r.caption)}">
        <video data-src="${esc(r.src)}.mp4" poster="${esc(r.src)}.webp" muted playsinline loop preload="none"></video>
        <figcaption><span>${esc(r.caption)}</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/></svg></figcaption>
      </a>`).join("");
    $$("[data-reels]").forEach((b) => b.addEventListener("click", () => { const r = $("#reelrail"); r.scrollBy({ left: Number(b.dataset.reels) * r.clientWidth * 0.7, behavior: "smooth" }); }));
  }
  function renderStory() {
    const s = P.story;
    $("#story").innerHTML = `<p class="eyebrow">${esc(s.eyebrow)}</p><h2 class="display" id="story-title">${s.title}</h2>${s.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}
      <img class="romperla" src="assets/brand/vamos-a-romperla.webp" alt="¡Vamos a romperla! Piñata Wey" width="1325" height="466" loading="lazy">`;
  }
  function renderFeed() {
    const tiles = [
      ["assets/hero/platter-2.webp", "https://www.instagram.com/p/DdIMUSMlI4q/", "Mesa llena de tacos, quesadilla y nachos"],
      ["assets/video/cumple.webp", "https://www.instagram.com/p/Db327KlCreJ/", "Cumpleaños en Piñata Wey"],
      ["assets/hero/platter-0.webp", "https://www.instagram.com/p/DdIMUSMlI4q/", "Cliente con sombrero en Piñata Wey"],
      ["assets/video/no-solo-mires.webp", "https://www.instagram.com/p/DbzeaV-i3xn/", "No solo mires"],
      ["assets/video/tirame-un-grito.webp", "https://www.instagram.com/p/DdUuwPsCkAu/", "Tirame un grito"],
      ["assets/hero/platter-1.webp", "https://www.instagram.com/p/DdIMUSMlI4q/", "Mi nuevo lugar feliz"],
      ["assets/video/meseros.webp", "https://www.instagram.com/p/DdPyjwRiCEP/", "Los meseros de Piñata Wey"],
      ["assets/video/comentario-200.webp", "https://www.instagram.com/p/DdKAPWMCsxl/", "Huguito en Piñata Wey"],
    ];
    $("#feed").innerHTML = tiles.map(([src, url, alt]) => `<a href="${url}" target="_blank" rel="noopener"><img src="${src}" alt="${esc(alt)}" width="540" height="540" loading="lazy"></a>`).join("");
  }

  /* ================= local ================= */
  function renderLocal(s = status()) {
    const n = nowLocal();
    const spill = { open: "spill--open", soon: "spill--soon", later: "spill--later", closed: "spill--closed" }[s.k];
    const rows = [1, 2, 3, 4, 5, 6, 0].map((d) => `<tr class="${d === n.day ? "today" : ""}"><td>${DAYS[d]}${d === n.day ? " · hoy" : ""}</td><td>${(BRANCH.hours[d] || []).map(([o, c]) => `${o}–${fmtT(c)}`).join(" · ") || "Cerrado"}</td></tr>`).join("");
    $("#loccard").innerHTML = `
      <span class="spill ${spill}"><span class="${s.k === "open" ? "dot" : s.k === "soon" ? "dot dot--amber" : "dot dot--off"}"></span>${esc(s.label)}</span>
      <h3>Piñata Wey ${esc(BRANCH.name)}</h3>
      <p style="margin:0">${esc(BRANCH.address)}, ${esc(P.city)}</p>
      <table class="hours" aria-label="Horarios de atención"><tbody>${rows}</tbody></table>
      <div class="loc__links">
        <a class="btn btn--sm" href="${esc(BRANCH.maps)}" target="_blank" rel="noopener">Cómo llegar ↗</a>
        <a class="btn btn--whatsapp btn--sm" href="https://wa.me/${C.ordersWhatsapp}" target="_blank" rel="noopener">Pedidos 7603-0200</a>
        <a class="btn btn--outline btn--sm" href="https://wa.me/${C.callCenter}" target="_blank" rel="noopener">Reservas 7800-0428</a>
      </div>`;
    $("#foothours").innerHTML = `Mar–mié 18:00–23:00 · Jue 18:00–medianoche · Vie–sáb 11:00–15:00 y 17:00–medianoche · Dom–lun 11:00–15:00 y 18:00–23:00<br>${esc(BRANCH.address)}, ${esc(P.city)}, Bolivia · © ${new Date().getFullYear()} Piñata Wey`;
  }

  /* ================= funnel ================= */
  const F = { step: 1, need: null, when: "asap", ref: null };
  function startFunnel(need, step) {
    if (need) setNeed(need);
    goStep(F.need ? Math.max(2, step || 2) : 1);
    const sec = $("#pedido"); sec.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
  }
  function setNeed(n) {
    F.need = n; F.ref = null;
    $$("#funnel .opt").forEach((o) => o.setAttribute("aria-pressed", String(o.dataset.need === n)));
    const isOrder = n === "delivery" || n === "pickup";
    $$("#funnel [data-only]").forEach((el) => {
      const o = el.dataset.only;
      el.hidden = !(o === n || (o === "order" && isOrder) || (o === "delivery" && n === "delivery"));
    });
    updateWa();
  }
  function goStep(s) {
    F.step = s;
    $$("#funnel .fstep").forEach((el) => el.classList.toggle("on", Number(el.dataset.step) === s));
    $$("#steps li").forEach((li, i) => { li.classList.toggle("on", i + 1 === s); li.classList.toggle("done", i + 1 < s); });
    $("#fback").hidden = s === 1;
    $("#fnext").hidden = s === 1;
    $("#fnext").textContent = s === 4 ? (F.need === "delivery" || F.need === "pickup" ? "Enviar por WhatsApp →" : "Abrir WhatsApp →") : "Siguiente →";
    $("#fnext").className = s === 4 ? "btn btn--whatsapp" : "btn btn--accent";
    $("#fnext").style.marginLeft = "auto";
    if (s === 2) { renderMini(); renderPicker(); }
    if (s === 4) { $("#review").textContent = waText(); $("#fsuccess").innerHTML = ""; $("#ferr2").textContent = ""; }
    updateWa();
  }
  $("#funnel .opts").addEventListener("click", (e) => { const b = e.target.closest(".opt"); if (!b) return; setNeed(b.dataset.need); goStep(2); });
  $("#fback").addEventListener("click", () => goStep(Math.max(1, F.step - 1)));
  $("#fnext").addEventListener("click", () => {
    if (F.step === 2 && (F.need === "delivery" || F.need === "pickup") && !cartCount()) { toast("Sumá algo a tu pedido primero 🌮"); return; }
    if (F.step === 3) { const err = validateInfo(); $("#ferr").textContent = err || ""; if (err) return; }
    if (F.step === 4) return sendFunnel();
    goStep(F.step + 1);
  });
  $("#timechips").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-when]"); if (!b) return;
    F.when = b.dataset.when; $$("#timechips button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    $("#f-time").hidden = F.when !== "later"; if (F.when === "later") $("#f-time").focus();
    updateWa();
  });
  $("#funnel").addEventListener("input", updateWa);
  const val = (id) => ($(id).value || "").trim();
  function normPhone(v) {
    let d = String(v || "").replace(/\D/g, "");
    if (d.startsWith(C.phonePrefix) && d.length === C.phonePrefix.length + C.phoneDigits) d = d.slice(C.phonePrefix.length);
    return d.length === C.phoneDigits && /^[67]/.test(d) ? d : null;
  }
  function validateInfo() {
    if (!val("#f-name")) return "Decinos tu nombre.";
    if (!normPhone(val("#f-phone"))) return "Poné tu WhatsApp de 8 dígitos (ej.: 7XXXXXXX).";
    if (F.need === "delivery" && !val("#f-address")) return "Necesitamos tu dirección para el delivery.";
    if ((F.need === "delivery" || F.need === "pickup") && F.when === "later") {
      const t = val("#f-time"); if (!t) return "Elegí la hora.";
      const n = nowLocal(); if (toMin(t) <= n.min) return "Esa hora ya pasó: elegí una más tarde.";
      const ok = (BRANCH.hours[n.day] || []).some(([o, c]) => toMin(t) >= toMin(o) && toMin(t) < toMin(c));
      if (!ok) return "A esa hora estamos cerrados. Mirá los horarios abajo.";
    }
    return null;
  }
  function renderMini() {
    const m = $("#minicart"); if (!m) return;
    const lines = cartLines();
    m.innerHTML = lines.length ? lines.map((l) => `<div class="mini__line"><span>${esc(l.label)}</span><span class="mini__qty"><button type="button" data-q="-1" data-key="${esc(l.key)}" aria-label="Quitar uno">−</button>${l.qty}<button type="button" data-q="1" data-key="${esc(l.key)}" aria-label="Agregar uno">+</button> <b>${money(l.total)}</b></span></div>`).join("")
      + `<div class="mini__total"><span>Total</span><b>${money(cartTotal())}</b></div>` : `<p style="margin:0;opacity:.75">Tu pedido está vacío. Sumá algo acá abajo o desde el menú.</p>`;
  }
  function renderPicker() {
    const ids = ["taco-autentico", "tp-asada", "tp-pastor", "nachos-supremos", "medio-nachos", "quesadillas", "torta-pinata", "burrito-mexicano", "taco-cochinitas", "taco-surubi", "horchata", "jamaica", "soda", "porcion-papas"];
    $("#picker").innerHTML = ids.map((id) => CAT[id]).map((it) => `<button class="chip" type="button" data-add="${it.id}">${esc(it.name)} <b>${money(it.price)}</b><i aria-hidden="true">+</i></button>`).join("");
  }
  const SVC = { delivery: "Delivery", pickup: "Para llevar", reserva: "Reserva", consulta: "Consulta" };
  function waText(code, trackUrl) {
    const n = F.need || "delivery"; const L = [];
    if (n === "delivery" || n === "pickup") {
      L.push(`¡Hola Piñata Wey! 🌮 Quiero hacer un pedido`, `*${SVC[n]}*${code ? ` · Pedido *${code}*` : ""}`, "");
      cartLines().forEach((l) => L.push(`${l.qty}× ${l.label} — ${money(l.total)}`));
      L.push("", `*Total: ${money(cartTotal())}*`);
    } else if (n === "reserva") {
      L.push(`¡Hola Piñata Wey! 🎉 Quiero reservar`, `📅 ${val("#f-date") || "fecha a confirmar"} · 👥 ${val("#f-guests") || "?"} personas`, `📍 ${val("#f-space")}`, `🎈 ${val("#f-occasion")}`);
    } else {
      L.push(`¡Hola Piñata Wey! 👋 Tengo una consulta:`, val("#f-question") || "…");
    }
    L.push("");
    if (val("#f-name")) L.push(`👤 ${val("#f-name")}`);
    if (val("#f-phone")) L.push(`📱 ${val("#f-phone")}`);
    if (n === "delivery" && val("#f-address")) L.push(`🏠 ${val("#f-address")}${val("#f-ref") ? ` (ref.: ${val("#f-ref")})` : ""}`);
    if (n === "delivery" || n === "pickup") L.push(`🕐 ${F.when === "later" && val("#f-time") ? `Para las ${val("#f-time")}` : "Lo antes posible"}`);
    if (val("#f-note")) L.push(`📝 ${val("#f-note")}`);
    if (trackUrl) L.push("", `Seguí tu pedido: ${trackUrl}`);
    return L.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  function updateWa() { const p = $("#wapreview"); if (p) p.textContent = F.need ? waText() : "Hola Piñata Wey 👋"; }
  const waNumber = () => (F.need === "delivery" || F.need === "pickup" ? C.ordersWhatsapp : C.callCenter);
  function rid() { return (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)); }
  function localCode() { const A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; let s = "PW-"; for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)]; return s; }
  const DB_ERR = {
    store_paused: "El local pausó los pedidos por un rato. Probá en unos minutos o escribinos.",
    delivery_unavailable: "El delivery no está disponible ahora. ¿Lo pasás a recoger?",
    pickup_unavailable: "Para llevar no está disponible ahora.",
    invalid_phone: "Revisá tu número de WhatsApp.",
    missing_address: "Falta tu dirección.",
    rate_limited: "Recibimos varios pedidos de este número. Esperá unos minutos.",
    customer_blocked: "No pudimos registrar el pedido. Escribinos por WhatsApp.",
  };
  async function recordOrder() {
    if (!CFG.supabaseUrl || !CFG.supabaseKey) return { offline: true };
    F.ref = F.ref || `web-${rid()}`;
    const items = cartLines().map((l) => ({ id: P.parseKey(l.key).id, qty: l.qty, notes: P.parseKey(l.key).opts.join(", ") || null }));
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 6000);
    try {
      const r = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/place_order`, {
        method: "POST", signal: ctrl.signal,
        headers: { "Content-Type": "application/json", apikey: CFG.supabaseKey, Authorization: `Bearer ${CFG.supabaseKey}` },
        body: JSON.stringify({ payload: { client_ref: F.ref, channel: "web", store: BRANCH.id, service: F.need, customer_name: val("#f-name"), customer_phone: normPhone(val("#f-phone")), address: val("#f-address") || null, reference: val("#f-ref") || null, scheduled_for: F.when === "later" ? val("#f-time") : null, notes: val("#f-note") || null, items } }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { const code = String(j.message || j.code || ""); const so = code.match(/^sold_out:(.+)$/); return { error: so ? `Se nos acabó ${so[1]} 😢. Cambialo y probá de nuevo.` : DB_ERR[code] || null, offline: !DB_ERR[code] && !so }; }
      return j;
    } catch (e) { return { offline: true }; } finally { clearTimeout(t); }
  }
  let sending = false;
  async function sendFunnel() {
    if (sending) return; sending = true; $("#fnext").disabled = true;
    const isOrder = F.need === "delivery" || F.need === "pickup";
    let code = null, track = null;
    if (isOrder) {
      const res = await recordOrder();
      if (res.error) { $("#ferr2").textContent = res.error; sending = false; $("#fnext").disabled = false; return; }
      if (res.ok && res.code) { code = res.code; track = `${CFG.siteUrl}${CFG.trackPath}?t=${res.tracking_token}`; }
      else code = localCode();
      saveHistory({ id: code, at: Date.now(), branch: BRANCH.id, service: F.need, cart: { ...cart }, track: res.tracking_token || null });
    }
    const url = `https://wa.me/${waNumber()}?text=${encodeURIComponent(waText(code, track))}`;
    window.open(url, "_blank", "noopener");
    $("#fsuccess").innerHTML = `<div class="success" style="margin-top:18px"><span>${isOrder ? "Tu pedido" : "Tu mensaje"}</span><b>${esc(code || "¡Listo!")}</b><p>Se abrió WhatsApp con todo listo. Solo tocá enviar 💬</p>
      <div class="ctas" style="justify-content:center"><a class="btn btn--whatsapp" href="${esc(url)}" target="_blank" rel="noopener">Abrir WhatsApp de nuevo</a>${track ? `<a class="btn btn--ghost" href="${esc(track)}">📍 Seguir mi pedido</a>` : ""}</div></div>`;
    sending = false; $("#fnext").disabled = false;
  }
  function saveHistory(entry) { const h = store.get("pw_history", []); h.unshift(entry); store.set("pw_history", h.slice(0, 3)); }

  /* ================= lazy videos + reveal ================= */
  function lazyVideos() {
    const io = new IntersectionObserver((ens) => ens.forEach((en) => {
      const v = en.target; if (v.closest(".hero")) return;
      if (en.isIntersecting && en.intersectionRatio >= 0.35 && !reduced) { if (!v.src) v.src = v.dataset.src; v.play().catch(() => {}); } else v.pause();
    }), { threshold: [0, 0.35, 0.6] });
    $$("video[data-src]").forEach((v) => io.observe(v));
  }
  function reveals() {
    if (reduced || !("IntersectionObserver" in window)) { $$(".reveal").forEach((e) => e.classList.add("in")); return; }
    const io = new IntersectionObserver((ens) => ens.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }), { threshold: 0.12 });
    $$(".reveal").forEach((e) => io.observe(e));
  }
  function confetti() {
    const cols = ["#db2a7d", "#efde00", "#52b19e", "#8839c3", "#f7eada"];
    $("#confetti").innerHTML = Array.from({ length: 26 }, (_, i) => `<i style="left:${(i * 37) % 100}%;top:${(i * 53) % 100}%;background:${cols[i % 5]};--r:${(i * 47) % 180}deg;animation-delay:${(i % 7) * -1}s;opacity:${0.35 + (i % 4) * 0.12}"></i>`).join("");
  }

  /* ================= mobile bar / fab visibility ================= */
  let footVis = false, heroVis = true, funnelVis = false;
  function syncBars() {
    const chatOpen = $("#chat").classList.contains("on"), cartOpen = $("#cart").classList.contains("on");
    $("#mbar").classList.toggle("hide", heroVis || funnelVis || footVis || chatOpen || cartOpen);
    $("#aifab").classList.toggle("hide", footVis || chatOpen);
  }
  function watchBars() {
    const mk = (el, fn) => new IntersectionObserver(([en]) => { fn(en.isIntersecting); syncBars(); }, { threshold: 0.05 }).observe(el);
    mk(hero, (v) => (heroVis = v)); mk($("#pedido"), (v) => (funnelVis = v)); mk($(".foot"), (v) => (footVis = v));
  }

  /* ================= global clicks ================= */
  document.addEventListener("click", (e) => {
    const t = e.target;
    const add = t.closest("[data-add]"); if (add) { e.preventDefault(); askOptions(add.dataset.add); return; }
    const q = t.closest("[data-q]"); if (q) { changeQty(q.dataset.key, Number(q.dataset.q)); return; }
    const tb = t.closest("[data-tab]"); if (tb) setTab(tb.dataset.tab);
    if (t.closest("[data-open-cart]")) { openCart(); }
    if (t.closest("[data-close-cart]")) closeCart();
    if (t.closest("[data-close-opt]")) closeOpt();
    if (t.closest("[data-open-chat]")) openChat();
    if (t.closest("[data-close-chat]")) closeChat();
    if (t.closest("[data-close-mpanel]")) toggleMpanel(false);
    const fn = t.closest("[data-funnel]"); if (fn) { e.preventDefault(); startFunnel(fn.dataset.funnel, 2); }
    const st = t.closest("[data-start]"); if (st) { e.preventDefault(); startFunnel(cartCount() ? "delivery" : null, cartCount() ? 2 : 1); }
    if (t.id === "scrim") { closeCart(); closeOpt(); }
    // footer: one <details> open at a time on desktop, click-outside closes
    if (!t.closest("#footgroups")) $$("#footgroups details[open]").forEach((d) => (d.open = false));
  });
  $$("#footgroups details").forEach((d) => d.addEventListener("toggle", () => { if (d.open && innerWidth > 860) $$("#footgroups details").forEach((o) => { if (o !== d) o.open = false; }); }));
  $("#cartgo").addEventListener("click", () => { closeCart(); startFunnel(F.need === "pickup" ? "pickup" : "delivery", 2); });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if ($("#optmodal").classList.contains("on")) return closeOpt();
    if ($("#cart").classList.contains("on")) return closeCart();
    if ($("#chat").classList.contains("on")) return closeChat();
    if (mp.classList.contains("open")) toggleMpanel(false);
  });

  /* =====================================================================
     Piñat-IA · chat client (NDJSON stream from /api/pinatia)
     ===================================================================== */
  const AI_URL = "/api/pinatia";
  const log = $("#chatlog");
  let chatMsgs = [];
  let aiState = (() => { try { return JSON.parse(sessionStorage.getItem("pw_ai_state") || "null"); } catch (e) { return null; } })() || {};
  let busy = false, greeted = false;
  try { chatMsgs = JSON.parse(sessionStorage.getItem("pw_chat") || "[]").slice(-20); } catch (e) { chatMsgs = []; }
  const saveChat = () => { try { sessionStorage.setItem("pw_chat", JSON.stringify(chatMsgs.slice(-20))); sessionStorage.setItem("pw_ai_state", JSON.stringify(aiState)); } catch (e) {} };

  function md(s) {
    const lines = esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(^|\s)\*(\S[^*]*?)\*(?=\s|$|[.,!?])/g, "$1<b>$2</b>").split("\n");
    let html = "", inList = false;
    lines.forEach((l) => {
      const m = l.match(/^\s*(?:[-•*]|\d+[.)])\s+(.*)$/);
      if (m) { if (!inList) { html += "<ul>"; inList = true; } html += `<li>${m[1]}</li>`; }
      else { if (inList) { html += "</ul>"; inList = false; } if (l.trim()) html += `<p>${l}</p>`; }
    });
    return html + (inList ? "</ul>" : "");
  }
  function bubble(role, text) { const d = document.createElement("div"); d.className = `msg msg--${role}`; d.innerHTML = md(text); log.appendChild(d); scrollLog(); return d; }
  const scrollLog = () => (log.scrollTop = log.scrollHeight);
  function chips(opts) {
    const d = document.createElement("div"); d.className = "qr";
    opts.slice(0, 4).forEach((o) => { const b = document.createElement("button"); b.type = "button"; b.textContent = o; b.addEventListener("click", () => { d.remove(); sendChat(o); }); d.appendChild(b); });
    log.appendChild(d); scrollLog(); return d;
  }
  function card(html, cls = "") { const d = document.createElement("div"); d.className = `ccard ${cls}`; d.innerHTML = html; log.appendChild(d); scrollLog(); return d; }
  const okWa = (u) => typeof u === "string" && u.startsWith("https://wa.me/");
  const okTrack = (u) => { try { const x = new URL(u, location.href); return x.pathname === CFG.trackPath && /^[0-9a-f-]{36}$/i.test(x.searchParams.get("t") || ""); } catch (e) { return false; } };

  function greet() {
    if (greeted) return; greeted = true;
    if (chatMsgs.length) { chatMsgs.forEach((m) => bubble(m.role === "user" ? "user" : "bot", m.content)); return; }
    bubble("bot", "¡Hola! Soy **Piñat-IA** 🪅, la que te arma el pedido de Piñata Wey en un toque. ¿Qué se te antoja?");
    const hist = store.get("pw_history", []);
    chips([...(hist.length ? ["🌮 Lo de siempre"] : []), "¿Qué me recomendás?", "Quiero pedir", "¿Están abiertos?", "Opciones sin carne"]);
  }
  function openChat() { $("#chat").classList.add("on"); $("#chat").setAttribute("aria-hidden", "false"); document.body.classList.add("chat-open"); greet(); setTimeout(() => $("#chatinput").focus(), 80); syncBars(); }
  function closeChat() { $("#chat").classList.remove("on"); $("#chat").setAttribute("aria-hidden", "true"); document.body.classList.remove("chat-open"); stopVoice(); syncBars(); }
  $("#chatform").addEventListener("submit", (e) => { e.preventDefault(); const v = $("#chatinput").value.trim(); if (v) { $("#chatinput").value = ""; sendChat(v); } });

  function errorBubble(kind) {
    const msg = { soon: "Estoy calentando la plancha 🛠️ Muy pronto voy a poder tomar tu pedido. Mientras tanto, pedí por WhatsApp:", rate: "Uy, muchas preguntas seguidas 😅 Esperá un minuto y seguimos.", net: "Se cortó la conexión 📶 Probá de nuevo o pedí directo:" }[kind] || "Algo salió mal. Probá de nuevo:";
    const d = bubble("bot", msg);
    d.insertAdjacentHTML("beforeend", `<p style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap"><a class="btn btn--sm" href="#menu" data-close-chat>Ver menú</a><a class="btn btn--sm btn--whatsapp" href="#pedido" data-close-chat data-start>Pedir por WhatsApp</a></p>`);
  }

  async function sendChat(text, opts = {}) {
    if (busy) return; busy = true;
    if (text === "🌮 Lo de siempre") text = "🌮";
    bubble("user", text);
    chatMsgs.push({ role: "user", content: text }); saveChat();
    const typing = document.createElement("div"); typing.className = "msg msg--bot typing"; typing.innerHTML = "<i></i><i></i><i></i>"; log.appendChild(typing); scrollLog();
    setVoice("thinking");
    const state = { ...aiState, cart: { ...cart }, history: store.get("pw_history", []) };
    let botEl = null, botText = "", cartCard = null, spoken = "";
    try {
      const r = await fetch(AI_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: chatMsgs.slice(-16), state, channel: opts.voice ? "voice" : "text" }) });
      if (!r.ok || !r.body) {
        typing.remove(); chatMsgs.pop(); saveChat();
        errorBubble(r.status === 429 ? "rate" : [503, 404, 501, 405].includes(r.status) ? "soon" : "net");
        busy = false; setVoice("idle"); return;
      }
      const reader = r.body.getReader(); const dec = new TextDecoder(); let buf = "";
      const handle = (ev) => {
        if (ev.type === "text") {
          if (typing.isConnected) typing.remove();
          if (!botEl) botEl = bubble("bot", "");
          botText += ev.text; spoken += ev.text; botEl.innerHTML = md(botText); scrollLog();
        } else if (ev.type === "cart") {
          setCart(ev.cart || {}, { silent: false });
          const html = `<h4>Tu pedido</h4>${cartLines().map((l) => `<div class="row"><span>${l.qty}× ${esc(l.label)}</span><b>${money(l.total)}</b></div>`).join("") || "<p style='margin:0'>Vacío</p>"}<div class="row tot"><span>Total</span><b>${money(cartTotal())}</b></div>`;
          if (cartCard && cartCard.isConnected) cartCard.innerHTML = html; else cartCard = card(html);
          botEl = null; botText = "";
        } else if (ev.type === "options") { chips(ev.options || []); }
        else if (ev.type === "readback") {
          const s = ev.summary || {};
          card(`<h4>Confirmá tu pedido</h4>${(s.lines || []).map((l) => `<div class="row"><span>${l.qty}× ${esc(l.name)}</span><b>${money(l.total)}</b></div>`).join("")}<div class="row tot"><span>Total</span><b>${money(s.total || 0)}</b></div>
            <p style="margin:8px 0 0;font-size:.85rem">${esc(s.service || "")} · ${esc(s.when || "")}${s.address ? ` · ${esc(s.address)}` : ""}<br>${esc(s.name || "")} · ${esc(s.phone || "")}</p>`);
          chips(["Sí, confirmar ✅", "Cambiar algo"]); botEl = null; botText = "";
        } else if (ev.type === "location") {
          const d = card(`<button class="btn btn--block" type="button">📍 Compartir mi ubicación</button>`);
          $("button", d).addEventListener("click", () => {
            if (!navigator.geolocation) return toast("Tu navegador no comparte ubicación");
            navigator.geolocation.getCurrentPosition((pos) => { aiState = { ...aiState, order: { ...(aiState.order || {}), location: { lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6) } } }; saveChat(); d.remove(); sendChat("📍 Ubicación compartida"); },
              () => toast("No pudimos leer tu ubicación"), { enableHighAccuracy: true, timeout: 10000 });
          });
        } else if (ev.type === "order") {
          if (!okWa(ev.url)) return;
          const tr = ev.track && okTrack(ev.track) ? `<a class="btn btn--block btn--sm btn--dark" href="${esc(ev.track)}">📍 Seguir mi pedido</a>` : "";
          card(`<h4>Pedido ${esc(ev.id)} listo 🎉</h4><p style="margin:0">Total ${money(ev.total)} · ${esc(ev.branch || "")}</p><a class="btn btn--block btn--whatsapp" href="${esc(ev.url)}" target="_blank" rel="noopener">Enviar por WhatsApp a Piñata Wey</a>${tr}`, "ccard--ok");
          if (ev.entry) saveHistory(ev.entry);
          botEl = null; botText = "";
        } else if (ev.type === "track") { if (okTrack(ev.url)) card(`<a class="btn btn--block btn--sm" href="${esc(ev.url)}">📍 Seguir mi pedido ${esc(ev.code || "")}</a>`); }
        else if (ev.type === "handoff") { if (okWa(ev.url)) card(`<a class="btn btn--block btn--sm btn--whatsapp" href="${esc(ev.url)}" target="_blank" rel="noopener">Hablar con una persona</a>`); }
        else if (ev.type === "state") { aiState = ev.state || {}; saveChat(); }
        else if (ev.type === "error") { if (typing.isConnected) typing.remove(); errorBubble(ev.kind === "not_configured" ? "soon" : "net"); }
      };
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i; while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line) { try { handle(JSON.parse(line)); } catch (e) {} } }
      }
      if (buf.trim()) { try { handle(JSON.parse(buf)); } catch (e) {} }
      if (typing.isConnected) typing.remove();
      const all = $$(".msg--bot", log).slice(-3).map((x) => x.textContent).join("\n");
      chatMsgs.push({ role: "assistant", content: spoken.trim() || all.slice(-600) || "…" }); saveChat();
      if (opts.voice && spoken.trim()) speak(spoken); else setVoice("idle");
    } catch (e) {
      if (typing.isConnected) typing.remove(); chatMsgs.pop(); saveChat(); errorBubble("net"); setVoice("idle");
    }
    busy = false;
  }

  /* ---------- voice (Web Speech API) ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const mic = $("#micbtn"); let rec = null, listening = false, wakeLock = null;
  function setVoice(s) { mic.dataset.state = s; const t = { idle: "Tocá el micro y hablá", listening: "Escuchando…", thinking: "Pensando…", speaking: "Hablando… tocá para interrumpir" }[s]; $("#voicestatus").textContent = t; }
  if (SR) {
    mic.hidden = false; $("#voicebar").hidden = false;
    mic.addEventListener("click", () => {
      if (speechSynthesis.speaking) { speechSynthesis.cancel(); setVoice("idle"); }
      if (listening) { rec && rec.stop(); return; }
      listen();
    });
  }
  async function listen() {
    try { if ("wakeLock" in navigator && !wakeLock) wakeLock = await navigator.wakeLock.request("screen"); } catch (e) {}
    rec = new SR(); rec.lang = "es-BO"; rec.interimResults = true; rec.maxAlternatives = 1;
    let final = "";
    rec.onresult = (e) => { let interim = ""; for (const r of e.results) { if (r.isFinal) final = r[0].transcript; else interim += r[0].transcript; } $("#chatinput").value = final || interim; };
    rec.onerror = (e) => { listening = false; setVoice("idle"); if (e.error === "not-allowed") bubble("bot", "No tengo permiso para el micrófono 🎙️ Igual podés escribirme acá."); };
    rec.onend = () => { listening = false; const t = $("#chatinput").value.trim(); if (t) { $("#chatinput").value = ""; sendChat(t, { voice: true }); } else setVoice("idle"); };
    try { rec.start(); listening = true; setVoice("listening"); } catch (e) { try { rec.lang = "es-419"; rec.start(); listening = true; setVoice("listening"); } catch (e2) {} }
  }
  function speak(text) {
    if (!("speechSynthesis" in window)) return setVoice("idle");
    const clean = text.replace(/https?:\/\/\S+/g, "").replace(/[*_#>`]/g, "").replace(/\p{Extended_Pictographic}/gu, "").replace(/Bs\.?\s?(\d+(?:[.,]\d+)?)/g, "$1 bolivianos").trim();
    if (!clean) return setVoice("idle");
    const u = new SpeechSynthesisUtterance(clean); u.lang = "es-BO";
    const vs = speechSynthesis.getVoices(); u.voice = vs.find((v) => v.lang === "es-BO") || vs.find((v) => /es[-_](419|US|MX|AR)/.test(v.lang)) || vs.find((v) => v.lang.startsWith("es")) || null;
    u.onend = () => { setVoice("idle"); if ($("#handsfree").checked && $("#chat").classList.contains("on")) listen(); };
    setVoice("speaking"); speechSynthesis.speak(u);
  }
  function stopVoice() { try { rec && rec.abort(); } catch (e) {} try { speechSynthesis.cancel(); } catch (e) {} listening = false; setVoice("idle"); if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; } }

  /* ================= boot ================= */
  renderTicker(); renderFavs(); renderProof(); renderTabs(); renderMenu(); renderAddons(); renderSpaces(); renderReels(); renderStory(); renderFeed(); confetti();
  renderCart(); paintStatus(); setNeed(null); F.need = null; goStep(1);
  go(0); start(); onScroll(); watchBars(); lazyVideos(); reveals();
  addEventListener("scroll", onScroll, { passive: true });
  setInterval(() => { paintStatus(); }, 60000);
  window.addEventListener("storage", (e) => { if (e.key === "pw_cart") { cart = sanitizeCart(store.get("pw_cart", {})); renderCart(); } });
})();
