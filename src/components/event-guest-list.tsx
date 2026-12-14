import Link from "next/link";
import { Users } from "lucide-react";
import { ProfileAvatar } from "@/components/profile-avatar";
import {
  friendsGoingLine,
  guestListCounts,
  guestListName,
  seeAfterRsvpLine,
  type FriendGoing,
  type GuestListEntry,
  type InvitationGuestList,
} from "@/lib/event-guest-list";
import { SECTION_CARD } from "@/lib/invitation-style";
import { cx } from "@/lib/utils/cx";

/** Each name as a pill. Someone whose profile the viewer may open is an underlined link to it. */
function NamePills({ entries, label, pill }: { entries: GuestListEntry[]; label: string; pill: string }) {
  return (
    <ul aria-label={label} className="flex flex-wrap gap-2">
      {entries.map((entry, index) => (
        <li key={`${entry.name}-${index}`} className={cx("rounded-full text-sm", pill)}>
          {entry.profile ? (
            <Link
              href={entry.profile}
              className="block rounded-full px-3 py-1 underline decoration-current/40 underline-offset-3 outline-none hover:decoration-current focus-visible:ring-2 focus-visible:ring-brand-solid"
            >
              {guestListName(entry)}
            </Link>
          ) : (
            <span className="block px-3 py-1">{guestListName(entry)}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The most faces beside the friends line. */
const MAX_FACES = 3;

/** "Glinda and Oz are going", with their faces: the signed-in guest's friends. */
function FriendsGoing({ friends }: { friends: FriendGoing[] }) {
  return (
    <div className="flex items-center gap-2.5">
      <span aria-hidden="true" className="flex shrink-0 -space-x-1">
        {friends.slice(0, MAX_FACES).map((friend, index) => (
          <ProfileAvatar
            key={index}
            name={friend.name}
            photoUrl={friend.photoUrl}
            className="ring-2 ring-bg-primary"
            fallbackClassName="bg-brand-secondary text-xs font-semibold text-brand-secondary"
          />
        ))}
      </span>
      <p className="min-w-0 text-sm font-medium text-primary">{friendsGoingLine(friends)}</p>
    </div>
  );
}

/**
 * The guest list, on the invitation, when the host shows it: the
 * groups the host chose to show (going, maybe, can't go, invited). Hosts and guests on their own link see
 * names, unless the host shows them only after the guest answers. Anyone
 * else sees how many are going. A signed-in guest also sees which of their
 * friends are going.
 */
export function EventGuestList({ guestList }: { guestList: InvitationGuestList }) {
  const { going, maybe, cantGo, invited } = guestList;
  const counts = guestListCounts(guestList);
  if (!counts) return null;
  return (
    <section aria-labelledby="guest-list-heading" className={cx("flex flex-col gap-3 rounded-2xl border border-secondary p-4 sm:p-5", SECTION_CARD)}>
      <div className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary">
          <Users aria-hidden="true" className="size-4.5 text-brand-tertiary" />
        </span>
        <div className="min-w-0">
          <h2 id="guest-list-heading" className="font-medium text-primary">
            Guest list
          </h2>
          <p className="text-sm text-tertiary">{counts}</p>
        </div>
      </div>
      {guestList.afterRsvp && <p className="text-sm text-tertiary">{seeAfterRsvpLine(guestList)}</p>}
      {guestList.friendsGoing && guestList.friendsGoing.length > 0 && <FriendsGoing friends={guestList.friendsGoing} />}
      {going && going.length > 0 && (
        <NamePills entries={going} label="Going" pill="bg-mint-50 text-mint-900 dark:bg-mint-500/10 dark:text-mint-200" />
      )}
      {maybe && maybe.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-secondary">Maybe</p>
          <NamePills entries={maybe} label="Maybe" pill="bg-secondary text-secondary" />
        </div>
      )}
      {cantGo && cantGo.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-secondary">Can&apos;t go</p>
          <NamePills entries={cantGo} label="Can't go" pill="bg-secondary text-tertiary" />
        </div>
      )}
      {invited && invited.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-secondary">Invited</p>
          <NamePills entries={invited} label="Invited" pill="bg-secondary text-tertiary" />
        </div>
      )}
      {going && going.length === 0 && (!maybe || maybe.length === 0) && (
        <p className="text-sm text-tertiary">Nobody has said yes yet.</p>
      )}
    </section>
  );
}
