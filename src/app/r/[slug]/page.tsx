import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import Link from "next/link";
import { ArrowLeft, Gift } from "lucide-react";
import { readEventGuestCookie } from "@/lib/event-guest-cookie";
import { buildBuyerRegistryUrl, signBuyerLink, verifyBuyerLink } from "@/lib/buyer-link";
import { queryString } from "@/lib/link-names";
import { listForOldLink } from "@/lib/list-links";
import type { Metadata } from "next";
import { ScrollToTop } from "@/components/scroll-to-top";
import { PoweredByFooter } from "@/components/site-footer";
import { SuggestItemDialog } from "@/components/suggest-item-dialog";
import { PublicRegistryGrid } from "@/components/public-registry-grid";
import { PublicRegistryHero } from "@/components/public-registry-hero";
import { WishListHero } from "@/components/wish-list-hero";
import { GuestViewBar } from "@/components/guest-view-bar";
import { listHeader } from "@/lib/list-headers";
import { OwnerChip } from "@/components/owner-chip";
import { FollowButton } from "@/components/follow-button";
import { Nav } from "@/components/nav";
import { DEFAULT_GIFT_HOLD_HOURS, SECRET_GIVER_NAME, isGiftLinkStep } from "@/lib/gifts";
import { ReservationsHiddenNotice } from "@/components/reservations-hidden-notice";
import { FellowGuestsNotice } from "@/components/fellow-guests-notice";
import type { OpenGift } from "@/components/reserve-item-dialog";
import { GuestPrefillProvider } from "@/components/guest-prefill-context";
import { AccountOfferProvider } from "@/components/account-prompt";
import { AddressAskProvider } from "@/components/address-ask";
import { registrySettingsHref } from "@/lib/registry-settings-sections";
import { ListEventsNotice } from "@/components/list-events-notice";
import { MY_GIFTS_COOKIE } from "@/lib/my-gifts-cookie";
import { getPublicRegistry, listHiddenFromViewer, loadPublicList, sharedItemPreview } from "@/lib/public-list-page";
import { sharedItemParam } from "@/lib/item-share";
import { listCardUrl } from "@/lib/share-links-server";
import type { GuestGifts } from "@/lib/public-list-page-types";

// Someone else's list, as its guests see it. What it shows comes from
// loadPublicList (src/lib/public-list-page.ts), which the phone app's list
// screen uses too. This page reads the guest's cookies and passes them in.

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ item?: string | string[] }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const registry = await getPublicRegistry(slug);

  if (!registry || (await listHiddenFromViewer(registry))) return { title: "Registry Not Found" };

  const description = registry.description || `View and shop ${registry.title}`;
  // A private list keeps Regibee's own picture: its picture opens for nobody
  // who isn't signed in as a manager, and link previews never are.
  const listImage = registry.is_private ? "/opengraph-image" : listCardUrl(registry);
  const base: Metadata = {
    title: registry.title,
    description,
    openGraph: { title: registry.title, description, images: [{ url: listImage }] },
    ...(!registry.is_public && { robots: { index: false, follow: false } }),
  };

  // An item's link (src/lib/item-share.ts), texted or posted to a friend,
  // shows the item's name and photo. The list's own link shows its band and
  // name (listCardUrl). A private list never gets here, since only its
  // managers can open it.
  const itemId = sharedItemParam((await searchParams).item);
  const item = itemId && !registry.is_private ? await sharedItemPreview(registry.id, itemId) : null;
  if (!item) return base;
  return {
    ...base,
    title: `${item.title} | ${registry.title}`,
    description: `From ${registry.title}`,
    openGraph: {
      title: item.title,
      description: `From ${registry.title}`,
      images: [{ url: item.image_url || listImage }],
    },
  };
}

/** Whether a "see your gifts" link from an email was signed for this slug. */
function isSignedLink(email: string | undefined, slug: string, sig: string | undefined): boolean {
  if (!email || !sig) return false;
  try {
    return verifyBuyerLink(email, slug, sig);
  } catch {
    // A signature of the wrong length.
    return false;
  }
}

/** The guest's gifts from their cookie, or none when it's missing or not JSON. */
async function readMyGiftsCookie(): Promise<GuestGifts> {
  const raw = (await cookies()).get(MY_GIFTS_COOKIE)?.value;
  try {
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" ? (parsed as GuestGifts) : {};
  } catch {
    return {};
  }
}

