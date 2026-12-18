import { describe, expect, it } from "vitest";
import { defaultLocale, getDictionary, interpolate } from "./index";

describe("getDictionary", () => {
  it("defaults to Bahasa Indonesia", () => {
    expect(defaultLocale).toBe("id");
    expect(getDictionary().nav.home).toBe("Beranda");
  });
});

describe("interpolate", () => {
  it("replaces every placeholder", () => {
    expect(
      interpolate("© {year} {name}", { year: 2026, name: "Qerjaan" }),
    ).toBe("© 2026 Qerjaan");
  });

  it("throws when a placeholder has no value", () => {
    expect(() => interpolate("Wilayah: {city}", {})).toThrow(/city/);
  });

  it("leaves text without placeholders unchanged", () => {
    expect(interpolate("Beranda", {})).toBe("Beranda");
  });
});
