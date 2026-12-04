// An event's page for its hosts: the website's manage page
// (src/app/(protected)/dashboard/events/[eventId]/page.tsx), from the same
// loader (src/lib/events-page.ts), section by section.

import * as Clipboard from "expo-clipboard";
import { cancellationNotice, cancellationRecipients, skippedForBounces } from "@shared/event-updates";
import { stoppedNotice } from "@shared/email-bounces";
import { Image } from "expo-image";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Alert, Linking, Platform, Pressable, RefreshControl, Share, StyleSheet, View, type ScrollViewInstance } from "react-native";

import { deletePhrase } from "@shared/delete-confirmation";
import { canEditEvent, pageRole } from "@shared/event-host-roles";
import type { EditEventSection } from "@shared/edit-event-sections";
import { appleMapsUrl, formatEventDate, mapsUrl } from "@shared/events";
import { usuallyHasGifts } from "@shared/occasions";
import { joinMode, joinModeText } from "@shared/event-rsvp-rules";

import { HeaderMenu, type HeaderMenuChoice } from "@/components/header-menu";
import { ConfirmDelete } from "@/components/confirm-delete";
import { CancelEventDialog, CancelledBanner } from "@/components/event/cancel-event";
import { ExchangePanel } from "@/components/event/exchange-panel";
import { GuestsPanel } from "@/components/event/guests-panel";
import { HostsPanel } from "@/components/event/hosts-panel";
import { CommentWall } from "@/components/invitation/comments";
import { MessagesPanel } from "@/components/event/messages-panel";
import { SignupPanel, SignupStarter } from "@/components/event/signup-panel";
import { Icon } from "@/components/icon";
import { KeyboardScrollView } from "@/components/keyboard";
import { ReadOnlyView } from "@/components/read-only-view";
import { Button, Card, ErrorState, haptic, IconButton, LoadingState, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useEventPage, useRunEventAction } from "@/lib/events-data";
import { pickPhoto, uploadEventImage } from "@/lib/photos";
import { UpdateFailedNotice, updatingHeader, useUpdateStatus } from "@/components/update-status";
import { usePullToRefresh } from "@/lib/pull-to-refresh";
import { SITE_URL } from "@/lib/supabase";
import { spacing, useTheme } from "@/lib/theme";
import { openSite } from "@/lib/web";
import { pageContent } from "@/lib/layout";

type JumpSection = "guests" | "messages" | "hosts";

const JUMPS: { section: JumpSection; label: string; icon: "people" | "chat" | "person" }[] = [
  { section: "guests", label: "Guests", icon: "people" },
  { section: "messages", label: "Messages", icon: "chat" },
  { section: "hosts", label: "Hosts", icon: "person" },
];

