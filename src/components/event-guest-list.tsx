import { Users } from "lucide-react";
import { guestListName, type InvitationGuestList } from "@/lib/event-guest-list";
import { SECTION_CARD } from "@/lib/invitation-style";
import { cx } from "@/lib/utils/cx";

/**
 * Who's coming, on the invitation, when the host shows the guest list.
 * Guests on their own link and hosts see names. Anyone else sees how many
 * are going.
 */
export function EventGuestList({ guestList }: { guestList: InvitationGuestList }) {
  const { going, maybe, goingCount, waitlistCount } = guestList;
  const counts = [
    `${goingCount} going`,
    maybe && maybe.length > 0 ? `${maybe.length} maybe` : null,
    waitlistCount > 0 ? `${waitlistCount} on the waitlist` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <section aria-labelledby="guest-list-heading" className={cx("flex flex-col gap-3 rounded-2xl border border-secondary p-4 sm:p-5", SECTION_CARD)}>
      <div className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary">
          <Users aria-hidden="true" className="size-4.5 text-brand-tertiary" />
        </span>
        <div className="min-w-0">
          <h2 id="guest-list-heading" className="font-medium text-primary">
            Who&apos;s coming
          </h2>
          <p className="text-sm text-tertiary">{counts}</p>
        </div>
      </div>
      {going && going.length > 0 && (
        <ul aria-label="Going" className="flex flex-wrap gap-2">
          {going.map((entry, index) => (
            <li
              key={`${entry.name}-${index}`}
              className="rounded-full bg-mint-50 px-3 py-1 text-sm text-mint-900 dark:bg-mint-500/10 dark:text-mint-200"
            >
              {guestListName(entry)}
            </li>
          ))}
        </ul>
      )}
      {maybe && maybe.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-secondary">Maybe</p>
          <ul aria-label="Maybe" className="flex flex-wrap gap-2">
            {maybe.map((entry, index) => (
              <li key={`${entry.name}-${index}`} className="rounded-full bg-secondary px-3 py-1 text-sm text-secondary">
                {guestListName(entry)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {going && going.length === 0 && (!maybe || maybe.length === 0) && (
        <p className="text-sm text-tertiary">Nobody has said yes yet.</p>
      )}
    </section>
  );
}
