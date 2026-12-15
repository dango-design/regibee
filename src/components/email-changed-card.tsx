"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AuthPage } from "@/components/auth-page";
import { Button } from "@/components/ui/button";

/**
 * What the link in the "Confirm your new email address" email opens
 * (/email-changed, after src/app/auth/callback/route.ts). It shows signed in
 * or not: the link may be opened in a browser that never signed in.
 */
export function EmailChangedCard({
  failed,
  signedIn,
}: {
  /** The link had ended, was cancelled or was used before. */
  failed?: boolean;
  signedIn: boolean;
}) {
  // If Supabase is ever set to ask the old address too ("Secure email
  // change"), the first link opened changes nothing yet. Supabase says so
  // only after the #, which the server never sees.
  const [oneMore, setOneMore] = useState(false);
  useEffect(() => {
    if (/message=Confirmation(\+|%20)link(\+|%20)accepted/i.test(window.location.hash)) setOneMore(true);
  }, []);

  const title = failed ? "That link didn't work" : oneMore ? "One more step" : "Your email address was changed";
  const text = failed
    ? "It may have ended or been used already. You can ask for a new one on your Account page."
    : oneMore
      ? "Open the link we sent to your other address too."
      : "Sign in with your new address from now on.";

  return (
    <AuthPage title={title} intro={text}>
      <div className="text-center">
        <Button asChild>
          {signedIn ? (
            <Link href="/dashboard/account#email">Go to your account</Link>
          ) : (
            <Link href="/login?redirect=%2Fdashboard%2Faccount">Sign in</Link>
          )}
        </Button>
      </div>
    </AuthPage>
  );
}
