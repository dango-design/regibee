"use client";

import { SUSPENDED_SIGN_IN, signInErrorMessage } from "@/lib/suspensions";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AuthPage } from "@/components/auth-page";
import { MarkedWords } from "@/components/landing-decor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import { createClient } from "@/utils/supabase/client";
import { SocialSignIn } from "@/components/social-sign-in";
import type { SignInProvider } from "@/lib/sign-in-providers";
import { accountPageHref, signupSource } from "@/lib/signup-source";

export function LoginForm({ providers }: { providers: SignInProvider[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("redirect") || "/dashboard";
  // For someone who makes an account from here instead.
  const source = signupSource(searchParams.get("from"), redirectTo);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // A suspended account sent back here from Google, Apple or an email link
  // (src/app/auth/callback/route.ts).
  const [error, setError] = useState(searchParams.get("suspended") ? SUSPENDED_SIGN_IN : "");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      // Same message as the phone app's sign-in screen.
      setError(signInErrorMessage(error));
      setLoading(false);
      return;
    }

    router.push(redirectTo);
    router.refresh();
  };

  return (
    <AuthPage
      title={
        <>
          Welcome <MarkedWords inline>back</MarkedWords>
        </>
      }
      // The same line as on the app's sign-in screen.
      intro="Gift lists and invitations for every celebration."
    >
      <div className="space-y-4">
        <SocialSignIn providers={providers} next={redirectTo} source={source} />
        <form onSubmit={handleLogin} className="space-y-4">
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
          <div>
            <Input
              label="Password"
              type="password"
              autoComplete="current-password"
              enterKeyHint="go"
              value={password}
              onChange={(val) => setPassword(val)}
              isRequired
            />
            <div className="mt-1 text-right">
              <Link href="/forgot-password" className="text-sm text-brand-tertiary underline-offset-4 hover:underline max-sm:inline-block max-sm:py-2.5">
                Forgot your password?
              </Link>
            </div>
          </div>
          {error && (
            <p className="text-sm text-error-primary">{error}</p>
          )}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Signing in..." : "Sign in"}
          </Button>
        </form>
        <p className="text-center text-sm text-tertiary">
          New to Regibee?{" "}
          <Link href={accountPageHref("/signup", redirectTo !== "/dashboard" ? redirectTo : null, source)} className="text-brand-tertiary underline-offset-4 hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </AuthPage>
  );
}
