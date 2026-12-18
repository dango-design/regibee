"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AuthPage } from "@/components/auth-page";
import { MarkedWords } from "@/components/landing-decor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import { recoverySession } from "@/lib/account-password";
import { createClient } from "@/utils/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // A link asked for in the phone app brings its session in the #fragment.
  // Supabase's browser client only takes a code, so this signs in with it, and
  // takes it out of the address bar.
  const signingIn = useRef<Promise<unknown>>(null);
  useEffect(() => {
    const session = recoverySession(window.location.hash);
    if (!session) return;
    window.history.replaceState(null, "", window.location.pathname);
    signingIn.current = createClient().auth.setSession(session);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (password.length < 6) {
      setError("Password must be at least 6 characters");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setLoading(true);

    await signingIn.current;
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });

    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }

    router.push("/dashboard");
    router.refresh();
  };

  return (
    <AuthPage
      title={
        <>
          Set a new <MarkedWords inline>password</MarkedWords>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="New password"
          type="password"
          autoComplete="new-password"
          enterKeyHint="next"
          value={password}
          onChange={(val) => setPassword(val)}
          isRequired
        />
        <Input
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          enterKeyHint="go"
          value={confirmPassword}
          onChange={(val) => setConfirmPassword(val)}
          isRequired
        />
        {error && (
          <p className="text-sm text-error-primary">{error}</p>
        )}
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? "Updating..." : "Update password"}
        </Button>
      </form>
    </AuthPage>
  );
}
