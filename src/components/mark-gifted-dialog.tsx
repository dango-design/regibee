"use client";

import { useState } from "react";
import { Mail01 } from "@untitledui/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { recordGift } from "@/lib/actions/registry";
import { RECORDED_GIFT_LIMITS, type RecordedGiftInput } from "@/lib/gifts";

// A manager marks an item as gifted themselves and says who gave it
// (src/lib/gifts.ts). It's saved as a gift, so it shows in Gift Activity and
// the thank-you reminder. Nobody is emailed. The app's form is
// mobile/src/app/registry/[id]/mark-gifted.tsx.

export type RecordGiftAction = (
  itemId: string,
  registryId: string,
  input: RecordedGiftInput,
) => Promise<{ error: string } | { success: true }>;

interface MarkGiftedDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: { id: string; title: string; quantity_needed: number };
  registryId: string;
  /** How many are left to mark: leftToMarkGifted in src/lib/gifts.ts. */
  left: number;
  /** Stories pass their own. */
  action?: RecordGiftAction;
}

export function MarkGiftedDialog({ open, onOpenChange, item, registryId, left, action = recordGift }: MarkGiftedDialogProps) {
  // What's typed, so clearing the field to type a new number works.
  const [quantityInput, setQuantityInput] = useState(String(left));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // Each time it opens, it starts fresh with all that's left.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setQuantityInput(String(left));
      setError("");
    }
  }
  const quantity = Math.max(1, Math.min(Math.max(left, 1), parseInt(quantityInput, 10) || 1));

  const submit = async (form: FormData) => {
    setSaving(true);
    setError("");
    const result = await action(item.id, registryId, {
      name: String(form.get("name") ?? ""),
      email: String(form.get("email") ?? ""),
      note: String(form.get("note") ?? ""),
      quantity,
    });
    setSaving(false);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {/* onSubmit, not action, so the button shows "Saving..." and stops a second submit. */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!saving) submit(new FormData(e.currentTarget));
          }}
          className="space-y-4"
        >
          <DialogHeader className="pr-8">
            <DialogTitle>Mark &ldquo;{item.title}&rdquo; as gifted</DialogTitle>
          </DialogHeader>
          <Input
            label="From"
            name="name"
            placeholder="Who gave it"
            autoComplete="off"
            enterKeyHint="next"
            maxLength={RECORDED_GIFT_LIMITS.name}
            isRequired
            autoFocus
          />
          <Input
            label="Their email (optional)"
            name="email"
            type="email"
            placeholder="alex@example.com"
            autoComplete="off"
            enterKeyHint="next"
            icon={Mail01}
            maxLength={RECORDED_GIFT_LIMITS.email}
            hint="Regibee won't email them."
          />
          {left > 1 && (
            <Input
              label="How many"
              name="quantity"
              type="number"
              inputMode="numeric"
              min={1}
              max={left}
              value={quantityInput}
              onChange={setQuantityInput}
              onBlur={() => setQuantityInput(String(quantity))}
              hint={`${left} of ${item.quantity_needed} left`}
            />
          )}
          <TextArea
            label="Note (optional)"
            name="note"
            placeholder="Opened at the shower"
            rows={3}
            maxLength={RECORDED_GIFT_LIMITS.note}
          />
          {error && <p className="text-sm text-error-primary">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Mark as gifted"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
