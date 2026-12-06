"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Logo } from "@/components/logo";

/**
 * What the link in the "Confirm your new email address" email opens
 * (/email-changed, after src/app/auth/callback/route.ts). It shows signed in
 * or not: the link may be opened in a browser that never signed in.
 */
export function EmailChangedCard({
  failed,
  address,
  signedIn,
}: {
  /** The link had ended, was cancelled or was used before. */
  failed?: boolean;
  /** The account's address now, when the link signed this browser in to it. */
  address?: string | null;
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
      : address
        ? null
        : "Sign in with your new address from now on.";

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <Link href="/" className="mx-auto mb-4 flex items-center gap-2 font-semibold">
            <Logo size="lg" />
          </Link>
          <CardTitle className="text-2xl">{title}</CardTitle>
          <CardDescription>
            {text ?? (
              <>
                You now sign in with <strong className="break-all">{address}</strong>.
              </>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="text-center">
          <Button asChild>
            {signedIn ? (
              <Link href="/dashboard/account#email">Go to your account</Link>
            ) : (
              <Link href="/login?redirect=%2Fdashboard%2Faccount">Sign in</Link>
            )}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
