"use client";

import { useState } from "react";
import { notFound } from "next/navigation";
import { FollowButton } from "@/components/follow-button";
import { PublicProfile } from "@/components/public-profile";
import { listHeader, profileHeader, type ListHeader } from "@/lib/list-headers";
import { demoFollowState, demoFriendsInCommon, demoOk, demoProfileAbout, demoProfilePath, findDemoPerson } from "@/lib/demo-people";
import { demoSharedEvents } from "@/lib/demo-events";
import { demoProfileRegistries } from "@/lib/demo-registries";
import { publicIdFromPath } from "@/lib/profile-link";
import { sortListedRegistries } from "@/lib/registry-listing";
import { useDemoToday } from "../demo-today";
import { DemoOwnerShell } from "./demo-shell";

/**
 * Someone's profile, as Remi & Max see it. Like src/app/u/[profile]/page.tsx:
 * private registries show only on their own profile and to approved followers.
 */
export function DemoProfile({ segment }: { segment: string }) {
  const today = useDemoToday();
  // The band picked on the demo's own profile lasts until you leave the page.
  const [header, setHeader] = useState<ListHeader | null>(null);
  const publicId = publicIdFromPath(segment);
  const person = publicId ? findDemoPerson(publicId) : null;
  if (!person) notFound();

  const state = demoFollowState(person.public_id);
  const isOwnProfile = state === "self";
  const about = demoProfileAbout(person.public_id, today);

  return (
    <DemoOwnerShell>
      <PublicProfile
        fullName={person.full_name}
        registries={sortListedRegistries(demoProfileRegistries(today, person, isOwnProfile || state === "approved"), today)}
        friendsInCommon={demoFriendsInCommon(person.public_id)}
        sharedEvents={isOwnProfile ? [] : demoSharedEvents(today, person)}
        today={today}
        isOwnProfile={isOwnProfile}
        sharePath={demoProfilePath(person)}
        canSeeMore={!isOwnProfile && state !== "approved"}
        publicNote={about.publicNote}
        giftProfile={about.giftProfile}
        showBirthday
        header={header ?? profileHeader(about.header, person.public_id)}
        saveHeaderAction={async (choice) => {
          setHeader(listHeader(choice));
          return { error: null };
        }}
        basePath="/demo"
        followAction={
          isOwnProfile ? null : (
            <FollowButton
              publicId={person.public_id}
              name={person.full_name}
              state={state}
              returnTo={demoProfilePath(person)}
              requestAction={demoOk}
              cancelAction={demoOk}
              basePath="/demo"
            />
          )
        }
      />
    </DemoOwnerShell>
  );
}
