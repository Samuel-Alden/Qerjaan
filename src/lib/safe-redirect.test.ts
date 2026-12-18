import { describe, expect, it } from "vitest";
import { DEFAULT_SIGNED_IN_PATH, safeNextPath } from "./safe-redirect";

describe("safeNextPath", () => {
  it("keeps same-site relative paths with query and hash", () => {
    expect(safeNextPath("/account/update-password")).toBe(
      "/account/update-password",
    );
    expect(safeNextPath("/gigs?status=open#top")).toBe("/gigs?status=open#top");
  });

  it.each([
    ["missing", undefined],
    ["null", null],
    ["empty", ""],
    ["absolute URL", "https://evil.example/phish"],
    ["protocol-relative", "//evil.example"],
    ["backslash trick", "/\\evil.example"],
    ["tab trick", "/\t/evil.example"],
    ["newline", "/dash\nboard"],
    ["javascript scheme", "javascript:alert(1)"],
    ["relative without slash", "dashboard"],
    ["double backslash", "/\\\\evil.example"],
    ["scheme with one slash", "https:/evil.example"],
  ])("falls back to the default for %s", (_label, input) => {
    expect(safeNextPath(input)).toBe(DEFAULT_SIGNED_IN_PATH);
  });

  it.each([
    ["encoded backslash", "/%5Cevil.example"],
    ["space then slashes", "/ /evil.example"],
    ["encoded double slash", "/%2F%2Fevil.example"],
  ])("keeps %s as a harmless same-site path", (_label, input) => {
    const result = safeNextPath(input);
    expect(result.startsWith("/")).toBe(true);
    expect(result.startsWith("//")).toBe(false);
    expect(new URL(result, "http://localhost:3000").origin).toBe(
      "http://localhost:3000",
    );
  });

  it("uses a custom fallback", () => {
    expect(safeNextPath("https://evil.example", "/")).toBe("/");
  });
});
