import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";

/**
 * Политика безопасности контента (аудит 6 декабря 2026, docs/security-audit-2026-12-06.md).
 *
 * script-src 'unsafe-inline': Next.js встраивает в каждую страницу inline-скрипты с данными (self.__next_f), плюс наш
 * скрипт темы до отрисовки (layout.tsx). Хеши у них разные на каждой странице, а nonce требует динамической
 * отрисовки каждого запроса и ломает статические оболочки (cacheComponents). Поэтому inline разрешён, но только
 * со своего домена: внешние скрипты, eval (кроме режима разработки), встраивание в чужие iframe, плагины,
 * отправка форм и запросы на чужие адреса запрещены. Пользовательский текст React экранирует сам.
 * 'unsafe-eval' и ws: — только в режиме разработки (React и горячая перезагрузка).
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${dev ? " ws: wss:" : ""}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(dev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const security = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // HSTS — только в продакшене (на localhost по http браузер его всё равно игнорирует).
  ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // Отдельной страницы «Отзывы» нет (решение руководителя 13 декабря 2026): отзывы стоят под кейсами на /work.
  async redirects() {
    return [{ source: "/reviews", destination: "/work", permanent: true }];
  },
  async headers() {
    return [
      { source: "/:path*", headers: security },
      // Трекер подключают сайты заказчиков с других доменов: его можно загружать отовсюду.
      {
        source: "/t.js",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Cross-Origin-Resource-Policy", value: "cross-origin" },
          { key: "Cache-Control", value: "public, max-age=3600" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
