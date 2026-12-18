import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { EventForm } from "@/components/event-form";
import { backFromEdit, readEditSection } from "@/lib/edit-event-sections";
import { loadEventForm } from "@/lib/events-page";
import { hostedEventTitle } from "@/lib/page-titles-server";
import { cx } from "@/lib/utils/cx";
import { getViewer } from "@/lib/viewer";

export async function generateMetadata({ params }: { params: Promise<{ eventId: string }> }): Promise<Metadata> {
  const name = await hostedEventTitle((await params).eventId);
  return { title: name ? `Edit ${name}` : "Edit event" };
}

export default async function EditEventPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ design?: string; from?: string; section?: string }>;
}) {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");

  const [{ eventId }, { design, from, section }] = await Promise.all([params, searchParams]);
  // The phone app loads the same data (src/lib/events-page.ts).
  const data = await loadEventForm(eventId);
  if (!data?.event) notFound();
  const { event, registries, linkedRegistries, exchange, signup, hosts, linkable, answerCounts } = data;
  const back = backFromEdit(`/dashboard/events/${event.id}`, from);

  // The event's page opens one section at a time. Without one, it's the whole form.
  const only = readEditSection(section);

  // "Edit design" on the event's page opens the designer alone.
  const designing = design === "1";

  const form = (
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
      designerOnly={designing}
      backHref={back}
      only={only}
    />
  );
  if (designing) return form;

  return (
    // The whole form is as wide as the Account page, for the section navigation on the left from lg.
    <div className={cx("container mx-auto max-w-2xl px-4 py-8", !only && "lg:max-w-5xl")}>
      <Link
        href={back}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-tertiary hover:text-primary max-sm:min-h-11"
      >
        <ArrowLeft className="size-4" />
        {event.title}
      </Link>
      <h1 className="mt-4 text-3xl font-bold">Edit event</h1>
      <div className="mt-6">{form}</div>
    </div>
  );
}
