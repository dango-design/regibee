// An event's screen for its hosts: the website's host page
// (src/components/event-manage-view.tsx), from the same loader
// (src/lib/events-page.ts). Like the website, it's a band in the
// invitation's color and pattern, then tabs that scroll sideways
// (@shared/event-tabs): Overview, Guests, Messages, Gifts, Comments and
// Settings, plus Planning, Sign-ups and Gift exchange once the host adds one. Switches
// and choices change in place, and anything typed opens the event form with
// only that part on it (src/lib/event-form-parts.ts). A `tab` param opens one tab, as the website's ?tab= does.

import * as Clipboard from "expo-clipboard";
import { cancellationNotice, cancellationRecipients, dateIn, skippedForBounces } from "@shared/event-updates";
import { stoppedNotice } from "@shared/email-bounces";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useRef, useState, type ReactNode } from "react";
import {
  Platform,
  RefreshControl,
  Share,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { deletePhrase } from "@shared/delete-confirmation";
import { eventBandLook } from "@shared/event-design";
import { canEditEvent, canPlan, pageRole, roleNotice } from "@shared/event-host-roles";
import { giftsTabLabel } from "@shared/event-gifts";
import { isAnythingPlanned, type EventPlan } from "@shared/event-planning";
import { eventTabs, readEventTab, type EventTab } from "@shared/event-tabs";
import { eventHasPassed } from "@shared/events";
import { usuallyHasGifts } from "@shared/occasions";
import { readyPlanFor } from "@shared/ready-plans";
import { hostedByText } from "@shared/shown-hosts";

import { HeaderMenu, type HeaderMenuChoice } from "@/components/header-menu";
import { ConfirmDelete } from "@/components/confirm-delete";
import { CancelEventDialog, CancelledBanner } from "@/components/event/cancel-event";
import { PreviewEmailToggle } from "@/components/event/email-preview";
import { ExchangePanel } from "@/components/event/exchange-panel";
import { GiftsPanel } from "@/components/event/gifts-panel";
import { GuestsPanel } from "@/components/event/guests-panel";
import { useEventBand } from "@/components/event/event-band";
import { EventHostBand } from "@/components/event/host-band";
import { EventHostTabs } from "@/components/event/host-tabs";
import { HostsPanel } from "@/components/event/hosts-panel";
import { MessageTimeline } from "@/components/event/message-timeline";
import { OverviewPanel } from "@/components/event/overview-panel";
import type { AskedPart, PlanSection } from "@/components/event/planning/plan-context";
import { PlanningPanel } from "@/components/event/planning/planning-panel";
import { PlanStarter } from "@/components/event/planning/plan-starter";
import { SettingsPanel } from "@/components/event/settings-panel";
import { SignupPanel, SignupStarter } from "@/components/event/signup-panel";
import { CommentWall } from "@/components/invitation/comments";
import { KeyboardScrollView } from "@/components/keyboard";
import { ReadOnlyView } from "@/components/read-only-view";
import { Card, ErrorState, haptic, IconButton, LoadingState, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import type { EventFormPart } from "@/lib/event-form-parts";
import { useEventPage, useRunEventAction } from "@/lib/events-data";
import { UpdateFailedNotice, updatingHeader, useUpdateStatus } from "@/components/update-status";
import { usePullToRefresh } from "@/lib/pull-to-refresh";
import { SITE_URL } from "@/lib/supabase";
import { spacing, useTheme } from "@/lib/theme";
import { openSite } from "@/lib/web";
import { column, PAGE_WIDTH, useWideWindow, WIDE_PAGE_WIDTH } from "@/lib/layout";

export default function EventScreen() {
  const { eventId, tab: tabParam } = useLocalSearchParams<{ eventId: string; tab?: string }>();
  const page = useEventPage(eventId);
  const data = page.data;
  if (!data) {
    return page.isError ? <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} /> : <LoadingState />;
  }
  return <EventHostScreen data={data} page={page} startTab={tabParam ?? null} />;
}

function EventHostScreen({
  data,
  page,
  startTab,
}: {
  data: NonNullable<ReturnType<typeof useEventPage>["data"]>;
  page: ReturnType<typeof useEventPage>;
  startTab: string | null;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const pull = usePullToRefresh(page.refetch);
  const update = useUpdateStatus(page, pull.refreshing);
  const { run } = useRunEventAction();
  const wide = useWideWindow();
  const screen = useWindowDimensions();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const scroller = useRef<ScrollViewInstance>(null);
  const scrollY = useRef(0);
  const bandHeight = useRef(0);
  const [scrolled, setScrolled] = useState(false);
  // Whether anything is on the Planning tab, with changes that aren't saved
  // yet, for its switch on Settings. Null until the tab is opened.
  const [plannedOnTab, setPlannedOnTab] = useState<boolean | null>(null);
  const onPlanShown = useCallback((plan: EventPlan) => setPlannedOnTab(isAnythingPlanned(plan)), []);

  const { event } = data;
  const band = useEventBand({ ...event, look: eventBandLook(event) });
  const cancelled = Boolean(event.cancelled_at);
  // A co-host who can't edit the event sees the screen read-only, like the
  // website: what only leads to changes is left out, and the panels can't be
  // tapped. One who can add or manage guests still has what their role lets
  // them do on the Guests and Messages tabs (@shared/event-host-roles).
  const role = pageRole(data);
  const viewOnly = !canEditEvent(role);
  const notice = roleNotice(role);
  // Guests who get the "cancelled" email. A cancelled event emails nobody when it's deleted.
  const cancellationCount = cancellationRecipients(data.event, data.guests).length;
  // And how many more would, but for addresses Regibee stopped emailing.
  const cancellationStopped = skippedForBounces(data.guests, (list) => cancellationRecipients(data.event, list));
  // A potluck or a game night usually has no gifts. Until the host adds some,
  // it has no Gifts tab, and the Overview offers them with one line.
  const hasGifts = data.registries.length > 0 || data.listRequests.length > 0 || Boolean(event.gift_note);
  const usualGifts = usuallyHasGifts(event.event_type);
  const tabs = eventTabs({
    gifts: hasGifts || usualGifts,
    signups: Boolean(data.signupSheet),
    exchange: Boolean(data.exchange && data.exchangeStatus),
    comments: Boolean(data.comments),
    planning: Boolean(data.plan),
  });
  // A ready-made plan's card on the Overview, until a host starts the plan,
  // or shows or hides the tab. An older server, and the demo, send no plan
  // at all. A co-host who can plan starts one too, as on the website.
  const readyPlan =
    data.plan && data.planStarted === false && canPlan(role) && !cancelled && !eventHasPassed(event, dateIn(event.time_zone))
      ? readyPlanFor(event.event_type)
      : null;
  const [tab, setTab] = useState<EventTab>(() => readEventTab(startTab, tabs));
  const [opened, setOpened] = useState<EventTab[]>(() => [readEventTab(startTab, tabs)]);
  const [askedPart, setAskedPart] = useState<AskedPart | null>(null);
  // A tab can go, such as Sign-ups when its sheet is deleted: show the Overview then.
  const current = tabs.includes(tab) ? tab : "overview";
  if (!opened.includes(current)) setOpened((list) => [...list, current]);
  const waiting = (data.requests ?? []).filter((r) => r.rsvp_status === "requested").length;
  // On a wide screen the Overview, Gifts and Settings put a column beside the rest.
  const pageWidth = wide ? WIDE_PAGE_WIDTH : PAGE_WIDTH;
  const publicUrl = `${SITE_URL}/e/${event.slug}`;
  // Opens the event form with one part of it.
  const edit = (part: EventFormPart) => router.push({ pathname: "/event-form", params: { eventId: event.id, part } });

  function share() {
    Share.share(Platform.OS === "ios" ? { url: publicUrl, message: event.title } : { message: `${event.title}\n${publicUrl}` });
  }

  // The "More actions" menu. It's a sheet, not a system alert: Android's
  // alert shows at most three buttons.
  const moreActions: HeaderMenuChoice[] = [
    {
      label: "Copy link",
      icon: "copy",
      onPress: async () => {
        await Clipboard.setStringAsync(publicUrl);
        haptic("success");
      },
    },
    { label: "Preview", icon: "eye", onPress: () => openSite(publicUrl) },
    ...(viewOnly ? [] : [{ label: "Plan it again", icon: "refresh" as const, onPress: () => router.push({ pathname: "/event-plan-again", params: { eventId: event.id } }) }]),
    ...(data.isOwner && !cancelled
      ? [
          {
            label: "Cancel event",
            icon: "block" as const,
            destructive: true,
            onPress: () => setConfirmingCancel(true),
          },
        ]
      : []),
    ...(data.isOwner
      ? [
          {
            label: "Delete event",
            icon: "trash" as const,
            destructive: true,
            onPress: () => {
              setDeleteError(null);
              setConfirmingDelete(true);
            },
          },
        ]
      : []),
  ];

  async function deleteEvent() {
    setDeleting(true);
    setDeleteError(null);
    try {
      // The website goes back to the Events tab afterwards.
      await run("events.deleteEvent", event.id);
      setConfirmingDelete(false);
      router.back();
    } catch (e) {
      setDeleteError(errorMessage(e));
    } finally {
      setDeleting(false);
    }
  }

  // At the top, the header takes the band's color, so the band starts at the
  // top of the screen. Over a scene or a photo it keeps the app's own. Once the tabs reach the header, it takes the page's
  // and shows the event's name.
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollY.current = e.nativeEvent.contentOffset.y;
    // The header has a fill, so the page starts under it: at rest the offset is 0.
    const next = scrollY.current > bandHeight.current - spacing.xl;
    if (next !== scrolled) setScrolled(next);
  };

  // Opening a tab from low on the page starts it at its top, under the header.
  // `planPart` opens a part of the Planning tab. Without one, it stays on the part it was on.
  const openTab = (next: EventTab, planPart?: PlanSection) => {
    setTab(next);
    if (planPart) setAskedPart({ section: planPart });
    setOpened((list) => (list.includes(next) ? list : [...list, next]));
    if (scrollY.current > bandHeight.current) scroller.current?.scrollTo({ y: bandHeight.current, animated: false });
  };

  const content: Record<EventTab, ReactNode> = {
    planning: data.plan ? (
      <PlanningPanel
        data={data}
        asked={askedPart}
        onOpenTab={openTab}
        onShown={onPlanShown}
        // Another part of the plan starts at its top, under the header.
        onMove={() => {
          if (scrollY.current > bandHeight.current) scroller.current?.scrollTo({ y: bandHeight.current, animated: false });
        }}
        // A row a link opened goes in the middle of the screen, or near its top when it's taller.
        // Measured in the scrolled content, since the last scroll position can be stale once a part of another height opens.
        onReveal={(view) => {
          const screen = scroller.current;
          const content = screen?.getInnerViewRef();
          if (!screen || !content) return;
          view.measureLayout(content, (_x, y, _w, h) => {
            screen.measureInWindow((_sx, _top, _sw, height) => {
              const above = Math.max(96, (height - h) / 2);
              screen.scrollTo({ y: Math.max(0, y - above), animated: true });
            });
          });
        }}
      />
    ) : null,
    overview: (
      <OverviewPanel
        data={data}
        viewOnly={viewOnly}
        wide={wide}
        hasGiftsTab={tabs.includes("gifts")}
        // A gift exchange is the event's gifts, so a Secret Santa isn't asked for a list.
        needsGifts={usualGifts && !hasGifts && !data.exchange}
        publicUrl={publicUrl}
        onOpenTab={openTab}
        onOpenActivity={() => router.push({ pathname: "/event-activity", params: { eventId: event.id } })}
        onEdit={edit}
        onPreview={() => openSite(publicUrl)}
        signupStarter={!data.signupSheet && !viewOnly ? <SignupStarter eventId={event.id} /> : undefined}
        readyPlan={readyPlan ? <PlanStarter eventId={event.id} readyTitle={readyPlan.title} onStarted={() => openTab("planning")} /> : undefined}
      />
    ),
    guests: <GuestsPanel data={data} />,
    // It isn't read-only for a co-host who can only view: they can still open the sent emails.
    messages: <MessageTimeline data={data} />,
    signups: data.signupSheet ? (
      <ReadOnlyView on={viewOnly}>
        <SignupPanel data={data} />
      </ReadOnlyView>
    ) : null,
    gifts: <GiftsPanel data={data} viewOnly={viewOnly} wide={wide} onEdit={edit} />,
    exchange:
      data.exchange && data.exchangeStatus ? (
        <ReadOnlyView on={viewOnly}>
          <ExchangePanel data={data} onEditSettings={() => edit("exchange")} />
        </ReadOnlyView>
      ) : null,
    comments: data.comments ? (
      <CommentWall
        slug={event.slug}
        token={null}
        wall={data.comments}
        timeZone={event.time_zone}
        audienceNote="On the invitation, for guests on their own link."
      />
    ) : null,
    // The app has no Photos tab yet (src/lib/event-photos.ts).
    photos: null,
    settings: (
      <SettingsPanel
        data={data}
        viewOnly={viewOnly}
        wide={wide}
        plannedOnTab={plannedOnTab}
        onEdit={edit}
        hosts={<HostsPanel data={data} onLeft={() => router.back()} />}
      />
    ),
  };
  // These read best at the width of a page of text, as on the website.
  const narrow: EventTab[] = ["guests", "messages", "signups", "exchange", "comments"];

  return (
    <>
      <Stack.Screen
        options={{
          title: scrolled ? event.title : "",
          ...updatingHeader(update, scrolled || !band.bar ? theme.textSecondary : band.bar.ink),
          headerStyle: { backgroundColor: scrolled ? theme.background : (band.bar?.bg ?? theme.background) },
          headerRight: () => (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <IconButton icon="share" accessibilityLabel="Share the event link" onPress={share} />
              <HeaderMenu accessibilityLabel="More actions" title={event.title} choices={moreActions} />
            </View>
          ),
        }}
      />
      <KeyboardScrollView
        ref={scroller}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={{ paddingBottom: spacing.xxl + insets.bottom }}
        // The tabs stay under the header while the page scrolls.
        stickyHeaderIndices={[1]}
        onScroll={onScroll}
        scrollEventThrottle={32}
        refreshControl={<RefreshControl {...pull} tintColor={theme.tint} />}
      >
        <View onLayout={(e) => (bandHeight.current = e.nativeEvent.layout.height)}>
          <EventHostBand
            event={event}
            typeLabel={data.typeLabel}
            time={data.time}
            hosts={event.hosted_by || hostedByText(data.hosts)}
            band={band}
            bleed={insets.top + 200}
            width={pageWidth}
          />
        </View>
        <EventHostTabs
          width={pageWidth}
          open={current}
          onOpen={openTab}
          tabs={tabs.map((id) => ({
            id,
            label: id === "gifts" ? giftsTabLabel(data.registries) : undefined,
            count: id === "guests" ? data.guests.length : id === "comments" ? data.comments?.comments.length : undefined,
            alert: id === "guests" && waiting > 0 ? (waiting === 1 ? "1 asked to join" : `${waiting} asked to join`) : undefined,
          }))}
        />
        {/* At least a screen tall, so a short tab can still scroll its tabs up to the header. */}
        <View style={[column(pageWidth), { paddingTop: spacing.lg, gap: spacing.lg, minHeight: screen.height - insets.top - 44 - 49 }]}>
          {update === "failed" ? <UpdateFailedNotice onRetry={() => page.refetch()} /> : null}
          {notice ? (
            <Card>
              <Text variant="footnote" tone="secondary">
                {notice}
              </Text>
            </Card>
          ) : null}
          {cancelled ? <CancelledBanner eventId={event.id} note={event.cancel_note ?? null} isOwner={data.isOwner} /> : null}
          {/* A tab is drawn the first time it's opened and then only hidden,
              so a half-typed guest list survives switching away and back. */}
          {tabs.map((id) =>
            opened.includes(id) ? (
              <View
                key={id}
                style={[id !== current && { display: "none" }, narrow.includes(id) && { maxWidth: PAGE_WIDTH - spacing.lg * 2 }]}
              >
                {content[id]}
              </View>
            ) : null,
          )}
        </View>
      </KeyboardScrollView>
      {data.isOwner && !cancelled ? (
        <CancelEventDialog
          visible={confirmingCancel}
          onClose={() => setConfirmingCancel(false)}
          eventId={event.id}
          cancellationCount={cancellationCount}
          cancellationStopped={cancellationStopped}
        />
      ) : null}
      <ConfirmDelete
        visible={confirmingDelete}
        onClose={() => setConfirmingDelete(false)}
        title="Delete this event?"
        message={[
          data.guests.length > 0
            ? `The event page stops working and the guest list of ${data.guests.length} is deleted.`
            : "The event page stops working.",
          cancelled ? "" : cancellationNotice(cancellationCount),
          cancelled ? "" : stoppedNotice(cancellationStopped, cancellationCount),
          "This can't be undone.",
        ]
          .filter(Boolean)
          .join(" ")}
        // An event with guests asks the owner to type a sentence first.
        phrase={data.guests.length > 0 ? deletePhrase("event") : null}
        confirmLabel="Delete event"
        cancelLabel="Keep it"
        working={deleting}
        error={deleteError}
        onConfirm={deleteEvent}
      >
        {!cancelled && cancellationCount > 0 ? (
          <PreviewEmailToggle action="emailPreviews.previewEventCancelled" args={[event.id, "", true]} />
        ) : null}
      </ConfirmDelete>
    </>
  );
}
