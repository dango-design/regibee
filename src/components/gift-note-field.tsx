"use client";

import { TextArea } from "@/components/base/textarea/textarea";
import { GIFT_NOTE_PRESETS, giftNoteAfterPreset, giftNotePresetChosen, MAX_GIFT_NOTE_LENGTH } from "@/lib/events";
import { cx } from "@/lib/utils/cx";

/** An event's note about gifts, with ready-made ones to start from. */
export function GiftNoteField({ value, onChange }: { value: string; onChange: (note: string) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label="Ready-made notes" className="flex flex-wrap gap-2">
        {GIFT_NOTE_PRESETS.map((preset) => {
          const chosen = giftNotePresetChosen(value, preset.text);
          return (
            <button
              key={preset.label}
              type="button"
              aria-pressed={chosen}
              // Tapping the chosen note again clears it.
              onClick={() => onChange(giftNoteAfterPreset(value, preset.text))}
              className={cx(
                "cursor-pointer rounded-full border px-3 py-1 text-sm transition max-sm:min-h-11",
                chosen
                  ? "border-brand-solid bg-brand-solid text-primary_on-brand"
                  : "border-secondary text-secondary hover:border-primary",
              )}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
      <TextArea
        aria-label="Note about gifts"
        value={value}
        onChange={onChange}
        maxLength={MAX_GIFT_NOTE_LENGTH}
        rows={2}
        placeholder="Instead of a card, bring a favorite children's book with a note inside."
      />
    </div>
  );
}
