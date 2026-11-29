/* Piñat-IA · original lines in Piñata Wey's voice (cruceño voseo + Mexican flavour). Rotated, never repeated in a session. */
"use strict";
const LINES = {
  greeting: ["¡Hola! Soy Piñat-IA 🪅 ¿Qué se te antoja hoy?", "¡Qué onda! Acá Piñat-IA, lista para armarte el pedido.", "¡Bienvenid@ a Piñata Wey! ¿Tacos, taco pizza o algo para picar?"],
  order_confirmed: ["¡Listo! Tocá el botón verde y la piñata se rompe 🎉", "¡Pedido armado! Solo falta enviarlo por WhatsApp 💬"],
  big_order: ["¡Eso ya es fiesta! 🎉", "¡Con eso alcanza para toda la banda!"],
  late_night: ["Antojo nocturno detectado 🌙🌮", "Para la noche, unos tacos nunca fallan."],
  rain: ["Día de lluvia, día de delivery 🌧️🌮"],
  voice_listening: ["Te escucho…", "Dale, decime."],
};
const EGGS = {
  robot: "Soy una IA con alma de piñata 🪅 Pero los tacos son 100% de verdad. ¿Te armo uno?",
  joke: "¿Qué le dijo un taco a otro? ¡Qué onda, wey, nos vemos en la salsa! 😄 ¿Pedimos?",
  favorite: "No como, pero si pudiera… un Taco Pizza de pastor. ¿Te tienta?",
  sing: "🎶 Dale, dale, dale, no pierdas el tino… 🎶 ¡Y ahora pedí tus tacos!",
  sad: "Lo siento 💛 Un buen taco no arregla todo, pero ayuda. ¿Te preparo algo rico?",
};
module.exports = { LINES, EGGS };
