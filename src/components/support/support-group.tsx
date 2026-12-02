// One group on the support pages (/support/groups/[groupId]): who owns it
// and where it's used, then the group's page as its owner sees it, read only.
// See "Support view" in CLAUDE.md.

import Link from "next/link";
import { GroupManager } from "@/components/group-manager";
import type { GroupPageData } from "@/lib/events-page-types";
import type { SupportPerson } from "@/lib/support";
import { SupportFacts, SupportPage } from "./support-parts";

const linkClass = "underline underline-offset-2";

export function SupportGroupView({ page, owner }: { page: GroupPageData; owner: SupportPerson }) {
  return (
    <>
      <SupportPage wide back={{ href: `/support/users/${owner.id}`, label: owner.name || "The owner's account" }}>
        <SupportFacts
          facts={[
            {
              label: "Owner",
              value: (
                <Link href={`/support/users/${owner.id}`} className={linkClass}>
                  {[owner.name || "No name", owner.email].filter(Boolean).join(" · ")}
                </Link>
              ),
            },
            {
              label: "Events",
              value:
                page.events.length === 0
                  ? "None"
                  : page.events.map((event, i) => (
                      <span key={event.id}>
                        {i > 0 && " · "}
                        <Link href={`/support/events/${event.id}`} className={linkClass}>
                          {event.title}
                        </Link>
                      </span>
                    )),
            },
            {
              label: "Lists shared with the group",
              value:
                page.sharedLists.length === 0
                  ? "None"
                  : page.sharedLists.map((list, i) => (
                      <span key={list.id}>
                        {i > 0 && " · "}
                        <Link href={`/support/lists/${list.id}`} className={linkClass}>
                          {list.title}
                        </Link>
                      </span>
                    )),
            },
          ]}
        />

        <h2 className="mt-8 text-lg font-semibold text-primary">What the owner sees</h2>
      </SupportPage>

      {/* As wide as the owner's group page. */}
      <div className="container mx-auto px-4 py-8">
        <GroupManager
          group={page.group}
          members={page.members}
          events={page.events}
          sharedLists={page.sharedLists}
          readOnly
        />
      </div>
    </>
  );
}
