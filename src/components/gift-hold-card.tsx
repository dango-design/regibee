"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { SECTION_SCROLL_MARGIN, SectionTitle } from "@/components/section-nav";
import { SelectField } from "@/components/base/select/select-field";
import { setGiftHold } from "@/lib/actions/registry";
import { GIFT_HOLD_CHOICES, holdLength } from "@/lib/gifts";

const OPTIONS = GIFT_HOLD_CHOICES.map((hours) => ({ value: String(hours), label: holdLength(hours) }));

/**
 * The registry settings card for how long a reservation holds an item
 * (GIFT_HOLD_CHOICES in src/lib/gifts.ts). Any manager can change it. It
 * saves as soon as a choice is picked.
 */
export function GiftHoldCard({
  registryId,
  hours,
  saveAction = setGiftHold,
}: {
  registryId: string;
  /** The list's hold now, from giftHoldHours. */
  hours: number;
  /** Saves the choice. Stories pass a stand-in. */
  saveAction?: (registryId: string, hours: number) => Promise<{ error: string | null }>;
}) {
  const [value, setValue] = useState(String(hours));
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");

  async function choose(next: string) {
    const previous = value;
    setValue(next);
    setError("");
    setStatus("saving");
    const result = await saveAction(registryId, Number(next));
    if (result.error) {
      setValue(previous);
      setError(result.error);
      setStatus("idle");
      return;
    }
    setStatus("saved");
    setTimeout(() => setStatus("idle"), 2000);
  }

  return (
    // A section of the registry's settings page, which links to it as #gift-hold.
    <Card id="gift-hold" className={SECTION_SCROLL_MARGIN}>
      <CardHeader>
        <SectionTitle sectionId="gift-hold">Reserved gifts</SectionTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <SelectField
          label="Hold a reserved gift for"
          hint="If the guest doesn't say they bought it by then, it goes back on the list."
          value={value}
          onChange={choose}
          options={OPTIONS}
          disabled={status === "saving"}
          className="max-w-xs"
        />
        {error ? (
          <p className="text-sm text-error-primary">{error}</p>
        ) : (
          <p className="text-sm text-tertiary" aria-live="polite">
            {status === "saving" ? "Saving..." : status === "saved" ? "Saved" : " "}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
