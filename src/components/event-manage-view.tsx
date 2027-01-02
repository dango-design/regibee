// An event's manage page: what its owner and co-hosts see at
// /dashboard/events/[eventId]. The support team's page for an event
// (/support/events/[eventId]) shows the same thing with `readOnly`, as the
// event's owner sees it. See "Support view" in CLAUDE.md.
//
// The page is the band in the invitation's color (EventHostBand), then tabs
// (EventTabs, src/lib/event-tabs.ts): Overview, Guests, Messages, Gifts,
// Comments and Settings, plus Planning, Sign-ups and Gift exchange once the
// host adds one. The event's details change in place on the Overview, its note about
// gifts on Gifts, and how guests RSVP on Settings (EventSettingsProvider,
// src/components/setting-rows.tsx). The design and the linked lists open their
// section of the edit page.
//
// With `readOnly`, everything is shown and the support team can look through
// all of it, but nothing that changes the event can be clicked
// (src/components/read-only.tsx). What stays live: the tabs, Preview, the
// Overview's links, the guest list's filters and each guest's details (shown
// read-only), the emails sent, the linked lists (their support pages), and
// every link to the edit page, which opens its support copy.
//
// A co-host who can't edit the event (data.role, src/lib/event-host-roles.ts)
// gets the same page read-only too (`viewOnly`), with a few differences: the
// guest list keeps its filters and CSV, the Hosts card lets them leave, Copy
// link works, and the buttons that only lead to changes (More actions, Edit
// design, adding gifts or a sign-up sheet) are left out instead of turned off.
// Neither can change a setting: the rows show their values. One who can manage
// guests still has all of the Guests, Messages and Comments tabs, and one who
// can add guests has what they need for the ones they added.

import Link from "next/link";
import type { ReactNode } from "react";
import { cancellationRecipients, dateIn, skippedForBounces } from "@/lib/event-updates";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyLinkButton } from "@/components/copy-link-button";
import { EventGuestManager } from "@/components/event-guest-manager";
import { EventCoHosts } from "@/components/event-co-hosts";
import { ExchangeManager } from "@/components/exchange-manager";
import { EventActionsMenu } from "@/components/event-actions-menu";
import { SignupSheetManager, SignupSheetStarter } from "@/components/signup-sheet-manager";
import { EventPlanning, PlanStarter } from "@/components/event-planning";
import { MessageTimeline } from "@/components/message-timeline";
import { EventPhotos } from "@/components/event-photos";
import { EventComments } from "@/components/event-comments";
import { EventCancelledBanner } from "@/components/event-cancelled-banner";
import { EventHostBand } from "@/components/event-host-band";
import { EventTabs } from "@/components/event-tabs";
import { EventOverview } from "@/components/event-overview";
import { EventGiftsPanel } from "@/components/event-gifts-panel";
import { EventSettingsPanel } from "@/components/event-settings-panel";
import { EventSettingsProvider } from "@/components/setting-rows";
import { joinMode, spotsLeft } from "@/lib/event-rsvp-rules";
import { eventHasPassed, exchangeKind } from "@/lib/events";
import { offersHidingGifts } from "@/lib/gifts";
import { designerHref, editSectionHref } from "@/lib/edit-event-sections";
import { hostPlanning } from "@/lib/host-todos";
import { giftsTabLabel } from "@/lib/event-gifts";
import { eventTabs, type EventTab } from "@/lib/event-tabs";
import { usuallyHasGifts } from "@/lib/occasions";
import { planAgainEvent } from "@/lib/plan-again";
import { readyPlanFor } from "@/lib/ready-plans";
import { answerCounts } from "@/lib/rsvp-questions";
import { accountsOnLine, hostedByText } from "@/lib/shown-hosts";
import { ReadOnly } from "@/components/read-only";
import { canAddGuests, canChangeGuest, canEditEvent, canManageGuests, canPlan, pageRole, roleNotice } from "@/lib/event-host-roles";
import type { openSentEmail as openSentEmailAction } from "@/lib/actions/event-sends";
import type { EventPageData } from "@/lib/events-page-types";

