// Where to go back to after signing up or logging in from the account offer
// (src/components/account-prompt.tsx), such as the invitation the guest just
// answered. The website does this with ?redirect= on its sign-up and log-in
// pages. Here the sign-in and sign-up screens go away by themselves once the
// account is signed in (Stack.Protected in src/app/_layout.tsx), so the root
// navigator opens the page again with useReturnAfterSignIn.
//
// The path is kept on the phone, not only in memory: confirming a new
// account's email means leaving the app for the mail app, and the phone may
// close the app meanwhile. It's used once, and only within a day.

import { usePathname } from "expo-router";
import { useEffect, useRef } from "react";

import { signupSource, type SignupSource } from "@shared/signup-source";

import { kvStorage } from "@/lib/kv-storage";
import { setSignupSource } from "@/lib/signup-source";
import { nativeScreenKey, openSite, sitePath } from "@/lib/web";

const KEY = "regibee.account-return";
const KEEP_FOR_MS = 24 * 60 * 60 * 1000;

/**
 * Saves the website path to open after the next sign-in, such as
 * "/e/<slug>?g=<token>". The kind of page is also the source of an account made
 * next, unless `from` names a closer one, such as the offer of an account.
 */
export function rememberReturn(path: string, from?: SignupSource) {
  setSignupSource(signupSource(from, sitePath(path)));
  kvStorage.setItem(KEY, JSON.stringify({ path: sitePath(path), at: Date.now() })).catch(() => {});
}

/** The saved path, once: it's removed as it's read. Null when there's none, or it's more than a day old. */
async function takeReturn(): Promise<string | null> {
  const raw = await kvStorage.getItem(KEY).catch(() => null);
  if (!raw) return null;
  await kvStorage.removeItem(KEY).catch(() => {});
  try {
    const { path, at } = JSON.parse(raw) as { path?: unknown; at?: unknown };
    if (typeof path !== "string" || typeof at !== "number" || Date.now() - at > KEEP_FOR_MS) return null;
    return path;
  } catch {
    return null;
  }
}

/**
 * Opens the saved path when someone signs in while the app is running. Only
 * on that change: an account already signed in when the app opens leaves a
 * saved path alone, and it runs out after a day. `ready` is false until the
 * app has read the session saved on the phone, which isn't a sign-in.
 */
export function useReturnAfterSignIn(userId: string | null, ready: boolean) {
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);
  // Undefined until the saved session has been read.
  const previous = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (!ready) return;
    const before = previous.current;
    previous.current = userId;
    if (before === undefined || before || !userId) return;
    let cancelled = false;
    takeReturn().then((path) => {
      if (cancelled || !path) return;
      // Signing up straight away keeps the page under the sign-up screen, so
      // it may be showing already.
      const key = nativeScreenKey(path);
      if (key && key === pathnameRef.current) return;
      openSite(path);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, ready]);
}
