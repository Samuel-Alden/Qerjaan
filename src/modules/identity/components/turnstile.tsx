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
      "response-field"?: boolean;
      "feedback-enabled"?: boolean;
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
 * Renders the widget. It must sit OUTSIDE the <form>: Cloudflare's script
 * hooks into a form it is placed in, which can swallow React's submit (seen
 * in CI). The token goes to `onToken` ("" when there is none); the form keeps
 * it in a hidden input React controls. `resetKey` changes after each submit:
 * tokens are single-use.
 */
export function Turnstile({
  onToken,
  resetKey,
}: {
  onToken: (token: string) => void;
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
          // No hidden field of Cloudflare's own: the form owns the token.
          "response-field": false,
          // No full-page feedback overlay when the widget has a problem: it
          // sits over the form and swallows the next click (seen in CI).
          "feedback-enabled": false,
          callback: (token) => {
            onTokenRef.current(token);
          },
          "expired-callback": () => {
            onTokenRef.current("");
          },
          "error-callback": () => {
            onTokenRef.current("");
          },
        });
      })
      .catch(() => onTokenRef.current(""));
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
    onTokenRef.current("");
    if (widget.current && window.turnstile) {
      window.turnstile.reset(widget.current);
    }
  }, [resetKey]);

  // Reserve the widget's height (65 px) so the page does not jump when it
  // appears: the jump moved the submit button under the user's (and CI's)
  // click.
  return <div ref={box} className="min-h-[65px]" />;
}
