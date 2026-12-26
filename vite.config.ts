/// <reference types="vitest/config" />
import { fileURLToPath, URL } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

import pkg from "./package.json" with { type: "json" };

/**
 * Basis-Pfad: "/" für lokal und spätere eigene Domain (Cloudflare),
 * "/<repo>/" für die GitHub-Pages-Vorschau (setzt der Workflow via BASE_PATH).
 */
const base = process.env.BASE_PATH ?? "/";

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // neue Version erst auf Knopfdruck, siehe src/services/app-update.ts
      registerType: "prompt",
      injectRegister: false,
      includeAssets: ["icons/favicon-32.png", "icons/apple-touch-icon-180.png", "icons/header-icon-64.png"],
      manifest: {
        name: "7MOVEUP",
        short_name: "7MOVEUP",
        description: "Personal fitness planner and workout log",
        id: base,
        start_url: base,
        scope: base,
        display: "standalone",
        orientation: "portrait",
        lang: "de",
        background_color: "#0B0B0C",
        theme_color: "#0B0B0C",
        icons: [
          { src: "icons/app-icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/app-icon-512.png", sizes: "512x512", type: "image/png" },
        ],
      },
      workbox: {
        // wasm = Barcode-Erkennung: lädt im Hintergrund mit und geht danach auch offline
        globPatterns: ["**/*.{js,css,html,png,svg,woff2,webmanifest,wasm}"],
        navigateFallback: "index.html",
        // der Serverteil antwortet selbst (worker/)
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "worker/**/*.test.ts"],
  },
});
