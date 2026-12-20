import { describe, expect, it } from "vitest";
import { notificationHref } from "./links";

const base = { invitationId: "i1", engagementId: null, gigId: "g1" };

describe("notificationHref", () => {
  it("sends engagement news to the engagement", () => {
    expect(
      notificationHref({
        ...base,
        type: "completion_submitted",
        engagementId: "e1",
      }),
    ).toBe("/dashboard/engagements/e1");
  });

  it("sends terms and acceptances to the agreement", () => {
    expect(notificationHref({ ...base, type: "terms_proposed" })).toBe(
      "/dashboard/agreements/i1",
    );
    expect(notificationHref({ ...base, type: "invitation_accepted" })).toBe(
      "/dashboard/agreements/i1",
    );
  });

  it("sends a decline to the client's gig and the rest to the invitation", () => {
    expect(notificationHref({ ...base, type: "invitation_declined" })).toBe(
      "/dashboard/gigs/g1",
    );
    expect(notificationHref({ ...base, type: "invitation_received" })).toBe(
      "/dashboard/invitations/i1",
    );
  });
});
