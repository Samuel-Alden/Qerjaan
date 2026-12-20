"use client";

import { useEffect, useRef } from "react";

/**
 * Cloudflare Turnstile (M20): bot protection on the auth forms. Supabase Auth
 * verifies the token itself. The script is Cloudflare's own (no npm package)
 * and is loaded only on pages that render this widget.
 *
 * Without NEXT_PUBLIC_TURNSTILE_SITE_KEY, Cloudflare's always-pass test key is
 * used (local development and CI).
 */
const TEST_SITE_KEY = "1x00000000000000000000AA";
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || TEST_SITE_KEY;
const SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type TurnstileApi = {
  render: (
    el: HTMLElement,
    opts: {
      sitekey: string;
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
      language?: string;
    },
  ) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  scriptPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPT_SRC;
    s.async = true;
    s.onload = () =>
      window.turnstile
        ? resolve(window.turnstile)
        : reject(new Error("no turnstile"));
    s.onerror = () => {
      scriptPromise = null;
      reject(new Error("turnstile failed to load"));
    };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

/**
 * Renders the widget; its token is posted as `cf-turnstile-response`. `onToken` reports
 * whether a token is ready (the form disables submit until it is).
 * `resetKey` changes after each submit: tokens are single-use.
 */
export function Turnstile({
  onToken,
  resetKey,
}: {
  onToken: (ready: boolean) => void;
  resetKey: unknown;
}) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);

  useEffect(() => {
    onTokenRef.current = onToken;
  });

  useEffect(() => {
    let cancelled = false;
    loadTurnstile()
      .then((api) => {
        if (cancelled || !box.current || widget.current) return;
        widget.current = api.render(box.current, {
          sitekey: SITE_KEY,
          language: "id",
          callback: () => {
            onTokenRef.current(true);
          },
          "expired-callback": () => {
            onTokenRef.current(false);
          },
          "error-callback": () => {
            onTokenRef.current(false);
          },
        });
      })
      .catch(() => onTokenRef.current(false));
    return () => {
      cancelled = true;
      if (widget.current && window.turnstile) {
        window.turnstile.remove(widget.current);
        widget.current = null;
      }
    };
  }, []);

  // A used token is spent: get a fresh one after every submit.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    onTokenRef.current(false);
    if (widget.current && window.turnstile) {
      window.turnstile.reset(widget.current);
    }
  }, [resetKey]);

  return (
    // Turnstile adds its own hidden `cf-turnstile-response` input inside the
    // box (React never re-renders it, so the token is not overwritten).
    <div ref={box} />
  );
}
