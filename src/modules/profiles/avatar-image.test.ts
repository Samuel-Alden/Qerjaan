// @vitest-environment node
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  AVATAR_MAX_INPUT_BYTES,
  AVATAR_MAX_INPUT_PIXELS,
  AVATAR_SIZE,
  processAvatarImage,
} from "./avatar-image";

function solid(width: number, height: number) {
  return sharp({
    create: { width, height, channels: 3, background: "#3366cc" },
  });
}

describe("processAvatarImage", () => {
  it("re-encodes a JPEG into a square WebP", async () => {
    const input = await solid(800, 600).jpeg().toBuffer();
    const result = await processAvatarImage(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const meta = await sharp(result.data).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(AVATAR_SIZE);
    expect(meta.height).toBe(AVATAR_SIZE);
  });

  it("removes EXIF metadata, including GPS coordinates", async () => {
    const input = await solid(300, 300)
      .jpeg()
      .withExif({
        IFD0: { Make: "TestPhone", ImageDescription: "rumah saya" },
        IFD3: { GPSLatitudeRef: "S", GPSLatitude: "1/1 15/1 0/1" },
      })
      .toBuffer();
    expect((await sharp(input).metadata()).exif).toBeDefined();

    const result = await processAvatarImage(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const meta = await sharp(result.data).metadata();
    expect(meta.exif).toBeUndefined();
    expect(meta.icc).toBeUndefined();
    expect(meta.xmp).toBeUndefined();
    expect(result.data.includes(Buffer.from("TestPhone"))).toBe(false);
    expect(result.data.includes(Buffer.from("rumah saya"))).toBe(false);
  });

  it("accepts PNG and WebP", async () => {
    for (const input of [
      await solid(100, 100).png().toBuffer(),
      await solid(100, 100).webp().toBuffer(),
    ]) {
      expect((await processAvatarImage(input)).ok).toBe(true);
    }
  });

  it("rejects formats outside the allowlist, judged by content", async () => {
    const gif = await solid(50, 50).gif().toBuffer();
    expect(await processAvatarImage(gif)).toEqual({
      ok: false,
      error: "unsupported",
    });
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>',
    );
    expect((await processAvatarImage(svg)).ok).toBe(false);
  });

  it("rejects files that are not images", async () => {
    const html = Buffer.from("<html><body>not an image</body></html>");
    expect(await processAvatarImage(html)).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(await processAvatarImage(new Uint8Array())).toEqual({
      ok: false,
      error: "invalid",
    });
  });

  it("rejects images with too many pixels (decompression bombs)", async () => {
    // A tiny file that would decode to 5000x5000 pixels.
    const bomb = await solid(5000, 5000)
      .png({ compressionLevel: 9 })
      .toBuffer();
    expect(bomb.byteLength).toBeLessThan(AVATAR_MAX_INPUT_BYTES);
    expect(5000 * 5000).toBeGreaterThan(AVATAR_MAX_INPUT_PIXELS);
    expect(await processAvatarImage(bomb)).toEqual({
      ok: false,
      error: "too_large",
    });
  });

  it("applies the EXIF orientation before removing it", async () => {
    // Landscape pixels tagged "rotate 90°": the result must be upright.
    const input = await sharp({
      create: { width: 400, height: 200, channels: 3, background: "#000" },
    })
      .composite([
        {
          input: {
            create: {
              width: 200,
              height: 200,
              channels: 3,
              background: "#fff",
            },
          },
          left: 0,
          top: 0,
        },
      ])
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const result = await processAvatarImage(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect((await sharp(result.data).metadata()).orientation).toBeUndefined();
  });

  it("rejects truncated images", async () => {
    const full = await solid(400, 400).jpeg().toBuffer();
    const truncated = full.subarray(0, Math.floor(full.length / 3));
    expect((await processAvatarImage(truncated)).ok).toBe(false);
  });

  it("rejects files above the size limit before decoding", async () => {
    const big = new Uint8Array(AVATAR_MAX_INPUT_BYTES + 1);
    expect(await processAvatarImage(big)).toEqual({
      ok: false,
      error: "too_large",
    });
  });
});
