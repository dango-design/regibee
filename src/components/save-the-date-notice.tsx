import { CalendarHeart } from "lucide-react";
import { SECTION_CARD } from "@/lib/invitation-style";
import { cx } from "@/lib/utils/cx";

/**
 * In place of the RSVP form, for a guest on their own link who has only a
 * save the date so far (waitingForInvitation in src/lib/event-sends.ts). The
 * host sends the invitation, with the RSVP, later.
 */
export function SaveTheDateNotice() {
  return (
    <section
      aria-labelledby="rsvp-heading"
      className={cx("flex items-start gap-3 rounded-2xl border border-secondary p-5", SECTION_CARD)}
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-primary">
        <CalendarHeart aria-hidden="true" className="size-4.5 text-brand-tertiary" />
      </span>
      <div className="min-w-0 pt-1">
        <h2 id="rsvp-heading" className="font-display text-xl font-semibold">
          Save the date
        </h2>
        <p className="mt-1 text-tertiary">The invitation, with the RSVP, is on its way.</p>
      </div>
    </section>
  );
}