export default function EventScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const theme = useTheme();
  const page = useEventPage(eventId);
  const pull = usePullToRefresh(page.refetch);
  const update = useUpdateStatus(page, pull.refreshing);
  const { run } = useRunEventAction();
  const [uploading, setUploading] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  // Guests, messages and hosts sit below the invitation and the gifts, and a
  // long guest list pushes the last two far down. The row under the title
  // scrolls to each, so it's where each one starts on the page.
  const scroller = useRef<ScrollViewInstance>(null);
  const sectionTops = useRef<Record<JumpSection, number>>({ guests: 0, messages: 0, hosts: 0 });
  const data = page.data;

  if (!data) {
    return page.isError ? <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} /> : <LoadingState />;
  }

  const { event } = data;
  const cancelled = Boolean(event.cancelled_at);
  // A co-host who can only view sees the screen read-only, like the website:
  // what only leads to changes is left out, and the panels can't be tapped.
  const viewOnly = !canEditEvent(pageRole(data));
  // Guests who get the "cancelled" email. A cancelled event emails nobody when it's deleted.
  const cancellationCount = cancellationRecipients(data.event, data.guests).length;
  // And how many more would, but for addresses Regibee stopped emailing.
  const cancellationStopped = skippedForBounces(data.guests, (list) => cancellationRecipients(data.event, list));
  // A potluck or a game night usually has no gifts. Until the host adds some,
  // the screen offers them with one line instead of a card, like the website.
  const showGiftsCard =
    data.registries.length > 0 || data.listRequests.length > 0 || Boolean(event.gift_note) || usuallyHasGifts(event.event_type);
  const publicUrl = `${SITE_URL}/e/${event.slug}`;
  // The place in the phone's maps app: Apple Maps on iPhone, and whichever
  // app handles Google Maps links on Android.
  const directions = Platform.OS === "ios" ? appleMapsUrl(event) : mapsUrl(event);
  // Links to a part of the event open the edit form at that section, like the website's.
  const edit = (section?: EditEventSection) =>
    router.push({ pathname: "/event-form", params: section ? { eventId: event.id, section } : { eventId: event.id } });

  function share() {
    Share.share(Platform.OS === "ios" ? { url: publicUrl, message: event.title } : { message: `${event.title}\n${publicUrl}` });
  }

  function planAgain() {
    Alert.alert(
      "Plan this event again?",
      "A new event a year later, with the same guests and settings. Replies start over. No one is emailed.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Plan it again",
          onPress: async () => {
            try {
              const { id } = await run<{ id: string }>("events.planEventAgain", event.id);
              // Like the website, the new event opens in its edit form, to set
              // the date. Going back from the form shows the new event's page.
              router.push({ pathname: "/events/[eventId]", params: { eventId: id } });
              router.push({ pathname: "/event-form", params: { eventId: id } });
            } catch (e) {
              Alert.alert("It wasn't copied", errorMessage(e));
            }
          },
        },
      ]
    );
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
    ...(viewOnly ? [] : [{ label: "Plan it again", icon: "refresh" as const, onPress: planAgain }]),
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

  async function changePicture() {
    const asset = await pickPhoto();
    if (!asset) return;
    setUploading(true);
    try {
      const url = await uploadEventImage(event.id, asset);
      await run("events.setEventImage", event.id, url);
      haptic("success");
    } catch (e) {
      Alert.alert("The picture didn't upload", errorMessage(e));
    } finally {
      setUploading(false);
    }
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: event.title,
          ...updatingHeader(update, theme.textSecondary),
          headerRight: () => (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <IconButton icon="share" accessibilityLabel="Share the event link" onPress={share} />
              {viewOnly ? null : <IconButton icon="edit" accessibilityLabel="Edit" onPress={() => edit()} />}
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
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl, paddingBottom: 120 })}
        refreshControl={
          <RefreshControl
            {...pull}
            tintColor={theme.tint}
          />
        }
      >
        {update === "failed" ? <UpdateFailedNotice onRetry={() => page.refetch()} /> : null}
        <View style={{ gap: spacing.xs }}>
          <Text variant="footnote" tone="tint" style={{ fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.6 }}>
            {data.typeLabel}
          </Text>
          <Text variant="display">{event.title}</Text>
          <View style={styles.meta}>
            <Icon name="calendar" size={15} color={theme.textSecondary} />
            <Text variant="subhead" tone="secondary">
              {event.event_date ? `${formatEventDate(event.event_date)}${data.time ? ` · ${data.time}` : ""}` : "No date yet"}
            </Text>
          </View>
          {event.location_name ? (
            <View style={styles.meta}>
              <Icon name="location" size={15} color={theme.textSecondary} />
              <Text variant="subhead" tone="secondary">
                {event.location_name}
              </Text>
            </View>
          ) : null}
          {/* Two things a phone can do with the date and the address. */}
          {event.event_date || directions ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.xs }}>
              {event.event_date ? (
                <Button
                  title="Add to my calendar"
                  icon="calendar"
                  size="small"
                  variant="secondary"
                  onPress={() => Linking.openURL(`${publicUrl}/calendar`)}
                />
              ) : null}
              {directions ? (
                <Button title="Directions" icon="location" size="small" variant="secondary" onPress={() => Linking.openURL(directions)} />
              ) : null}
            </View>
          ) : null}
        </View>

        <View accessibilityRole="toolbar" accessibilityLabel="Go to" style={{ flexDirection: "row", gap: spacing.sm }}>
          {JUMPS.map((jump) => (
            <View key={jump.section} style={{ flex: 1 }}>
              <Button
                title={jump.label}
                icon={jump.icon}
                size="small"
                variant="secondary"
                accessibilityLabel={`Go to ${jump.label}`}
                onPress={() => scroller.current?.scrollTo({ y: Math.max(0, sectionTops.current[jump.section] - spacing.lg), animated: true })}
              />
            </View>
          ))}
        </View>

        {viewOnly ? (
          <Card>
            <Text variant="footnote" tone="secondary">
              You can see this event but not change it. Ask the owner if you need to edit.
            </Text>
          </Card>
        ) : null}

        {cancelled ? <CancelledBanner eventId={event.id} note={event.cancel_note ?? null} isOwner={data.isOwner} /> : null}

        <Card style={{ padding: 0, gap: 0, overflow: "hidden" }}>
          {event.image_url ? (
            <Image
              source={{ uri: event.image_url }}
              style={{ width: "100%", aspectRatio: 4 / 5 }}
              contentFit="contain"
              accessibilityLabel={`${event.title} invitation`}
            />
          ) : viewOnly ? (
            <View style={[styles.addPicture, { backgroundColor: theme.accentSoft }]}>
              <Text variant="footnote" tone="secondary">
                No invitation picture yet
              </Text>
            </View>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={changePicture}
              style={[styles.addPicture, { backgroundColor: theme.accentSoft }]}
            >
              <Icon name="image" size={30} color={theme.onAccentSoft} />
              <Text variant="headline">Add your invitation</Text>
            </Pressable>
          )}
          <View style={{ padding: spacing.lg, gap: spacing.sm }}>
            <View style={{ gap: 2 }}>
              <Text variant="footnote" tone="tertiary">
                {joinModeText(joinMode(event))}
              </Text>
              {event.hide_address ? (
                <Text variant="footnote" tone="tertiary">
                  Only guests see the address and video link.
                </Text>
              ) : null}
              {event.show_guest_list ? (
                <Text variant="footnote" tone="tertiary">
                  Guests see who&apos;s coming.
                </Text>
              ) : null}
              {event.close_at_rsvp_by && event.rsvp_by ? (
                <Text variant="footnote" tone="tertiary">
                  RSVPs close after {formatEventDate(event.rsvp_by)}.
                </Text>
              ) : null}
            </View>
            <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
              {viewOnly ? null : (
                <Button
                  title={event.image_url ? "Change picture" : "Upload picture"}
                  icon="camera"
                  size="small"
                  variant="secondary"
                  loading={uploading}
                  onPress={changePicture}
                />
              )}
              <Button title="Preview" icon="external" size="small" variant="ghost" onPress={() => openSite(publicUrl)} />
            </View>
          </View>
        </Card>

        {showGiftsCard ? (
          <Card>
            <View style={{ flexDirection: "row", gap: spacing.md, alignItems: "flex-start" }}>
              <View style={[styles.giftIcon, { backgroundColor: theme.tintSoft }]}>
                <Icon name="gift" size={18} color={theme.tint} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text variant="headline">Gifts</Text>
                {data.registries.length > 0 ? (
                  data.registries.map((registry) => (
                    <Text key={registry.id} variant="footnote">
                      <Text
                        variant="footnote"
                        tone="tint"
                        accessibilityRole="link"
                        onPress={() => openSite(`/r/${registry.slug}`)}
                      >
                        {registry.title}
                      </Text>
                      {registry.honoree ? <Text variant="footnote" tone="tertiary">{` · ${registry.honoree}`}</Text> : null}
                    </Text>
                  ))
                ) : data.listRequests.length === 0 ? (
                  <Text variant="footnote" tone="tertiary">
                    No registry linked.
                  </Text>
        ) : null}
              {data.listRequests.map((request) => (
                <Text key={request.email} variant="footnote" tone="tertiary">
                  Waiting for {request.name} to make their list. We emailed {request.email}.
                </Text>
              ))}
              {event.gift_note ? (
                <Text variant="footnote" tone="secondary">
                  {event.gift_note}
                </Text>
              ) : null}
              {viewOnly ? null : (
                <Text variant="footnote" tone="tint" accessibilityRole="link" onPress={() => edit("gifts")} style={{ fontWeight: "600" }}>
                  {data.registries.length > 0 || event.gift_note ? "Change gifts" : "Link a registry or add a gift note"}
                </Text>
              )}
            </View>
          </View>
        </Card>
        ) : null}

        {data.exchange && data.exchangeStatus ? (
          <ReadOnlyView on={viewOnly}>
            <ExchangePanel data={data} onEditSettings={() => edit("exchange")} />
          </ReadOnlyView>
        ) : null}
        {data.signupSheet ? (
          <ReadOnlyView on={viewOnly}>
            <SignupPanel data={data} />
          </ReadOnlyView>
        ) : null}

        <View onLayout={(e) => (sectionTops.current.guests = e.nativeEvent.layout.y)}>
          <GuestsPanel data={data} />
        </View>
        {data.comments ? (
          <CommentWall
            slug={event.slug}
            token={null}
            wall={data.comments}
            timeZone={event.time_zone}
            audienceNote="On the invitation, for guests on their own link."
          />
        ) : null}
        <View onLayout={(e) => (sectionTops.current.messages = e.nativeEvent.layout.y)}>
          <ReadOnlyView on={viewOnly}>
            <MessagesPanel data={data} onChangeReminder={() => edit("rsvps")} />
          </ReadOnlyView>
        </View>
        <View onLayout={(e) => (sectionTops.current.hosts = e.nativeEvent.layout.y)}>
          <HostsPanel data={data} onLeft={() => router.back()} />
        </View>
        {!showGiftsCard && !viewOnly ? (
          <Text variant="footnote" tone="tint" accessibilityRole="link" onPress={() => edit("gifts")} style={{ fontWeight: "600", paddingVertical: spacing.sm }}>
            Add a gift list or note
          </Text>
        ) : null}
        {!data.signupSheet && !viewOnly ? <SignupStarter eventId={event.id} /> : null}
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
      />
    </>
  );
}

const styles = StyleSheet.create({
  meta: { flexDirection: "row", alignItems: "center", gap: 6 },
  addPicture: { alignItems: "center", justifyContent: "center", gap: spacing.sm, paddingVertical: spacing.xxl },
  giftIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
});

