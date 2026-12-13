"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthPage } from "@/components/auth-page";
import { MarkedWords } from "@/components/landing-decor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import { createClient } from "@/utils/supabase/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    const supabase = createClient();
    const siteUrl = window.location.origin;
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${siteUrl}/auth/callback?next=/reset-password`,
    });

    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }

    setSent(true);
    setLoading(false);
  };

  if (sent) {
    return (
      <AuthPage
        title={
          <>
            Check your <MarkedWords inline>email</MarkedWords>
          </>
        }
      >
        {/* Worded so it doesn't say whether the address has an account. */}
        <p className="text-center break-words text-secondary">
          If there&apos;s an account for <strong>{email}</strong>, we sent it a link to set a new password.
        </p>
        <p className="mt-4 text-center text-sm text-tertiary">
          Didn&apos;t receive it?{" "}
          <button
            onClick={() => setSent(false)}
            className="text-brand-tertiary underline-offset-4 hover:underline"
          >
            Try again
          </button>
        </p>
      </AuthPage>
    );
  }

  return (
    <AuthPage
      title={
        <>
          Reset your <MarkedWords inline>password</MarkedWords>
        </>
      }
      intro="We'll email you a link to set a new password."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Email"
          type="email"
          placeholder="you@example.com"
          autoComplete="email"
          enterKeyHint="send"
          value={email}
          onChange={(val) => setEmail(val)}
          isRequired
        />
        {error && (
          <p className="text-sm text-error-primary">{error}</p>
        )}
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? "Sending..." : "Send reset link"}
        </Button>
      </form>
      <p className="mt-4 text-center text-sm text-tertiary">
        <Link href="/login" className="text-brand-tertiary underline-offset-4 hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthPage>
  );
}
