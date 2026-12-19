import type { Session } from "@supabase/supabase-js";

import { changePassword, PASSWORD_RESET_REDIRECT } from "@shared/account-password";
import { safeAppPath } from "@shared/in-app";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { DEMO_USER_ID, setDemoActive } from "@/lib/demo";
import { moveSignedOutGifts } from "@/lib/my-gifts";
import { moveSignedOutPledges } from "@/lib/my-pledges";
import { forgetThisPhone, registerAfterSignIn } from "@/lib/notifications";
import { queryClient } from "@/lib/query";
import { currentSignupSource } from "@/lib/signup-source";
import { passwordCheckClient, supabase, SITE_URL } from "@/lib/supabase";

interface AuthState {
  session: Session | null;
  /** Looking around with sample data, without an account. */
  demo: boolean;
  /** The signed-in user's id, or the demo's. Empty when signed out. */
  userId: string;
  /** False until the saved session has been read from storage. */
  isReady: boolean;
  startDemo: () => void;
  endDemo: () => void;
}

const AuthContext = createContext<AuthState>({
  session: null,
  demo: false,
  userId: "",
  isReady: false,
  startDemo: () => {},
  endDemo: () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [demo, setDemo] = useState(false);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(usable(data.session));
      setIsReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(usable(next));
      setIsReady(true);
      // Signing in ends the demo.
      if (next) {
        setDemoActive(false);
        setDemo(false);
      }
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  // Saves this phone's push token for the account after sign-in, and each
  // time the app starts signed in, so a changed token is picked up.
  const signedInUserId = session?.user.id;
  useEffect(() => {
    if (signedInUserId) registerAfterSignIn();
  }, [signedInUserId]);

  // Gifts reserved on this phone while signed out become the account's, so
  // its lists show them as this person's.
  useEffect(() => {
    if (!signedInUserId) return;
    moveSignedOutGifts(signedInUserId)
      .then(() => queryClient.invalidateQueries({ queryKey: ["public-list"] }))
      .catch(() => {});
    // What they chipped in on group gifts too.
    moveSignedOutPledges(signedInUserId)
      .then(() => queryClient.invalidateQueries({ queryKey: ["group-gift"] }))
      .catch(() => {});
  }, [signedInUserId]);

  // Data hooks read the demo flag outside React. Keep it in step with this state.
  setDemoActive(demo && !session);

  const value: AuthState = {
    session,
    demo,
    userId: session?.user.id ?? (demo ? DEMO_USER_ID : ""),
    isReady,
    startDemo: () => {
      setDemoActive(true);
      setDemo(true);
    },
    endDemo: () => {
      setDemoActive(false);
      setDemo(false);
      queryClient.removeQueries({ queryKey: ["dashboard", DEMO_USER_ID] });
      queryClient.removeQueries({ queryKey: ["registry"] });
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// Guests get anonymous sessions on the website when they reserve a gift.
// Those aren't accounts, so the app treats them as signed out. The app's own
// guest session is a separate client (guestSupabase in src/lib/supabase.ts),
// so it never shows up here.
function usable(session: Session | null) {
  return session && !session.user.is_anonymous ? session : null;
}

export function useSession() {
  return useContext(AuthContext);
}

export async function signIn(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
}

/**
 * Creates an account the same way the website's sign-up page does. When the
 * project asks people to confirm their email address, there's no session yet
 * and this returns "confirm". The link in that email opens the website at
 * `next`, a path on it: the guest page the account offer was on, or the
 * dashboard.
 */
export async function signUp(input: { fullName: string; email: string; password: string; findable: boolean; next?: string }) {
  const next = safeAppPath(input.next);
  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: {
      data: {
        full_name: input.fullName.trim(),
        // Read by the handle_new_user trigger (017_profile_links_and_email_search.sql).
        findable: input.findable,
        // Counted once the account is confirmed (src/lib/new-accounts.ts on the website).
        signup_source: currentSignupSource(),
      },
      emailRedirectTo: `${SITE_URL}/auth/callback?next=${encodeURIComponent(next === "/" ? "/dashboard" : next)}`,
    },
  });
  if (error) throw error;
  return data.session ? "signed-in" : "confirm";
}

/** Sends the website's password reset email. The link opens the website's reset page. */
export async function sendPasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${SITE_URL}${PASSWORD_RESET_REDIRECT}`,
  });
  if (error) throw error;
}

/**
 * Changes the signed-in account's password. `current` is null when it has none
 * yet. Returns what to tell the person, or null when it worked.
 */
export function changeAccountPassword(change: { email: string; current: string | null; next: string }) {
  return changePassword(supabase.auth, passwordCheckClient().auth, change);
}

export async function signOut() {
  // Stop pushes to this phone for this account, while the session can still delete its row.
  await forgetThisPhone();
  // "local" ends only this phone's session. The website stays signed in.
  await supabase.auth.signOut({ scope: "local" });
}
