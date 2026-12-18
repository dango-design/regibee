// Changing the password on an account, or setting a first one on an account
// made with Google or Apple. Supabase Auth does the change. It also signs the
// account out everywhere else and emails a notice (password_changed in
// src/lib/auth-email-templates.ts).
//
// The website's form (src/components/password-change-form.tsx) and the phone
// app's screen (mobile/src/app/account/password.tsx) share these words and
// rules. No imports, so the app can share it through @shared/*.

/** minimum_password_length in supabase/config.toml, and on production. */
export const MIN_PASSWORD_LENGTH = 6;

/** Where the link in a password reset email goes, on the site. */
export const PASSWORD_RESET_REDIRECT = "/auth/callback?next=/reset-password";

type Refusal = { code?: string; status?: number; message?: string };

export interface PasswordFields {
  /** Null when the account has no password yet. */
  current: string | null;
  next: string;
  confirm: string;
}

/** What's wrong with what someone typed, or null. */
export function passwordProblem({ current, next, confirm }: PasswordFields): string | null {
  if (current === "") return "Enter your current password.";
  if (next.length < MIN_PASSWORD_LENGTH) return `Use a new password of at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (next !== confirm) return "The new passwords don't match.";
  if (next === current) return "That's already your password.";
  return null;
}

/** What to say when Supabase refuses the current password or the new one. */
export function passwordChangeError(error: Refusal): string {
  const code = error.code ?? "";
  if (code === "invalid_credentials" || code === "current_password_mismatch" || code === "current_password_required") {
    return "That's not your current password.";
  }
  if (code === "same_password") return "That's already your password.";
  if (code === "weak_password") return "That password is too easy to guess. Try a longer one.";
  if (error.status === 429) return "Too many tries. Wait a few minutes, then try again.";
  return "That didn't work. Try again.";
}

/** What to say when Supabase won't send a reset link. */
export function passwordLinkError(error: Refusal): string {
  return error.status === 429
    ? "We can't send a link yet. Try again in a few minutes."
    : "That didn't send. Try again.";
}

/**
 * The session in a reset link asked for in the phone app, from the page's
 * #fragment, or null. The website's own links carry a code instead, which
 * src/app/auth/callback/route.ts exchanges.
 */
export function recoverySession(hash: string): { access_token: string; refresh_token: string } | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const access_token = params.get("access_token");
  const refresh_token = params.get("refresh_token");
  if (params.get("type") !== "recovery" || !access_token || !refresh_token) return null;
  return { access_token, refresh_token };
}

/** The parts of Supabase's auth client this uses. The website and the app have different versions of it. */
interface PasswordAuth {
  signInWithPassword(credentials: { email: string; password: string }): Promise<{ error: Refusal | null }>;
  signOut(options: { scope: "local" }): Promise<unknown>;
  updateUser(attributes: { password: string; current_password?: string }): Promise<{ error: Refusal | null }>;
}

/**
 * Changes the password. Returns what to tell the person, or null when it worked.
 *
 * Supabase refuses a change without the current password
 * (require_current_password in supabase/config.toml, and a setting on
 * production), so it's sent with the change. This also signs in with it
 * first, so the check doesn't depend on that setting. It does so on
 * `checker`: a second client that saves nothing, which keeps the person's own
 * session as it is.
 */
export async function changePassword(
  auth: PasswordAuth,
  checker: PasswordAuth,
  { email, current, next }: { email: string; current: string | null; next: string },
): Promise<string | null> {
  if (current !== null) {
    const { error } = await checker.signInWithPassword({ email, password: current });
    if (error) return passwordChangeError(error);
    // Ends only the session the check made.
    await checker.signOut({ scope: "local" });
  }
  const { error } = await auth.updateUser({
    password: next,
    ...(current !== null ? { current_password: current } : {}),
  });
  return error ? passwordChangeError(error) : null;
}

export const PASSWORD_WORDS = {
  title: "Password",
  change: "Change password",
  set: "Set a password",
  none: "You don't have a password yet.",
  current: "Current password",
  next: "New password",
  nextHint: `At least ${MIN_PASSWORD_LENGTH} characters.`,
  confirm: "Confirm new password",
  signsOut: "You'll be signed out on your other devices.",
  forgot: "Forgot your password?",
  changed: "Your password was changed.",
  linkSent: (email: string) => `We sent a link to ${email} to set a new password.`,
} as const;
