import { describe, expect, it } from "vitest";
import {
  onboardingSchema,
  profileEditSchema,
  profileIdSchema,
} from "./schemas";

const valid = {
  accountType: "individual",
  displayName: "  Budi Santoso ",
  timezone: "Asia/Makassar",
  ageAttested: "on",
  termsAccepted: "on",
  isClientEnabled: "on",
};

describe("onboardingSchema", () => {
  it("requires accepting the Terms and Privacy Notice (M19)", () => {
    expect(
      onboardingSchema.safeParse({ ...valid, termsAccepted: undefined })
        .success,
    ).toBe(false);
  });

  it("parses a valid submission and normalises fields", () => {
    expect(onboardingSchema.parse(valid)).toEqual({
      accountType: "individual",
      displayName: "Budi Santoso",
      timezone: "Asia/Makassar",
      ageAttested: "on",
      termsAccepted: "on",
      isClientEnabled: true,
      isWorkerEnabled: false,
    });
  });

  it("requires the 18+ attestation", () => {
    const withoutAttestation = Object.fromEntries(
      Object.entries(valid).filter(([key]) => key !== "ageAttested"),
    );
    const result = onboardingSchema.safeParse(withoutAttestation);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["ageAttested"]);
  });

  it.each([
    ["unknown account type", { accountType: "government" }],
    ["timezone outside Indonesia", { timezone: "Europe/London" }],
    ["one-character name", { displayName: "B" }],
    ["81-character name", { displayName: "x".repeat(81) }],
  ])("rejects %s", (_label, override) => {
    expect(onboardingSchema.safeParse({ ...valid, ...override }).success).toBe(
      false,
    );
  });
});

describe("profileEditSchema", () => {
  it("turns an empty bio into null", () => {
    const parsed = profileEditSchema.parse({
      displayName: "Budi",
      bio: "   ",
      timezone: "Asia/Jakarta",
    });
    expect(parsed.bio).toBeNull();
    expect(parsed.isWorkerEnabled).toBe(false);
  });

  it("rejects a bio over 2,000 characters", () => {
    expect(
      profileEditSchema.safeParse({
        displayName: "Budi",
        bio: "x".repeat(2001),
        timezone: "Asia/Jakarta",
      }).success,
    ).toBe(false);
  });
});

describe("profileIdSchema", () => {
  it("accepts only UUIDs", () => {
    expect(
      profileIdSchema.safeParse("6f1c2e1a-1f2b-4c3d-8e4f-5a6b7c8d9e0f").success,
    ).toBe(true);
    expect(profileIdSchema.safeParse("1 or 1=1").success).toBe(false);
  });
});
