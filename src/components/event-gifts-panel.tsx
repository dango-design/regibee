// The Gifts tab of an event's host page: the lists linked to the invitation
// with the note about gifts, and whether gifts are hidden from the people
// they're for. The note and the switch change in place. The lists have a page
// of their own (the edit page's section). It's called "Registry" when that's
// all that's linked, and it offers a gift exchange only where one suits
// (src/lib/event-gifts.ts).
//
// It shows nothing about what's been given: a list's owner may hide what's
// been reserved, and the lists' managers never see a group gift's pledges.

import Link from "next/link";
import { ExternalLink, Gift, Shuffle } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EventListRequest } from "@/components/event-list-request";
import { GiftNoteAndLists, HideGiftsRow } from "@/components/event-gift-settings";
import { EventTabLink } from "@/components/event-tabs";
import { editSectionHref } from "@/lib/edit-event-sections";
import { giftNoteExample, giftNoteUse, giftsTabLabel, offersExchangeOnGiftsTab } from "@/lib/event-gifts";
import { SETTINGS_PART } from "@/lib/event-tabs";
import { exchangeKind, type GiftExchange } from "@/lib/events";
import type { PendingListRequest } from "@/lib/events-page-types";
import { cx } from "@/lib/utils/cx";

export function EventGiftsPanel({
  eventId,
  eventType,
  registries,
  listRequests,
  giftNote,
  hideGifts,
  editPath,
  viewOnly,
  readOnly = false,
  exchange,
}: {
  eventId: string;
  eventType: string;
  /** The linked lists, each with the link to its guest page (its support page on the support copy). */
  registries: { id: string; title: string; honoree: string | null; href: string; isRegistry?: boolean }[];
  /** People asked to make a list for the event who haven't yet. */
  listRequests: PendingListRequest[];
  giftNote: string | null;
  /**
   * Wishlists on the event hide what's been reserved from their owners until
   * the day after. Null when that would do nothing (offersHidingGifts).
   */
  hideGifts: boolean | null;
  editPath: string;
  /** A co-host who can only view: nothing that leads to a change. */
  viewOnly: boolean;
  /** The support team's copy: a waiting request has no menu. */
  readOnly?: boolean;
  exchange: Pick<GiftExchange, "kind"> | null;
}) {
  const giftsHref = editSectionHref(editPath, "gifts", "gifts");
  const offerExchange =
    !viewOnly &&
    offersExchangeOnGiftsTab({
      eventType,
      lists: registries.length,
      listRequests: listRequests.length,
      hasExchange: exchange !== null,
    });
  const lists = (
    <div className="flex flex-col gap-4">
      {registries.length === 0 && listRequests.length === 0 && (
        <p className="text-sm text-tertiary">No list linked.</p>
      )}
      {registries.length > 0 && (
        <ul className="flex flex-col gap-2">
          {registries.map((registry) => (
            <li key={registry.id} className="flex items-center gap-3 rounded-xl border border-secondary p-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-primary">
                <Gift aria-hidden="true" className="size-5 text-brand-tertiary" />
              </span>
              <div className="min-w-0 flex-1">
                {/* Opens the list as guests see it, or its support page on the support copy. */}
                <a
                  href={registry.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-primary hover:underline"
                >
                  {registry.title}
                </a>
                {registry.honoree && <p className="text-sm text-tertiary">{registry.honoree}</p>}
              </div>
              <ExternalLink aria-hidden="true" className="size-4 shrink-0 text-quaternary" />
            </li>
          ))}
        </ul>
      )}
      {listRequests.map((request) => (
        <EventListRequest key={request.id} eventId={eventId} request={request} canEdit={!viewOnly && !readOnly} />
      ))}
    </div>
  );
  return (
    <div className={cx("grid gap-8", offerExchange && "lg:grid-cols-[minmax(0,1fr)_320px]")}>
      <div className="flex min-w-0 flex-col gap-6">
        <Card className="py-0">
          <CardContent className="flex flex-col gap-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-primary">{giftsTabLabel(registries)} on the invitation</h2>
              {!viewOnly && (
                <Button variant="outline" size="sm" asChild>
                  <Link href={giftsHref}>{registries.length > 0 ? "Change lists" : "Link a list"}</Link>
                </Button>
              )}
            </div>
            <GiftNoteAndLists
              giftNote={giftNote}
              use={giftNoteUse({ eventType, lists: registries, everyoneGives: exchangeKind(exchange) === "everyone" })}
              example={giftNoteExample(registries)}
              lists={lists}
            />
          </CardContent>
        </Card>

        {hideGifts !== null && <HideGiftsRow hideGifts={hideGifts} />}
      </div>

      {offerExchange && (
        <aside className="flex flex-col gap-4">
          <Card className="py-0">
            <CardContent className="flex flex-col items-start gap-2 p-4">
              <span className="flex size-9 items-center justify-center rounded-full bg-brand-primary">
                <Shuffle aria-hidden="true" className="size-4.5 text-brand-tertiary" />
              </span>
              <p className="font-medium text-primary">Gift exchange</p>
              <p className="text-sm text-tertiary">A name draw, or everyone gives everyone.</p>
              <EventTabLink
                tab="settings"
                part={SETTINGS_PART.exchange}
                className={buttonVariants({ variant: "outline", size: "sm", className: "mt-1" })}
              >
                Set up
              </EventTabLink>
            </CardContent>
          </Card>
        </aside>
      )}
    </div>
  );
}
