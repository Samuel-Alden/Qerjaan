import { describe, expect, it } from "vitest";
import { invitationErrorMessage, knownInviteErrorCode } from "./messages";

describe("invitation messages", () => {
  it("uses one neutral message for ineligible workers", () => {
    expect(invitationErrorMessage("WORKER_NOT_ELIGIBLE")).toBe(
      "Pekerja ini tidak dapat diundang untuk kebutuhan ini.",
    );
  });

  it("names the active-invitation limit", () => {
    expect(invitationErrorMessage("INVITATION_LIMIT_REACHED")).toMatch(/3/);
  });

  it("falls back to a generic message", () => {
    expect(invitationErrorMessage("SOMETHING_ELSE")).toBe(
      invitationErrorMessage(null),
    );
  });

  it("only lets known codes into URLs", () => {
    expect(knownInviteErrorCode("WORKER_NOT_ELIGIBLE")).toBe(
      "WORKER_NOT_ELIGIBLE",
    );
    expect(knownInviteErrorCode("<script>")).toBe("UNKNOWN");
  });
});
