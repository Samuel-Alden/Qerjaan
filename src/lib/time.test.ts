import { describe, expect, it } from "vitest";
import { formatMonthYear, INDONESIAN_TIMEZONES, PILOT_TIMEZONE } from "./time";

describe("formatMonthYear", () => {
  it("formats in Indonesian", () => {
    expect(formatMonthYear("2026-12-01T00:00:00+00:00")).toBe("Desember 2026");
  });

  it("does not shift a UTC month boundary into the previous month", () => {
    expect(formatMonthYear("2026-01-01T00:00:00Z")).toBe("Januari 2026");
  });

  it("rejects invalid dates", () => {
    expect(() => formatMonthYear("not a date")).toThrow(RangeError);
  });
});

describe("timezones", () => {
  it("offers the three Indonesian zones and defaults the pilot to WITA", () => {
    expect(INDONESIAN_TIMEZONES).toEqual([
      "Asia/Jakarta",
      "Asia/Makassar",
      "Asia/Jayapura",
    ]);
    expect(PILOT_TIMEZONE).toBe("Asia/Makassar");
  });
});
