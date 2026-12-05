import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { PlanPicker } from "@/components/plan-picker";
import { loadPlanPicker } from "@/lib/events-page";
import { getSessionUser } from "@/lib/viewer";

export const metadata: Metadata = { title: "Start something new | Regibee" };

/**
 * The one New button's page. A gift list on its own goes to the registry
 * form. An event asks what you're planning, who it's for and how gifts work,
 * then makes the event, with a list if you want one.
 *
 * "Plan an event" on a list's page sends ?registry=<id>. The page then plans
 * an event for that list, and its back link goes to the list.
 */
export default async function NewPlanPage({
  searchParams,
}: {
  searchParams: Promise<{ first?: string; registry?: string }>;
}) {
  // The Events tab's New button sends ?first=events, so events show before gift lists.
  const { first, registry } = await searchParams;
  const user = await getSessionUser();
  if (!user) redirect("/login");
  // Guests (anonymous sessions) can only make a registry. Events need an account.
  if (user.is_anonymous) redirect("/dashboard/registry/new");

  // The phone app loads the same data (src/lib/events-page.ts).
  const data = await loadPlanPicker();
  if (!data) redirect("/login");
  const { myName: firstName, myLists } = data;
  // Only a list this person manages, and not a private one (getManageableRegistries).
  const fromList = myLists.find((l) => l.id === registry) ?? null;

  return (
    <div className="container mx-auto max-w-3xl px-4 py-8">
      {fromList && (
        <Link
          href={`/dashboard/registry/${fromList.id}`}
          className="mb-4 inline-flex max-w-full items-center gap-1.5 text-sm font-medium text-tertiary hover:text-primary max-sm:min-h-11"
        >
          <ArrowLeft className="size-4 shrink-0" />
          <span className="truncate">{fromList.title}</span>
        </Link>
      )}
      <h1 className="text-3xl font-bold">{fromList ? "Plan an event" : "Start something new"}</h1>
      <div className="mt-6">
        <PlanPicker myName={firstName} myLists={myLists} eventsFirst={first === "events"} fromList={fromList} />
      </div>
    </div>
  );
}
