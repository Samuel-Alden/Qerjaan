import { describe, expect, it } from "vitest";
import { parseEnv, publicEnvSchema, serverEnvSchema } from "./env";

describe("parseEnv", () => {
  it("accepts an empty environment while Supabase is not yet wired up", () => {
    expect(parseEnv(serverEnvSchema, {})).toEqual({});
  });

  it("treats empty strings as unset", () => {
    expect(parseEnv(publicEnvSchema, { NEXT_PUBLIC_SUPABASE_URL: "" })).toEqual(
      {},
    );
  });

  it("rejects a malformed Supabase URL with a clear message", () => {
    expect(() =>
      parseEnv(publicEnvSchema, { NEXT_PUBLIC_SUPABASE_URL: "not a url" }),
    ).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });

  it("rejects a short jobs secret", () => {
    expect(() => parseEnv(serverEnvSchema, { JOBS_SECRET: "short" })).toThrow(
      /JOBS_SECRET/,
    );
  });

  it("does not expose server-only keys through the public schema", () => {
    const parsed = parseEnv(publicEnvSchema, {
      SUPABASE_SERVICE_ROLE_KEY: "secret",
    });
    expect(parsed).not.toHaveProperty("SUPABASE_SERVICE_ROLE_KEY");
  });
});
