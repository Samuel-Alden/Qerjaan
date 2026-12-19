import { describe, expect, it } from "vitest";
import { getDictionary } from "@/lib/i18n";
import { safetyErrorMessage } from "./messages";

const dict = getDictionary();

describe("safetyErrorMessage", () => {
  it("maps known database codes", () => {
    expect(safetyErrorMessage("CANNOT_BLOCK_SELF")).toBe(
      dict.safety.errors.cannotBlockSelf,
    );
    expect(safetyErrorMessage("BLOCK_LIMIT_REACHED")).toBe(
      dict.safety.errors.limitReached,
    );
    expect(safetyErrorMessage("RATE_LIMITED")).toBe(
      dict.safety.errors.rateLimited,
    );
    expect(safetyErrorMessage("PROFILE_NOT_ACTIVE")).toBe(
      dict.profiles.errors.suspended,
    );
  });

  it("never echoes unknown or inherited codes", () => {
    expect(safetyErrorMessage("toString")).toBe(dict.auth.errors.generic);
    expect(safetyErrorMessage("some database detail")).toBe(
      dict.auth.errors.generic,
    );
    expect(safetyErrorMessage(undefined)).toBe(dict.auth.errors.generic);
  });
});
