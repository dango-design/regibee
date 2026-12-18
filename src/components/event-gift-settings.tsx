"use client";

// What changes in place on an event's Gifts tab: the note about gifts, and
// whether gifts are hidden from the people they're for.

import { Fragment, type ReactNode } from "react";
import { Pencil } from "lucide-react";
import { GiftNoteEditor } from "@/components/event-setting-editors";
import { SwitchRow, useEditor, useEventSettings } from "@/components/setting-rows";
import { Button } from "@/components/ui/button";
import { cx } from "@/lib/utils/cx";

/**
 * The note about gifts and the linked lists, in the order guests see them: the
 * note comes first. With no note, the lists do, and adding one is under them.
 */
export function GiftNoteAndLists({
  giftNote: saved,
  use,
  example,
  lists,
}: {
  giftNote: string | null;
  /** Where guests see the note (giftNoteUse in src/lib/event-gifts.ts). */
  use: string;
  /** Shown while there's no note (giftNoteExample). */
  example: string;
  lists: ReactNode;
}) {
  const { gift_note: giftNote } = useEventSettings().shown({ gift_note: saved });
  const note = <GiftNote key="note" giftNote={giftNote} use={use} example={example} />;
  // Keyed, so the note keeps its "Saved" and the focus when it moves.
  const shownLists = <Fragment key="lists">{lists}</Fragment>;
  return <>{giftNote ? [note, shownLists] : [shownLists, note]}</>;
}

function GiftNote({ giftNote, use, example }: { giftNote: string | null; use: string; example: string }) {
  const { canEdit } = useEventSettings();
  const { open, setOpen, button, onDone, note } = useEditor();
  return (
    <section aria-label="Note about gifts" className={cx("flex flex-col gap-3", !giftNote && "border-t border-secondary pt-4")}>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <h3 className="font-medium text-primary">Note about gifts</h3>
          <p className="text-sm text-tertiary">
            {!giftNote && canEdit && `${example} `}
            {use}
          </p>
        </div>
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
        <p className="whitespace-pre-line text-primary">{giftNote}</p>
      ) : (
        !canEdit && <p className="text-sm text-tertiary">No note yet.</p>
      )}
    </section>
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
