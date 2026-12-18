"use client";

import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Info } from "lucide-react";
import { EventForm } from "@/components/event-form";
import { backFromEdit, type EditEventSection } from "@/lib/edit-event-sections";
import { findDemoEvent, isDemoHost } from "@/lib/demo-events";
import { demoOwnRegistries } from "@/lib/demo-registries";
import { eventCanHide } from "@/lib/gifts";
import { isRegistry } from "@/lib/occasions";
import { listLook } from "@/lib/list-look";
import { hidesAddressUntilSignup, signupForPreview } from "@/lib/signups";
import { useDemoToday } from "../demo-today";
import { DemoOwnerShell } from "./demo-shell";
import { DEMO_NOT_SAVED } from "./demo-event-host";
import { cx } from "@/lib/utils/cx";

const notSaved = async () => ({ error: DEMO_NOT_SAVED });

/** The event form's registry link lookup, against the demo's own registries. */
function demoLookup(today: string) {
  return async (link: string) => {
    const slug = link.trim().match(/r\/([a-z0-9-]+)/i)?.[1] ?? link.trim();
    const found = demoOwnRegistries(today).find((r) => r.slug === slug);
    return found
      ? {
          error: null,
          registry: {
            id: found.id,
            title: found.title,
            honoree: found.honoree_names ?? null,
            eventCanHide: eventCanHide(found),
            isRegistry: isRegistry(found.registry_type, found.event_type),
          },
        }
      : { error: "In the demo, paste the link to a demo registry, like /demo/r/remi-and-max." };
  };
}

function DemoNotice() {
  return (
    <p className="mt-4 flex items-start gap-2 rounded-xl bg-sunshine-50 dark:bg-sunshine-400/10 p-4 text-sm text-sunshine-900 dark:text-sunshine-200">
      <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      Fill it in to see how it works. The demo doesn&apos;t save events, so Save stops with a note.
    </p>
  );
}

/**
 * The event form, new or editing a demo event. Like the pages in
 * src/app/(protected)/dashboard/events/new and [eventId]/edit.
 */
export function DemoEventForm({
  eventId,
  registryId,
  designerOnly = false,
  from,
  only,
}: {
  eventId?: string;
  registryId?: string;
  /** "Edit design" on the event's page opens the designer alone. */
  designerOnly?: boolean;
  /** The tab of the event's page the link was on (backFromEdit). */
  from?: string;
  /** One section of the edit page alone. */
  only?: EditEventSection;
}) {
  const today = useDemoToday();
  const event = eventId ? findDemoEvent(today, { id: eventId }) : null;
  // Only hosts edit an event, like the real site.
  if (eventId && (!event || !isDemoHost(event))) notFound();
  const registries = demoOwnRegistries(today).map((r) => ({
    id: r.id,
    title: r.title,
    look: listLook(r),
    eventCanHide: eventCanHide(r),
    isRegistry: isRegistry(r.registry_type, r.event_type),
  }));

  const back = event ? backFromEdit(`/demo/dashboard/events/${event.id}`, from) : "/demo/dashboard/events";

  const editForm = event && (
    <EventForm
      eventId={event.id}
      initial={event}
      registries={registries}
      startRegistryId={event.registryId}
      exchange={event.exchange}
      signup={event.signup && signupForPreview(event.signup, today, hidesAddressUntilSignup(event.event_type))}
      designerOnly={designerOnly}
      backHref={back}
      only={only}
      lookupAction={demoLookup(today)}
      updateAction={notSaved}
      setImageAction={notSaved}
      uploadImage={notSaved}
    />
  );
  if (designerOnly && editForm) return <DemoOwnerShell>{editForm}</DemoOwnerShell>;

  return (
    <DemoOwnerShell>
      {/* Editing is as wide as the Account page, for the section navigation on the left from lg. */}
      <div className={cx("container mx-auto px-4 py-8", event ? cx("max-w-2xl", !only && "lg:max-w-5xl") : "max-w-xl")}>
        <Link
          href={back}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-tertiary hover:text-primary"
        >
          <ArrowLeft className="size-4" />
          {event ? event.title : "Events"}
        </Link>
        <h1 className="mt-4 text-3xl font-bold">{event ? "Edit event" : "Plan an event"}</h1>
        <DemoNotice />
        <div className="mt-6">
          {event ? (
            editForm
          ) : (
            <EventForm
              registries={registries}
              startRegistryId={registries.find((r) => r.id === registryId)?.id ?? null}
              lookupAction={demoLookup(today)}
              createAction={notSaved}
              setImageAction={notSaved}
              uploadImage={notSaved}
            />
          )}
        </div>
      </div>
    </DemoOwnerShell>
  );
}
