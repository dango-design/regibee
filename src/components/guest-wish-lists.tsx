import { Fragment } from "react";
import { ExternalLink, Gift, MapPin, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { InvitationRegistry } from "@/components/event-invitation";
import { PhotoAskLine } from "@/components/photo-ask-line";
import { GuestFollowButton, type FollowActions } from "@/components/follow-button";
import { initialsFor } from "@/lib/initials";
import { storeName, type GuestWishList } from "@/lib/events";
import type { AddressAudience } from "@/lib/exchange-addresses";
import { cx } from "@/lib/utils/cx";
import { normalizeThemeColor, themeColors } from "@/lib/event-colors";
import { HOST_FILL, HOST_INK, hostColorVars } from "@/lib/host-colors";
import { SECTION_CARD } from "@/lib/invitation-style";

export interface GuestWishListsProps {
  /**
   * Each guest taking part, with their list. Null for someone who is neither
   * a guest nor a host: only they see the guests' lists.
   */
  lists: GuestWishList[] | null;
  /**
   * The lists the host linked to the event, in order. They show first, and
   * anyone with the invitation link sees them.
   */
  registries?: InvitationRegistry[];
  /** The host's note about gifts. */
  giftNote?: string | null;
  /** About how much each gift costs: "$25". */
  budget?: string | null;
  /** There's no get-together: gifts are mailed. */
  mailed?: boolean;
  /** Mailed gifts: who sees each guest's address. The rows carry the ones this viewer may see. */
  addresses?: AddressAudience;
  /**
   * The event's slug and the guest's RSVP token. With both, a Regibee list's
   * button goes through the event's gift link, so the list knows who the
   * guest is and shows them what the other guests reserved.
   */
  eventSlug?: string;
  guestToken?: string | null;
  /** Guests who haven't answered yet, so they aren't on the list. */
  waitingCount?: number;
  /** Put in front of a Regibee list's link instead of going through the event. The demo passes "/demo". */
  basePath?: string;
  /** The host's color for the invitation, which fills the section. None leaves it without a fill. */
  themeColor?: string | null;
  /** Stand-ins for the follow server actions, for stories and the demo. */
  followActions?: FollowActions;
}

/** One list in the section, a guest's or one the host linked. */
function ListRow({
  leading,
  name,
  isYou = false,
  detail,
  giftIdeas,
  address,
  href,
  external = false,
  button,
  follow,
}: {
  leading: React.ReactNode;
  name: string;
  isYou?: boolean;
  detail: string | null;
  giftIdeas?: string | null;
  /** Mailed gifts: where to send theirs, when the viewer may see it. */
  address?: string | null;
  /**
   * Where the list opens. Null for a guest with no list, and on your own row
   * when it's a Regibee list your account doesn't own.
   */
  href: string | null;
  /** A list on another store's site, which opens in a new tab. */
  external?: boolean;
  button: React.ReactNode;
  /** The Follow button, for a guest with an account the viewer may follow. */
  follow?: React.ReactNode;
}) {
  const linkProps = external ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {};
  return (
    <li
      className={cx(
        "flex flex-col gap-3 rounded-xl border border-secondary bg-primary p-3 sm:flex-row sm:items-center sm:justify-between",
        href && "clickable-card",
      )}
    >
      {/* A click anywhere on the row opens the list. The button below is the
          real link for keyboards and screen readers. */}
      {href && <a href={href} aria-hidden="true" tabIndex={-1} className="card-link absolute inset-0" {...linkProps} />}
      <div className="flex min-w-0 items-start gap-3">
        {leading}
        <div className="min-w-0">
          <p className="font-medium break-words text-primary">
            {name}
            {isYou && <span className="ml-1.5 text-sm font-normal text-tertiary">(you)</span>}
          </p>
          {detail && <p className="text-sm break-words text-tertiary">{detail}</p>}
          {giftIdeas && (
            <p className="mt-1 text-sm whitespace-pre-line text-secondary">
              <Gift aria-hidden="true" className="mr-1 inline size-3.5 align-[-2px] text-tertiary" />
              {giftIdeas}
            </p>
          )}
          {address && (
            <p className="mt-1 flex items-start gap-1 text-sm text-secondary">
              <MapPin aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-tertiary" />
              <span className="sr-only">Shipping address: </span>
              <span className="whitespace-pre-line break-words">{address}</span>
            </p>
          )}
        </div>
      </div>
      {(href || follow) && (
        // Follow keeps doing its own thing: it sits above the row's link.
        // On a phone the list's button fills the row, beside Follow when there is one.
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          {follow && <span className="card-action inline-flex">{follow}</span>}
          {href && (
            <Button variant="outline" size="sm" className="card-action shrink-0 max-sm:min-h-11 max-sm:flex-1" asChild>
              <a href={href} {...linkProps}>
                <span className="inline-flex items-center gap-1.5">
                  {button}
                  {external && <ExternalLink aria-hidden="true" className="size-3.5" />}
                </span>
              </a>
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

/** Someone's initials in a circle, in the brand color when it's you. */
function Initials({ name, isYou }: { name: string; isYou: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
        isYou ? "bg-brand-solid text-primary_on-brand" : "bg-mint-200 dark:bg-mint-500/20 text-mint-900 dark:text-mint-300",
      )}
    >
      {initialsFor(name)}
    </span>
  );
}

/**
 * "See Maya's list", by first name. A couple's names stay whole: "See Remi &
 * Max's list".
 */
function seeListLabel(name: string): string {
  const who = /\s(&|and)\s/i.test(name) ? name : name.split(/\s+/)[0];
  return `See ${who}'s list`;
}

/**
 * Everyone's wishlists, on an everyone-gives-everyone invitation: the
 * budget and the host's note, the lists the host linked, and each guest's
 * list, with any other lists they added under it, like one they keep for
 * their child. A list the host linked that belongs to a guest comes on that guest's
 * row instead (withGuestsLinkedLists in src/lib/events-server.ts). Anyone
 * with the link sees the host's lists; only the event's guests and hosts see
 * the guests' lists. A guest's own list is first among them. Nobody shops
 * their own list, so its button opens their own page for it instead, which
 * keeps hidden whatever the list hides from its owner (reservationsHiddenFrom
 * in src/lib/gifts.ts). A Regibee list their account doesn't own, or any
 * while they're signed out, has no button. One on another store's site
 * opens there. A signed-in guest or host gets a Follow button beside each
 * other guest who has a Regibee account they may be shown
 * (src/lib/guest-follow-rules.ts).
 */
export function GuestWishLists({
  lists,
  registries = [],
  giftNote = null,
  budget = null,
  mailed = false,
  addresses = "guests",
  eventSlug,
  guestToken,
  waitingCount = 0,
  basePath,
  themeColor = null,
  followActions,
}: GuestWishListsProps) {
  const color = normalizeThemeColor(themeColor);
  const colors = color ? themeColors(color) : null;
  const hrefFor = (slug: string) =>
    basePath
      ? `${basePath}/r/${slug}`
      : eventSlug && guestToken
      ? `/e/${eventSlug}/gifts?g=${encodeURIComponent(guestToken)}&to=${encodeURIComponent(slug)}`
      : `/r/${slug}`;
  // Your own list opens on your own page for it, by its id: nobody shops
  // their own list through the event.
  const ownHref = (id: string) => `${basePath ?? ""}/dashboard/registry/${id}`;
  // A list the host linked that's also a guest's wishlist shows once, on
  // the guest's row, which knows whether it's yours.
  const guestSlugs = new Set(
    (lists ?? []).flatMap((entry) => [
      ...(entry.registry ? [entry.registry.slug] : []),
      ...(entry.more ?? []).map((list) => list.slug),
    ]),
  );
  const linked = registries.filter((registry) => !guestSlugs.has(registry.slug));
  const withList = lists?.filter((l) => l.url).length ?? 0;

  return (
    // No fill unless the host picked a color, so it sits well beside any
    // invitation picture. Each list is its own outlined row.
    <section
      aria-labelledby="wish-lists-heading"
      className={cx("flex flex-col gap-4", SECTION_CARD, colors && cx("rounded-2xl p-4 sm:p-5", HOST_FILL))}
      style={colors ? hostColorVars(colors) : undefined}
    >
      <div className="flex items-start gap-3">
        <span
          className={cx("flex size-9 shrink-0 items-center justify-center rounded-full", colors ? "bg-primary" : "bg-secondary")}
        >
          <Users
            aria-hidden="true"
            className={cx("size-4.5", colors ? HOST_INK : "text-brand-tertiary")}
            style={colors ? hostColorVars(colors) : undefined}
          />
        </span>
        <div className="min-w-0 pt-1">
          <h2 id="wish-lists-heading" className="font-medium text-primary">
            Everyone&apos;s wishlists
          </h2>
          {giftNote && <p className="mt-1 whitespace-pre-line text-secondary">{giftNote}</p>}
          {(budget || mailed) && (
            <p className="mt-1 text-secondary">
              {[budget ? `About ${budget} a gift.` : null, mailed ? "Gifts are mailed." : null]
                .filter(Boolean)
                .join(" ")}
            </p>
          )}
          {/* Only guests see addresses, so only they're told when one shows. */}
          {mailed && addresses === "givers" && lists !== null && guestToken && (
            <p className="mt-1 text-sm text-tertiary">Someone&apos;s address shows once you reserve a gift from their list.</p>
          )}
          {/* Someone with the link who isn't a guest sees only the host's
              lists, so they're told where the rest are. */}
          {lists === null && <p className="mt-1 text-secondary">Guests see each other&apos;s lists here.</p>}
          <p className="mt-1 text-sm text-tertiary">
            Nobody sees what&apos;s been reserved from their own list until the day after.
          </p>
        </div>
      </div>

      {(linked.length > 0 || (lists && lists.length > 0)) && (
        <ul className="flex flex-col gap-2">
          {/* The host's lists look like the guests': whose list it is, then
              its name. One with no name to show leads with its own name. */}
          {linked.map((registry) => {
            const owner = registry.ownerName?.trim() || null;
            return (
              <ListRow
                key={`linked:${registry.slug}`}
                leading={
                  owner ? (
                    <Initials name={owner} isYou={Boolean(registry.isYours)} />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-mint-200 dark:bg-mint-500/20 text-mint-900 dark:text-mint-300"
                    >
                      <Gift className="size-4.5" />
                    </span>
                  )
                }
                name={owner ?? registry.title}
                isYou={Boolean(registry.isYours)}
                detail={owner ? registry.title : null}
                href={registry.isYours ? (registry.id ? ownHref(registry.id) : null) : hrefFor(registry.slug)}
                button={
                  registry.isYours ? (
                    "See your list"
                  ) : owner ? (
                    seeListLabel(owner)
                  ) : (
                    <>
                      See list<span className="sr-only">: {registry.title}</span>
                    </>
                  )
                }
              />
            );
          })}
          {(lists ?? []).map((entry) => {
            // Your own row opens your own page for your Regibee list, or a
            // list you keep on another store's site. A Regibee list your
            // account doesn't own stays without a link: its pages would show
            // you what's been reserved on it.
            const href = entry.isYou
              ? entry.ownListId
                ? ownHref(entry.ownListId)
                : entry.registry
                  ? null
                  : entry.url
              : entry.registry
                ? hrefFor(entry.registry.slug)
                : entry.url;
            return (
              <Fragment key={entry.guestId}>
                <ListRow
                  leading={<Initials name={entry.name} isYou={entry.isYou} />}
                  name={entry.name}
                  isYou={entry.isYou}
                  detail={
                    entry.registry
                      ? entry.registry.title
                      : entry.url
                        ? `A list on ${storeName(entry.url)}`
                        : entry.isYou
                          ? "Add your wishlist above"
                          : "No wishlist yet"
                  }
                  giftIdeas={entry.giftIdeas}
                  address={entry.shippingAddress}
                  href={href}
                  external={!entry.registry}
                  button={entry.isYou ? "See your list" : seeListLabel(entry.name)}
                  follow={
                    entry.follow &&
                    !entry.isYou && (
                      <GuestFollowButton
                        publicId={entry.follow.publicId}
                        name={entry.name}
                        state={entry.follow.state}
                        followsYou={entry.follow.followsYou}
                        photoAskSpot={`wishlist-${entry.guestId}`}
                        {...followActions}
                      />
                    )
                  }
                />
                {entry.follow && <PhotoAskLine as="li" spot={`wishlist-${entry.guestId}`} />}
                {/* Their other lists, each on its own row under theirs. One
                    that says whose it is, like a child's, leads with that name. */}
                {(entry.more ?? []).map((list) => {
                  const firstName = entry.name.split(/\s+/)[0];
                  const from = entry.isYou ? "Added by you" : `Added by ${firstName}`;
                  return (
                    <ListRow
                      key={`${entry.guestId}:${list.slug}`}
                      leading={<Initials name={list.honoree ?? entry.name} isYou={entry.isYou} />}
                      name={list.honoree ?? entry.name}
                      isYou={entry.isYou && !list.honoree}
                      detail={list.honoree ? `${list.title} · ${from}` : list.title}
                      // Your own opens your own page for it, like your wishlist.
                      href={entry.isYou ? (list.ownListId ? ownHref(list.ownListId) : null) : hrefFor(list.slug)}
                      button={
                        list.honoree ? (
                          seeListLabel(list.honoree)
                        ) : (
                          <>
                            See list<span className="sr-only">: {list.title}</span>
                          </>
                        )
                      }
                    />
                  );
                })}
              </Fragment>
            );
          })}
        </ul>
      )}

      {lists && lists.length === 0 && (
        <p className="rounded-xl border border-secondary bg-primary p-3 text-sm text-tertiary">
          Nobody has RSVPed yet.
        </p>
      )}

      {lists && (waitingCount > 0 || (lists.length > 0 && withList < lists.length)) && (
        <p className="text-xs text-tertiary">
          {[
            lists.length > 0 && withList < lists.length
              ? `${lists.length - withList} of ${lists.length} ${lists.length - withList === 1 ? "hasn't" : "haven't"} added a list yet.`
              : null,
            waitingCount > 0
              ? `${waitingCount === 1 ? "1 guest hasn't" : `${waitingCount} guests haven't`} answered yet.`
              : null,
          ]
            .filter(Boolean)
            .join(" ")}
        </p>
      )}
    </section>
  );
}
