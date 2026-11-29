/* Public backend config (UMD). The Supabase publishable key is safe to expose (RLS limits it).
 * Leave supabaseUrl empty to run without a backend: orders still go out via WhatsApp. */
(function (root) {
  "use strict";
  const PINATA_CONFIG = {
    supabaseUrl: "",
    supabaseKey: "",
    siteUrl: "https://pinatawey.vercel.app",
    trackPath: "/sigue-tu-pedido/",
  };
  if (typeof module === "object" && module.exports) module.exports = PINATA_CONFIG;
  else root.PINATA_CONFIG = PINATA_CONFIG;
})(typeof window !== "undefined" ? window : globalThis);
