// The Gifts tab of an event's screen for its hosts: the lists linked to the
// invitation with the note about gifts, and whether gifts are hidden from the
// people they're for. It's called "Registry" when that's all that's linked,
// and it offers a gift exchange only where one suits (@shared/event-gifts).
// The website's EventGiftsPanel (src/components/event-gifts-panel.tsx), in its
// words.
//
// It shows nothing about what's been given: a list's owner may hide what's
// been reserved, and the lists' managers never see a group gift's pledges.

import { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";

import { giftNoteExample, giftNoteUse, giftsTabLabel, offersExchangeOnGiftsTab } from "@shared/event-gifts";
import { exchangeKind } from "@shared/events";
import { offersHidingGifts } from "@shared/gifts";
import type { EventPageData, PendingListRequest } from "@shared/events-page-types";

import { ConfirmDelete } from "@/components/confirm-delete";
import { PreviewEmailToggle } from "@/components/event/email-preview";
import { SettingGroup, SettingSwitch } from "@/components/event/setting-rows";
import { HeaderMenu } from "@/components/header-menu";
import { Icon } from "@/components/icon";
import { Button, Card, GroupHeading, haptic, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import type { EventFormPart } from "@/lib/event-form-parts";
import { useRunEventAction } from "@/lib/events-data";
import { radius, spacing, useTheme } from "@/lib/theme";
import { openSite } from "@/lib/web";

export function GiftsPanel({
  data,
  viewOnly,
  wide,
  onEdit,
}: {
  data: EventPageData;
  /** A co-host who can only view: nothing that leads to a change. */
  viewOnly: boolean;
  /** Room for the gift exchange card in a column beside the rest. */
  wide: boolean;
  onEdit: (part: EventFormPart) => void;
}) {
  const theme = useTheme();
  const { registries, listRequests, event } = data;
  const giftNote = event.gift_note;

  const lists = (
    <>
      {registries.length === 0 && listRequests.length === 0 ? (
        <Text variant="footnote" tone="tertiary">
          No list linked.
        </Text>
      ) : null}
      {registries.map((registry) => (
        <View key={registry.id} style={[styles.list, { borderColor: theme.border }]}>
          <View style={[styles.listIcon, { backgroundColor: theme.tintSoft }]}>
            <Icon name="gift" size={20} color={theme.tint} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="subhead" style={{ fontWeight: "600" }}>
              {registry.title}
            </Text>
            {registry.honoree ? (
              <Text variant="footnote" tone="tertiary">
                {registry.honoree}
              </Text>
            ) : null}
          </View>
          <Button title="Open" icon="external" size="small" variant="secondary" onPress={() => openSite(`/r/${registry.slug}`)} />
        </View>
      ))}
      {listRequests.map((request) => (
        <ListRequestRow key={request.email} eventId={event.id} request={request} viewOnly={viewOnly} />
      ))}
    </>
  );

  const note = (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.md }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="subhead" style={{ fontWeight: "600" }}>
            Note about gifts
          </Text>
          <Text variant="footnote" tone="tertiary">
            {!giftNote && !viewOnly ? `${giftNoteExample(registries)} ` : ""}
            {giftNoteUse({
              eventType: event.event_type,
              lists: registries,
              everyoneGives: exchangeKind(data.exchange) === "everyone",
            })}
          </Text>
        </View>
        {viewOnly ? null : (
          <Button
            title={giftNote ? "Edit" : "Add a note"}
            icon="edit"
            size="small"
            variant="secondary"
            onPress={() => onEdit("giftNote")}
          />
        )}
      </View>
      {giftNote ? (
        <Text variant="subhead">{giftNote}</Text>
      ) : viewOnly ? (
        <Text variant="footnote" tone="tertiary">
          No note yet.
        </Text>
      ) : null}
    </View>
  );

  const main = (
    <View style={{ gap: spacing.lg }}>
      <Card>
        <GroupHeading
          trailing={
            viewOnly ? null : (
              <Button
                title={registries.length > 0 ? "Change lists" : "Link a list"}
                size="small"
                variant="secondary"
                onPress={() => onEdit("gifts")}
              />
            )
          }
        >
          {giftsTabLabel(registries)} on the invitation
        </GroupHeading>
        {/* The note comes first, as guests see it. With none, adding one is under the lists. */}
        {giftNote ? note : null}
        {lists}
        {giftNote ? null : <View style={[styles.noNote, { borderColor: theme.border }]}>{note}</View>}
      </Card>

      {/* An event can't hide a registry's gifts, so it isn't offered when that's all there is. */}
      {offersHidingGifts({ eventType: event.event_type, lists: registries, exchange: data.exchange !== null }) ? (
        <SettingGroup>
          <SettingSwitch
            eventId={event.id}
            viewOnly={viewOnly}
            label="Hide gifts from the people they're for"
            hint="Their wishlists here hide what's been reserved from them until the day after."
            value={event.hide_gifts !== false}
            settings={(on) => ({ hideGifts: String(on) })}
          />
        </SettingGroup>
      ) : null}
    </View>
  );

  const exchange =
    !viewOnly &&
    offersExchangeOnGiftsTab({
      eventType: event.event_type,
      lists: registries.length,
      listRequests: listRequests.length,
      hasExchange: data.exchange !== null,
    }) ? (
      <Card style={{ alignItems: "flex-start", gap: spacing.sm }}>
        <View style={[styles.exchangeIcon, { backgroundColor: theme.tintSoft }]}>
          <Icon name="shuffle" size={18} color={theme.tint} />
        </View>
        <Text variant="headline">Gift exchange</Text>
        <Text variant="footnote" tone="tertiary">
          A name draw, or everyone gives everyone.
        </Text>
        <Button title="Set up" size="small" variant="secondary" onPress={() => onEdit("exchange")} />
      </Card>
    ) : null;

  if (!wide || !exchange) {
    return (
      <View style={{ gap: spacing.lg }}>
        {main}
        {exchange}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: "row", gap: spacing.xl, alignItems: "flex-start" }}>
      <View style={{ flex: 1, minWidth: 0 }}>{main}</View>
      <View style={{ width: 320 }}>{exchange}</View>
    </View>
  );
}

