/**
 * Reads auth emails captured by the local Supabase stack's Mailpit.
 * Local/CI only: Mailpit never receives real user email.
 */
const MAILPIT_URL = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

type MailpitSearch = { messages: { ID: string; Subject: string }[] };
type MailpitMessage = { HTML: string; Text: string };

/** Polls Mailpit until a message for `to` with a matching subject arrives. */
export async function waitForEmail(
  to: string,
  subjectIncludes: string,
  timeoutMs = 15_000,
): Promise<MailpitMessage> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await fetch(
      `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`,
    );
    if (res.ok) {
      const data = (await res.json()) as MailpitSearch;
      const match = data.messages.find((m) =>
        m.Subject.includes(subjectIncludes),
      );
      if (match) {
        const msg = await fetch(`${MAILPIT_URL}/api/v1/message/${match.ID}`);
        return (await msg.json()) as MailpitMessage;
      }
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(
    `No email "${subjectIncludes}" for ${to} within ${timeoutMs} ms`,
  );
}

/** Extracts the /auth/confirm link from an auth email. */
export function confirmLinkFrom(message: MailpitMessage): string {
  const match = message.HTML.match(/href="([^"]*\/auth\/confirm[^"]*)"/);
  if (!match) throw new Error("No /auth/confirm link in email");
  return match[1].replaceAll("&amp;", "&");
}
