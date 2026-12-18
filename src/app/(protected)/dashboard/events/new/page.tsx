import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { EventForm } from "@/components/event-form";
import { loadEventForm } from "@/lib/events-page";
import { getViewer } from "@/lib/viewer";

export const metadata = { title: "New event" };

export default async function NewEventPage({
  searchParams,
}: {
  searchParams: Promise<{ registry?: string }>;
}) {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");

  const { registry } = await searchParams;
  // The phone app loads the same data (src/lib/events-page.ts).
  const data = await loadEventForm(null);
  if (!data) redirect("/login");
  const { registries, hosts, linkable } = data;
  // "Plan an event" on a registry's page links here with that registry.
  const fromList = registries.find((r) => r.id === registry) ?? null;
  const linked = fromList?.id ?? null;

  return (
    <div className="container mx-auto max-w-xl px-4 py-8">
      {/* From a list, back goes to that list: the person never saw the Events tab. */}
      <Link
        href={fromList ? `/dashboard/registry/${fromList.id}` : "/dashboard/events"}
        className="inline-flex max-w-full items-center gap-1.5 text-sm font-medium text-tertiary hover:text-primary max-sm:min-h-11"
      >
        <ArrowLeft className="size-4 shrink-0" />
        <span className="truncate">{fromList ? fromList.title : "Events"}</span>
      </Link>
      <h1 className="mt-4 text-3xl font-bold">Plan an event</h1>
      <div className="mt-6">
        <EventForm registries={registries} hosts={hosts} linkable={linkable} startRegistryId={linked} />
      </div>
    </div>
  );
}
