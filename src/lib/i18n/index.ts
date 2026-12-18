import { id, type Dictionary } from "./id";

/** In-house typed dictionaries (OQ-13). Add locales here when English is needed. */
const dictionaries = { id } satisfies Record<string, Dictionary>;

export type Locale = keyof typeof dictionaries;

export const defaultLocale: Locale = "id";

export function getDictionary(locale: Locale = defaultLocale): Dictionary {
  return dictionaries[locale];
}

/**
 * Replaces `{name}` placeholders. Throws if a placeholder has no value, so a
 * missing variable fails loudly in tests instead of leaking "{name}" to users.
 */
export function interpolate(
  template: string,
  values: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => {
    if (!(key in values)) {
      throw new Error(`Missing i18n value for placeholder "{${key}}".`);
    }
    return String(values[key]);
  });
}
