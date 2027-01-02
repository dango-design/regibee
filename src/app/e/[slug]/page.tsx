import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { Nav } from "@/components/nav";
import { eventDesign, hasPictureBehind } from "@/lib/event-design";
import { EventInvitation, InvitationBackdrop } from "@/components/event-invitation";
import { SaveTheDateNotice } from "@/components/save-the-date-notice";
import { RsvpForm } from "@/components/rsvp-form";
import { PoweredByFooter } from "@/components/site-footer";
import { ReportLink } from "@/components/report-dialog";
import { SavedIdeasLink } from "@/components/saved-ideas-link";
import { SecretSantaCard } from "@/components/secret-santa-card";
import { EventGroupGifts } from "@/components/event-group-gifts";
import { EventPhotos } from "@/components/event-photos";
import { EventComments } from "@/components/event-comments";
import { getEventBySlug, invitationHiddenFromViewer, loadInvitationPage } from "@/lib/invitation-page";
import { formatEventDate, invitationReplyCta } from "@/lib/events";
import { queryString } from "@/lib/link-names";
import { dateIn } from "@/lib/event-updates";
import { eventCardUrl } from "@/lib/share-links-server";
import { rsvpPromptContext } from "@/lib/account-prompt";
import { SECTION_CARD } from "@/lib/invitation-style";
import { cx } from "@/lib/utils/cx";
import { getViewer } from "@/lib/viewer";

// What the invitation shows, and to whom, is in loadInvitationPage
// (src/lib/invitation-page.ts). The phone app's invitation screen shows the
// same data.

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const event = await getEventBySlug(slug);
  if (!event || (await invitationHiddenFromViewer(event))) return { title: "Event Not Found" };

  const description = [
    event.event_date ? formatEventDate(event.event_date) : null,
    event.hosted_by ? `Hosted by ${event.hosted_by}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return {
    title: event.title,
    description: description || `You're invited to ${event.title}`,
    // Event pages can show a home address, so they're never in search results.
    robots: { index: false, follow: false },
    // Links texted or posted to friends show the host's picture, or the
    // invitation's design drawn as one (src/lib/share-card-server.tsx).
    openGraph: {
      title: event.title,
      description: description || undefined,
      images: [{ url: event.image_url || eventCardUrl(event) }],
    },
  };
}

export default async function PublicEventPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ g?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const { g: token } = query;
  // A link from before the event was renamed goes to its current one, with
  // the guest's own token kept.
  const named = await getEventBySlug(slug);
  if (named && named.slug !== slug && !(await invitationHiddenFromViewer(named))) redirect(`/e/${named.slug}${queryString(query)}`);
  // loadInvitationPage reads the viewer too, and getViewer is cached per request.
  const [page, viewer] = await Promise.all([loadInvitationPage(slug, token ?? null), getViewer()]);
  if (!page) notFound();
  const { rsvp, santa, guestToken } = page;

  return (
    // The host's backdrop, or the page's own color.
    <InvitationBackdrop event={page.event} className="flex min-h-screen flex-col">
      {/* The site's top bar. Logging in or signing up from it comes back to
          this invitation, on the guest's own link when they have one. */}
      <Nav returnTo={`/e/${page.slug}${guestToken ? `?g=${encodeURIComponent(guestToken)}` : ""}`} />

      <main id="main-content" className="container mx-auto flex-1 px-4 py-8 sm:py-12">
        <EventInvitation
          belowNav
          openingOnce={page.slug}
          event={page.event}
          registries={page.registries}
          exchange={page.exchange}
          wishLists={page.wishLists}
          eventSlug={page.slug}
          guestToken={guestToken}
          calendar={page.calendar}
          signup={page.signup}
          addressHidden={page.addressHidden}
          detailsHidden={page.detailsHidden}
          addressAfterRsvp={page.addressAfterRsvp}
          updates={page.updates}
          replyCta={invitationReplyCta(rsvp)}
          today={dateIn(page.event.time_zone)}
          guestList={page.guestList}
          comments={
            page.comments ? (
              <EventComments slug={page.slug} token={guestToken} wall={page.comments} timeZone={page.event.time_zone} signedOut={!viewer} />
            ) : null
          }
          // The reply comes right after the details: a guest answers before
          // browsing what to give. Group gifts come last.
          reply={
            <>
              {santa && (
                <SecretSantaCard
                  giftee={santa.giftee}
                  budget={santa.budget}
                  mailed={santa.mailed}
                  wishlistHref={santa.wishlistHref}
                />
              )}
              {page.staleToken && (
                <p className="rounded-xl bg-sunshine-50 dark:bg-sunshine-400/10 p-4 text-sm text-sunshine-900 dark:text-sunshine-200">
                  This RSVP link no longer works. Ask the host for a new one.
                </p>
              )}
              {rsvp.waitingForInvitation ? (
                <SaveTheDateNotice />
              ) : (
              <RsvpForm
                slug={page.slug}
                token={guestToken}
                guest={rsvp.guest}
                openRsvp={rsvp.openRsvp}
                askToJoin={rsvp.askToJoin}
                publicMessage={rsvp.publicMessage}
                maxPartySize={rsvp.maxPartySize}
                askKids={rsvp.askKids}
                exchange={rsvp.exchange}
                wishlist={rsvp.wishlist}
                passed={rsvp.passed}
                signup={rsvp.signup}
                mealTrain={rsvp.mealTrain}
                questions={rsvp.questions}
                closed={rsvp.closed === "passed" ? null : rsvp.closed}
                rsvpBy={page.event.rsvp_by}
                spotsLeft={rsvp.spotsLeft}
                signedOut={!viewer}
                offerAccount={viewer ? null : rsvpPromptContext(page.event.event_type)}
              />
              )}
            </>
          }
        >
          {page.album && <EventPhotos slug={page.slug} token={guestToken} album={page.album} signedOut={!viewer} />}
          {page.savedIdeas && (
            <div className={cx("ph-no-capture flex flex-col gap-2", SECTION_CARD)}>
              {page.savedIdeas.map((ideas) => (
                <SavedIdeasLink key={ideas.name} ideas={ideas} onlyYou />
              ))}
            </div>
          )}
          <EventGroupGifts gifts={page.groupGifts} />
        </EventInvitation>
      </main>

      <PoweredByFooter
        solid={hasPictureBehind(eventDesign(page.event.design), page.event.image_url)}
        report={page.viewerIsHost ? null : <ReportLink target={{ kind: "event", slug: page.slug }} />}
      />
    </InvitationBackdrop>
  );
}
