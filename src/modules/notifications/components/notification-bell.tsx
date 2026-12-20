"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getDictionary, interpolate } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/browser";
import { getUnreadNotificationCount } from "../actions";

const t = getDictionary().notifications;

/**
 * Header bell with a live unread count. New notifications arrive through
 * Realtime; the row rules deliver only the recipient's own rows.
 */
export function NotificationBell({
  profileId,
  initialCount,
}: {
  profileId: string;
  initialCount: number;
}) {
  const [count, setCount] = useState(initialCount);

  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    void (async () => {
      // Join with the user's token (an anonymous join would receive nothing).
      await supabase.realtime.setAuth();
      if (cancelled) return;
      channel = supabase
        .channel(`notifications:${profileId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "notifications",
            filter: `recipient_profile_id=eq.${profileId}`,
          },
          // Re-fetch the filtered count rather than adding 1, so the bell
          // always matches the list (blocks and hidden gigs).
          () => {
            void getUnreadNotificationCount().then(setCount);
          },
        )
        .subscribe();
    })();
    return () => {
      cancelled = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [profileId]);

  const label = count > 0 ? interpolate(t.bellUnread, { count }) : t.bell;
  return (
    <Link
      href="/dashboard/notifications"
      aria-label={label}
      title={label}
      className="relative inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-muted"
      data-testid="notification-bell"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
      {count > 0 ? (
        <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] font-semibold leading-4 text-primary-foreground">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}
