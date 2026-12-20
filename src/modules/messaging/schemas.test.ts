import { describe, expect, it } from "vitest";
import { messageSchema } from "./schemas";

const conversationId = "44444444-4444-4444-8444-444444444444";

describe("messageSchema", () => {
  it("trims and keeps line breaks", () => {
    expect(
      messageSchema.parse({ conversationId, body: "  Halo,\nbisa besok?  " })
        .body,
    ).toBe("Halo,\nbisa besok?");
  });

  it("allows phone numbers and links as plain text", () => {
    expect(
      messageSchema.safeParse({
        conversationId,
        body: "WA 0812-3456-7890 atau https://contoh.id",
      }).success,
    ).toBe(true);
  });

  it("rejects empty, too long and hidden-character messages", () => {
    for (const body of ["   ", "a".repeat(2001), "halo\u202e"]) {
      expect(messageSchema.safeParse({ conversationId, body }).success).toBe(
        false,
      );
    }
  });
});
