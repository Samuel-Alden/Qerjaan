import Image from "next/image";
import { getDictionary, interpolate } from "@/lib/i18n";
import { avatarUrl } from "../avatar-url";

const t = getDictionary().profiles.avatar;

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts.at(-1)] : [parts[0]];
  return letters
    .map((p) => (p ? Array.from(p)[0] : ""))
    .join("")
    .toLocaleUpperCase("id-ID");
}

/** The stored avatar, or the profile's initials when there is none. */
export function ProfileAvatar({
  path,
  name,
  size = 96,
}: {
  path: string | null | undefined;
  name: string;
  size?: number;
}) {
  const src = avatarUrl(path);
  if (src) {
    return (
      <Image
        src={src}
        alt={interpolate(t.alt, { name })}
        width={size}
        height={size}
        // Already a 512x512 WebP; Next's optimizer would only re-fetch it.
        unoptimized
        className="rounded-full border bg-muted object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      role="img"
      aria-label={interpolate(t.alt, { name })}
      className="inline-flex items-center justify-center rounded-full border bg-muted font-semibold text-muted-foreground"
      style={{ width: size, height: size, fontSize: size / 2.6 }}
    >
      {initials(name)}
    </span>
  );
}
