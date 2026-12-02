"use client";

import { useState } from "react";
import { Clock } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { SECTION_SCROLL_MARGIN, SectionTitle } from "@/components/section-nav";
import { ChoiceList, SaveNote, SettingRow, useSaveStatus } from "@/components/setting-row";
import { setGiftHold } from "@/lib/actions/registry";
import { GIFT_HOLD_CHOICES, holdLength } from "@/lib/gifts";

const CHOICES = GIFT_HOLD_CHOICES.map((hours) => ({ value: String(hours), label: holdLength(hours) }));

/**
 * The registry settings card for how long a reservation holds an item
 * (GIFT_HOLD_CHOICES in src/lib/gifts.ts). Any manager can change it. It
 * shows the length, and Change opens the choices. It saves as soon as one is
 * picked.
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
  const [open, setOpen] = useState(false);
  const save = useSaveStatus();

  async function choose(next: string) {
    setOpen(false);
    if (next === value) return;
    const previous = value;
    setValue(next);
    const ok = await save.run(() => saveAction(registryId, Number(next)));
    if (!ok) setValue(previous);
  }

  return (
    // A section of the registry's settings page, which links to it as #gift-hold.
    <Card id="gift-hold" className={SECTION_SCROLL_MARGIN}>
      <CardHeader>
        <SectionTitle sectionId="gift-hold">Reserved gifts</SectionTitle>
      </CardHeader>
      <CardContent className="space-y-1">
        <SettingRow
          label="Hold a reserved gift for"
          value={holdLength(Number(value))}
          icon={Clock}
          hint="If the guest doesn't say they bought it by then, it goes back on the list."
          open={open}
          onOpenChange={setOpen}
        >
          <ChoiceList label="Hold a reserved gift for" choices={CHOICES} value={value} onChoose={choose} />
        </SettingRow>
        <SaveNote status={save.status} error={save.error} />
      </CardContent>
    </Card>
  );
}
