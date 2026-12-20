import { z } from "zod";
import { MULTI_LINE_FORBIDDEN } from "@/modules/gigs/schemas";

export const MESSAGE_MAX = 2000;

/** One chat message. The database re-checks everything (ADR-3). */
export const messageSchema = z.object({
  conversationId: z.uuid(),
  body: z
    .string()
    .trim()
    .min(1, "invalid")
    .max(MESSAGE_MAX, "invalid")
    .refine((v) => !MULTI_LINE_FORBIDDEN.test(v), "invalid"),
});

export const conversationIdSchema = z.uuid();
