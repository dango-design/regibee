"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AuthPage } from "@/components/auth-page";
import { MarkedWords } from "@/components/landing-decor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { createClient } from "@/utils/supabase/client";
import { SocialSignIn } from "@/components/social-sign-in";
import type { SignInProvider } from "@/lib/sign-in-providers";
import { accountPageHref, signupSource } from "@/lib/signup-source";
import { useCountSignupOpened } from "@/lib/use-count-signup-opened";

export function SignupForm({ providers }: { providers: SignInProvider[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("redirect") || "/dashboard";
  const source = signupSource(searchParams.get("from"), redirectTo);
  useCountSignupOpened(source);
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
          // Counted once the account is confirmed (src/lib/new-accounts.ts).
          signup_source: source,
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
      <AuthPage
        title={
          <>
            Check your <MarkedWords inline>email</MarkedWords>
          </>
        }
      >
        {/* The link signs them in here, so unlike the phone app this
            doesn't send them back to sign in. */}
        <p className="text-center break-words text-secondary">
          We sent a link to <strong>{email}</strong>. Open it to confirm your account, and we&apos;ll sign you in.
        </p>
      </AuthPage>
    );
  }

  return (
    <AuthPage
      title={
        <>
          Create an <MarkedWords inline>account</MarkedWords>
        </>
      }
    >
      <div className="space-y-4">
        <SocialSignIn providers={providers} next={redirectTo} source={source} />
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
          <Link href={accountPageHref("/login", redirectTo !== "/dashboard" ? redirectTo : null, source)} className="text-brand-tertiary underline-offset-4 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </AuthPage>
  );
}
