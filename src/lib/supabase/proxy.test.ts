import { describe, expect, it } from "vitest";
import { isProtectedPath } from "./proxy";

describe("isProtectedPath", () => {
  it.each([
    "/dashboard",
    "/dashboard/x",
    "/account",
    "/account/update-password",
    "/onboarding",
  ])("protects %s", (path) => expect(isProtectedPath(path)).toBe(true));

  it.each([
    "/",
    "/sign-in",
    "/sign-up",
    "/auth/confirm",
    "/dashboards",
    "/accounting",
    "/profiles/6f1c2e1a-1f2b-4c3d-8e4f-5a6b7c8d9e0f",
  ])("does not protect %s", (path) =>
    expect(isProtectedPath(path)).toBe(false),
  );
});
