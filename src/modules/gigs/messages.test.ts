import { describe, expect, it } from "vitest";
import { getDictionary } from "@/lib/i18n";
import { gigDoneMessage, gigErrorMessage, knownGigErrorCode } from "./messages";

const dict = getDictionary();

describe("gig messages", () => {
  it("maps known database codes", () => {
    expect(gigErrorMessage("PHYSICAL_REQUIRES_LOCATION")).toBe(
      dict.gigs.errors.physicalRequiresLocation,
    );
    expect(gigErrorMessage("GIG_LOCKED")).toBe(dict.gigs.errors.locked);
    expect(gigErrorMessage("PROFILE_NOT_ACTIVE")).toBe(
      dict.profiles.errors.suspended,
    );
  });

  it("never echoes unknown or inherited codes", () => {
    expect(gigErrorMessage("constructor")).toBe(dict.auth.errors.generic);
    expect(knownGigErrorCode("constructor")).toBe("UNKNOWN");
    expect(knownGigErrorCode("SCHEDULE_IN_PAST")).toBe("SCHEDULE_IN_PAST");
  });

  it("only knows its own confirmations", () => {
    expect(gigDoneMessage("published")).toBe(dict.gigs.messages.published);
    expect(gigDoneMessage("<script>")).toBeUndefined();
  });
});
