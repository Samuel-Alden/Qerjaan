export const DEFAULT_SIGNED_IN_PATH = "/dashboard";

/**
 * Returns `next` only if it is a same-site relative path, otherwise the
 * default. Prevents open redirects through `?next=` and email links.
 */
export function safeNextPath(
  next: string | null | undefined,
  fallback: string = DEFAULT_SIGNED_IN_PATH,
): string {
  if (!next) return fallback;
  if (!next.startsWith("/")) return fallback;
  // Protocol-relative ("//evil.com") and backslash tricks ("/\evil.com").
  if (next.startsWith("//") || next.startsWith("/\\")) return fallback;
  // Control characters (e.g. "/\t/evil.com" is normalised by browsers).
  if (/[\u0000-\u001f\u007f]/.test(next)) return fallback;

  try {
    const base = "http://local.invalid";
    const url = new URL(next, base);
    if (url.origin !== base) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
