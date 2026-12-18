import sharp from "sharp";

/** Largest file a user may upload; the stored result is far smaller. */
export const AVATAR_MAX_INPUT_BYTES = 5 * 1024 * 1024;
/** Side of the square image that is stored. */
export const AVATAR_SIZE = 512;
/**
 * Refuse images that would decode to more pixels than this (decompression
 * bombs): 4096x4096 is about 64 MB of RGBA, ample for a profile photo.
 */
export const AVATAR_MAX_INPUT_PIXELS = 4096 * 4096;
/** At most this many images are decoded at once, to bound memory use. */
const MAX_CONCURRENT = 2;

// No libvips operation cache: uploads are one-off, and caching keeps decoded
// user images in memory.
sharp.cache(false);

let running = 0;
const waiting: Array<() => void> = [];

async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= MAX_CONCURRENT) {
    await new Promise<void>((resolve) => waiting.push(resolve));
  }
  running += 1;
  try {
    return await fn();
  } finally {
    running -= 1;
    waiting.shift()?.();
  }
}
/** Formats detected from the file's bytes, not from its name or claimed type. */
const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp"]);

export type AvatarImageError = "too_large" | "unsupported" | "invalid";

export type AvatarImageResult =
  { ok: true; data: Buffer } | { ok: false; error: AvatarImageError };

/**
 * Re-encodes an uploaded image into a square WebP without any metadata.
 * Phone photos often carry EXIF GPS coordinates (frequently the user's home),
 * so nothing from the original file except the pixels is kept.
 */
export async function processAvatarImage(
  input: Uint8Array,
): Promise<AvatarImageResult> {
  if (input.byteLength === 0) return { ok: false, error: "invalid" };
  if (input.byteLength > AVATAR_MAX_INPUT_BYTES) {
    return { ok: false, error: "too_large" };
  }

  try {
    const options = {
      limitInputPixels: AVATAR_MAX_INPUT_PIXELS,
      failOn: "error",
    } as const;
    // Reading the header decodes no pixels, so it runs without the pixel
    // limit to report oversized images accurately; the limit still guards
    // the decode below.
    const { format, width, height } = await sharp(input, {
      failOn: "error",
      limitInputPixels: false,
    }).metadata();
    if (!format || !ALLOWED_FORMATS.has(format)) {
      return { ok: false, error: "unsupported" };
    }
    if (!width || !height || width * height > AVATAR_MAX_INPUT_PIXELS) {
      return { ok: false, error: "too_large" };
    }

    const data = await withSlot(() =>
      sharp(input, options)
        // Apply the EXIF orientation to the pixels before metadata is dropped.
        .rotate()
        .resize(AVATAR_SIZE, AVATAR_SIZE, {
          fit: "cover",
          position: "attention",
        })
        // sharp writes no metadata unless asked (no withMetadata/keepExif).
        .webp({ quality: 82 })
        .toBuffer(),
    );
    return { ok: true, data };
  } catch {
    return { ok: false, error: "invalid" };
  }
}
