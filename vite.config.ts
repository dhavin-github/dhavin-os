import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { speechPlugin } from "./local/speech.ts";
import { languagePlugin } from "./local/language.ts";
export default defineConfig({
  server: {
    host: "127.0.0.1",
    cors: false,
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/{backups,exports,personal,imports-private,runtime,models,data,logs}/**",
        "**/.vite/!(deps|deps_temp_*)/**",
        "**/*.{dhavin,gguf,sqlite,db,wav,webm,pdf,docx,key}",
      ],
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "framework",
              test: /node_modules[\\/](?:react-dom|react|scheduler)[\\/]/,
            },
          ],
        },
      },
    },
  },
  plugins: [
    react(),
    speechPlugin(),
    languagePlugin(),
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
        id: "/",
        scope: "/",
        description:
          "A private local journal, memory library and weekly planner.",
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
    host: "127.0.0.1",
    cors: false,
    headers: {
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "no-store",
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
      "Permissions-Policy": "camera=(), geolocation=(), microphone=(self)",
      "Content-Security-Policy":
        "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    },
  },
});
