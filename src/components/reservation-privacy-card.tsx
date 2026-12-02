"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { SECTION_SCROLL_MARGIN, SectionTitle } from "@/components/section-nav";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { SaveNote, useSaveStatus } from "@/components/setting-row";
import { updateReservationPrivacy } from "@/lib/actions/registry";
import type { ReservationPrivacy } from "@/lib/gifts";

type SaveAction = (
  registryId: string,
  input: { hide: boolean; forChild: boolean },
) => Promise<{ error?: string; success?: true }>;

/**
 * The registry settings card for "Hide what's been reserved from me" and
 * "I keep this list for my child" (see src/lib/gifts.ts). Only the owner can
 * change them, and each saves as soon as it's ticked. Co-managers see what
 * the owner chose.
 */
export function ReservationPrivacyCard({
  registryId,
  isOwner,
  isPersonal,
  privacy,
  saveAction = updateReservationPrivacy,
  onSaved,
}: {
  registryId: string;
  isOwner: boolean;
  /** A personal list, not a baby registry. Only personal lists can be kept for a child. */
  isPersonal: boolean;
  privacy: ReservationPrivacy;
  /** Saves the choice. Stories pass a stand-in. */
  saveAction?: SaveAction;
  /** Called after a save, so the page can show or hide what depends on it. */
  onSaved?: (input: { hide: boolean; forChild: boolean }) => void;
}) {
  const [hide, setHide] = useState(privacy.hide_reservations === true && !privacy.for_child);
  const [forChild, setForChild] = useState(Boolean(privacy.for_child));
  const save = useSaveStatus();
  const turnedOnByExchange =
    privacy.hide_reservations === true && privacy.hide_reservations_source === "exchange";

  async function change(next: { hide: boolean; forChild: boolean }) {
    const before = { hide, forChild };
    setHide(next.hide);
    setForChild(next.forChild);
    // A list kept for a child always shows what's been reserved.
    const input = { hide: next.forChild ? false : next.hide, forChild: next.forChild };
    const ok = await save.run(() => saveAction(registryId, input));
    if (!ok) {
      setHide(before.hide);
      setForChild(before.forChild);
      return;
    }
    onSaved?.(input);
  }

  const ownerHides = privacy.hide_reservations === true && !privacy.for_child;

  return (
    // A section of the registry's settings page, which links to it as #reservations.
    <Card id="reservations" className={SECTION_SCROLL_MARGIN}>
      <CardHeader>
        <SectionTitle sectionId="reservations">What&apos;s been reserved</SectionTitle>
      </CardHeader>
      <CardContent>
        {isOwner ? (
          <div className="space-y-4">
            <Checkbox
              isSelected={hide && !forChild}
              isDisabled={forChild || save.saving}
              onChange={(value) => void change({ hide: value, forChild })}
              label="Hide what's been reserved from me"
              hint={
                <>
                  You won&apos;t see what&apos;s reserved or get gift emails. Guests and co-managers still do.
                  {turnedOnByExchange && <> Turned on when you added this list to a gift exchange.</>}
                </>
              }
            />
            {isPersonal && (
              <Checkbox
                isSelected={forChild}
                isDisabled={save.saving}
                onChange={(value) => void change({ hide, forChild: value })}
                label="I keep this list for my child"
                hint="You always see what's reserved, even in a gift exchange."
              />
            )}
            <SaveNote status={save.status} error={save.error} />
          </div>
        ) : (
          <p className="text-sm text-secondary">
            {ownerHides
              ? "The owner hides what's reserved from themselves. You still see it and get gift emails."
              : "Everyone who manages this list sees what's been reserved."}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
