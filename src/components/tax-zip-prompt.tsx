"use client";

import { useRef, useState } from "react";
import { Input } from "@/components/base/input/input";
import { answerFrom } from "@/lib/action-answer";
import { saveTaxZip } from "@/lib/actions/registry";
import { fiveDigitZip } from "@/lib/list-setup";

/** What the prompt hands back once the zip code is saved. `tax` is null with no price, or no sales tax there. */
export interface SavedTaxZip {
  zipCode: string;
  tax: { priceWithTax: string; taxRate: number } | null;
}

interface TaxZipPromptProps {
  registryId: string;
  /** The price field's text, to add tax to once the zip code is saved. */
  price: string;
  onSaved: (saved: SavedTaxZip) => void;
  /** Stories pass a stand-in so nothing is saved. */
  saveAction?: typeof saveTaxZip;
}

/**
 * Asks for a zip code in the add and edit item dialogs, when an item is
 * marked as bought on a list with none. A full zip code is saved to the list
 * and adds estimated sales tax to the price, so guests cover what the owner
 * paid. Lists made with a zip code never see it.
 */
export function TaxZipPrompt({ registryId, price, onSaved, saveAction = saveTaxZip }: TaxZipPromptProps) {
  const [zip, setZip] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // The zip code being saved, so a slow answer for an earlier one is dropped.
  const latest = useRef("");

  const change = async (value: string) => {
    const text = value.replace(/\D/g, "").slice(0, 5);
    setZip(text);
    setError("");
    latest.current = text;
    const full = fiveDigitZip(text);
    if (!full) return;
    setSaving(true);
    const amount = parseFloat(price);
    const result = await answerFrom(
      saveAction(registryId, full, amount > 0 ? amount : null),
      "Couldn't save the zip code. Try again.",
    );
    if (latest.current !== text) return;
    setSaving(false);
    if (result.error !== null) {
      setError(result.error);
      return;
    }
    onSaved({ zipCode: result.zipCode, tax: result.tax });
  };

  return (
    <div className="max-w-60">
      <Input
        label="Zip code, to add sales tax"
        placeholder="12345"
        inputMode="numeric"
        autoComplete="postal-code"
        maxLength={5}
        value={zip}
        onChange={change}
        isInvalid={Boolean(error)}
        hint={error || (saving ? "Adding tax…" : undefined)}
        // Enter would save the whole item.
        onKeyDown={(event) => {
          if (event.key === "Enter") event.preventDefault();
        }}
      />
    </div>
  );
}
