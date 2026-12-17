"use client";

// What changes in place on an event's Gifts tab: the gift note, and whether
// gifts are hidden from the people they're for.

import { Pencil } from "lucide-react";
import { GiftNoteEditor } from "@/components/event-setting-editors";
import { SwitchRow, useEditor, useEventSettings } from "@/components/setting-rows";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export function GiftNoteCard({ giftNote: saved }: { giftNote: string | null }) {
  const { canEdit, shown } = useEventSettings();
  const { gift_note: giftNote } = shown({ gift_note: saved });
  const { open, setOpen, button, onDone, note } = useEditor();
  return (
    <Card className="py-0">
      <CardContent className="flex flex-col gap-3 p-5">
        <div className="flex min-h-8 flex-wrap items-center gap-2">
          <h2 className="flex-1 font-display text-lg font-semibold text-primary">Gift note</h2>
          {note}
          {canEdit && !open && (
            <Button ref={button} type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
              <span className="inline-flex items-center gap-1.5">
                <Pencil aria-hidden="true" className="size-4 shrink-0" />
                {giftNote ? "Edit" : "Add a note"}
              </span>
            </Button>
          )}
        </div>
        {open ? (
          <GiftNoteEditor giftNote={giftNote} onDone={onDone} />
        ) : giftNote ? (
          <p className="text-sm whitespace-pre-line text-secondary">{giftNote}</p>
        ) : (
          <p className="text-sm text-tertiary">No gift note.</p>
        )}
      </CardContent>
    </Card>
  );
}

export function HideGiftsRow({ hideGifts }: { hideGifts: boolean }) {
  return (
    <ul className="rounded-2xl border border-secondary bg-primary px-5 shadow-sm">
      <SwitchRow
        label="Hide gifts from the people they're for"
        hint="Their wishlists here hide what's been reserved from them until the day after."
        value={hideGifts}
        onChange={(on) => ({ hideGifts: String(on) })}
      />
    </ul>
  );
}
