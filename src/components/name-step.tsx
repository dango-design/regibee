"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Input } from "@/components/base/input/input";
import { Button } from "@/components/ui/button";
import { answerFrom } from "@/lib/action-answer";
import { saveProfile } from "@/lib/actions/profile";

/** The name step for a new account that signed in with Apple (src/app/(protected)/dashboard/name). */
export function NameStep({ next }: { next: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const form = new FormData();
    form.set("fullName", name);
    const result = await answerFrom(saveProfile(form));
    if (result?.error) {
      setError(result.error);
      setSaving(false);
      return;
    }
    router.push(next);
    router.refresh();
  }

  return (
    <div className="container mx-auto max-w-xl px-4 py-8">
      <h1 className="text-3xl font-bold">What&apos;s your name?</h1>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <Input
          label="Your name"
          type="text"
          placeholder="Remi & Max Porter"
          autoComplete="name"
          enterKeyHint="go"
          value={name}
          onChange={setName}
          isRequired
          autoFocus
        />
        {error && <p className="text-sm text-error-primary">{error}</p>}
        <Button type="submit" disabled={saving}>
          {saving ? "Saving..." : "Continue"}
        </Button>
      </form>
    </div>
  );
}
