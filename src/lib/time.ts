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
