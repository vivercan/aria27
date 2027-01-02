import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  serverExternalPackages: ["pdfjs-dist"],
  outputFileTracingIncludes: {
    "/api/cron/aurora-legal-refresh": ["./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"],
  },
  // 11-Oct-2026: versión del build para que el celular se actualice solo al publicar cambios
  env: { NEXT_PUBLIC_BUILD: process.env.VERCEL_GIT_COMMIT_SHA || "dev" },
  async redirects() {
    return [
      { source: "/jj", destination: "/comunicacion-jj", permanent: false },
      { source: "/timon", destination: "/comunicacion-jj", permanent: false },
      { source: "/dashboard/comunicacion/senal", destination: "/comunicacion-jj", permanent: false }];
  },
  async rewrites() {
    return [
      { source: "/comunicacion-jj", destination: "/comunicacion-jj/index.html" },
      {
        source: "/d:token([a-f0-9-]{36})",
        destination: "/autorizar/:token",
      },
      {
        source: "/d/:path*",
        destination: "/autorizar/:path*",
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-XSS-Protection", value: "1; mode=block" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self)" },
        ],
      },
      {
        source: "/comunicacion-jj/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'none'",
              "script-src 'self'",
              "style-src 'self'",
              "img-src 'self'",
              "font-src 'self'",
              "media-src 'self'",
              "connect-src 'self' https://files.pythonhosted.org/packages/ https://raw.githubusercontent.com/vivercan/aria27/senal-catalogo/",
              "frame-src https://www.youtube-nocookie.com",
              "frame-ancestors 'none'",
              "base-uri 'self'",
              "form-action 'none'",
              "object-src 'none'",
              "upgrade-insecure-requests",
            ].join("; "),
          },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
      {
        source: "/api/(.*)",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "https://aria.jjcrm27.com" },
          { key: "Access-Control-Allow-Methods", value: "GET, POST, PUT, DELETE, OPTIONS" },
          { key: "Access-Control-Allow-Headers", value: "Content-Type, Authorization" },
        ],
      },
    ];
  },
};
export default nextConfig;
