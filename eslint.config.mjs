import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Module boundaries (docs/ARCHITECTURE.md §4).
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/lib/supabase/admin", "**/lib/supabase/admin"],
              message:
                "The privileged client may only be used in src/modules/profiles/avatar-storage.ts, src/modules/identity/rate-limit.ts, src/modules/jobs and src/modules/moderation (ADR-3).",
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      "src/modules/profiles/avatar-storage.ts",
      "src/modules/identity/rate-limit.ts",
      "src/modules/jobs/**",
      "src/modules/moderation/**",
    ],
    rules: { "no-restricted-imports": "off" },
  },
  {
    // Pure domain code must not depend on frameworks or I/O.
    files: ["src/modules/*/domain/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "next",
                "next/*",
                "react",
                "react-dom",
                "@supabase/*",
                "@/lib/supabase/*",
              ],
              message:
                "domain/ must stay pure: no Next.js, React, Supabase, or other I/O.",
            },
          ],
        },
      ],
    },
  },
  {
    // Never render user content as HTML (SECURITY_AND_PRIVACY.md T10).
    files: ["src/**/*.tsx"],
    rules: { "react/no-danger": "error" },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
  ]),
]);

export default eslintConfig;
