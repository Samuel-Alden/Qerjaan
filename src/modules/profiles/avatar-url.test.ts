import { describe, expect, it } from "vitest";
import { avatarUrl, isAvatarPath } from "./avatar-url";

const PID = "0f8e2b9a-1c2d-4e5f-8a9b-0c1d2e3f4a5b";
const OBJ = "7a6b5c4d-3e2f-4a1b-9c8d-7e6f5a4b3c2d";

describe("avatar paths", () => {
  it("accepts only {profile_id}/{uuid}.webp", () => {
    expect(isAvatarPath(`${PID}/${OBJ}.webp`)).toBe(true);
    expect(isAvatarPath(`${PID}/${OBJ}.png`)).toBe(false);
    expect(isAvatarPath(`${PID}/../${OBJ}.webp`)).toBe(false);
    expect(isAvatarPath(`${PID}/x/${OBJ}.webp`)).toBe(false);
    expect(isAvatarPath(`https://evil.example/${OBJ}.webp`)).toBe(false);
  });

  it("builds the public URL and ignores bad paths", () => {
    expect(avatarUrl(`${PID}/${OBJ}.webp`, "http://127.0.0.1:54321/")).toBe(
      `http://127.0.0.1:54321/storage/v1/object/public/avatars/${PID}/${OBJ}.webp`,
    );
    expect(avatarUrl(null, "http://x")).toBeNull();
    expect(avatarUrl("javascript:alert(1)", "http://x")).toBeNull();
  });
});
