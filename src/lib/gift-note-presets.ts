// The ready-made gift notes on the event form. Shared with the phone app.
// No imports, so the unit tests can load it.

/** Ready-made gift notes the host can pick and then edit. */
export const GIFT_NOTE_PRESETS: { label: string; text: string }[] = [
  { label: "No gifts", text: "No gifts, please. Your company is the best present." },
  { label: "Book instead of a card", text: "Instead of a card, bring a favorite children's book with a note inside." },
  { label: "$5 party", text: "It's a fiver party: if you'd like to give something, put $5 in a card." },
  { label: "Bring a wrapped gift", text: "Bring one wrapped gift, around $25, for the gift swap." },
  { label: "In lieu of gifts", text: "In lieu of gifts, please consider a donation to a cause you care about." },
];

/** Whether the gift note is still exactly this ready-made note. */
export function giftNotePresetChosen(note: string, presetText: string): boolean {
  return note.trim() === presetText;
}

/**
 * The gift note after the host taps a ready-made note. Tapping the chosen one
 * again clears the note. Tapping any other one, or one the host has since
 * edited, puts in its text.
 */
export function giftNoteAfterPreset(note: string, presetText: string): string {
  return giftNotePresetChosen(note, presetText) ? "" : presetText;
}
