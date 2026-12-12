import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// ملف CSS الوحيد يحوي تعريفات الخطوط فقط (الأنماط من Emotion)، فلا داعي لأن يحجب العرض
const nonBlockingCss = () => ({
  name: "non-blocking-css",
  transformIndexHtml: (html: string) =>
    html.replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/g, '<link rel="preload" as="style" crossorigin href="$1" onload="this.onload=null;this.rel=\'stylesheet\'"><noscript><link rel="stylesheet" href="$1"></noscript>'),
});

export default defineConfig({
  plugins: [
    nonBlockingCss(),
    react({ jsxImportSource: "@emotion/react" }),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "icons/apple-touch-icon.png"],
      manifest: {
        name: "المنذر – المجتمع الرقمي",
        short_name: "المنذر",
        description: "المجتمع الرقمي لمتوسطة المنذر بن عمرو الأنصاري",
        lang: "ar",
        dir: "rtl",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#F6F9F8",
        theme_color: "#0F7A72",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,woff2}"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/__/, /^\/api\//],
        runtimeCaching: [
          {
            // صور وفيديو Firebase Storage: من الذاكرة أولاً (الروابط ثابتة لا تتغير)
            urlPattern: ({ url }) => url.hostname === "firebasestorage.googleapis.com" && /\.(webp|avif|jpe?g|png)/.test(decodeURIComponent(url.pathname)),
            handler: "CacheFirst",
            options: { cacheName: "media-images", expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 }, cacheableResponse: { statuses: [0, 200] } },
          },
        ],
      },
    }),
  ],
  build: {
    target: "es2020",
    cssCodeSplit: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/firebase/") || id.includes("node_modules/@firebase/")) {
            if (id.includes("firestore")) return "fb-firestore";
            if (id.includes("auth")) return "fb-auth";
            if (id.includes("storage")) return "fb-storage";
            return "fb-core";
          }
          if (id.includes("node_modules/motion") || id.includes("framer-motion")) return "motion";
          if (id.includes("node_modules/react") || id.includes("react-router") || id.includes("@emotion")) return "react";
        },
      },
    },
  },
  server: { host: "127.0.0.1", port: 5173 },
});
