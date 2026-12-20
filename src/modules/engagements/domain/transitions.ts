/**
 * Engagement state machine (ARCHITECTURE §8.5), as pure data. The database
 * enforces the same table (`private.engagement_transitions()`); the unit and
 * pgTAP parity tests keep the two identical. under_review arrives with
 * moderation (M18).
 */
export type EngagementStatus =
  | "confirmed"
  | "in_progress"
  | "completion_submitted"
  | "completed"
  | "cancelled"
  | "under_review";

export type EngagementAction =
  | "start"
  | "submit_completion"
  | "confirm_completion"
  | "request_changes"
  | "cancel";

export type Actor = "client" | "worker" | "either";

export const ENGAGEMENT_TRANSITIONS: readonly {
  from: EngagementStatus;
  action: EngagementAction;
  to: EngagementStatus;
  actor: Actor;
}[] = [
  { from: "confirmed", action: "start", to: "in_progress", actor: "either" },
  { from: "confirmed", action: "cancel", to: "cancelled", actor: "either" },
  {
    from: "in_progress",
    action: "submit_completion",
    to: "completion_submitted",
    actor: "worker",
  },
  { from: "in_progress", action: "cancel", to: "cancelled", actor: "either" },
  {
    from: "completion_submitted",
    action: "confirm_completion",
    to: "completed",
    actor: "client",
  },
  {
    from: "completion_submitted",
    action: "request_changes",
    to: "in_progress",
    actor: "client",
  },
];

/** User-chosen cancellation reasons (ENG-08); 'blocked' is set by the system only. */
export const CANCEL_REASONS = [
  "schedule_conflict",
  "price_disagreement",
  "no_show",
  "other_party_request",
  "safety",
  "other",
] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number];

/** The actions `role` may take from `status`, in table order. */
export function allowedActions(
  status: EngagementStatus,
  role: "client" | "worker",
): EngagementAction[] {
  return ENGAGEMENT_TRANSITIONS.filter(
    (t) => t.from === status && (t.actor === "either" || t.actor === role),
  ).map((t) => t.action);
}