export default async function PublicRegistryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ email?: string; sig?: string; gift?: string; step?: string; item?: string | string[] }>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const { email: buyerEmail, sig, gift: giftParam, step: stepParam, item: itemParam } = query;

  // A link from before the list was renamed goes to its current one, with the
  // rest of the address kept. A private list's doesn't, for someone who can't
  // open it: its new link would tell them its new name.
  const named = await getPublicRegistry(slug);
  if (named && named.slug !== slug && !(await listHiddenFromViewer(named))) {
    const kept = queryString({
      ...query,
      // The signature is for one slug, so a good one is made again.
      ...(isSignedLink(buyerEmail, slug, sig) && { sig: signBuyerLink(buyerEmail!, named.slug) }),
    });
    redirect(`/r/${named.slug}${kept}`);
  }

  const [gifts, eventGuest] = await Promise.all([
    readMyGiftsCookie(),
    readEventGuestCookie().catch((err) => {
      console.error("[registry] Failed to read the event guest cookie:", err);
      return null;
    }),
  ]);
  const page = await loadPublicList(slug, {
    gifts,
    buyer: buyerEmail && sig ? { email: buyerEmail, sig } : null,
    eventGuest,
  });

  if (!page) {
    // Its managers may have turned this link off (src/lib/list-links.ts). A guest's signed
    // link from their gift emails still leads to it. Anyone else with the old
    // link sees the not-found page. A private list is not found either way.
    if (buyerEmail && sig && !(await getPublicRegistry(slug))) {
      const moved = await listForOldLink(slug);
      if (moved && isSignedLink(buyerEmail, slug, sig)) {
        redirect(buildBuyerRegistryUrl({ siteUrl: "", slug: moved.slug, buyerEmail }));
      }
    }
    notFound();
  }

  const {
    registry,
    owner,
    ownerRelation,
    parentName,
    giftProfile,
    showBirthday,
    hideReservations,
    santaFor,
    fellowGuests,
    guestPrefill,
    fromEvent,
  } = page;
  const isBabyRegistry = registry.registry_type === "baby";
  const allCategories = page.categories;

  // A link from a guest's email opens the gift dialog at a step. The link
  // route has already put the gift in this browser's cookie.
  const openGift: OpenGift | undefined =
    giftParam &&
    page.items.some((i) => i.id === giftParam) &&
    (isGiftLinkStep(stepParam) || stepParam === "ended")
      ? { itemId: giftParam, step: stepParam }
      : undefined;

  return (
    <div className="min-h-screen bg-primary">
      {/* The site's top bar. Logging in or signing up from it comes back
          to this list. */}
      <Nav returnTo={`/r/${registry.slug}`} />

      <div id="main-content">
        {/* The list's own managers can go to the page where they edit it. */}
        {page.viewerManages && (
          <div className="container mx-auto px-4 py-2 sm:py-3">
            <GuestViewBar registryId={registry.id} />
          </div>
        )}
        {/* A guest who came from their invitation's gift link can go back to it. */}
        {fromEvent && (
          <div className="container mx-auto px-4 pt-4">
            <Link
              href={fromEvent.href}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-tertiary hover:text-primary max-sm:min-h-11"
            >
              <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{fromEvent.title}</span>
            </Link>
          </div>
        )}
        {isBabyRegistry ? (
          <PublicRegistryHero
            isBabyRegistry
            title={registry.title}
            photoUrl={registry.photo_url}
            names={registry.honoree_names || registry.parent_names}
            eventDate={registry.event_date}
            description={registry.description}
            fulfilledItems={page.fulfilledItems}
            totalItems={page.totalItems}
            owner={owner && ownerRelation ? owner : null}
            header={page.header ? listHeader(page.header) : null}
            followButton={
              owner &&
              ownerRelation &&
              !ownerRelation.isOwner && (
                <FollowButton
                  publicId={owner.publicId}
                  name={owner.name}
                  state={ownerRelation.state}
                  returnTo={`/r/${slug}`}
                />
              )
            }
          />
        ) : (
          // A wishlist: no date, since one list usually serves many
          // occasions. The owner's sizes and likes go in its summary card.
          <WishListHero
            kind={page.kindLabel}
            title={registry.title}
            photoUrl={registry.photo_url}
            description={registry.description}
            fulfilledItems={page.fulfilledItems}
            totalItems={page.totalItems}
            ownerName={owner?.name}
            ownerChip={
              owner &&
              ownerRelation && (
                <OwnerChip
                  name={owner.name}
                  path={owner.path}
                  publicId={owner.publicId}
                  state={ownerRelation.isOwner ? null : ownerRelation.state}
                  returnTo={`/r/${slug}`}
                />
              )
            }
            giftProfile={giftProfile}
            giftProfileName={page.giftProfileName}
            showBirthday={showBirthday}
            header={listHeader(page.header)}
          />
        )}

        {/* Items. With no items or funds yet, the grid says so and still offers
            "Suggest an item". */}
        <main className="container mx-auto px-4 py-8">
          {hideReservations && (
            <ReservationsHiddenNotice
              className="mb-6"
              settingsHref={registrySettingsHref(registry.id, "reservations")}
              turnedOnByExchange={page.hiddenByExchange}
              turnedOnByEvent={page.hiddenByEvent}
              level={page.giftVisibility}
            />
          )}
          {santaFor && (
            <div className="mb-6 flex items-start gap-3 rounded-2xl border border-sunshine-200 dark:border-sunshine-900 bg-sunshine-50 dark:bg-sunshine-400/10 p-4">
              <Gift className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-semibold text-primary">You&apos;re {santaFor}&apos;s Secret Santa.</p>
                <p className="text-sm text-secondary">
                  {santaFor} sees &ldquo;{SECRET_GIVER_NAME}&rdquo; instead of your name.
                </p>
              </div>
            </div>
          )}
          <ListEventsNotice
            className="mb-6"
            // The notice below already names the event this guest came from.
            events={page.listEvents}
          />
          {fellowGuests && (
            <FellowGuestsNotice
              className="mb-6"
              eventTitle={fellowGuests.eventTitle}
              eventHref={`/e/${fellowGuests.eventSlug}`}
              ownerName={fellowGuests.ownerName}
            />
          )}
          <GuestPrefillProvider value={guestPrefill}>
            {/* Signed out: a gift's thank-you, and the page once the guest
                has given, offer a free account (src/components/account-prompt.tsx). */}
            <AccountOfferProvider returnTo={page.signedIn ? null : `/r/${registry.slug}`}>
              <AddressAskProvider slug={page.canAskForAddress ? registry.slug : null}>
                <PublicRegistryGrid
                  items={page.items}
                  categories={allCategories}
                  cashFunds={page.cashFunds}
                  fundsPosition={page.fundsPosition}
                  parentName={parentName}
                  paymentMethods={page.paymentMethods ?? undefined}
                  shippingAddress={page.shippingAddress ?? undefined}
                  hasShippingAddress={page.hasShippingAddress}
                  giftHold={{ listId: page.registry.id, hours: page.giftHoldHours ?? DEFAULT_GIFT_HOLD_HOURS }}
                  myGifts={page.myGifts}
                  myItemGifts={page.myItemGifts}
                  reservedCounts={page.reservedCounts}
                  claims={fellowGuests?.claims}
                  openGift={openGift}
                  coverCounts={page.coverCounts}
                  selfPurchasedLabel={page.selfPurchasedLabel}
                  coverFlavor={page.coverFlavor}
                  coverAction={page.coverAction}
                  linkedStores={page.linkedStores}
                  showStoreRegistries={page.showStoreRegistries}
                  groupGifts={
                    page.groupGifts
                      ? {
                          registryId: registry.id,
                          signedIn: page.signedIn,
                          returnTo: `/r/${slug}`,
                          mine: page.groupGifts.mine,
                          eventTitle: page.groupGifts.eventTitle,
                        }
                      : undefined
                  }
                  suggestButton={
                    <SuggestItemDialog registryId={registry.id} />
                  }
                  // A private list's link opens only for its managers, so its
                  // items get no links to send anyone (src/lib/item-share.ts).
                  itemShare={page.shareable ? { slug: registry.slug, listTitle: registry.title } : undefined}
                  sharedItemId={sharedItemParam(itemParam)}
                />
              </AddressAskProvider>
            </AccountOfferProvider>
          </GuestPrefillProvider>
        </main>
      </div>

      <PoweredByFooter />

      <ScrollToTop />
    </div>
  );
}
