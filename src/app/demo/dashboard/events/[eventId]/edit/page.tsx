import { readEditSection } from "@/lib/edit-event-sections";
import { DemoEventForm } from "../../../../_components/demo-event-form";

export default async function DemoEditEventPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ design?: string; from?: string; section?: string }>;
}) {
  const [{ eventId }, { design, from, section }] = await Promise.all([params, searchParams]);
  return <DemoEventForm eventId={eventId} openDesigner={design === "1"} from={from} only={readEditSection(section)} />;
}
