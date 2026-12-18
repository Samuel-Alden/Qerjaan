import { describe, expect, it } from "vitest";
import { isProtectedPath } from "./proxy";

describe("isProtectedPath", () => {
  it.each([
    "/dashboard",
    "/dashboard/x",
    "/account",
    "/account/update-password",
  ])("protects %s", (path) => expect(isProtectedPath(path)).toBe(true));

  it.each([
    "/",
    "/sign-in",
    "/sign-up",
    "/auth/confirm",
    "/dashboards",
    "/accounting",
  ])("does not protect %s", (path) =>
    expect(isProtectedPath(path)).toBe(false),
  );
});
