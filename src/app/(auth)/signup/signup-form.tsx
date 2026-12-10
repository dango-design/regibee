"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/utils/supabase/client";
import { Logo } from "@/components/logo";
import { SocialSignIn } from "@/components/social-sign-in";
import type { SignInProvider } from "@/lib/sign-in-providers";

export function SignupForm({ providers }: { providers: SignInProvider[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("redirect") || "/dashboard";
  // A guest coming from their RSVP or gift has their name and email filled in
  // (src/lib/account-prompt.ts). The email is what lets the account find what
  // they did; the name saves them typing it again.
  const [fullName, setFullName] = useState(() => searchParams.get("name")?.trim() ?? "");
  const [findable, setFindable] = useState(true);
  const [email, setEmail] = useState(() => searchParams.get("email")?.trim() ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    const supabase = createClient();
    const siteUrl = window.location.origin;
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          // Read by the handle_new_user trigger, which sets both search
          // settings on the new profile (017_profile_links_and_email_search.sql).
          findable,
        },
        emailRedirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent(redirectTo)}`,
      },
    });

    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }

    // If email confirmation is required, session will be null
    if (!data.session) {
      setCheckEmail(true);
      setLoading(false);
      return;
    }

    router.push(redirectTo);
    router.refresh();
  };

  if (checkEmail) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <Link href="/" className="mx-auto flex items-center gap-2 font-semibold mb-4">
              <Logo size="lg" />
            </Link>
            <CardTitle className="text-2xl">Check your email</CardTitle>
          </CardHeader>
          <CardContent className="text-center">
            {/* The link signs them in here, so unlike the phone app this
                doesn't send them back to sign in. */}
            <p className="text-secondary">
              We sent a link to <strong>{email}</strong>. Open it to confirm your account, and we&apos;ll sign you in.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <Link href="/" className="mx-auto flex items-center gap-2 font-semibold mb-4">
            <Logo size="lg" />
          </Link>
          <CardTitle className="text-2xl">Create an account</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <SocialSignIn providers={providers} next={redirectTo} />
          <form onSubmit={handleSignup} className="space-y-4">
            <Input
              label="Your name"
              type="text"
              placeholder="Remi & Max Porter"
              autoComplete="name"
              enterKeyHint="next"
              value={fullName}
              onChange={(val) => setFullName(val)}
              isRequired
            />
            <Input
              label="Email"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              enterKeyHint="next"
              value={email}
              onChange={(val) => setEmail(val)}
              isRequired
            />
            <Input
              label="Password"
              type="password"
              hint="At least 6 characters."
              autoComplete="new-password"
              enterKeyHint="go"
              value={password}
              onChange={(val) => setPassword(val)}
              isRequired
              minLength={6}
            />
            <Checkbox
              isSelected={findable}
              onChange={setFindable}
              label="Let friends find me on Regibee"
              hint="People can find you by name or email. Your email is never shown."
            />
            {error && (
              <p className="text-sm text-error-primary">{error}</p>
            )}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Creating account..." : "Create account"}
            </Button>
            <p className="text-center text-xs text-tertiary">
              Our{" "}
              <Link href="/privacy" target="_blank" className="text-brand-tertiary underline underline-offset-4 hover:text-brand-secondary">
                privacy policy
              </Link>{" "}
              says what we keep and how to delete it.
            </p>
          </form>
          <p className="text-center text-sm text-tertiary">
            Already have an account?{" "}
            <Link href={redirectTo !== "/dashboard" ? `/login?redirect=${encodeURIComponent(redirectTo)}` : "/login"} className="text-brand-tertiary underline-offset-4 hover:underline">
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
