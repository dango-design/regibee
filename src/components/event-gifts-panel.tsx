// The Gifts tab of an event's host page: the lists linked to the invitation,
// the gift note, and a way to start a gift exchange. Changes happen on the
// edit page's Gifts section.
//
// It shows nothing about what's been given: a list's owner may hide what's
// been reserved, and the lists' managers never see a group gift's pledges.

import Link from "next/link";
import { ExternalLink, Gift, Pencil, Shuffle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EventListRequest } from "@/components/event-list-request";
import { editSectionHref } from "@/lib/edit-event-sections";
import type { PendingListRequest } from "@/lib/events-page-types";

export function EventGiftsPanel({
  eventId,
  registries,
  listRequests,
  giftNote,
  editPath,
  viewOnly,
  readOnly = false,
  offerExchange,
}: {
  eventId: string;
  /** The linked lists, each with the link to its guest page (its support page on the support copy). */
  registries: { id: string; title: string; honoree: string | null; href: string }[];
  /** People asked to make a list for the event who haven't yet. */
  listRequests: PendingListRequest[];
  giftNote: string | null;
  editPath: string;
  /** A co-host who can only view: nothing that leads to a change. */
  viewOnly: boolean;
  /** The support team's copy: a waiting request has no menu. */
  readOnly?: boolean;
  /** Offer to set up a gift exchange: the event has none. */
  offerExchange: boolean;
}) {
  const giftsHref = editSectionHref(editPath, "gifts");
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-6">
        <Card className="py-0">
          <CardContent className="flex flex-col gap-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-primary">Gift lists on the invitation</h2>
              {!viewOnly && (
                <Button variant="outline" size="sm" asChild>
                  <Link href={giftsHref}>{registries.length > 0 ? "Change" : "Link a list"}</Link>
                </Button>
              )}
            </div>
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
          </CardContent>
        </Card>

        <Card className="py-0">
          <CardContent className="flex flex-col gap-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-primary">Gift note</h2>
              {!viewOnly && (
                <Button variant="outline" size="sm" asChild>
                  <Link href={giftsHref}>
                    <span className="inline-flex items-center gap-1.5">
                      <Pencil aria-hidden="true" className="size-4 shrink-0" />
                      {giftNote ? "Edit" : "Add a note"}
                    </span>
                  </Link>
                </Button>
              )}
            </div>
            {giftNote ? (
              <p className="text-sm whitespace-pre-line text-secondary">{giftNote}</p>
            ) : (
              <p className="text-sm text-tertiary">No gift note.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {offerExchange && !viewOnly && (
        <aside className="flex flex-col gap-4">
          <Card className="py-0">
            <CardContent className="flex flex-col items-start gap-2 p-4">
              <span className="flex size-9 items-center justify-center rounded-full bg-brand-primary">
                <Shuffle aria-hidden="true" className="size-4.5 text-brand-tertiary" />
              </span>
              <p className="font-medium text-primary">Gift exchange</p>
              <p className="text-sm text-tertiary">A name draw, or everyone gives everyone.</p>
              <Button variant="outline" size="sm" asChild className="mt-1">
                <Link href={editSectionHref(editPath, "exchange")}>Set up</Link>
              </Button>
            </CardContent>
          </Card>
        </aside>
      )}
    </div>
  );
}
