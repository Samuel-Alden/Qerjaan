export type NotificationType =
  | "invitation_received"
  | "invitation_accepted"
  | "invitation_declined"
  | "invitation_withdrawn"
  | "invitation_closed"
  | "invitation_expired"
  | "terms_proposed"
  | "engagement_confirmed"
  | "engagement_started"
  | "completion_submitted"
  | "changes_requested"
  | "engagement_completed"
  | "engagement_cancelled"
  | "engagement_under_review"
  | "engagement_review_resolved"
  | "review_requested"
  | "review_revealed";

/** Where a notification leads. Every target re-checks access itself. */
export function notificationHref(n: {
  type: NotificationType;
  invitationId: string | null;
  engagementId: string | null;
  gigId: string | null;
}): string {
  if (n.engagementId) return `/dashboard/engagements/${n.engagementId}`;
  switch (n.type) {
    case "invitation_accepted":
    case "terms_proposed":
      return `/dashboard/agreements/${n.invitationId}`;
    case "invitation_declined":
    case "invitation_expired":
      return n.gigId ? `/dashboard/gigs/${n.gigId}` : "/dashboard/gigs";
    default:
      return n.invitationId
        ? `/dashboard/invitations/${n.invitationId}`
        : "/dashboard";
  }
}
