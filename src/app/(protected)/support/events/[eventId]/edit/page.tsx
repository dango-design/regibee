import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EventForm } from "@/components/event-form";
import { SupportSubpage } from "@/components/support/support-subpage";
import { readEditSection } from "@/lib/edit-event-sections";
import { loadEventFormForSupport } from "@/lib/events-page";
import { recordSupportView, requireSupport } from "@/lib/support";

export const metadata: Metadata = { title: "Edit event" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SupportEditEventPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ section?: string }>;
}) {
  const support = await requireSupport();
  const [{ eventId }, { section }] = await Promise.all([params, searchParams]);
  if (!UUID.test(eventId)) notFound();

  // The event's edit page as its owner sees it, with the same data
  // (src/lib/events-page.ts).
  const data = await loadEventFormForSupport(eventId);
  if (!data) notFound();
  const { event, registries, linkedRegistries, exchange, signup, hosts, linkable, answerCounts } = data;

  // Recorded before anything is shown. If it can't be saved, the page fails.
  await recordSupportView({ supportUserId: support.id, what: "event", accountId: event.owner_id, eventId });

  return (
    <SupportSubpage back={{ href: `/support/events/${eventId}`, label: event.title }}>
      {/* As wide as the owner's edit page. */}
      <div className="container mx-auto max-w-2xl px-4 py-8 lg:max-w-5xl">
        <h1 className="text-3xl font-bold">Edit event</h1>
        <div className="mt-6">
          <EventForm
            eventId={event.id}
            initial={event}
            registries={registries}
            linkedRegistries={linkedRegistries}
            exchange={exchange}
            signup={signup}
            hosts={hosts}
            linkable={linkable}
            answerCounts={answerCounts}
            readOnly
            only={readEditSection(section)}
          />
        </div>
      </div>
    </SupportSubpage>
  );
}
