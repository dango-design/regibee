"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { ProfileAvatar } from "@/components/profile-avatar";
import { NAMES_SHOWN, shownFriends } from "@/lib/friends-in-common";
import type { PersonSummary } from "@/lib/people-page-types";
import { displayName, profilePath } from "@/lib/profile-link";

/**
 * "Friends with Glinda Upland and Oz Diggs", under the name on a profile: the
 * people who are friends with both the viewer and this person
 * (src/lib/friends-in-common.ts). Each name opens that person's profile. With
 * many, "4 others" shows the rest of the names. Renders nothing for none.
 */
export function FriendsInCommon({ friends, basePath = "" }: { friends: PersonSummary[]; basePath?: string }) {
  const [showAll, setShowAll] = useState(false);
  if (friends.length === 0) return null;
  const { shown, more } = showAll ? { shown: friends, more: 0 } : shownFriends(friends);
  const parts = shown.map((friend) => (
    <Link
      key={friend.public_id}
      href={`${basePath}${profilePath(friend)}`}
      className="rounded-sm font-semibold break-words text-primary hover:underline focus-visible:outline-2 focus-visible:outline-focus-ring"
    >
      {displayName(friend)}
    </Link>
  ));
  if (more > 0) {
    parts.push(
      <button
        key="more"
        type="button"
        onClick={() => setShowAll(true)}
        className="cursor-pointer rounded-sm font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-focus-ring"
      >
        {more} others
      </button>,
    );
  }
  return (
    <div className="flex max-w-xl items-center gap-2.5">
      <span aria-hidden="true" className="flex shrink-0 -space-x-1.5">
        {friends.slice(0, NAMES_SHOWN).map((friend) => (
          <ProfileAvatar
            key={friend.public_id}
            name={displayName(friend)}
            photoUrl={friend.photoUrl}
            className="size-7 ring-2 ring-bg-primary"
            fallbackClassName="bg-brand-secondary text-[11px] font-semibold text-brand-secondary"
          />
        ))}
      </span>
      <p className="min-w-0 text-left text-sm text-secondary">
        Friends with{" "}
        {parts.map((part, index) => (
          <Fragment key={part.key}>
            {index > 0 && (index === parts.length - 1 ? " and " : ", ")}
            {part}
          </Fragment>
        ))}
      </p>
    </div>
  );
}
