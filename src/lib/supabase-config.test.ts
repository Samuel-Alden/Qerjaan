import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Cloudflare's public always-pass Turnstile test secret (local and CI only).
const TEST_SECRET = "1x0000000000000000000000000000000AA";

describe("supabase/config.jsonc", () => {
  const text = readFileSync(
    join(process.cwd(), "supabase", "config.jsonc"),
    "utf8",
  );
  const remotesEnd = text.indexOf('"api":');

  it("never sends the Turnstile test secret to a hosted project", () => {
    const remotes = text.slice(text.indexOf('"remotes"'), remotesEnd);
    expect(remotes).not.toContain(TEST_SECRET);
    expect(remotes).toContain('"secret": "env(SUPABASE_AUTH_CAPTCHA_SECRET)"');
  });

  it("uses the test secret only in the local base config", () => {
    expect(text.indexOf(TEST_SECRET)).toBeGreaterThan(remotesEnd);
  });
});
