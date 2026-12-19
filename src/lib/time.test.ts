import { describe, expect, it } from "vitest";
import {
  formatDateRange,
  localDate,
  formatMonthYear,
  INDONESIAN_TIMEZONES,
  PILOT_TIMEZONE,
  formatDateTime,
  localInputToUtc,
  utcToLocalInput,
} from "./time";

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

describe("localInputToUtc / utcToLocalInput", () => {
  it("reads wall time in each Indonesian zone", () => {
    expect(localInputToUtc("2026-12-20T09:30", "Asia/Makassar")).toBe(
      "2026-12-20T01:30:00.000Z",
    );
    expect(localInputToUtc("2026-12-20T09:30", "Asia/Jakarta")).toBe(
      "2026-12-20T02:30:00.000Z",
    );
    expect(localInputToUtc("2026-12-20T09:30", "Asia/Jayapura")).toBe(
      "2026-12-20T00:30:00.000Z",
    );
  });

  it("crosses midnight and month ends correctly", () => {
    expect(localInputToUtc("2027-01-01T05:00", "Asia/Makassar")).toBe(
      "2026-12-31T21:00:00.000Z",
    );
  });

  it("rejects malformed or impossible dates", () => {
    expect(localInputToUtc("2026-02-30T10:00", "Asia/Makassar")).toBeNull();
    expect(localInputToUtc("2026-12-20T24:00", "Asia/Makassar")).toBeNull();
    expect(localInputToUtc("2026-12-20 09:30", "Asia/Makassar")).toBeNull();
    expect(localInputToUtc("", "Asia/Makassar")).toBeNull();
  });

  it("round-trips", () => {
    const utc = localInputToUtc("2026-12-20T09:30", "Asia/Makassar")!;
    expect(utcToLocalInput(utc, "Asia/Makassar")).toBe("2026-12-20T09:30");
  });
});

describe("formatDateTime", () => {
  it("formats in the zone with its abbreviation", () => {
    const text = formatDateTime("2026-12-20T01:30:00.000Z", "Asia/Makassar");
    expect(text).toContain("20");
    expect(text).toContain("2026");
    expect(text).toMatch(/09[.:]30/);
    expect(text.endsWith("WITA")).toBe(true);
  });
});

describe("localDate / formatDateRange", () => {
  it("gives today's date in the zone, across midnight", () => {
    const t = new Date("2026-12-19T17:30:00Z");
    expect(localDate(t, "Asia/Jakarta")).toBe("2026-12-20");
    expect(localDate(new Date("2026-12-19T15:30:00Z"), "Asia/Makassar")).toBe(
      "2026-12-19",
    );
  });

  it("formats single days and ranges in Indonesian", () => {
    expect(formatDateRange("2026-12-24", "2026-12-24")).toMatch(/24 Des 2026/);
    const range = formatDateRange("2026-12-24", "2026-12-28");
    expect(range).toMatch(/24/);
    expect(range).toMatch(/28/);
    expect(() => formatDateRange("x", "2026-12-28")).toThrow(RangeError);
  });
});
