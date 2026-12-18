import { describe, expect, it } from "vitest";
import { parseEnv, publicEnvSchema, serverEnvSchema } from "./env";

const validPublic = {
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
};

describe("parseEnv", () => {
  it("accepts a complete public environment", () => {
    expect(parseEnv(publicEnvSchema, validPublic)).toEqual(validPublic);
  });

  it("requires the Supabase URL and publishable key", () => {
    expect(() => parseEnv(publicEnvSchema, {})).toThrow(
      /NEXT_PUBLIC_SUPABASE_URL.*NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/,
    );
  });

  it("treats empty strings as unset", () => {
    expect(() =>
      parseEnv(publicEnvSchema, {
        ...validPublic,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
      }),
    ).toThrow(/NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
  });

  it("rejects a malformed Supabase URL with a clear message", () => {
    expect(() =>
      parseEnv(publicEnvSchema, {
        ...validPublic,
        NEXT_PUBLIC_SUPABASE_URL: "not a url",
      }),
    ).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });

  it("rejects a short jobs secret", () => {
    expect(() =>
      parseEnv(serverEnvSchema, { ...validPublic, JOBS_SECRET: "short" }),
    ).toThrow(/JOBS_SECRET/);
  });

  it("does not expose server-only keys through the public schema", () => {
    const parsed = parseEnv(publicEnvSchema, {
      ...validPublic,
      SUPABASE_SERVICE_ROLE_KEY: "secret",
    });
    expect(parsed).not.toHaveProperty("SUPABASE_SERVICE_ROLE_KEY");
  });
});
