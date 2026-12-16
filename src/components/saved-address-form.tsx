"use client";

import { useState } from "react";
import { TextArea } from "@/components/base/textarea/textarea";
import { SavedStatus, useSavedFlash } from "@/components/saved-status";
import { Button } from "@/components/ui/button";
import { answerFrom } from "@/lib/action-answer";
import { saveShippingAddress } from "@/lib/actions/address-requests";
import { MAX_ADDRESS_LENGTH, SAVED_ADDRESS_HINT, cleanAddress } from "@/lib/address-requests";

/** The Account page's saved address, which fills in the answer when a guest asks for it. */
export function SavedAddressForm({
  initial,
  action = saveShippingAddress,
  onUnsavedChange,
}: {
  initial: string | null;
  /** Stories and the demo pass a stand-in. */
  action?: (address: string) => Promise<{ success?: boolean; error?: string | null }>;
  onUnsavedChange?: (unsaved: boolean) => void;
}) {
  const [savedAddress, setSavedAddress] = useState(initial ?? "");
  const [address, setAddress] = useState(savedAddress);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, flashSaved] = useSavedFlash();
  const changed = cleanAddress(address) !== savedAddress;

  const save = async () => {
    setSaving(true);
    setError("");
    const result = await answerFrom(action(address));
    setSaving(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    const next = cleanAddress(address);
    setSavedAddress(next);
    setAddress(next);
    onUnsavedChange?.(false);
    flashSaved();
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      className="space-y-4"
    >
      <TextArea
        label="Address"
        name="savedAddress"
        hint={SAVED_ADDRESS_HINT}
        placeholder={"Remi & Max Porter\n123 Main Street, Apt 4B\nNew York, NY 10001"}
        rows={3}
        maxLength={MAX_ADDRESS_LENGTH}
        value={address}
        onChange={(value) => {
          setAddress(value);
          onUnsavedChange?.(cleanAddress(value) !== savedAddress);
        }}
      />
      {error && <p className="text-sm text-error-primary">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={saving || !changed}>
          {saving ? "Saving..." : "Save"}
        </Button>
        <SavedStatus show={saved} />
      </div>
    </form>
  );
}
