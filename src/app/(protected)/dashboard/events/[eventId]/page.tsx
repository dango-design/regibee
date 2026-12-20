import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { EventManageView } from "@/components/event-manage-view";
import { openSentEmail } from "@/lib/actions/event-sends";
import { loadEventPage } from "@/lib/events-page";
import { hostedEventTitle } from "@/lib/page-titles-server";
import { getViewer } from "@/lib/viewer";

export async function generateMetadata({ params }: { params: Promise<{ eventId: string }> }): Promise<Metadata> {
  return { title: (await hostedEventTitle((await params).eventId)) ?? "Event" };
}

export default async function ManageEventPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ image?: string }>;
}) {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");

  const [{ eventId }, { image }] = await Promise.all([params, searchParams]);
  // The phone app loads the same data (src/lib/events-page.ts).
  const data = await loadEventPage(eventId);
  if (!data) notFound();

  // The support team's page for an event shows the same view, read only.
  return <EventManageView data={data} image={image} openSentEmail={openSentEmail} />;
}
