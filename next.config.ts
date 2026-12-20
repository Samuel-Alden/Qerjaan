import type { NextConfig } from "next";

/**
 * Security headers (M20). No nonces: they would force every page to render
 * dynamically (Cache Components keeps static shells), so inline scripts are
 * allowed and everything else is restricted to our own origin, Supabase and
 * Cloudflare Turnstile (the bot check on the sign-in forms).
 */
const isDev = process.env.NODE_ENV === "development";
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseWs = supabaseUrl.replace(/^http/, "ws");
const turnstile = "https://challenges.cloudflare.com";

// A production deploy must not fall back to Cloudflare's always-pass test
// site key, or lose Supabase from the CSP (security review).
if (process.env.VERCEL_ENV === "production") {
  for (const name of [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_TURNSTILE_SITE_KEY",
  ]) {
    if (!process.env[name]) {
      throw new Error(`${name} must be set for production builds`);
    }
  }
}
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} ${turnstile}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' blob: data: ${supabaseUrl}`,
  "font-src 'self'",
  `connect-src 'self' ${supabaseUrl} ${supabaseWs} ${turnstile}`,
  `frame-src ${turnstile}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  // Only when Supabase is served over HTTPS (not the local http stack).
  ...(supabaseUrl.startsWith("https://") ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    // Geolocation is used once by "Gunakan lokasi saya" on our own pages.
    value: "camera=(), microphone=(), payment=(), geolocation=(self)",
  },
  ...(isDev
    ? []
    : [
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains",
        },
      ]),
];

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
  partialPrefetching: true,
  experimental: {
    serverActions: {
      // Avatar uploads: 5 MB images (AVATAR_MAX_INPUT_BYTES) plus multipart
      // overhead. The default is 1 MB. Applies to every Server Action.
      bodySizeLimit: "6mb",
    },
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
