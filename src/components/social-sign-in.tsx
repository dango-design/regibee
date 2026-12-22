"use client";

import { useState } from "react";
import { AgreeToTerms } from "@/components/agree-to-terms";
import { Button } from "@/components/ui/button";
import { createClient } from "@/utils/supabase/client";
import { PROVIDER_LABELS, type SignInProvider } from "@/lib/sign-in-providers";
import type { SignupSource } from "@/lib/signup-source";

/**
 * "Continue with Google" and "Continue with Apple" on the sign-in and sign-up
 * pages, above the email form. Shows only the providers turned on in Supabase
 * (getSignInProviders), and nothing when there are none.
 *
 * Supabase sends the browser to Google or Apple, then back to /auth/callback,
 * which signs it in and opens `next`. A new account made this way starts out
 * of search, as if the sign-up page's "Let friends find me" box were clear:
 * the person never saw the box. They can turn it on on the Account page.
 * The callback counts it under `source`.
 *
 * The buttons have their own line about the terms, since both can make an
 * account and the sign-up page's line is under its form, off the bottom of a
 * phone's screen.
 */
export function SocialSignIn({
  providers,
  next,
  source,
}: {
  providers: SignInProvider[];
  next: string;
  source: SignupSource;
}) {
  const [busy, setBusy] = useState<SignInProvider | null>(null);
  const [error, setError] = useState("");

  if (providers.length === 0) return null;

  async function start(provider: SignInProvider) {
    setBusy(provider);
    setError("");
    const callback = new URL("/auth/callback", window.location.origin);
    callback.searchParams.set("next", next);
    callback.searchParams.set("from", source);
    const { error } = await createClient().auth.signInWithOAuth({
      provider,
      options: { redirectTo: callback.toString() },
    });
    // On success the browser is already leaving for Google or Apple.
    if (error) {
      setError(error.message);
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        {providers.map((provider) => (
          <Button
            key={provider}
            type="button"
            variant="outline"
            className="w-full"
            disabled={busy !== null}
            onClick={() => start(provider)}
          >
            <span className="inline-flex items-center gap-2">
              {provider === "google" ? <GoogleLogo /> : <AppleLogo />}
              {PROVIDER_LABELS[provider]}
            </span>
          </Button>
        ))}
      </div>
      {error && <p className="text-sm text-error-primary">{error}</p>}
      <AgreeToTerms by="continuing" />
      <div className="flex items-center gap-3 text-xs text-tertiary" aria-hidden="true">
        <span className="h-px flex-1 bg-border-secondary" />
        or
        <span className="h-px flex-1 bg-border-secondary" />
      </div>
    </div>
  );
}

// Google's "G" in its own colors, as its branding guidelines ask.
function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" className="size-5 shrink-0" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.9z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
    </svg>
  );
}

// Apple's logo in the text color: black on the light page, white on the dark one.
function AppleLogo() {
  return (
    <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="currentColor" aria-hidden="true">
      <path d="M16.37 12.73c-.02-2.3 1.88-3.41 1.97-3.46-1.07-1.57-2.74-1.78-3.33-1.8-1.42-.14-2.77.84-3.49.84-.72 0-1.83-.82-3.01-.8-1.55.02-2.98.9-3.78 2.29-1.61 2.8-.41 6.94 1.16 9.21.77 1.11 1.68 2.36 2.88 2.31 1.16-.05 1.59-.75 2.99-.75 1.39 0 1.79.75 3.01.72 1.24-.02 2.03-1.13 2.79-2.25.88-1.29 1.24-2.53 1.26-2.6-.03-.01-2.42-.93-2.45-3.71zM14.08 5.98c.64-.77 1.07-1.85.95-2.92-.92.04-2.03.61-2.69 1.38-.59.68-1.11 1.77-.97 2.82 1.03.08 2.07-.52 2.71-1.28z" />
    </svg>
  );
}
