"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/browser";
import { formatDateTime, type IndonesianTimezone } from "@/lib/time";
import { ReportButton } from "@/modules/reports/components/report-button";
import { markConversationRead, sendMessage, type SendState } from "../actions";
import type { ChatMessage } from "../queries";
import { MESSAGE_MAX } from "../schemas";

const t = getDictionary().messaging;
const initial: SendState = { status: "idle" };

function addUnique(list: ChatMessage[], m: ChatMessage): ChatMessage[] {
  if (list.some((x) => x.id === m.id)) return list;
  return [...list, m].sort(
    (a, b) =>
      a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  );
}

/**
 * A live chat. Messages arrive through Supabase Realtime; the database's row
 * rules decide who receives them (participants only, not blocked). Sending
 * goes through a Server Action and the `send_message` RPC (ADR-3).
 */
export function ChatPanel({
  conversationId,
  myProfileId,
  otherName,
  initialMessages,
  isOpen,
  timezone,
}: {
  conversationId: string;
  myProfileId: string;
  otherName: string;
  initialMessages: ChatMessage[];
  isOpen: boolean;
  timezone: IndonesianTimezone;
}) {
  const [messages, setMessages] = useState(initialMessages);
  const [state, action, pending] = useActionState(sendMessage, initial);
  const formRef = useRef<HTMLFormElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const lastSent = useRef<string | null>(null);

  // Live updates for this conversation.
  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    void markConversationRead(conversationId);
    void (async () => {
      // Join with the signed-in user's token, not the anonymous key: the
      // row rules decide what this subscriber receives, so an anonymous
      // join would receive nothing.
      await supabase.realtime.setAuth();
      if (cancelled) return;
      channel = supabase
        .channel(`conversation:${conversationId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "messages",
            filter: `conversation_id=eq.${conversationId}`,
          },
          (payload) => {
            const row = payload.new as {
              id: string;
              sender_profile_id: string;
              body: string;
              created_at: string;
            };
            setMessages((list) =>
              addUnique(list, {
                id: row.id,
                senderProfileId: row.sender_profile_id,
                body: row.body,
                createdAt: row.created_at,
              }),
            );
            if (row.sender_profile_id !== myProfileId) {
              void markConversationRead(conversationId);
            }
          },
        )
        .subscribe();
    })();
    return () => {
      cancelled = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [conversationId, myProfileId]);

  // Show the sender's own message at once and clear the box.
  useEffect(() => {
    if (state.sent && lastSent.current !== state.sent.id) {
      lastSent.current = state.sent.id;
      const sent = state.sent;
      setMessages((list) =>
        addUnique(list, {
          id: sent.id,
          senderProfileId: myProfileId,
          body: sent.body,
          createdAt: sent.createdAt,
        }),
      );
      formRef.current?.reset();
    }
  }, [state.sent, myProfileId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length]);

  return (
    <div className="grid gap-4">
      <ol
        className="grid max-h-[60vh] gap-2 overflow-y-auto rounded-lg border p-3"
        aria-label={t.label}
        aria-live="polite"
        data-testid="chat-messages"
      >
        {messages.length === 0 ? (
          <li className="text-sm text-muted-foreground">{t.noMessages}</li>
        ) : (
          messages.map((m) => {
            const mine = m.senderProfileId === myProfileId;
            return (
              <li
                key={m.id}
                className={`grid max-w-[85%] gap-1 rounded-lg px-3 py-2 text-sm ${
                  mine ? "justify-self-end bg-primary/10" : "bg-muted"
                }`}
              >
                <span className="text-xs text-muted-foreground">
                  {mine ? t.you : otherName} ·{" "}
                  {formatDateTime(m.createdAt, timezone)}
                </span>
                {/* Plain text: React escapes it; links are not made clickable. */}
                <span className="whitespace-pre-wrap break-words">
                  {m.body}
                </span>
                {mine ? null : (
                  <ReportButton targetType="message" targetId={m.id} />
                )}
              </li>
            );
          })
        )}
        <div ref={endRef} />
      </ol>

      {isOpen ? (
        <form ref={formRef} action={action} className="grid gap-2">
          <FormMessage
            status={state.status === "error" ? "error" : "idle"}
            message={state.status === "error" ? state.message : undefined}
          />
          <input type="hidden" name="conversationId" value={conversationId} />
          <label htmlFor="body" className="sr-only">
            {t.label}
          </label>
          <textarea
            id="body"
            name="body"
            rows={3}
            required
            maxLength={MESSAGE_MAX}
            placeholder={t.placeholder}
            className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          />
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">{t.live}</p>
            <Button type="submit" disabled={pending}>
              {t.send}
            </Button>
          </div>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">{t.closed}</p>
      )}
    </div>
  );
}
