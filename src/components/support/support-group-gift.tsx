// One group gift on the support pages (/support/group-gifts/[id]): who
// started it and which list it's on, then its page as the organizer sees it,
// with every pledge, read only. The list's owner and managers never see a
// group gift's pledges. See "Support view" in CLAUDE.md.

import Link from "next/link";
import { GroupGiftPage } from "@/components/group-gift-page";
import { GROUP_GIFT_STATUS, type GroupGiftView, type GroupGiftViewer } from "@/lib/group-gifts";
import { formatPrice } from "@/lib/money";
import type { SupportPerson } from "@/lib/support";
import { SupportFacts, SupportPage } from "./support-parts";

const linkClass = "underline underline-offset-2";

export function SupportGroupGiftView({
  view,
  viewer,
  shareUrl,
  organizer,
  list,
  eventId,
}: {
  view: GroupGiftView;
  viewer: GroupGiftViewer;
  shareUrl: string;
  organizer: SupportPerson;
  /** The list it was started on, which the view leaves out when the list is private. */
  list: { id: string; title: string; ownerId: string; ownerName: string | null };
  /** The event it was started from, if any. */
  eventId: string | null;
}) {
  return (
    <>
      <SupportPage wide shownAs="organizer" back={{ href: `/support/users/${organizer.id}`, label: organizer.name || "The organizer's account" }}>
        <SupportFacts
          facts={[
            {
              label: "Organizer",
              value: (
                <Link href={`/support/users/${organizer.id}`} className={linkClass}>
                  {[organizer.name || "No name", organizer.email].filter(Boolean).join(" · ")}
                </Link>
              ),
            },
            {
              label: "List",
              value: (
                <>
                  <Link href={`/support/lists/${list.id}`} className={linkClass}>
                    {list.title}
                  </Link>
                  {" · owned by "}
                  <Link href={`/support/users/${list.ownerId}`} className={linkClass}>
                    {list.ownerName || "No name"}
                  </Link>
                </>
              ),
            },
            { label: "Status", value: GROUP_GIFT_STATUS[view.status] },
            {
              label: "Pledged",
              value: `${formatPrice(view.pledged)} from ${view.pledges.length} ${view.pledges.length === 1 ? "person" : "people"}${
                view.goalAmount != null ? ` · goal ${formatPrice(view.goalAmount)}` : ""
              }`,
            },
            ...(view.event && eventId
              ? [
                  {
                    label: "Event",
                    value: (
                      <Link href={`/support/events/${eventId}`} className={linkClass}>
                        {view.event.title}
                      </Link>
                    ),
                  },
                ]
              : []),
          ]}
        />

        <h2 className="mt-8 text-lg font-semibold text-primary">What the organizer sees</h2>
      </SupportPage>

      <div className="container mx-auto px-4 py-8 sm:py-12">
        <GroupGiftPage view={view} viewer={viewer} shareUrl={shareUrl} readOnly />
      </div>
    </>
  );
}
