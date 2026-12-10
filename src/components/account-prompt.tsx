"use client";

import { createContext, useContext, useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import { Button as AriaButton } from "react-aria-components";
import { Button } from "@/components/ui/button";
import {
  ACCOUNT_PROMPT_CLOSED_KEY,
  ACCOUNT_PROMPT_TITLE,
  accountLoginHref,
  accountPromptBenefits,
  accountPromptEmailHint,
  accountSignupHref,
  type AccountPromptContext,
} from "@/lib/account-prompt";
import { cx } from "@/lib/utils/cx";

// Offers a signed-out guest a free account after they RSVP or give a gift.
// What it says, and why each line is true, is in src/lib/account-prompt.ts.
// Closing the card hides it for good in this browser.

const CLOSED_EVENT = "regibee:account-prompt-closed";

function readClosed(): boolean {
  try {
    return localStorage.getItem(ACCOUNT_PROMPT_CLOSED_KEY) === "1";
  } catch {
    // Some browsers refuse localStorage, for example with cookies blocked.
    return false;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CLOSED_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CLOSED_EVENT, onChange);
  };
}

function closeForGood() {
  try {
    localStorage.setItem(ACCOUNT_PROMPT_CLOSED_KEY, "1");
  } catch {
    // Not saved, but it still goes away for now.
  }
  window.dispatchEvent(new Event(CLOSED_EVENT));
}

/**
 * Whether the card stays hidden. The server can't read localStorage, so the
 * server's answer is "hidden", and the card shows once the page runs in the
 * browser. Someone who closed it never sees it flash.
 */
function useClosed(): boolean {
  return useSyncExternalStore(subscribe, readClosed, () => true);
}

export interface AccountPromptProps {
  context: AccountPromptContext;
  /** Where signing up or logging in comes back to: a path on the website. */
  returnTo: string;
  /** The email the guest gave, filled in on the sign-up page. */
  email?: string | null;
  /** The name the guest gave, filled in on the sign-up page. */
  name?: string | null;
  /**
   * "card" is a section of its own, with an X to close it for good.
   * "compact" sits in a gift's thank-you step, which its Done button closes.
   */
  variant?: "card" | "compact";
  className?: string;
}

export function AccountPrompt({ context, returnTo, email, name, variant = "card", className }: AccountPromptProps) {
  const closed = useClosed();
  if (closed) return null;

  const compact = variant === "compact";
  const hint = accountPromptEmailHint(email);

  return (
    <section
      aria-labelledby={compact ? undefined : "account-prompt-heading"}
      aria-label={compact ? ACCOUNT_PROMPT_TITLE : undefined}
      className={cx(
        "text-left",
        compact ? "w-full rounded-xl bg-secondary p-4" : "rounded-2xl border border-secondary p-5",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <h2
          id={compact ? undefined : "account-prompt-heading"}
          className={compact ? "text-sm font-semibold text-primary" : "font-display text-lg font-semibold text-primary"}
        >
          {ACCOUNT_PROMPT_TITLE}
        </h2>
        {!compact && (
          <AriaButton
            aria-label="Close"
            onPress={closeForGood}
            className="-mt-1 -mr-1.5 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-tertiary transition outline-none hover:bg-primary_hover hover:text-secondary focus-visible:ring-2 focus-visible:ring-brand-solid max-sm:size-11"
          >
            <X aria-hidden="true" className="size-4" />
          </AriaButton>
        )}
      </div>
      <ul className={cx("space-y-1.5 text-secondary", compact ? "mt-2 text-sm" : "mt-3")}>
        {accountPromptBenefits(context).map((line) => (
          <li key={line} className="flex items-start gap-2">
            <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-tertiary" />
            <span>{line}</span>
          </li>
        ))}
      </ul>
      <div className={cx("flex flex-wrap items-center gap-2", compact ? "mt-3" : "mt-4")}>
        <Button variant={compact ? "outline" : "default"} asChild>
          <Link href={accountSignupHref(returnTo, email, name)}>Make a free account</Link>
        </Button>
        <Button variant="ghost" asChild>
          <Link href={accountLoginHref(returnTo)}>Log in</Link>
        </Button>
      </div>
      {hint && <p className="mt-2 text-sm text-tertiary">{hint}</p>}
    </section>
  );
}

/**
 * Turns the account card on for a list's gift dialogs, which sit at many
 * depths of the list's page. Null (the default) leaves it off: for someone
 * signed in, a list's managers and the demo.
 */
const AccountOfferContext = createContext<{ returnTo: string } | null>(null);

export function AccountOfferProvider({ returnTo, children }: { returnTo: string | null; children: React.ReactNode }) {
  const value = useMemo(() => (returnTo ? { returnTo } : null), [returnTo]);
  return <AccountOfferContext.Provider value={value}>{children}</AccountOfferContext.Provider>;
}

export function useAccountOffer() {
  return useContext(AccountOfferContext);
}
