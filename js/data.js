/* Piñata Wey · all site content + catalog().
 * Shared by the website (window.PINATA), the assistant's tools and the DB seed (module.exports).
 * Every fact carries its source. Collected 2026-11-28.
 *   OLA       = https://pinatawey.ola.click/products   (official digital menu: items, descriptions, prices, options)
 *   OLA_INFO  = https://pinatawey.ola.click/info       (address, service types, opening hours)
 *   SITE      = https://pinatawey.com/                 (slogan, WhatsApp, reservations, birthdays, maps link)
 *   RESERVAS  = https://pinatawey.com/reservas-pinata  (salón con AC / terraza, address "Calle Las Azucenas #123 - Barrio Equipetrol")
 *   IG        = https://www.instagram.com/pinatawey/   (followers, reels, captions)
 *   WANDERLOG = https://wanderlog.com/place/details/2829095 (Google / Tripadvisor ratings)
 * Anything not found publicly is listed in README → "Needs owner input" and is NOT on the site.
 */
(function (root) {
  "use strict";

  const PINATA = {
    name: "Piñata Wey",
    slogan: "Sin piñata no hay celebración", // SITE
    cheer: "¡Vamos a romperla!", // SITE + RESERVAS banner artwork
    tagline: "Somos una celebración del sabor auténtico mexicano.", // OLA (welcome text)
    city: "Santa Cruz de la Sierra",
    country: "Bolivia",

    config: {
      ordersWhatsapp: "59176030200", // OLA: "Pedir" button → api.whatsapp.com/send?phone=59176030200 ; also foodbooking "call us at +591 76030200"
      callCenter: "59178000428", // SITE: /whatsapp, /ver-menu, /cumple all redirect to wa.me/59178000428 ; RESERVAS footer "+59178000428"
      instagram: "https://www.instagram.com/pinatawey/",
      igHandle: "@pinatawey",
      igFollowers: "11.8K", // IG embed, 2026-11-28
      maps: "https://maps.app.goo.gl/zZutWVSNmRNYbNHJ9", // SITE "Ubicación y Horarios"
      geo: { lat: -17.76377459, lng: -63.19861496 }, // OLA map pin
      reservaSalon: "https://pinatawey.com/reserva-salon-5225", // RESERVAS
      reservaTerraza: "https://pinatawey.com/reserva-terraza-8271", // RESERVAS
      timezone: "America/La_Paz",
      currency: "Bs",
      currencyWords: "bolivianos",
      locale: "es-BO",
      phonePrefix: "591",
      phoneDigits: 8,
    },

    base: "tortillas de trigo o maíz, guisos mexicanos y salsas de la casa",

    /* Menu: OLA. `choices` = the option groups the digital menu asks for (OLA product dialogs). */
    menu: [
      { id: "picar", name: "Pica y comparte", emoji: "🧀", items: [
        { id: "nachos-supremos", name: "Nachos Supremos", price: 65, img: "nachos-supremos",
          desc: "Porción de nachos bañados con chile con carne, guacamole, crema agria, pico de gallo, queso mozzarella y cheddar." },
        { id: "medio-nachos", name: "½ Nachos Supremos", price: 40, img: "12-nachos-supremos",
          desc: "Media porción de nachos con chile con carne, guacamole, crema agria, pico de gallo, mozzarella y cheddar." },
        { id: "quesadillas", name: "Quesadillas con guiso", price: 39, img: "quesadillas-con-guiso",
          desc: "Quesadilla con guiso a elección.",
          choices: [{ key: "guiso", label: "Guiso", options: ["Carne asada", "Pastor", "Keperí", "Pollo", "Chicharrón", "Corazón de pollo"] }] },
        { id: "chile-con-carne", name: "Chile con Carne", price: 32, img: "chile-con-carne",
          desc: "Porción de chile con carne acompañada de nachos.",
          choices: [{ key: "picante", label: "¿Picante?", options: ["Sin picante", "Con picante"] }] },
      ] },
      { id: "tacos", name: "Tacos mexicanos", emoji: "🌮", items: [
        { id: "taco-autentico", name: "Taco Auténtico Mexicano", price: 14, img: "tacos-autenticos-mexicanos", star: true,
          desc: "Tortilla de trigo o maíz, guiso a elección, cebolla y cilantro. Con dos salsas aparte.",
          choices: [
            { key: "guiso", label: "Guiso", options: ["Carne asada", "Pollo", "Pastor", "Barbacha", "Chicharrón", "Deshebrada", "Chorizo"] },
            { key: "tortilla", label: "Tortilla", options: ["Maíz", "Trigo"] },
          ] },
      ] },
      { id: "especiales", name: "Tacos especiales", emoji: "🥑", items: [
        { id: "taco-cochinitas", name: "Taco de Cochinitas", price: 18, img: "cochinitas",
          desc: "Pierna de cerdo desmenuzada, queso, crema agria, cebolla encurtida, cilantro, cebollita verde y salsa de la casa.",
          choices: [{ key: "tortilla", label: "Tortilla", options: ["Maíz", "Trigo"] }] },
        { id: "taco-keperi", name: "Taco de Keperí", price: 18, img: "keperi",
          desc: "Tierno keperí, queso, chimichurri de la casa y pico de gallo." },
        { id: "taco-carne-especial", name: "Taco Carne Especial", price: 18,
          desc: "Carne asada, queso, cebolla asada, guacamole, crema agria y pico de gallo." },
        { id: "taco-pollo-especial", name: "Taco Pollo Especial", price: 18, img: "pollo-especial",
          desc: "Tiras de pollo a la plancha, crema agria, palta en rodajas, cilantro y pico de gallo." },
      ] },
      { id: "mariscos", name: "Tacos de mariscos", emoji: "🦐", items: [
        { id: "taco-camaron", name: "Taco de Camarón", price: 25, img: "camaron",
          desc: "Camarones al ajillo, crema agria, pico de gallo, lechuga y salsa de guacamole." },
        { id: "taco-calamar", name: "Taco de Calamar", price: 20, img: "calamar",
          desc: "Aros de calamar fritos, salsa roja de la casa y crema agria." },
        { id: "taco-surubi", name: "Taco de Surubí", price: 20, img: "surubi",
          desc: "Dados de chicharrón de surubí, crema agria, pico de gallo y rodajas de palta." },
      ] },
      { id: "tacopizza", name: "Taco Pizza", emoji: "🍕", items: [
        { id: "tp-asada", name: "Taco Pizza de Carne Asada", price: 55, img: "la-de-carne-asada", star: true,
          desc: "Tortilla de trigo, carne asada, salsa de tomate de la casa, mix de quesos, crema agria, guacamole, pico de gallo y nachos triturados. Con papas fritas." },
        { id: "tp-pastor", name: "Taco Pizza de Pastor", price: 55, img: "la-de-pastor",
          desc: "Tortilla de trigo, cerdo marinado, piña, guacamole, salsa negra picosita, mix de quesos y crema agria. Con papas fritas." },
        { id: "tp-cochinitas", name: "Taco Pizza de Cochinitas", price: 55, img: "la-de-cochinillas",
          desc: "Tortilla de trigo, pierna de cerdo desmenuzada agridulce, cebolla encurtida, cilantro, mix de quesos y cebollita verde. Con papas fritas." },
      ] },
      { id: "tortas", name: "Tortas del Chavo", emoji: "🥪", items: [
        { id: "torta-pinata", name: "Torta Piñata", price: 55, img: "torta-pinata", star: true,
          desc: "Pan de la casa, carne o pollo, guacamole, pico de gallo, chili con carne, nachos, huevo y queso. Con papas fritas o nachos.",
          choices: [{ key: "proteina", label: "Carne o pollo", options: ["Carne", "Pollo"] }, { key: "acomp", label: "Acompañamiento", options: ["Papas fritas", "Nachos"] }] },
        { id: "torta-chicharron", name: "Torta de Chicharrón", price: 55, img: "torta-de-chicharron",
          desc: "Pan de la casa, chicharrón de cerdo, queso, tomate, jalapeños y crema agria. Con papas fritas o nachos.",
          choices: [{ key: "acomp", label: "Acompañamiento", options: ["Papas fritas", "Nachos"] }] },
        { id: "torta-asada-chorizo", name: "Torta de Carne Asada y Chorizo", price: 55, img: "torta-de-carne-asada-y-chorizo",
          desc: "Pan de la casa, carne, chorizo, frijoles, cebolla salteada, guacamole, lechuga y queso. Con papas fritas o nachos.",
          choices: [{ key: "acomp", label: "Acompañamiento", options: ["Papas fritas", "Nachos"] }] },
        { id: "torta-cochinitas", name: "Torta de Cochinitas", price: 55, img: "torta-de-cochinitas",
          desc: "Pan de la casa, pierna de cerdo, crema agria, cilantro, cebollita verde y salsa de la casa. Con papas fritas o nachos.",
          choices: [{ key: "acomp", label: "Acompañamiento", options: ["Papas fritas", "Nachos"] }] },
      ] },
      { id: "burritos", name: "Burritos", emoji: "🌯", items: [
        { id: "burrito-mexicano", name: "Burrito Mexicano", price: 55, img: "burritos-mexicanos",
          desc: "2 tortillas de trigo, guiso a elección, queso, cilantro, chili con carne, guacamole y pico de gallo. Con nachos o papas fritas.",
          choices: [{ key: "acomp", label: "Acompañamiento", options: ["Nachos", "Papas fritas"] }] },
        { id: "burrito-camaron", name: "Burrito de Camarón", price: 69, img: "burrito-de-camaron",
          desc: "2 tortillas de trigo, camarones salteados en mantequilla y ajo, queso, lechuga, pico de gallo, palta y crema agria. Con nachos o papas fritas.",
          choices: [{ key: "acomp", label: "Acompañamiento", options: ["Nachos", "Papas fritas"] }] },
        { id: "burrito-calamar", name: "Burrito de Calamar", price: 65, img: "burrito-de-calamar",
          desc: "2 tortillas de trigo, calamar salteado en mantequilla y ajo, queso, aros de cebolla, lechuga, salsa roja de la casa y crema agria. Con nachos o papas fritas.",
          choices: [{ key: "acomp", label: "Acompañamiento", options: ["Nachos", "Papas fritas"] }] },
        { id: "burrito-vegetariano", name: "Burrito Vegetariano", price: 40, img: "burrito-vegetariano", veg: true,
          desc: "2 tortillas de trigo, zucchini, berenjena, pimentón, cilantro, pico de gallo, guacamole y queso. Con nachos o papas fritas.",
          choices: [{ key: "acomp", label: "Acompañamiento", options: ["Nachos", "Papas fritas"] }] },
      ] },
    ],

    /* OLA → "AGUAS FRESCAS Y SODAS" */
    drinks: [
      { id: "horchata", name: "Horchata ½ litro", price: 15, img: "horchata", desc: "Agua fresca de horchata, medio litro." },
      { id: "jamaica", name: "Jamaica ½ litro", price: 15, img: "jamaica", desc: "Agua fresca de jamaica, medio litro." },
      { id: "soda", name: "Soda línea Pepsi", price: 12, img: "sodas", desc: "Soda de la línea Pepsi." },
    ],

    /* OLA → "EXTRAS" */
    addons: [
      { id: "extras", name: "Extras", items: [
        { id: "porcion-nachos", name: "Porción de nachos", price: 10, img: "porcion-de-nachos" },
        { id: "porcion-papas", name: "Porción de papas fritas", price: 10, img: "porcion-de-papas-fritas" },
        { id: "salsa-extra", name: "Salsa extra", price: 5, img: "salsas-extras", desc: "Elegí tu salsa favorita." },
      ] },
    ],

    /* No weekly day promos, combos or monthly special are published right now (see README). */
    weekly: [],
    combos: [],
    special: null,

    branches: [
      { id: "equipetrol", name: "Equipetrol",
        address: "Calle Las Azucenas #123, Barrio Equipetrol", // RESERVAS (OLA lists "Las Azucenas 137-47")
        whatsapp: "59176030200",
        /* OLA_INFO "Horarios de atención" (0 = domingo). "24:00" = medianoche. */
        hours: {
          0: [["11:00", "15:00"], ["18:00", "23:00"]],
          1: [["11:00", "15:00"], ["18:00", "23:00"]],
          2: [["18:00", "23:00"]],
          3: [["18:00", "23:00"]],
          4: [["18:00", "24:00"]],
          5: [["11:00", "15:00"], ["17:00", "24:00"]],
          6: [["11:00", "15:00"], ["17:00", "24:00"]],
        },
        services: ["delivery", "pickup", "dine_in"], // OLA_INFO "A domicilio / Para llevar" + RESERVAS (salón, terraza)
        maps: "https://maps.app.goo.gl/zZutWVSNmRNYbNHJ9" },
    ],

    delivery: "Delivery a domicilio y para llevar desde Equipetrol. El menú digital indica entrega gratuita.", // OLA_INFO "A domicilio · Entrega gratuita."

    spaces: [ // RESERVAS
      { id: "salon", name: "Salón con aire acondicionado", img: "assets/img/sala.webp", href: "https://pinatawey.com/reserva-salon-5225" },
      { id: "terraza", name: "Terraza", img: "assets/img/terraza.webp", href: "https://pinatawey.com/reserva-terraza-8271" },
    ],

    ratings: [ // WANDERLOG (aggregated from Google / Tripadvisor), 2026-11-28
      { src: "Google", score: "4,6", count: "1.964 reseñas" },
      { src: "Tripadvisor", score: "4,9", count: "316 reseñas" },
    ],

    facts: [
      "Piñata Wey es un restaurante y bar de comida mexicana en Barrio Equipetrol, Santa Cruz de la Sierra (Calle Las Azucenas #123).",
      "Hay salón con aire acondicionado y terraza; las reservas se hacen en pinatawey.com o por WhatsApp.",
      "Los cumpleaños se festejan en Piñata Wey: escribí por WhatsApp para pedir las sorpresas de cumple.",
      "Los tacos vienen con tortilla de maíz o de trigo y dos salsas aparte.",
      "El menú digital ofrece delivery a domicilio y para llevar, e indica entrega gratuita.",
      "No tenemos información de alérgenos: hay que consultarlo directamente con el local.",
    ],

    story: {
      eyebrow: "La casa de la fiesta",
      title: "Sin piñata no hay <span class=\"hl\">celebración</span>",
      paragraphs: [
        "Somos una celebración del sabor auténtico mexicano en pleno Equipetrol: tortillas de maíz, guisos de la casa, salsas que pican lo justo y un salón lleno de color.",
        "Vení con la banda, ponete el sombrero y festejá lo que sea: un cumple, un viernes o simplemente que hay tacos. ¡Vamos a romperla!",
      ],
      video: "assets/video/cumple",
    },

    reels: [ // IG
      { src: "assets/video/no-solo-mires", caption: "No solo mires 🤤", url: "https://www.instagram.com/p/DbzeaV-i3xn/" },
      { src: "assets/video/cumple", caption: "¿Cumpleaños a la vista? 👀🎉", url: "https://www.instagram.com/p/Db327KlCreJ/" },
      { src: "assets/video/tirame-un-grito", caption: "Si necesitás algo, tirame un grito", url: "https://www.instagram.com/p/DdUuwPsCkAu/" },
      { src: "assets/video/meseros", caption: "¿Por qué los meseros hacen eso?", url: "https://www.instagram.com/p/DdPyjwRiCEP/" },
      { src: "assets/video/comentario-200", caption: "Huguito y la banda 🌮", url: "https://www.instagram.com/p/DdKAPWMCsxl/" },
    ],
  };

  const ALL_ITEMS = () => {
    const out = [];
    PINATA.menu.forEach((c) => c.items.forEach((i) => out.push({ ...i, kind: "main", cat: c.id })));
    PINATA.drinks.forEach((i) => out.push({ ...i, kind: "drink", cat: "bebidas" }));
    PINATA.addons.forEach((g) => g.items.forEach((i) => out.push({ ...i, kind: i.id.startsWith("salsa") ? "sauce" : "side", cat: g.id })));
    return out;
  };

  /* id → { id, name, price, kind, cat, desc, veg, hot, img, choices } */
  PINATA.catalog = () => {
    const cat = {};
    ALL_ITEMS().forEach((i) => {
      cat[i.id] = { id: i.id, name: i.name, price: i.price, kind: i.kind, cat: i.cat, desc: i.desc || "",
        veg: !!i.veg, hot: !!i.hot, star: !!i.star, img: i.img || null, choices: i.choices || null };
    });
    return cat;
  };

  /* Cart keys: "<id>" or "<id>~<opt>~<opt>" (options in the order of `choices`). */
  PINATA.parseKey = (key) => {
    const [id, ...opts] = String(key).split("~");
    return { id, opts };
  };
  PINATA.keyLabel = (key) => {
    const { id, opts } = PINATA.parseKey(key);
    const it = PINATA.catalog()[id];
    if (!it) return key;
    return opts.length ? `${it.name} (${opts.join(", ")})` : it.name;
  };
  PINATA.validKey = (key) => {
    const { id, opts } = PINATA.parseKey(key);
    const it = PINATA.catalog()[id];
    if (!it) return false;
    if (!opts.length) return true;
    if (!it.choices || opts.length > it.choices.length) return false;
    return opts.every((o, i) => it.choices[i].options.includes(o));
  };

  if (typeof module === "object" && module.exports) module.exports = PINATA;
  else root.PINATA = PINATA;
})(typeof window !== "undefined" ? window : globalThis);
