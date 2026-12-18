import { z } from "zod";

export const MAX_SKILLS = 20;

/** Skill ids submitted from the picker (one form field per id). */
export const skillIdsSchema = z
  .array(z.uuid())
  .transform((ids) => [...new Set(ids)])
  .pipe(z.array(z.uuid()).max(MAX_SKILLS));

/** Free-text search; the database ignores queries outside 2–60 characters. */
export const skillQuerySchema = z.string().trim().min(2).max(60);
