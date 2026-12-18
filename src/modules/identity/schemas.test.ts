import { describe, expect, it } from "vitest";
import {
  emailLinkSchema,
  emailSchema,
  fieldErrorsFrom,
  passwordSchema,
  signInSchema,
  signUpSchema,
} from "./schemas";

describe("passwordSchema", () => {
  it("accepts 8+ characters with a letter and a digit", () => {
    expect(passwordSchema.safeParse("rahasia12").success).toBe(true);
    expect(passwordSchema.safeParse("Ñandú2024").success).toBe(true);
  });

  it.each([
    ["too short", "abc1234"],
    ["no digit", "abcdefgh"],
    ["no letter", "12345678"],
    ["too long", `a1${"x".repeat(71)}`],
  ])("rejects a password that is %s", (_label, value) => {
    expect(passwordSchema.safeParse(value).success).toBe(false);
  });
});

describe("emailSchema", () => {
  it("trims and lower-cases", () => {
    expect(emailSchema.parse("  Budi@Example.COM ")).toBe("budi@example.com");
  });

  it("rejects malformed addresses", () => {
    expect(emailSchema.safeParse("budi@").success).toBe(false);
    expect(emailSchema.safeParse("").success).toBe(false);
  });
});

describe("signUpSchema", () => {
  it("requires matching passwords and reports it on the confirm field", () => {
    const result = signUpSchema.safeParse({
      email: "budi@example.com",
      password: "rahasia12",
      passwordConfirm: "rahasia13",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(fieldErrorsFrom(result.error)).toEqual({
        passwordConfirm: "Kata sandi tidak sama.",
      });
    }
  });
});

describe("signInSchema", () => {
  it("does not apply sign-up password rules to existing passwords", () => {
    expect(
      signInSchema.safeParse({ email: "budi@example.com", password: "x" })
        .success,
    ).toBe(true);
  });

  it("reports one message per field", () => {
    const result = signInSchema.safeParse({ email: "nope", password: "" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(Object.keys(fieldErrorsFrom(result.error)).sort()).toEqual([
        "email",
        "password",
      ]);
    }
  });
});

describe("emailLinkSchema", () => {
  it("accepts the link types our templates produce", () => {
    for (const type of ["email", "recovery", "email_change"]) {
      expect(
        emailLinkSchema.safeParse({ tokenHash: "pkce_abc123", type }).success,
      ).toBe(true);
    }
  });

  it.each(["magiclink", "invite", "signup", ""])("rejects type %j", (type) => {
    expect(
      emailLinkSchema.safeParse({ tokenHash: "pkce_abc123", type }).success,
    ).toBe(false);
  });

  it("rejects malformed token hashes", () => {
    expect(
      emailLinkSchema.safeParse({ tokenHash: "", type: "email" }).success,
    ).toBe(false);
    expect(
      emailLinkSchema.safeParse({ tokenHash: "a b<script>", type: "email" })
        .success,
    ).toBe(false);
  });
});
