import Link from "next/link";
import { cancellationRecipients } from "@/lib/event-updates";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft, CalendarDays, ExternalLink, Gift, ImagePlus, MapPin, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CopyLinkButton } from "@/components/copy-link-button";
import { EventGuestManager } from "@/components/event-guest-manager";
import { EventCoHosts } from "@/components/event-co-hosts";
import { ExchangeManager } from "@/components/exchange-manager";
import { EventActionsMenu } from "@/components/event-actions-menu";
import { SignupSheetManager, SignupSheetStarter } from "@/components/signup-sheet-manager";
import { GuestMessages } from "@/components/guest-messages";
import { EventComments } from "@/components/event-comments";
import { EventCancelledBanner } from "@/components/event-cancelled-banner";
import { spotsLeft } from "@/lib/event-rsvp-rules";
import { eventTheme, eventTypeLabel, exchangeKind, formatEventDate } from "@/lib/events";
import { editSectionHref } from "@/lib/edit-event-sections";
import { loadEventPage } from "@/lib/events-page";
import { getViewer } from "@/lib/viewer";
import { cx } from "@/lib/utils/cx";
import { usuallyHasGifts } from "@/lib/occasions";

export const metadata: Metadata = { title: "Event | Regibee" };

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
  const {
    event,
    isOwner,
    guests,
    registries,
    exchange,
    exchangeStatus: status,
    exclusions,
    hosts,
    invites,
    copySources,
    groups,
    followedPeople,
    listRequests,
    signupSheet,
    signupsByGuest,
    mealTrain,
    questions,
    audienceCounts,
    messages,
    time,
    comments,
  } = data;
  const theme = eventTheme(event.event_type);
  const publicPath = `/e/${event.slug}`;
  // Links to a part of the event go straight to its section of the edit page.
  const editPath = `/dashboard/events/${event.id}/edit`;
  // A potluck or a game night usually has no gifts. Until the host adds some,
  // the page offers them with one line instead of a card.
  const hasGifts = registries.length > 0 || listRequests.length > 0 || Boolean(event.gift_note);
  const showGiftsCard = hasGifts || usuallyHasGifts(event.event_type);

  return (
    <div className="container mx-auto px-4 py-8">
      <Link
        href="/dashboard/events"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-tertiary hover:text-primary max-sm:min-h-11"
      >
        <ArrowLeft className="size-4" />
        Events
      </Link>

      {/* On phones the buttons wrap under the title, so the "More actions" button
          sits at the top right instead of on a line of its own. */}
      <div className="relative mt-4 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="max-md:pr-12">
          <p className={cx("text-sm font-semibold tracking-wide uppercase", theme.text)}>
            {eventTypeLabel(event.event_type)}
          </p>
          <h1 className="text-3xl font-bold">{event.title}</h1>
          <div className="mt-1 flex flex-col gap-0.5 text-tertiary sm:flex-row sm:flex-wrap sm:gap-x-4">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays aria-hidden="true" className="size-4" />
              {event.event_date ? `${formatEventDate(event.event_date)}${time ? ` · ${time}` : ""}` : "No date yet"}
            </span>
            {event.location_name && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin aria-hidden="true" className="size-4" />
                {event.location_name}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <CopyLinkButton path={publicPath} />
          <Button variant="outline" asChild>
            <a href={publicPath} target="_blank" rel="noopener noreferrer">
              <span className="inline-flex items-center gap-1.5">
                <ExternalLink className="h-4 w-4 shrink-0" />
                Preview
              </span>
            </a>
          </Button>
          <Button variant="outline" asChild>
            <Link href={editPath}>
              <span className="inline-flex items-center gap-1.5">
                <Pencil className="h-4 w-4 shrink-0" />
                Edit
              </span>
            </Link>
          </Button>
          <div className="max-md:absolute max-md:top-0 max-md:right-0">
            <EventActionsMenu
              eventId={event.id}
              isOwner={isOwner}
              guestCount={guests.length}
              cancellationCount={cancellationRecipients(event, guests).length}
              cancelled={Boolean(event.cancelled_at)}
            />
          </div>
        </div>
      </div>

      {event.cancelled_at && (
        <EventCancelledBanner eventId={event.id} note={event.cancel_note ?? null} isOwner={isOwner} />
      )}

      {image === "failed" && (
        <p role="alert" className="mt-6 rounded-xl bg-error-secondary p-4 text-sm text-error-primary">
          The invitation picture didn&apos;t upload.{" "}
          <Link href={editSectionHref(editPath, "invitation")} className="font-medium underline">
            Add it again
          </Link>
          .
        </p>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          {exchange && status && (
            <ExchangeManager
              eventId={event.id}
              exchange={exchange}
              status={status}
              guests={guests}
              exclusions={exclusions}
              editHref={editSectionHref(editPath, "exchange")}
            />
          )}
          {signupSheet && (
            <SignupSheetManager
              eventId={event.id}
              sheet={signupSheet.sheet}
              rows={signupSheet.rows}
              mealTrain={mealTrain}
            />
          )}
          <EventGuestManager
            eventId={event.id}
            eventSlug={event.slug}
            guests={guests}
            maxPartySize={event.max_party_size}
            replyToEmail={viewer.email ?? null}
            askKids={event.ask_kids}
            hasExchange={Boolean(exchange)}
            everyoneGives={exchangeKind(exchange) === "everyone"}
            copySources={copySources}
            groups={groups}
            followedPeople={followedPeople}
            eventTitle={event.title}
            signups={signupsByGuest}
            questions={questions}
            capacity={event.capacity ?? null}
            spotsLeft={spotsLeft(event.capacity, guests)}
            hostedBy={event.hosted_by}
          />
          {comments && (
            <EventComments
              slug={event.slug}
              token={null}
              wall={comments}
              timeZone={event.time_zone}
              audienceNote="On the invitation, for guests on their own link."
            />
          )}
        </div>

        <aside className="flex flex-col gap-4">
          <Card className="gap-0 overflow-hidden py-0">
            {event.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element -- uploaded pictures from Supabase Storage
              <img src={event.image_url} alt={`${event.title} invitation`} className="block h-auto w-full" />
            ) : (
              <Link
                href={editSectionHref(editPath, "invitation")}
                className={cx(
                  "flex flex-col items-center justify-center gap-2 px-4 py-10 text-center hover:opacity-90",
                  theme.bg,
                )}
              >
                <ImagePlus aria-hidden="true" className={cx("size-8", theme.icon)} />
                <span className="font-medium text-primary">Add your invitation</span>
              </Link>
            )}
            <CardContent className="p-4">
              <ul className="flex flex-col gap-1 text-sm text-tertiary">
                <li>{event.open_rsvp ? "Anyone with the link can RSVP." : "Only invited guests can RSVP."}</li>
                {event.show_guest_list && <li>Guests see who&apos;s coming.</li>}
                {event.close_at_rsvp_by && event.rsvp_by && <li>RSVPs close after {formatEventDate(event.rsvp_by)}.</li>}
              </ul>
            </CardContent>
          </Card>

          {showGiftsCard && (
            <Card className="py-0">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-primary">
                    <Gift aria-hidden="true" className="size-4.5 text-brand-tertiary" />
                  </span>
                  <div className="flex min-w-0 flex-col gap-1">
                    <p className="font-medium text-primary">Gifts</p>
                    {registries.length > 0 ? (
                      <ul className="flex flex-col gap-0.5">
                        {registries.map((registry) => (
                          <li key={registry.id} className="text-sm">
                            <a
                              href={`/r/${registry.slug}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-brand-tertiary hover:underline"
                            >
                              {registry.title}
                            </a>
                            {registry.honoree && <span className="text-tertiary"> · {registry.honoree}</span>}
                          </li>
                        ))}
                      </ul>
                    ) : listRequests.length === 0 ? (
                      <p className="text-sm text-tertiary">No registry linked.</p>
                    ) : null}
                    {listRequests.map((request) => (
                      <p key={request.email} className="text-sm text-tertiary">
                        Waiting for {request.name} to make their list. We emailed {request.email}.
                      </p>
                    ))}
                    {event.gift_note && <p className="text-sm whitespace-pre-line text-secondary">{event.gift_note}</p>}
                    <Link href={editSectionHref(editPath, "gifts")} className="text-sm font-medium text-brand-tertiary hover:underline">
                      {registries.length > 0 || event.gift_note ? "Change gifts" : "Link a registry or add a gift note"}
                    </Link>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          <GuestMessages
            eventId={event.id}
            eventTitle={event.title}
            counts={audienceCounts}
            messages={messages}
            remindDayBefore={event.remind_day_before ?? true}
            editHref={editSectionHref(editPath, "rsvps")}
          />

          <EventCoHosts eventId={event.id} hosts={hosts} invites={invites} viewerId={viewer.id} />

          {(!showGiftsCard || !signupSheet) && (
            <div className="flex flex-col items-start gap-2">
              {!showGiftsCard && (
                <Link
                  href={editSectionHref(editPath, "gifts")}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-tertiary hover:text-primary max-sm:min-h-11"
                >
                  <Gift aria-hidden="true" className="size-4" />
                  Add a gift list or note
                </Link>
              )}
              {!signupSheet && <SignupSheetStarter eventId={event.id} />}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
