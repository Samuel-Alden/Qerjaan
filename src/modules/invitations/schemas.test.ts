import { describe, expect, it } from "vitest";
import { inviteSchema, respondSchema } from "./schemas";

const ids = {
  gigId: "11111111-1111-4111-8111-111111111111",
  workerProfileId: "22222222-2222-4222-8222-222222222222",
};

describe("inviteSchema", () => {
  it("accepts an empty note and price as null", () => {
    expect(inviteSchema.parse({ ...ids, note: "  ", price: "" })).toEqual({
      ...ids,
      note: null,
      price: null,
    });
  });

  it("parses rupiah and keeps line breaks in notes", () => {
    const v = inviteSchema.parse({
      ...ids,
      note: "Halo,\nbisa Sabtu?",
      price: "Rp150.000",
    });
    expect(v.note).toBe("Halo,\nbisa Sabtu?");
    expect(v.price).toBe(150_000);
  });

  it("rejects long or hidden-character notes and out-of-range prices", () => {
    expect(
      inviteSchema.safeParse({ ...ids, note: "a".repeat(501), price: "" })
        .success,
    ).toBe(false);
    expect(
      inviteSchema.safeParse({ ...ids, note: "hai\u200b", price: "" }).success,
    ).toBe(false);
    expect(
      inviteSchema.safeParse({ ...ids, note: "", price: "500" }).success,
    ).toBe(false);
    expect(
      inviteSchema.safeParse({ ...ids, note: "", price: "12,5" }).success,
    ).toBe(false);
  });
});

describe("respondSchema", () => {
  const invitationId = "33333333-3333-4333-8333-333333333333";
  it("accepts without a reason and declines with an optional one", () => {
    expect(respondSchema.parse({ invitationId, accept: "yes" }).accept).toBe(
      true,
    );
    expect(
      respondSchema.parse({ invitationId, accept: "no", reason: "too_far" }),
    ).toEqual({ invitationId, accept: false, reason: "too_far" });
  });

  it("rejects a reason on accept and unknown reasons", () => {
    expect(
      respondSchema.safeParse({ invitationId, accept: "yes", reason: "other" })
        .success,
    ).toBe(false);
    expect(
      respondSchema.safeParse({ invitationId, accept: "no", reason: "bosan" })
        .success,
    ).toBe(false);
  });
});
