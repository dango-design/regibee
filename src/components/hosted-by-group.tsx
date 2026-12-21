"use client";

import Link from "next/link";
import { Button as AriaButton, Dialog as AriaDialog, DialogTrigger } from "react-aria-components";
import { Popover } from "@/components/base/select/popover";
import { GuestFollowButton } from "@/components/follow-button";
import { PhotoAskLine } from "@/components/photo-ask-line";
import { ProfileAvatar } from "@/components/profile-avatar";
import type { LinkedPerson } from "@/lib/shown-hosts";

/**
 * A name on the invitation's "Hosted by" line that stands for several people,
 * such as "the soon-to-be grandparents" (src/lib/shown-hosts.ts). It reads as
 * a link, and opens a small list of them: each opens their profile, with a
 * Follow button for a signed-in viewer. The phone app's is HostedByGroupSheet
 * in mobile/src/components/invitation/details.tsx.
 */
export function HostedByGroup({ name, people }: { name: string; people: LinkedPerson[] }) {
  return (
    <DialogTrigger>
      <AriaButton className="cursor-pointer underline decoration-1 underline-offset-[3px] outline-focus-ring hover:decoration-2 focus-visible:outline-2">
        {name}
      </AriaButton>
      <Popover size="md" placement="bottom" containerPadding={12} className="w-72 transition-none">
        <AriaDialog aria-label={name} className="outline-hidden">
          <ul className="flex flex-col gap-1 p-1">
            {people.map((person) => {
              const spot = `hosted-by-${person.href}`;
              return (
                <li key={person.href} className="flex flex-col gap-1">
                  <div className="flex items-center gap-3 rounded-lg px-2 py-1.5">
                    <Link
                      href={person.href}
                      className="flex min-w-0 flex-1 items-center gap-3 rounded-md text-sm font-medium text-primary outline-focus-ring hover:underline focus-visible:outline-2"
                    >
                      <ProfileAvatar size="sm" name={person.name} photoUrl={person.photoUrl} />
                      <span className="truncate">{person.name}</span>
                    </Link>
                    {person.follow && (
                      <GuestFollowButton
                        publicId={person.follow.publicId}
                        name={person.name}
                        state={person.follow.state}
                        followsYou={person.follow.followsYou}
                        photoAskSpot={spot}
                        size="xs"
                      />
                    )}
                  </div>
                  {person.follow && <PhotoAskLine spot={spot} />}
                </li>
              );
            })}
          </ul>
        </AriaDialog>
      </Popover>
    </DialogTrigger>
  );
}
