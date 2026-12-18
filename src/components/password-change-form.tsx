"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import {
  changePassword,
  PASSWORD_RESET_REDIRECT,
  PASSWORD_WORDS as WORDS,
  passwordChangeError,
  passwordLinkError,
  passwordProblem,
} from "@/lib/account-password";
import { createClient } from "@/utils/supabase/client";

/** Checks the current password on a client that saves nothing, then changes it. */
async function updatePassword(change: { email: string; current: string | null; next: string }): Promise<string | null> {
  const checker = createPlainClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: "regibee-password-check",
      },
    },
  );
  return changePassword(createClient().auth, checker.auth, change);
}

async function emailResetLink(email: string): Promise<string | null> {
  const { error } = await createClient().auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}${PASSWORD_RESET_REDIRECT}`,
  });
  return error ? passwordLinkError(error) : null;
}

/**
 * Changing the account's password, or setting a first one on an account made
 * with Google or Apple (src/lib/account-password.ts). The phone app's screen
 * is mobile/src/app/account/password.tsx.
 */
export function PasswordChangeForm({
  email,
  hasPassword: initialHasPassword,
  changeAction = updatePassword,
  linkAction = emailResetLink,
}: {
  /** The address the account signs in with. */
  email: string;
  hasPassword: boolean;
  /** Stand-ins for stories. Each returns what went wrong, or null. */
  changeAction?: typeof updatePassword;
  linkAction?: typeof emailResetLink;
}) {
  const router = useRouter();
  const [hasPassword, setHasPassword] = useState(initialHasPassword);
  const [editing, setEditing] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState<"save" | "link" | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  function close(message = "") {
    setEditing(false);
    setCurrent("");
    setNext("");
    setConfirm("");
    setError("");
    setDone(message);
  }

  async function save() {
    const typed = { current: hasPassword ? current : null, next, confirm };
    const problem = passwordProblem(typed);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy("save");
    setError("");
    const failed = await changeAction({ email, current: typed.current, next }).catch(() => passwordChangeError({}));
    setBusy(null);
    if (failed) {
      setError(failed);
      return;
    }
    setHasPassword(true);
    close(WORDS.changed);
    // Supabase also ends the link of an email address change that was waiting.
    router.refresh();
  }

  async function sendLink() {
    setBusy("link");
    setError("");
    const failed = await linkAction(email).catch(() => passwordLinkError({}));
    setBusy(null);
    if (failed) setError(failed);
    else close(WORDS.linkSent(email));
  }

  // Clears the message about the last try as soon as someone types again.
  const typing = (set: (value: string) => void) => (value: string) => {
    set(value);
    setError("");
  };

  return (
    // A gap, not space-y: the empty message at the end would leave a space.
    <div className="flex flex-col items-start gap-4">
      {!hasPassword && !editing && <p className="text-sm text-secondary">{WORDS.none}</p>}

      {editing ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) save();
          }}
          className="w-full space-y-4"
        >
          {/* Tells a password manager which saved login this is. */}
          <input type="email" autoComplete="username" value={email} readOnly hidden />
          {hasPassword && (
            <Input
              label={WORDS.current}
              type="password"
              autoComplete="current-password"
              autoFocus
              value={current}
              onChange={typing(setCurrent)}
            />
          )}
          <Input
            label={WORDS.next}
            type="password"
            autoComplete="new-password"
            autoFocus={!hasPassword}
            value={next}
            onChange={typing(setNext)}
            hint={WORDS.nextHint}
          />
          <Input
            label={WORDS.confirm}
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={typing(setConfirm)}
          />
          <p className="text-sm text-tertiary">{WORDS.signsOut}</p>
          {error && (
            <p className="text-sm text-error-primary" role="alert">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={busy !== null}>
              {busy === "save" ? "Saving..." : hasPassword ? WORDS.change : WORDS.set}
            </Button>
            <Button type="button" variant="ghost" disabled={busy !== null} onClick={() => close()}>
              Cancel
            </Button>
            {hasPassword && (
              <Button type="button" variant="link" disabled={busy !== null} onClick={sendLink}>
                {busy === "link" ? "Sending..." : WORDS.forgot}
              </Button>
            )}
          </div>
        </form>
      ) : (
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setDone("");
            setEditing(true);
          }}
        >
          {hasPassword ? WORDS.change : WORDS.set}
        </Button>
      )}

      {/* Always here, so screen readers say the message when it appears. */}
      <p role="status" className="text-sm text-secondary [overflow-wrap:anywhere] empty:hidden">
        {done}
      </p>
    </div>
  );
}
