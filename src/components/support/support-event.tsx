// One event on the support pages (/support/events/[eventId]): who owns it,
// then the event's manage page as its owner sees it, read only. See
// "Support view" in CLAUDE.md.

import type { ComponentProps } from "react";
import Link from "next/link";
import { EventManageView } from "@/components/event-manage-view";
import type { EventPageData } from "@/lib/events-page-types";
import type { SupportPerson } from "@/lib/support";
import { SupportFacts, SupportPage, supportDate, supportDateTime } from "./support-parts";

export function SupportEventView({
  page,
  owner,
  openSentEmail,
}: {
  page: EventPageData;
  owner: SupportPerson;
  openSentEmail?: ComponentProps<typeof EventManageView>["openSentEmail"];
}) {
  const { event } = page;
  return (
    <>
      <SupportPage wide back={{ href: `/support/users/${owner.id}`, label: owner.name || "The owner's account" }}>
        <SupportFacts
          facts={[
            {
              label: "Owner",
              value: (
                <Link href={`/support/users/${owner.id}`} className="underline underline-offset-2">
                  {[owner.name || "No name", owner.email].filter(Boolean).join(" · ")}
                </Link>
              ),
            },
            {
              label: "Link",
              value: (
                <a href={`/e/${event.slug}`} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                  /e/{event.slug}
                </a>
              ),
            },
            {
              label: "The owner's other pages",
              value: (
                <Link href={`/support/events/${event.id}/edit`} className="underline underline-offset-2">
                  Edit event
                </Link>
              ),
            },
            { label: "Made", value: supportDate(event.created_at) },
            { label: "Cancelled", value: event.cancelled_at ? supportDateTime(event.cancelled_at) : "No" },
          ]}
        />

        <h2 className="mt-8 text-lg font-semibold text-primary">What the owner sees</h2>
      </SupportPage>

      <EventManageView data={page} readOnly openSentEmail={openSentEmail} />
    </>
  );
}
