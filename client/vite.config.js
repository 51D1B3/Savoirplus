import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.js",
      registerType: "prompt",
      includeAssets: ["icons/icon-192.png", "icons/icon-512.png", "icons/logo-site.png"],
      manifest: {
        id: "/",
        name: "SavoirPlus - Bibliothèque numérique",
        short_name: "SavoirPlus",
        description: "Bibliothèque numérique de cours pour les étudiants",
        lang: "fr",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#f4f7fb",
        theme_color: "#173b6c",
        icons: [
          {
            src: "/icons/icon-192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/icons/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any maskable",
          },
        ],
      },
      injectManifest: {
        globPatterns: ["**/*.{html,js,css,svg,png,ico,mjs,webmanifest}"],
        globIgnores: ["icons/logo.png"],
        maximumFileSizeToCacheInBytes: 2_000_000,
      },
    }),
  ],
  server: {
    proxy: {
      "/api": "http://127.0.0.1:3000",
    },
  },
  build: {
    target: "es2020",
  },
});