export function EventManageView({
  data,
  image,
  readOnly = false,
  openSentEmail,
  today,
}: {
  data: EventPageData;
  /** "failed" when the invitation picture didn't upload, from the page's ?image= param. */
  image?: string;
  /** The support team's copy: shown as it is, but nothing can be changed. */
  readOnly?: boolean;
  /** Opens the copy Regibee kept of a sent email (src/lib/actions/event-sends.ts). Stories leave it out. */
  openSentEmail?: typeof openSentEmailAction;
  /** Today's date (YYYY-MM-DD). Stories pass a fixed one. */
  today?: string;
}) {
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
    messages,
    time,
    comments,
  } = data;
  const role = pageRole(data);
  const viewOnly = !readOnly && !canEditEvent(role);
  const notice = readOnly ? null : roleNotice(role);
  // What the page's email previews say about the event (src/components/email-pane.tsx).
  const emailAbout = data.sendSetup && {
    hostName: data.sendSetup.hostName,
    eventTitle: event.title,
    eventDate: data.sendSetup.details.date ?? null,
  };
  const publicPath = `/e/${event.slug}`;
  // Links to a part of the event go straight to its section of the edit page.
  // The support team's copy of it is read-only too.
  const editPath = readOnly ? `/support/events/${event.id}/edit` : `/dashboard/events/${event.id}/edit`;
  // A potluck or a game night usually has no gifts. Until the host adds some,
  // it has no Gifts tab, and the Overview offers them with one line.
  const hasGifts = registries.length > 0 || listRequests.length > 0 || Boolean(event.gift_note);
  const usualGifts = usuallyHasGifts(event.event_type);
  // A co-host who can plan starts one too (canPlan in src/lib/event-host-roles.ts).
  const canChangePlan = !readOnly && canPlan(role);
  // Some events' plans come filled in (src/lib/ready-plans.ts). The Overview
  // offers one until a host starts the plan, or shows or hides the tab. One
  // that has passed has nothing left to plan.
  const readyPlan =
    data.plan && data.planStarted === false && canChangePlan && !event.cancelled_at && !eventHasPassed(event, today ?? dateIn(event.time_zone, new Date()))
      ? readyPlanFor(event.event_type)
      : null;
  const requests = data.requests ?? [];
  const waiting = requests.filter((r) => r.rsvp_status === "requested").length;
  const tabs = eventTabs({
    gifts: hasGifts || usualGifts,
    planning: Boolean(data.plan),
    signups: Boolean(signupSheet),
    exchange: Boolean(exchange && status),
    comments: Boolean(comments),
    photos: Boolean(data.album),
  });

  // Who signed up and whether anything is left, for a nudge to sign up. A meal
  // train's RSVP is its sign-up, so it has the reminder to reply instead.
  const timelineSignup =
    signupSheet && !mealTrain
      ? {
          signedUp: [...new Set(signupSheet.rows.flatMap((row) => row.claims.map((claim) => claim.guestId)))],
          open: signupSheet.rows.some((row) => row.claims.length < row.needed),
        }
      : null;

  const everySend = [...(data.sends ?? []), ...(data.messageSends ?? [])];
  // The event's plain link shows no updates.
  const guestsOnly = joinMode(event) === "ask" || Boolean(event.hide_address);

  const content: Record<EventTab, ReactNode> = {
    // Every host sees the plan. One who can't plan, and the support team, can
    // look through it and change nothing. One who can plan but not edit the
    // event changes the plan, but can't put its place or scene on the invitation.
    planning: data.plan && (
      <EventPlanning
        event={event}
        page={data.plan}
        hosts={hosts}
        viewerId={data.viewerId}
        guests={guests}
        signupRows={signupSheet?.rows ?? []}
        registries={registries}
        canEdit={canChangePlan}
        canChangeInvitation={!viewOnly && !readOnly}
        canShare={!readOnly}
        today={today}
      />
    ),
    overview: (
      <EventOverview
        event={event}
        guests={guests}
        requests={requests}
        capacity={event.capacity ?? null}
        spotsLeft={spotsLeft(event.capacity, guests)}
        editPath={editPath}
        publicPath={publicPath}
        hasGiftsTab={tabs.includes("gifts")}
        // A gift exchange is the gifts at a Secret Santa: no list or note needed.
        needsGifts={usualGifts && !hasGifts && !exchange}
        drawStale={Boolean(status?.stale)}
        planning={hostPlanning(data)}
        viewOnly={viewOnly}
        role={role}
        signupStarter={!signupSheet && !viewOnly && !readOnly ? <SignupSheetStarter eventId={event.id} /> : undefined}
        readyPlan={readyPlan ? <PlanStarter eventId={event.id} readyTitle={readyPlan.title} /> : undefined}
        hostChoices={hosts.map((h) => ({ userId: h.userId, name: h.name, isOwner: h.isOwner, isYou: h.userId === data.viewerId, publicId: h.publicId }))}
        linkable={data.linkable}
        registries={registries}
        exchange={exchange}
        mealTrain={mealTrain}
        today={today}
      />
    ),
    guests: (
      <EventGuestManager
        eventId={event.id}
        eventSlug={event.slug}
        event={event}
        guests={guests}
        requests={requests}
        maxPartySize={event.max_party_size}
        replyToEmail={data.replyToEmail}
        askKids={event.ask_kids}
        hasExchange={Boolean(exchange)}
        everyoneGives={exchangeKind(exchange) === "everyone"}
        copySources={copySources}
        groups={groups}
        followedPeople={followedPeople}
        eventTitle={event.title}
        signups={signupsByGuest}
        questions={questions}
        guestGifts={data.guestGifts ?? null}
        capacity={event.capacity ?? null}
        spotsLeft={spotsLeft(event.capacity, guests)}
        hostedBy={event.hosted_by}
        tags={data.tags ?? []}
        readOnly={readOnly || !canAddGuests(role)}
        role={role}
        inspect={readOnly}
        comments={comments?.comments}
        timeZone={event.time_zone}
        sendSetup={readOnly ? undefined : data.sendSetup}
        sends={data.sends}
        signedUp={timelineSignup?.signedUp}
        messages={messages}
        sentEmails={{
          sends: everySend,
          messages,
          context: {
            event,
            guests,
            setup: data.sendSetup,
            details: data.sendSetup?.details,
            hostName: data.sendSetup?.hostName ?? "Your host",
            tags: data.tags ?? [],
            signedUp: new Set(timelineSignup?.signedUp ?? []),
            guestsOnly,
            openSaved: openSentEmail?.bind(null, event.id),
          },
        }}
      />
    ),
    messages: (
      <div className="max-w-3xl">
        <MessageTimeline
          eventId={event.id}
          event={event}
          guests={guests}
          sends={everySend}
          messages={messages}
          setup={data.sendSetup}
          tags={data.tags ?? []}
          signup={timelineSignup}
          signupsByGuest={data.signupsByGuest}
          mailedExchange={Boolean(exchange?.mailed)}
          guestsOnly={guestsOnly}
          replyToEmail={data.replyToEmail}
          readOnly={readOnly || !canAddGuests(role)}
          role={role}
          openSaved={openSentEmail?.bind(null, event.id)}
          now={today ? new Date(`${today}T18:00:00Z`) : undefined}
        />
      </div>
    ),
    signups: signupSheet && (
      <ReadOnly on={viewOnly || readOnly}>
        <SignupSheetManager eventId={event.id} sheet={signupSheet.sheet} rows={signupSheet.rows} mealTrain={mealTrain} />
      </ReadOnly>
    ),
    gifts: (
      <EventGiftsPanel
        eventId={event.id}
        eventType={event.event_type}
        registries={registries.map((r) => ({
          id: r.id,
          title: r.title,
          honoree: r.honoree,
          isRegistry: r.isRegistry,
          // The support team opens the list's support page, as its owner sees it.
          href: readOnly ? `/support/lists/${r.id}` : `/r/${r.slug}`,
        }))}
        listRequests={listRequests}
        giftNote={event.gift_note}
        hideGifts={
          offersHidingGifts({ eventType: event.event_type, lists: registries, exchange: exchange !== null })
            ? event.hide_gifts !== false
            : null
        }
        editPath={editPath}
        viewOnly={viewOnly}
        readOnly={readOnly}
        exchange={exchange}
      />
    ),
    exchange: exchange && status && (
      <ReadOnly on={viewOnly || readOnly}>
        <ExchangeManager
          eventId={event.id}
          exchange={exchange}
          status={status}
          guests={guests}
          exclusions={exclusions}
          emailAbout={emailAbout}
        />
      </ReadOnly>
    ),
    comments: comments && (
      <ReadOnly on={readOnly} className="max-w-2xl">
        <EventComments
          slug={event.slug}
          token={null}
          wall={comments}
          timeZone={event.time_zone}
          audienceNote="On the invitation, for guests on their own link."
        />
      </ReadOnly>
    ),
    // The support team can open a photo, to look into a report about one.
    photos: data.album && (
      <div className="max-w-2xl">
        <EventPhotos
          slug={event.slug}
          token={null}
          album={data.album}
          note="On the invitation, for guests on their own link. They can add photos from the day of the event."
          readOnly={readOnly}
        />
      </div>
    ),
    settings: (
      <EventSettingsPanel
        event={event}
        answerCounts={answerCounts(guests.map((g) => g.answers))}
        mealTrain={mealTrain}
        exchange={exchange}
        planning={{ shown: Boolean(data.plan), planned: data.anythingPlanned ?? false }}
        designHref={viewOnly || readOnly ? null : designerHref(editPath, "settings")}
        hosts={
          <ReadOnly on={readOnly}>
            <EventCoHosts
              eventId={event.id}
              hosts={hosts}
              invites={invites}
              viewerId={data.viewerId}
              emailAbout={emailAbout}
              onInvitation={accountsOnLine(event.hosts_shown)}
            />
          </ReadOnly>
        }
      />
    ),
  };

  const notices = [
    notice && (
      <p key="role" className="rounded-xl bg-secondary p-4 text-sm text-secondary">
        {notice}
      </p>
    ),
    event.cancelled_at && (
      <ReadOnly key="cancelled" on={readOnly}>
        <EventCancelledBanner eventId={event.id} note={event.cancel_note ?? null} isOwner={isOwner} />
      </ReadOnly>
    ),
    image === "failed" && !viewOnly && (
      <p key="image" role="alert" className="rounded-xl bg-error-secondary p-4 text-sm text-error-primary">
        The invitation picture didn&apos;t upload.{" "}
        <Link href={editSectionHref(editPath, "invitation", "overview")} className="font-medium underline">
          Add it again
        </Link>
        .
      </p>
    ),
  ].filter(Boolean);

  return (
    <EventSettingsProvider event={event} canEdit={!viewOnly && !readOnly}>
      <EventHostBand
        event={event}
        time={time}
        // The invitation's own line. Without one, whoever hosts it here.
        hosts={event.hosted_by || hostedByText(hosts.map((h) => ({ name: h.name })))}
        // The support page has its own way back.
        back={readOnly ? undefined : { href: "/dashboard/events", label: "Events" }}
        actions={
          <>
            <ReadOnly on={readOnly} className="contents">
              <CopyLinkButton path={publicPath} />
            </ReadOnly>
            <Button variant="outline" asChild>
              <a href={publicPath} target="_blank" rel="noopener noreferrer">
                <span className="inline-flex items-center gap-1.5">
                  <ExternalLink className="h-4 w-4 shrink-0" />
                  Preview
                </span>
              </a>
            </Button>
            {!viewOnly && (
              <ReadOnly on={readOnly} className="contents">
                <div className="max-md:absolute max-md:top-0 max-md:right-0">
                  <EventActionsMenu
                    eventId={event.id}
                    isOwner={isOwner}
                    guestCount={guests.length}
                    cancellationCount={cancellationRecipients(event, guests).length}
                    cancellationStopped={skippedForBounces(guests, (list) => cancellationRecipients(event, list))}
                    cancelled={Boolean(event.cancelled_at)}
                    emailAbout={emailAbout}
                    plan={planAgainEvent(data)}
                    today={today}
                  />
                </div>
              </ReadOnly>
            )}
          </>
        }
      />
      <EventTabs
        top={notices.length > 0 ? notices : null}
        panels={tabs.map((id) => ({
          id,
          label: id === "gifts" ? giftsTabLabel(registries) : undefined,
          count: id === "guests" ? guests.length : id === "comments" ? comments?.comments.length : id === "photos" ? data.album?.photos.length : undefined,
          alert: id === "guests" && waiting > 0 ? (waiting === 1 ? "1 asked to join" : `${waiting} asked to join`) : undefined,
          content: content[id],
        }))}
      />
    </EventSettingsProvider>
  );
}
