import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      injectRegister: "script",
      workbox: {
        globPatterns: ["**/*.{js,mjs,css,html,woff2,svg,png,webp,webmanifest}"],
        cleanupOutdatedCaches: true,
      },
      manifest: {
        name: "Dhavin OS",
        short_name: "Dhavin OS",
        start_url: "/",
        theme_color: "#faf9f5",
        background_color: "#faf9f5",
        display: "standalone",
        icons: [192, 512].map((size) => ({
          src: "/icon-" + size + ".png",
          type: "image/png",
          sizes: size + "x" + size,
        })),
      },
    }),
  ],
  preview: {
    headers: {
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "Permissions-Policy": "camera=(), geolocation=(), microphone=(self)",
      "Content-Security-Policy":
        "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    },
  },
});
