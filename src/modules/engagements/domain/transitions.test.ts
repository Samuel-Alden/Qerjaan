import { describe, expect, it } from "vitest";
import { allowedActions, ENGAGEMENT_TRANSITIONS } from "./transitions";

/**
 * The same literal is asserted against the database in
 * supabase/tests/019_engagement_lifecycle.test.sql: change both together.
 */
const EXPECTED = [
  "confirmed|start|in_progress|either",
  "confirmed|cancel|cancelled|either",
  "in_progress|submit_completion|completion_submitted|worker",
  "in_progress|cancel|cancelled|either",
  "completion_submitted|confirm_completion|completed|client",
  "completion_submitted|request_changes|in_progress|client",
];

describe("engagement transitions", () => {
  it("match the database table exactly (parity)", () => {
    expect(
      ENGAGEMENT_TRANSITIONS.map(
        (t) => `${t.from}|${t.action}|${t.to}|${t.actor}`,
      ).sort(),
    ).toEqual([...EXPECTED].sort());
  });

  it("give each role only its own actions", () => {
    expect(allowedActions("confirmed", "client")).toEqual(["start", "cancel"]);
    expect(allowedActions("in_progress", "worker")).toEqual([
      "submit_completion",
      "cancel",
    ]);
    expect(allowedActions("in_progress", "client")).toEqual(["cancel"]);
    expect(allowedActions("completion_submitted", "worker")).toEqual([]);
    expect(allowedActions("completion_submitted", "client")).toEqual([
      "confirm_completion",
      "request_changes",
    ]);
  });

  it("allow nothing from final states", () => {
    for (const role of ["client", "worker"] as const) {
      expect(allowedActions("completed", role)).toEqual([]);
      expect(allowedActions("cancelled", role)).toEqual([]);
      expect(allowedActions("under_review", role)).toEqual([]);
    }
  });
});
