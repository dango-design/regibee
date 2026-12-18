"use client";

import { useEffect } from "react";
import { trackClick } from "@/lib/analytics-client";
import type { SignupSource } from "@/lib/signup-source";

// Bots open a page, follow its sign-up link and leave within 8 seconds. Nearly
// every view of /signup was one in December 2026.
const LONGER_THAN_A_BOT_MS = 10_000;

/**
 * Counts the sign-up page once a person is using it: they tapped, typed or
 * scrolled, or had it on screen for 10 seconds. This is also how a tap on an
 * email's "Sign up free" is counted, since mail scanners open those links too.
 */
export function useCountSignupOpened(source: SignupSource): void {
  useEffect(() => {
    const stop = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const count = () => {
      if (stop.signal.aborted) return;
      stop.abort();
      clearTimeout(timer);
      trackClick("signup_opened", { source });
    };
    const wait = () => {
      clearTimeout(timer);
      if (document.visibilityState === "visible") timer = setTimeout(count, LONGER_THAN_A_BOT_MS);
    };
    for (const event of ["pointerdown", "keydown", "touchstart", "wheel"] as const) {
      window.addEventListener(event, count, { signal: stop.signal, passive: true });
    }
    document.addEventListener("visibilitychange", wait, { signal: stop.signal });
    wait();
    return () => {
      stop.abort();
      clearTimeout(timer);
    };
  }, [source]);
}
