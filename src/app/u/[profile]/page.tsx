import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { Nav } from "@/components/nav";
import { FollowButton } from "@/components/follow-button";
import { PublicProfile } from "@/components/public-profile";
import { ProfileActionsMenu } from "@/components/report-dialog";
import { PoweredByFooter } from "@/components/site-footer";
import { getViewerRelation } from "@/lib/viewer";
import { listHeader } from "@/lib/list-headers";
import { findProfile, loadProfilePage, savedProfileHeader } from "@/lib/profile-page";
import { profileCardUrl } from "@/lib/share-links-server";
import { displayName, profilePath } from "@/lib/profile-link";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ profile: string }>;
}): Promise<Metadata> {
  const { profile: segment } = await params;
  const profile = await findProfile(segment);

  if (!profile) return { title: "Profile Not Found" };
  if ((await getViewerRelation(profile.id)).hidden) return { title: "Profile Not Found" };

  const name = displayName(profile);
  const description = `See ${name}'s gift lists on Regibee`;
  return {
    title: name,
    description,
    openGraph: { title: name, description, images: [{ url: profileCardUrl(profile, await savedProfileHeader(profile.id)) }] },
    // Profiles are for sharing by link. Searching someone's name shouldn't
    // bring up their registries.
    robots: { index: false, follow: false },
  };
}

export default async function ProfilePage({
  params,
}: {
  params: Promise<{ profile: string }>;
}) {
  const { profile: segment } = await params;
  const profile = await findProfile(segment);
  if (!profile) notFound();

  // Old username links, and links made before a name change.
  const canonicalPath = profilePath(profile);
  if (`/u/${segment}` !== canonicalPath) redirect(canonicalPath);

  // The phone app's profile screen loads the same.
  const page = await loadProfilePage(segment);
  if (!page) notFound();
  const { relation } = page;

  return (
    <div className="min-h-screen flex flex-col">
      <Nav />
      <main id="main-content" className="flex-1">
        <PublicProfile
          fullName={page.fullName}
          photoUrl={page.photoUrl}
          registries={page.registries}
          sharedEvents={page.sharedEvents}
          friendsInCommon={page.friendsInCommon}
          today={page.today}
          isOwnProfile={page.isOwnProfile}
          sharePath={canonicalPath}
          canSeeMore={!page.isOwnProfile && relation.state !== "approved"}
          header={listHeader(page.header)}
          publicNote={page.publicNote}
          giftProfile={page.giftProfile}
          savedIdeas={page.savedIdeas}
          giftsBetween={page.giftsBetween}
          showBirthday={Boolean(page.giftProfile.birthday)}
          moreAction={
            <ProfileActionsMenu
              publicId={page.publicId}
              name={displayName({ full_name: page.fullName })}
              // Signed in, and not blocked yet: Follow turns into Unblock then.
              canBlock={relation.state !== "signed-out" && relation.state !== "blocked"}
            />
          }
          followAction={
            <FollowButton
              publicId={page.publicId}
              name={displayName({ full_name: page.fullName })}
              state={relation.state}
              followsYou={relation.followsYou}
              returnTo={canonicalPath}
            />
          }
        />
      </main>
      <PoweredByFooter />
    </div>
  );
}
