/** Indonesian timezones offered in the UI (ADR-12). */
export const INDONESIAN_TIMEZONES = [
  "Asia/Jakarta",
  "Asia/Makassar",
  "Asia/Jayapura",
] as const;

export type IndonesianTimezone = (typeof INDONESIAN_TIMEZONES)[number];

/** Default timezone (WITA, the Balikpapan pilot): DECISIONS.md OQ-23. Matches the DB default. */
export const PILOT_TIMEZONE: IndonesianTimezone = "Asia/Makassar";

/**
 * "Desember 2026" style month and year. Month-level values from the database
 * are UTC-truncated, so they are formatted in UTC to avoid shifting months.
 */
export function formatMonthYear(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) throw new RangeError("Invalid date");
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

/** UTC offsets of the Indonesian zones; Indonesia has no daylight saving. */
const OFFSET_MINUTES: Record<IndonesianTimezone, number> = {
  "Asia/Jakarta": 7 * 60,
  "Asia/Makassar": 8 * 60,
  "Asia/Jayapura": 9 * 60,
};

/** "WIB" / "WITA" / "WIT". */
export function timezoneAbbreviation(tz: IndonesianTimezone): string {
  return {
    "Asia/Jakarta": "WIB",
    "Asia/Makassar": "WITA",
    "Asia/Jayapura": "WIT",
  }[tz];
}

export function isIndonesianTimezone(tz: string): tz is IndonesianTimezone {
  return (INDONESIAN_TIMEZONES as readonly string[]).includes(tz);
}

/**
 * A `<input type="datetime-local">` value ("2026-12-20T09:30") read as wall
 * time in `tz`, as a UTC ISO string. Null if the value is not a real date.
 */
export function localInputToUtc(
  value: string,
  tz: IndonesianTimezone,
): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  const check = new Date(wall);
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== mo - 1 ||
    check.getUTCDate() !== d ||
    h > 23 ||
    mi > 59
  ) {
    return null;
  }
  return new Date(wall - OFFSET_MINUTES[tz] * 60_000).toISOString();
}

/** A UTC timestamp as a `datetime-local` value in `tz` ("2026-12-20T09:30"). */
export function utcToLocalInput(iso: string, tz: IndonesianTimezone): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) throw new RangeError("Invalid date");
  return new Date(t + OFFSET_MINUTES[tz] * 60_000).toISOString().slice(0, 16);
}

/** "Sab, 20 Des 2026, 09.30 WITA" in `tz`. */
export function formatDateTime(iso: string, tz: IndonesianTimezone): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) throw new RangeError("Invalid date");
  const text = new Intl.DateTimeFormat("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: tz,
  }).format(date);
  return `${text} ${timezoneAbbreviation(tz)}`;
}

/** Today's date in `tz` as YYYY-MM-DD (for `<input type="date">` bounds). */
export function localDate(now: Date, tz: IndonesianTimezone): string {
  if (Number.isNaN(now.getTime())) throw new RangeError("Invalid date");
  return new Date(now.getTime() + OFFSET_MINUTES[tz] * 60_000)
    .toISOString()
    .slice(0, 10);
}

/** "24–28 Des 2026" style range of calendar dates (YYYY-MM-DD, inclusive). */
export function formatDateRange(startsOn: string, endsOn: string): string {
  const start = new Date(`${startsOn}T00:00:00Z`);
  const end = new Date(`${endsOn}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new RangeError("Invalid date");
  }
  const fmt = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return startsOn === endsOn ? fmt.format(start) : fmt.formatRange(start, end);
}
