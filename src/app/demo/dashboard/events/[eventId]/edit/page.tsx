import { DemoEventForm } from "../../../../_components/demo-event-form";

export default async function DemoEditEventPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ design?: string }>;
}) {
  const [{ eventId }, { design }] = await Promise.all([params, searchParams]);
  return <DemoEventForm eventId={eventId} openDesigner={design === "1"} />;
}
