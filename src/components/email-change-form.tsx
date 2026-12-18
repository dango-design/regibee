"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import { cancelEmailChange } from "@/lib/actions/account-email";
import {
  EMAIL_CHANGE_REDIRECT,
  EMAIL_CHANGE_WORDS as WORDS,
  emailChangeError,
  newEmailProblem,
  pendingEmailText,
  type AccountEmail,
} from "@/lib/account-email";
import { createClient } from "@/utils/supabase/client";

type Result = { error?: string | null } | undefined | void;

/** Asks Supabase to email the new address a link. The address changes when it's opened. */
async function requestEmailChange(address: string): Promise<Result> {
  const { error } = await createClient().auth.updateUser(
    { email: address },
    { emailRedirectTo: `${window.location.origin}${EMAIL_CHANGE_REDIRECT}` },
  );
  return error ? { error: emailChangeError(error) } : undefined;
}

/**
 * The account's email address, and changing it (src/lib/account-email.ts).
 * A new address waits until the link emailed to it is opened. The phone
 * app's screen is mobile/src/app/account/email.tsx.
 */
export function EmailChangeForm({
  email,
  changeAction = requestEmailChange,
  cancelAction = cancelEmailChange,
}: {
  email: AccountEmail;
  /** Stand-ins for stories. */
  changeAction?: (address: string) => Promise<Result>;
  cancelAction?: () => Promise<Result>;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<Pick<AccountEmail, "pending" | "ended">>(email);
  const [editing, setEditing] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState<"send" | "cancel" | null>(null);
  const [error, setError] = useState("");
  const [sentAgain, setSentAgain] = useState(false);

  // Changing the password ends a waiting link. The page then loads again and
  // says so in `email`, so this follows it.
  const [loadedEnded, setLoadedEnded] = useState(email.ended);
  if (email.ended !== loadedEnded) {
    setLoadedEnded(email.ended);
    setPending(email);
  }

  async function send(address: string, again = false) {
    setBusy("send");
    setError("");
    setSentAgain(false);
    let failed = "";
    try {
      failed = (await changeAction(address))?.error ?? "";
    } catch {
      failed = emailChangeError({});
    }
    if (failed) {
      setError(failed);
    } else {
      setPending({ pending: address, ended: false });
      setEditing(false);
      setTyped("");
      setSentAgain(again);
      router.refresh();
    }
    setBusy(null);
  }

  async function cancel() {
    setBusy("cancel");
    setError("");
    setSentAgain(false);
    let failed = "";
    try {
      failed = (await cancelAction())?.error ?? "";
    } catch {
      failed = WORDS.cancelFailed;
    }
    if (failed) {
      setError(failed);
    } else {
      setPending({ pending: null, ended: false });
      router.refresh();
    }
    setBusy(null);
  }

  return (
    <div className="space-y-4">
      <p className="break-all text-sm font-medium text-secondary">{email.address}</p>

      {pending.pending && !editing && (
        <div className="space-y-3 rounded-lg bg-secondary p-3" role="status">
          <p className="text-sm text-secondary [overflow-wrap:anywhere]">{pendingEmailText(pending)}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy !== null}
              onClick={() => send(pending.pending!, true)}
            >
              {busy === "send" ? "Sending..." : WORDS.sendAgain}
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={busy !== null} onClick={cancel}>
              {busy === "cancel" ? "Cancelling..." : WORDS.cancelChange}
            </Button>
            {sentAgain && <span className="text-sm text-tertiary">Sent</span>}
          </div>
        </div>
      )}

      {editing ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const address = typed.trim();
            const problem = newEmailProblem(email.address, address);
            if (problem) setError(problem);
            else send(address);
          }}
          className="space-y-3"
        >
          <Input
            label={WORDS.field}
            type="email"
            autoComplete="email"
            autoFocus
            value={typed}
            onChange={(value) => {
              setTyped(value);
              setError("");
            }}
            hint={WORDS.hint}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={busy !== null}>
              {busy === "send" ? "Sending..." : WORDS.send}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={busy !== null}
              onClick={() => {
                setEditing(false);
                setTyped("");
                setError("");
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        !pending.pending && (
          <Button type="button" variant="outline" onClick={() => setEditing(true)}>
            {WORDS.change}
          </Button>
        )
      )}

      {error && (
        <p className="text-sm text-error-primary" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
