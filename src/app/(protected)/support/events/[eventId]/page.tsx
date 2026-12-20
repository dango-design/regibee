import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SupportEventView } from "@/components/support/support-event";
import { openSentEmail } from "@/lib/actions/event-sends";
import { loadEventPageForSupport } from "@/lib/events-page";
import { loadEventFactsForSupport, recordSupportView, requireSupport } from "@/lib/support";

export const metadata: Metadata = { title: "Event" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SupportEventPage({ params }: { params: Promise<{ eventId: string }> }) {
  const support = await requireSupport();
  const { eventId } = await params;
  if (!UUID.test(eventId)) notFound();

  // The owner's own view of the event, from the loader their event page uses
  // (src/lib/events-page.ts).
  const page = await loadEventPageForSupport(eventId);
  if (!page) notFound();
  const owner = await loadEventFactsForSupport(page.event.owner_id);
  if (!owner) notFound();

  // Recorded before anything is shown. If it can't be saved, the page fails.
  await recordSupportView({ supportUserId: support.id, what: "event", accountId: page.event.owner_id, eventId });

  return <SupportEventView page={page} owner={owner} openSentEmail={openSentEmail} />;
}
