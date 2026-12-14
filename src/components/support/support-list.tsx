// One list on the support pages (/support/lists/[registryId]): who owns and
// manages it, then the list's manage page as its owner sees it, read only.
// Its Settings and Checklist pages are at /settings and /checklist under it.
// See "Support view" in CLAUDE.md.

import Link from "next/link";
import { GROUP_GIFT_STATUS } from "@/lib/group-gifts";
import { EyeOff } from "lucide-react";
import { ListManageView } from "@/components/list-manage-view";
import { eventTypeLabel } from "@/lib/events";
import { listVisibility } from "@/lib/list-access";
import type { ListPageData } from "@/lib/list-page-types";
import type { SupportListFacts } from "@/lib/support";
import { SupportFacts, SupportPage, supportDate } from "./support-parts";

function person(p: { name: string | null; email: string | null }) {
  return [p.name || "No name", p.email].filter(Boolean).join(" · ");
}

export function SupportListView({
  page,
  facts,
  showHiddenGifts,
  ownerHidesGifts,
  tab,
}: {
  page: ListPageData;
  facts: SupportListFacts;
  /** The page shows the gifts the owner hid from themselves. */
  showHiddenGifts: boolean;
  /** Some gifts on this list are hidden from the owner. */
  ownerHidesGifts: boolean;
  /** The tab to open on, from the page's ?tab= param. */
  tab?: string;
}) {
  const { registry } = page;
  const visibility = listVisibility({ is_public: Boolean(registry.is_public), is_private: Boolean(registry.is_private) });
  const listHref = `/support/lists/${registry.id}`;

  return (
    <>
      <SupportPage wide back={{ href: `/support/users/${facts.owner.id}`, label: facts.owner.name || "The owner's account" }}>
        {(ownerHidesGifts || showHiddenGifts) && (
          <div className="mb-6 flex items-start gap-3 rounded-2xl bg-secondary p-4 text-sm">
            <EyeOff aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-tertiary" />
            {showHiddenGifts ? (
              <p className="text-secondary">
                Showing the gifts the owner hid from themselves. They don&apos;t see these.{" "}
                <Link href={listHref} className="font-medium text-primary underline underline-offset-2">
                  Show what the owner sees
                </Link>
              </p>
            ) : (
              <p className="text-secondary">
                The owner hides what&apos;s been reserved from themselves, so this page shows what they see.{" "}
                <Link href={`${listHref}?gifts=shown`} className="font-medium text-primary underline underline-offset-2">
                  Show hidden gifts
                </Link>{" "}
                (this is recorded too)
              </p>
            )}
          </div>
        )}

        <SupportFacts
          facts={[
            {
              label: "Owner",
              value: (
                <Link href={`/support/users/${facts.owner.id}`} className="underline underline-offset-2">
                  {person(facts.owner)}
                </Link>
              ),
            },
            {
              label: "Co-managers",
              value:
                facts.managers.length === 0
                  ? "None"
                  : facts.managers.map((m, i) => (
                      <span key={m.id}>
                        {i > 0 && "; "}
                        <Link href={`/support/users/${m.id}`} className="underline underline-offset-2">
                          {person(m)}
                        </Link>
                      </span>
                    )),
            },
            {
              label: "Pending co-manager invites",
              value:
                facts.pendingInvites.length === 0
                  ? "None"
                  : facts.pendingInvites
                      .map((i) => `${i.email ?? "Anyone with the link"} (until ${supportDate(i.expiresAt)})`)
                      .join("; "),
            },
            {
              label: "Link",
              value:
                visibility === "private" ? (
                  `/r/${registry.slug} (private: guests get the not-found page)`
                ) : (
                  <a href={`/r/${registry.slug}`} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                    /r/{registry.slug}
                  </a>
                ),
            },
            {
              label: "The owner's other pages",
              value: (
                <>
                  <Link href={`${listHref}/settings`} className="underline underline-offset-2">
                    Settings
                  </Link>
                  {page.showChecklist && (
                    <>
                      {" · "}
                      <Link href={`${listHref}/checklist`} className="underline underline-offset-2">
                        Checklist
                      </Link>
                    </>
                  )}
                </>
              ),
            },
            { label: "Made", value: supportDate(registry.created_at as string | undefined) },
            { label: "Old links", value: facts.oldLinkCount === 0 ? "None" : String(facts.oldLinkCount) },
            {
              label: "Events",
              value:
                page.linkedEvents.length === 0
                  ? "None"
                  : page.linkedEvents.map((e, i) => (
                      <span key={e.id}>
                        {i > 0 && "; "}
                        <Link href={`/support/events/${e.id}`} className="underline underline-offset-2">
                          {e.title}
                        </Link>{" "}
                        ({eventTypeLabel(e.event_type)}, {supportDate(e.event_date)})
                      </span>
                    )),
            },
            {
              // The owner's page below never shows these: the pledges are the managers' surprise.
              label: "Group gifts",
              value:
                facts.groupGifts.length === 0
                  ? "None"
                  : facts.groupGifts.map((gift, i) => (
                      <span key={gift.id}>
                        {i > 0 && "; "}
                        <Link href={`/support/group-gifts/${gift.id}`} className="underline underline-offset-2">
                          {gift.itemTitle}
                        </Link>{" "}
                        ({GROUP_GIFT_STATUS[gift.status].toLowerCase()}, started by {gift.organizerName})
                      </span>
                    )),
            },
          ]}
        />

        <h2 className="mt-8 mb-4 text-lg font-semibold text-primary">What the owner sees</h2>
      </SupportPage>

      <ListManageView data={page} tab={tab} readOnly />
    </>
  );
}