/**
 * Someone the host asked to make a list, who hasn't yet. The "…" menu emails
 * them again or cancels the request, which asks first. The website's
 * EventListRequest (src/components/event-list-request.tsx).
 */
function ListRequestRow({ eventId, request, viewOnly }: { eventId: string; request: PendingListRequest; viewOnly: boolean }) {
  const { run } = useRunEventAction();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  // "Send again" asks first, with the email to look at, as on the website.
  const [askingAgain, setAskingAgain] = useState(false);

  async function attempt(action: string, done?: string) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      await run(action, eventId, request.id);
      haptic("success");
      if (done) setNotice({ text: done, error: false });
    } catch (e) {
      setNotice({ text: errorMessage(e), error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Text variant="footnote" tone="tertiary" style={{ flex: 1 }}>
          Waiting for {request.name} to make their list. We emailed {request.email}.
        </Text>
        {/* Older websites don't send the id, and can't do either. */}
        {viewOnly || !request.id ? null : (
          <HeaderMenu
            size="small"
            accessibilityLabel={`More actions for the request to ${request.name}`}
            title={request.name}
            choices={[
              {
                label: "Send again",
                icon: "mail",
                onPress: () => {
                  setNotice(null);
                  setAskingAgain(true);
                },
              },
              {
                label: "Cancel request",
                icon: "close",
                destructive: true,
                onPress: () =>
                  Alert.alert("Cancel this request?", `The link we emailed ${request.name} stops working.`, [
                    { text: "Keep it", style: "cancel" },
                    {
                      text: "Cancel request",
                      style: "destructive",
                      onPress: () => attempt("events.cancelListRequest"),
                    },
                  ]),
              },
            ]}
          />
        )}
      </View>
      {notice ? (
        <Text variant="footnote" tone={notice.error ? "danger" : "success"} accessibilityLiveRegion="polite">
          {notice.text}
        </Text>
      ) : null}
      <ConfirmDelete
        visible={askingAgain}
        onClose={() => setAskingAgain(false)}
        title={`Email ${request.name} again?`}
        message="They get the same link to make their list."
        phrase={null}
        confirmLabel="Send"
        destructive={false}
        working={busy}
        onConfirm={async () => {
          await attempt("events.resendListRequest", `Emailed ${request.email} again`);
          setAskingAgain(false);
        }}
      >
        <PreviewEmailToggle action="emailPreviews.previewListRequest" args={[{ eventId, requestId: request.id }]} />
      </ConfirmDelete>
    </View>
  );
}

const styles = StyleSheet.create({
  noNote: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md },
  list: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  listIcon: { width: 40, height: 40, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  exchangeIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
});
