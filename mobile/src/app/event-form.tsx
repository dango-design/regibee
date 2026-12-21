// "Plan an event" and "Edit event": the website's event form
// (src/components/event-form.tsx) and its RSVP questions editor
// (src/components/rsvp-questions-editor.tsx), with the same fields, words,
// defaults and checks. Saving runs the website's own createEvent and
// updateEvent, with the same form field names. Change both together.
//
// A new event goes in steps, one open at a time, like on the website: the
// steps, their names and summaries come from @shared/event-steps. Editing an
// event shows every section at once.
//
// Where the app differs: dates and times use the phone's pickers, a menu is
// a row with its value that opens a sheet of choices, and the invitation
// picture comes from the photo library.
// On an existing event the picture uploads and saves as soon as it's picked,
// instead of when the form is saved. So the designer's X, which puts the
// invitation back as it was when the designer opened, saves the old picture
// again.
//
// Editing takes a `part` param (src/lib/event-form-parts.ts): the rows on the
// event's screen open the form with only that part on it, and most of them
// save only its fields. Without one, as after "Plan it again", it's the whole
// form. The invitation's part ("Edit design") is the designer alone, with no
// form behind it: Done saves, and Done and the X both go back to the event.

import { Image } from "expo-image";
import type { ImagePickerAsset } from "expo-image-picker";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Fragment, useState, type ReactNode } from "react";
import {
  Alert,
  Platform,
  Pressable,
  Switch,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  DEFAULT_EVENT_PATTERN,
  DEFAULT_TITLE_FONT,
  designToSend,
  eventDesign,
  matchingStyle,
  startingReplyEffect,
  type EventDesign,
} from "@shared/event-design";
import {
  ADDRESS_VIEWERS_HINT,
  GUEST_LIMIT_HINT,
  JOIN_MODES,
  MAX_CAPACITY,
  MAX_PEOPLE_HINT,
  RSVP_DEADLINE_HINT,
  addressFieldHint,
  addressViewerChoices,
  addressViewers,
  joinMode,
  joinModeHint,
  type AddressViewers,
  type JoinMode,
} from "@shared/event-rsvp-rules";
import {
  DEFAULT_GUEST_LIST_GROUPS,
  GUEST_LIST_GROUPS,
  GUEST_LIST_HINT,
  GUEST_LIST_WHEN,
  guestListGroups,
  type GuestListGroup,
} from "@shared/event-guest-list";
import {
  dateIn,
  type PendingChange,
  rsvpReminderDays,
} from "@shared/event-updates";
import { PREVIEW_GUESTS, previewGuestChoice, type PreviewGuest } from "@shared/invitation-samples";
import {
  EVENT_TYPE_OPTIONS,
  EXCHANGE_KINDS,
  exchangeKind,
  GIFT_NOTE_PRESETS,
  giftNoteAfterPreset,
  giftNotePresetChosen,
  MAX_GIFT_NOTE_LENGTH,
  MAX_PARTY_SIZE_LIMIT,
  partyLimitChoices,
  timeZoneLabel,
  timeZoneOptions,
  type EventType,
  type ExchangeKind,
} from "@shared/events";
import type { EventFormData } from "@shared/events-page-types";
import { hostedByPeople, hostedByText, linkTargets, readShownHosts, startingShownHosts, type ShownHost } from "@shared/shown-hosts";
import { ADDRESS_AUDIENCES, addressAudience, type AddressAudience } from "@shared/exchange-addresses";
import {
  ANSWER_TYPES,
  ASK_PER,
  MAX_OPTION_LENGTH,
  MAX_OPTIONS,
  MAX_QUESTION_LABEL_LENGTH,
  MAX_QUESTIONS,
  QUESTION_PRESETS,
  ADDABLE_PRESETS,
  defaultQuestions,
  isChoice,
  isNamesQuestion,
  legacyKind,
  newQuestion,
  presetQuestion,
  storedQuestions,
  type RsvpQuestion,
} from "@shared/rsvp-questions";
import { giftNoteUse } from "@shared/event-gifts";
import { offersHidingGifts } from "@shared/gifts";
import { startingExchange } from "@shared/occasions";
import { hidesAddressUntilSignup } from "@shared/signups";
import {
  eventStepInfo,
  eventStepSummaries,
  eventStepTitle,
  newEventSteps,
  type EventStepId,
  type EventStepValues,
} from "@shared/event-steps";

import { ChoiceSheet } from "@/components/choice-sheet";
import { DateField } from "@/components/date-field";
import { ChangeNoticeDialog } from "@/components/event/change-notice";
import { InvitationTopPreview } from "@/components/event/invitation-design-field";
import { InvitationDesigner } from "@/components/event/invitation-designer";
import { InvitationStudio, StudioPlaceholder } from "@/components/event/invitation-studio";
import { InvitationSectionsField } from "@/components/event/invitation-sections-field";
import { EmailNameField, HostedByField } from "@/components/event/hosted-by-field";
import { OccasionChoices, OccasionSheet } from "@/components/event/occasion-picker";
import { PlaceFields, type PlaceValue } from "@/components/event/place-fields";
import { Icon } from "@/components/icon";
import { InvitationPreview, type PreviewPlay } from "@/components/invitation/invitation-preview";
import type { InvitationPart } from "@/components/invitation/part-outline";
import { KeyboardFooter, KeyboardScrollView, useKeyboardFooter } from "@/components/keyboard";
import { ListSwatch } from "@/components/list-swatch";
import { StepCard, StepFooter, useSteps } from "@/components/steps";
import { useUnsavedChangesWarning } from "@/components/unsaved-changes-warning";
import {
  Button,
  Card,
  Chip,
  Divider,
  EmptyState,
  ErrorState,
  Field,
  haptic,
  IconButton,
  LoadingState,
  Section,
  SwitchRow,
  Text,
} from "@/components/ui";
import { SegmentedControl } from "@/components/segmented-control";
import { ValueRow } from "@/components/value-row";
import { form, runAction } from "@/lib/api";
import { useSession } from "@/lib/auth";
import { errorMessage } from "@/lib/data";
import { EVENT_FORM_PARTS, opensDesigner, readEventFormPart, type EventFormPart } from "@/lib/event-form-parts";
import { useEventForm, useRunEventAction } from "@/lib/events-data";
import { pickPhoto, uploadEventImage } from "@/lib/photos";
import { radius, spacing, useTheme } from "@/lib/theme";
import { pageContent } from "@/lib/layout";

/** A registry on the form's list of links. */
interface FormRegistry {
  id: string;
  title: string;
  /** Whose list it is, when it isn't the host's: "Remi & Max". */
  honoree?: string | null;
  /** Set for a registry added by pasting its link, which is how the server checks it. */
  link?: string;
  /** An event can hide its gifts (eventCanHide in @shared/gifts). Missing from older servers. */
  eventCanHide?: boolean;
  /** A registry, not a wishlist (isRegistry in @shared/occasions). Missing from older servers. */
  isRegistry?: boolean;
}

export default function EventFormScreen() {
  const { eventId, registryId, part: partParam } = useLocalSearchParams<{ eventId?: string; registryId?: string; part?: string }>();
  const part = eventId ? readEventFormPart(partParam) : null;
  const { demo } = useSession();
  const query = useEventForm(eventId ?? null);
  const editing = Boolean(eventId);
  // The form fills in its fields once, and most saves send them all. So it
  // waits for data loaded since it opened: the phone's saved copy can be days
  // old, and saving that would undo what changed since.
  const [openedAt] = useState(() => Date.now());
  const data = query.dataUpdatedAt >= openedAt ? query.data : undefined;

  let body;
  if (demo) {
    // The demo shows sample events, but has nowhere to save one.
    body = (
      <EmptyState
        icon="party"
        title={editing ? "Editing needs an account" : "Events need an account"}
        message="This is the demo, so nothing is saved. Make an account to plan your own."
      />
    );
  } else if (data) {
    body = <EventForm eventId={eventId} startRegistryId={registryId ?? null} part={part} data={data} />;
  } else if (query.error && !query.isFetching) {
    body = <ErrorState message={errorMessage(query.error)} onRetry={() => query.refetch()} />;
  } else {
    body = <LoadingState />;
  }

  // The designer has its own header (the route's options are in _layout.tsx).
  if (opensDesigner({ eventId, part: partParam })) {
    return data && !demo ? body : <StudioPlaceholder onClose={() => router.back()}>{body}</StudioPlaceholder>;
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: part ? EVENT_FORM_PARTS[part].title : editing ? "Edit event" : "Plan an event",
          headerLeft:
            Platform.OS === "ios"
              ? () => <IconButton icon="close" accessibilityLabel="Cancel" onPress={() => router.back()} />
              : undefined,
        }}
      />
      {body}
    </>
  );
}

/** A section of the form: a heading, then its fields. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: spacing.md }}>
      <Text variant="headline">{title}</Text>
      {children}
    </View>
  );
}

/** A label above a group of choices, styled like a field's label. */
function Label({ children }: { children: string }) {
  return (
    <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
      {children}
    </Text>
  );
}

/** A switch with a label and a hint. Like SwitchRow, but it can be turned off, and can sit inside a card. */
function ToggleRow({
  label,
  hint,
  value,
  onValueChange,
  disabled = false,
  padded = true,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  padded?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => {
        haptic();
        onValueChange(!value);
      }}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        paddingHorizontal: padded ? spacing.lg : 0,
        paddingVertical: padded ? spacing.md : 0,
        minHeight: padded ? 52 : 40,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="callout">{label}</Text>
        {hint ? (
          <Text variant="footnote" tone="tertiary">
            {hint}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={(next) => {
          haptic();
          onValueChange(next);
        }}
        trackColor={{ true: theme.tint, false: theme.border }}
        thumbColor={Platform.OS === "android" ? theme.surface : undefined}
      />
    </Pressable>
  );
}

/** "1 (just the guest)", "4" or "No limit": the website's choices for Max people per RSVP. */
function partyLimitLabel(limit: number): string {
  if (limit === 1) return "1 (just the guest)";
  return limit >= MAX_PARTY_SIZE_LIMIT ? "No limit" : String(limit);
}

/** The time zone this phone is in, like America/Los_Angeles. Empty if the phone doesn't say. */
function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  } catch {
    return "";
  }
}

/** Creates or edits an event. A new event's picture uploads once the event is saved. */
function EventForm({
  eventId,
  startRegistryId,
  part,
  data,
}: {
  eventId?: string;
  startRegistryId: string | null;
  /** Editing: show and save this part alone. The event's screen passes it. */
  part: EventFormPart | null;
  data: EventFormData;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const keyboardFooter = useKeyboardFooter();
  const { run } = useRunEventAction();
  const editing = Boolean(eventId);
  const designerOnly = part === "invitation";
  const { registries, exchange, hosts, linkable = [] } = data;

  const [eventType, setEventType] = useState<EventType>(data.event?.event_type ?? "baby_shower");
  const [title, setTitle] = useState(data.event?.title ?? "");
  // "Hosted by": a list of people (src/lib/shown-hosts.ts) or, from an older
  // server without `hosts`, the text box it used to be. A new event starts
  // with whoever is making it, as on the website.
  const [typedHostedBy, setHostedBy] = useState(data.event?.hosted_by ?? "");
  const [shownHosts, setShownHosts] = useState<ShownHost[]>(() => {
    const start = startingShownHosts(data.event, hosts ?? [], linkable);
    if (start.length > 0 || editing) return start;
    const you = hosts?.find((h) => h.isYou);
    return you ? [{ user_id: you.userId, name: you.name, link: true }] : [];
  });
  const cleanHosts = readShownHosts(shownHosts) ?? [];
  const hostedBy = hosts ? hostedByText(cleanHosts) : typedHostedBy;
  // The name emails come from (events.email_name). Empty works it out from the line.
  const [emailFrom, setEmailFrom] = useState(data.event?.email_name ?? "");
  const [eventDate, setEventDate] = useState(data.event?.event_date ?? "");
  const [startTime, setStartTime] = useState(data.event?.start_time?.slice(0, 5) ?? "");
  const [endTime, setEndTime] = useState(data.event?.end_time?.slice(0, 5) ?? "");
  // New events start in the phone's own time zone, and so do events saved without one.
  const [timeZone, setTimeZone] = useState(data.event?.time_zone || deviceTimeZone());
  const [locationName, setLocationName] = useState(data.event?.location_name ?? "");
  const [locationAddress, setLocationAddress] = useState(data.event?.location_address ?? "");
  const [locationPlaceId, setLocationPlaceId] = useState<string | null>(data.event?.location_place_id ?? null);
  const place: PlaceValue = { name: locationName, address: locationAddress, placeId: locationPlaceId };
  const setPlace = (next: PlaceValue) => {
    setLocationName(next.name);
    setLocationAddress(next.address);
    setLocationPlaceId(next.placeId);
  };
  const [message, setMessage] = useState(data.event?.message ?? "");
  const [rsvpBy, setRsvpBy] = useState(data.event?.rsvp_by ?? "");
  const savedPartySize = data.event?.max_party_size ?? 2;
  const [maxPartySize, setMaxPartySize] = useState(savedPartySize);
  // Which sheet of choices is open, for the rows that show a setting's value.
  const [sheet, setSheet] = useState<"occasion" | "zone" | "party" | "join" | "address" | "when" | null>(null);
  // Who can RSVP from the plain link (src/lib/event-rsvp-rules.ts).
  const [join, setJoin] = useState<JoinMode>(
    joinMode({ open_rsvp: data.event?.open_rsvp ?? true, ask_to_join: data.event?.ask_to_join }),
  );
  const openRsvp = join !== "invited";
  const [whoSeesAddress, setWhoSeesAddress] = useState<AddressViewers>(addressViewers(data.event ?? {}));
  const [emailHost, setEmailHost] = useState(data.event?.email_host_on_rsvp ?? true);
  const [askKids, setAskKids] = useState(data.event?.ask_kids ?? false);
  const [giftNote, setGiftNote] = useState(data.event?.gift_note ?? "");
  // The invitation's color: "" for none.
  const [themeColor, setThemeColor] = useState(data.event?.theme_color ?? "");
  // A new event starts with its occasion's questions; an existing one keeps its own.
  const [questions, setQuestions] = useState<RsvpQuestion[]>(() =>
    data.event
      ? storedQuestions(data.event.rsvp_questions)
      : defaultQuestions(EVENT_TYPE_OPTIONS.find((o) => o.value === "baby_shower")?.defaults?.questions),
  );
  const [remindDayBefore, setRemindDayBefore] = useState(data.event?.remind_day_before ?? true);
  const [autoRsvpReminder, setAutoRsvpReminder] = useState(data.event?.auto_rsvp_reminder ?? true);
  // The host changes the day on the Messages tab.
  const reminderDays = rsvpReminderDays(data.event ?? {});
  const [retryBounced, setRetryBounced] = useState(data.event?.retry_bounced_emails ?? false);
  // A new date, time or place the host just saved, while the form asks whether to tell guests.
  const [pendingChange, setPendingChange] = useState<PendingChange | null>(null);
  const [askingAboutChange, setAskingAboutChange] = useState(false);
  // A limit on how many come: "" for none. A yes past it joins the waitlist.
  const [capacity, setCapacity] = useState(data.event?.capacity ? String(data.event.capacity) : "");
  const [closeAtRsvpBy, setCloseAtRsvpBy] = useState(data.event?.close_at_rsvp_by ?? false);
  const [videoUrl, setVideoUrl] = useState(data.event?.video_url ?? "");
  // A new event shows guests who's coming and takes comments. Events made
  // before these existed keep them off until the host turns them on.
  const [showGuestList, setShowGuestList] = useState(data.event ? Boolean(data.event.show_guest_list) : true);
  const [allowComments, setAllowComments] = useState(data.event ? Boolean(data.event.allow_comments) : true);
  // Who the guest list shows, and what the comments show (src/lib/event-guest-list.ts).
  // A new event shows going, maybe and invited.
  const [groups, setGroups] = useState<GuestListGroup[]>(
    data.event ? guestListGroups(data.event) : DEFAULT_GUEST_LIST_GROUPS,
  );
  // The guest list always lists one group at least, so the last chosen chip stays chosen.
  const toggleGroup = (group: GuestListGroup) =>
    setGroups((current) => {
      const on = !current.includes(group);
      const next = GUEST_LIST_GROUPS.map((g) => g.value).filter((g) => (g === group ? on : current.includes(g)));
      return next.length > 0 ? next : current;
    });
  const [afterRsvp, setAfterRsvp] = useState(Boolean(data.event?.guest_list_after_rsvp));
  const [feedRsvps, setFeedRsvps] = useState(data.event?.feed_rsvps !== false);
  const [feedTimes, setFeedTimes] = useState(data.event?.feed_times !== false);
  const [hideGifts, setHideGifts] = useState(data.event?.hide_gifts !== false);
  const [headerPattern, setHeaderPattern] = useState(data.event?.header_pattern ?? DEFAULT_EVENT_PATTERN);
  const [titleFont, setTitleFont] = useState(data.event?.title_font ?? DEFAULT_TITLE_FONT);
  // The rest of the design, and the order of the invitation's sections (src/lib/event-design.ts).
  const [layout, setLayout] = useState<EventDesign>(() => {
    const saved = eventDesign(data.event?.design);
    // A new event starts with something for Going and Maybe. One planned again keeps what it had.
    return editing || data.event?.design ? saved : { ...saved, replyEffect: startingReplyEffect(eventType) };
  });
  // The invitation designer, which fills the screen (InvitationStudio).
  const [studioOpen, setStudioOpen] = useState(false);
  // The part of the invitation open in the designer, which its preview outlines.
  const [designPart, setDesignPart] = useState<InvitationPart | null>(null);
  // Each goes up to play the opening or the reply effect in the preview.
  const [previewPlay, setPreviewPlay] = useState<PreviewPlay>({ opening: 0, reply: 0 });
  // Which guest the preview shows. Picking a reply effect plays a guest answering Going.
  const [previewGuest, setPreviewGuest] = useState<PreviewGuest>("new");

  // Linked registries. "Plan an event" on a list's page starts with that one.
  const [linked, setLinked] = useState<FormRegistry[]>(() => {
    if (editing) return data.linkedRegistries;
    const start = registries.find((r) => r.id === startRegistryId);
    return start ? [{ id: start.id, title: start.title, eventCanHide: start.eventCanHide, isRegistry: start.isRegistry }] : [];
  });
  const [pasted, setPasted] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  const [linkError, setLinkError] = useState("");

  // The gift exchange.
  const [exchangeOn, setExchangeOn] = useState(Boolean(exchange));
  // A Secret Santa occasion draws names. Anything else, like a family
  // Christmas, starts with everyone giving everyone.
  const [kind, setKind] = useState<ExchangeKind>(
    exchange ? exchangeKind(exchange) : startingExchange(data.event?.event_type ?? "baby_shower").kind,
  );
  const [budget, setBudget] = useState(exchange?.budget ?? "");
  const [drawBy, setDrawBy] = useState(exchange?.draw_by ?? "");
  const [mailed, setMailed] = useState(exchange?.mailed ?? false);
  const [familyCanDraw, setFamilyCanDraw] = useState(exchange?.family_can_draw ?? false);
  const [addresses, setAddresses] = useState<AddressAudience>(addressAudience(exchange));
  const drawn = Boolean(exchange?.drawn_at);
  // Choosing an occasion on a new event sets its defaults, but never undoes
  // a choice the host made themselves.
  const [touched, setTouched] = useState({ exchange: false, askKids: false, questions: false });

  // The picture. A new event keeps the picked photo on the phone until the
  // event is saved. An existing event uploads it straight away.
  const [imageUrl, setImageUrl] = useState<string | null>(data.event?.image_url ?? null);
  const [picked, setPicked] = useState<ImagePickerAsset | null>(null);
  const [uploading, setUploading] = useState(false);
  const [imageError, setImageError] = useState("");

  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [titleError, setTitleError] = useState(false);

  const zoneOptions = timeZoneOptions(timeZone);

  const typeOption = EVENT_TYPE_OPTIONS.find((o) => o.value === eventType) ?? EVENT_TYPE_OPTIONS[0];
  const shownImage = picked?.uri ?? imageUrl;
  const pickable = registries.filter((r) => !linked.some((l) => l.id === r.id));

  const chooseType = (type: EventType) => {
    // The reply effect follows the kind of event until the host picks another.
    if (!editing && layout.replyEffect === startingReplyEffect(eventType)) {
      setLayout({ ...layout, replyEffect: startingReplyEffect(type) });
    }
    setEventType(type);
    if (editing) return;
    const defaults = EVENT_TYPE_OPTIONS.find((o) => o.value === type)?.defaults ?? {};
    // Christmas and a holiday party start with each guest linking their own
    // wishlist, and a gift exchange with drawing names.
    if (!touched.exchange) {
      const start = startingExchange(type);
      setExchangeOn(start.on);
      setKind(start.kind);
    }
    if (!touched.askKids) setAskKids(Boolean(defaults.askKids));
    if (!touched.questions) setQuestions(defaultQuestions(defaults.questions));
  };

  const addPastedLink = async () => {
    const link = pasted.trim();
    if (!link) return;
    setLookingUp(true);
    setLinkError("");
    try {
      const { result } = await runAction<{
        registry: { id: string; title: string; honoree: string | null; eventCanHide?: boolean; isRegistry?: boolean };
      }>(
        "events.lookupRegistryLink",
        link,
      );
      if (!linked.some((l) => l.id === result.registry.id)) {
        setLinked([...linked, { ...result.registry, link }]);
      }
      setPasted("");
    } catch (e) {
      setLinkError(errorMessage(e));
    } finally {
      setLookingUp(false);
    }
  };

  const choosePicture = async () => {
    const asset = await pickPhoto();
    if (!asset) return;
    setImageError("");
    if (!eventId) {
      setPicked(asset);
      return;
    }
    // An existing event saves the new picture now.
    setPicked(asset);
    setUploading(true);
    try {
      const url = await uploadEventImage(eventId, asset);
      await run("events.setEventImage", eventId, url);
      setImageUrl(url);
    } catch (e) {
      setImageError(errorMessage(e));
    } finally {
      setPicked(null);
      setUploading(false);
    }
  };

  // Asks first either way. A new event's picture isn't saved yet, so it only
  // comes off the form.
  const removePicture = () => {
    setImageError("");
    if (!eventId) {
      Alert.alert("Remove the photo?", undefined, [
        { text: "Keep it", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => {
            setPicked(null);
            setImageUrl(null);
          },
        },
      ]);
      return;
    }
    // An existing event's picture comes off now, not on save, so it says so.
    Alert.alert("Remove the photo?", "Guests stop seeing it right away.", [
      { text: "Keep it", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          setUploading(true);
          try {
            await run("events.setEventImage", eventId, null);
            setImageUrl(null);
          } catch (e) {
            setImageError(errorMessage(e));
          } finally {
            setUploading(false);
          }
        },
      },
    ]);
  };

  // The design's name for the Invitation step and section: a style's, or "Custom design".
  const look = { color: themeColor, pattern: headerPattern, font: titleFont };
  const chosenStyle = matchingStyle(look, layout);
  const defaultLook = eventDesign(null);
  const customLook =
    Boolean(themeColor) ||
    headerPattern !== DEFAULT_EVENT_PATTERN ||
    titleFont !== DEFAULT_TITLE_FONT ||
    (["backdrop", "shape", "frame", "bodyFont", "icon", "countdown", "scene", "cover", "opening", "coverMotion"] as const).some((key) => layout[key] !== defaultLook[key]);
  const lookLabel = chosenStyle ? (layout.scene ? chosenStyle.label : `${chosenStyle.label} style`) : customLook ? "Custom design" : "";

  // ── A new event's steps (@shared/event-steps) ────────────────

  const stepValues: EventStepValues = {
    eventType,
    title,
    eventDate,
    startTime,
    endTime,
    timeZone,
    locationName,
    locationAddress,
    linkedTitles: linked.map((r) => r.title),
    giftNote,
    exchangeOn,
    exchangeKind: kind,
    budget,
    hasPicture: Boolean(shownImage),
    lookLabel,
    hostedBy,
    message,
    maxPartySize,
    openRsvp,
    askToJoin: join === "ask",
    rsvpBy,
  };
  const stepOrder = newEventSteps(eventType, exchangeOn);
  const stepInfo = eventStepInfo(stepValues);
  const { nav, move, advanceSoon, finish, footerLabel, stepProps, scrollProps } = useSteps({
    order: stepOrder,
    start: { open: editing ? null : "what", visited: new Set<EventStepId>() },
    steps: stepInfo,
    canFinish: (id) => {
      if (id === "details" && !title.trim()) {
        setTitleError(true);
        return false;
      }
      return true;
    },
  });
  const stepSummaries = eventStepSummaries(stepValues, typeOption.label);
  /** A step's card: its title and summary. */
  const stepCard = (id: EventStepId, options?: { showWhenUpcoming?: boolean }) => ({
    title: eventStepTitle(id, eventType),
    ...stepProps(
      id,
      id === "details" && !stepSummaries.details ? (
        <Text variant="footnote" tone="danger">
          Needs a name
        </Text>
      ) : (
        stepSummaries[id]
      ),
      options,
    ),
  });

  // The same field names the website's form sends (readEventForm and
  // readExchangeForm in src/lib/actions/events.ts read them).
  const formFields = () => ({
    eventType,
    title,
    hostedBy,
    ...(hosts && { hostsShown: JSON.stringify(cleanHosts) }),
    emailName: emailFrom,
    eventDate,
    startTime,
    endTime,
    timeZone,
    locationName,
    locationAddress,
    locationPlaceId: locationPlaceId ?? "",
    message,
    rsvpBy,
    maxPartySize: String(maxPartySize),
    openRsvp: String(openRsvp),
    joinMode: join,
    addressViewers: whoSeesAddress,
    emailHostOnRsvp: String(emailHost),
    askKids: String(askKids),
    rsvpQuestions: JSON.stringify(questions),
    remindDayBefore: String(remindDayBefore),
    autoRsvpReminder: String(autoRsvpReminder),
    retryBouncedEmails: String(retryBounced),
    // A new date, time or place isn't emailed on save. The server says what
    // changed, and the form asks whether to tell guests, as the website does.
    notifyGuests: "ask",
    giftNote,
    themeColor,
    headerPattern,
    titleFont,
    design: JSON.stringify(designToSend(data.event?.design, layout)),
    capacity: capacity.trim(),
    closeAtRsvpBy: String(closeAtRsvpBy && Boolean(rsvpBy)),
    videoUrl,
    showGuestList: String(showGuestList),
    allowComments: String(allowComments),
    guestListGroups: groups.join(","),
    guestListAfterRsvp: String(afterRsvp),
    feedRsvps: String(feedRsvps),
    feedTimes: String(feedTimes),
    hideGifts: String(hideGifts),
    registryLinks: JSON.stringify(linked.map((r) => (r.link ? { link: r.link } : { id: r.id }))),
    exchangeEnabled: String(exchangeOn),
    exchangeKind: kind,
    exchangeBudget: budget,
    exchangeDrawBy: drawBy,
    exchangeMailed: String(mailed),
    exchangeFamilyCanDraw: String(familyCanDraw),
    exchangeAddresses: addresses,
  });

  // Editing: leaving with changes that aren't saved asks first, as on the
  // website's edit page. The fields as the form opened, from the first draw;
  // taking them any later could take in the host's first change. The picture
  // isn't counted: on an existing event it saves as soon as it's picked.
  const current = JSON.stringify([formFields(), pasted.trim()]);
  const [opened] = useState(current);
  const leave = useUnsavedChangesWarning(editing && current !== opened);

  const capacityNumber = Number(capacity.trim());
  const capacityWrong =
    capacity.trim() !== "" && (!Number.isInteger(capacityNumber) || capacityNumber < 1 || capacityNumber > MAX_CAPACITY);

  const submit = async () => {
    if (!title.trim()) {
      if (editing) {
        setError("Give your event a name.");
      } else {
        // The name's step shows what's missing.
        setTitleError(true);
        if (nav.open !== "details") move({ type: "open", id: "details" });
      }
      return;
    }
    if (capacityWrong) {
      setError(`Set the guest limit to a number from 1 to ${MAX_CAPACITY}, or leave it empty.`);
      return;
    }
    setSaving(true);
    setError("");

    if (eventId) {
      let saved: { change?: PendingChange | null } | undefined;
      try {
        // A part sends only its own fields.
        const all: Record<string, string> = formFields();
        const partFields = part ? EVENT_FORM_PARTS[part].fields : undefined;
        // The place's part offers a video link while there's none. Sent only
        // when typed, so it can't clear one another host just added.
        const fields =
          partFields && part === "where" && videoUrl.trim() ? [...partFields, "videoUrl" as const] : partFields;
        saved = fields
          ? await run<{ change?: PendingChange | null }>(
              "events.updateEventSettings",
              eventId,
              form(Object.fromEntries(fields.filter((name) => name in all).map((name) => [name, all[name]]))),
            )
          : await run<{ change?: PendingChange | null }>("events.updateEvent", eventId, form(all));
      } catch (e) {
        setError(errorMessage(e));
        setSaving(false);
        return;
      }
      haptic("success");
      leave();
      if (saved?.change) {
        setPendingChange(saved.change);
        setAskingAboutChange(true);
        return;
      }
      router.back();
      return;
    }

    let created: { id: string };
    try {
      created = await run<{ id: string }>("events.createEvent", form(formFields()));
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
      return;
    }
    // The event exists now, so its folder takes uploads. If the picture fails,
    // the event is still saved, and the host adds the picture from Edit.
    let imageFailed = false;
    if (picked) {
      try {
        const url = await uploadEventImage(created.id, picked);
        await run("events.setEventImage", created.id, url);
      } catch {
        imageFailed = true;
      }
    }
    haptic("success");
    // Close this form, then open the new event.
    router.back();
    router.push({ pathname: "/events/[eventId]", params: { eventId: created.id } });
    if (imageFailed) {
      // The website shows this on the event's page (?image=failed).
      Alert.alert("The picture didn't upload", "Your event is saved, but the invitation picture didn't upload. Add it again from Edit.");
    }
  };

  // ── Fields both layouts show ─────────────────────────────────

  const changeAskKids = (value: boolean) => {
    setAskKids(value);
    setTouched((t) => ({ ...t, askKids: true }));
  };
  const changeQuestions = (next: RsvpQuestion[]) => {
    setQuestions(next);
    setTouched((t) => ({ ...t, questions: true }));
  };

  /** The new event's steps leave out the longer explanations. */
  const registryFields = (brief: boolean) => (
    <>
      {linked.length > 0 ? (
        <Section>
          {linked.map((registry, index) => {
            // One of the person's own lists shows its header; a pasted one keeps the gift, as on the website.
            const look = registries.find((r) => r.id === registry.id)?.look;
            return (
              <View key={registry.id}>
                {index > 0 ? <Divider inset={spacing.lg} /> : null}
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingLeft: spacing.lg, paddingRight: spacing.sm, minHeight: 52 }}>
                  {look ? <ListSwatch look={look} /> : <Icon name="gift" size={18} color={theme.tint} />}
                  <View style={{ flex: 1, paddingVertical: spacing.sm }}>
                    <Text variant="callout" numberOfLines={1} style={{ fontWeight: "500" }}>
                      {registry.title}
                    </Text>
                    {registry.honoree ? (
                      <Text variant="footnote" tone="tertiary" numberOfLines={1}>
                        {registry.honoree}
                      </Text>
                    ) : null}
                  </View>
                  <IconButton
                    icon="close"
                    size={18}
                    color={theme.textTertiary}
                    accessibilityLabel={`Unlink ${registry.title}`}
                    onPress={() => setLinked(linked.filter((l) => l.id !== registry.id))}
                  />
                </View>
              </View>
            );
          })}
        </Section>
      ) : null}
      {pickable.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <Label>{linked.length > 0 ? "Add another of your registries" : "Add one of your registries"}</Label>
          <Section>
            {pickable.map((registry, index) => (
              <View key={registry.id}>
                {index > 0 ? <Divider inset={spacing.lg} /> : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Link ${registry.title}`}
                  onPress={() => {
                    haptic();
                    const { id, title, eventCanHide, isRegistry } = registry;
                    setLinked([...linked, { id, title, eventCanHide, isRegistry }]);
                  }}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing.md,
                    paddingHorizontal: spacing.lg,
                    paddingVertical: spacing.sm,
                    minHeight: 52,
                    backgroundColor: pressed ? theme.surfaceAlt : "transparent",
                  })}
                >
                  <ListSwatch look={registry.look} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="callout" numberOfLines={1}>
                      {registry.title}
                    </Text>
                    {registry.look ? (
                      <Text variant="footnote" tone="tertiary" numberOfLines={1}>
                        {registry.look.kind}
                      </Text>
                    ) : null}
                  </View>
                  <Icon name="add" size={17} color={theme.tint} />
                </Pressable>
              </View>
            ))}
          </Section>
        </View>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Field
            label="Or paste a registry link"
            value={pasted}
            onChangeText={(value) => {
              setPasted(value);
              setLinkError("");
            }}
            placeholder="regibee.com/r/remi-and-max-1a2b"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            returnKeyType="done"
            onSubmitEditing={() => void addPastedLink()}
          />
        </View>
        <Button
          title={lookingUp ? "Finding…" : "Link"}
          variant="secondary"
          size="medium"
          onPress={() => void addPastedLink()}
          disabled={lookingUp || !pasted.trim()}
          style={{ height: 50 }}
        />
      </View>
      {brief ? (
        <Text variant="footnote" tone="tertiary">
          Linking someone else's list emails them.
        </Text>
      ) : null}
      {linkError ? (
        <Text variant="footnote" tone="danger">
          {linkError}
        </Text>
      ) : null}
      {registries.length === 0 && linked.length === 0 ? (
        <Text variant="footnote" tone="tertiary">
          Don't have a registry yet?{" "}
          <Text variant="footnote" tone="tint" style={{ fontWeight: "600" }} accessibilityRole="link" onPress={() => router.push("/new-registry")}>
            Create one
          </Text>{" "}
          and link it here later.
        </Text>
      ) : null}
    </>
  );

  const sectionsField = (
    <InvitationSectionsField
      order={layout.sections}
      onOrderChange={(sections) => setLayout((was) => ({ ...was, sections }))}
      context={{
        hasMessage: Boolean(message.trim()),
        editing,
        exchange: exchangeOn ? kind : null,
        hasSignup: Boolean(data.hasSignup),
      }}
      showGuestList={showGuestList}
      onShowGuestListChange={setShowGuestList}
      allowComments={allowComments}
      onAllowCommentsChange={setAllowComments}
      alwaysOpen
    />
  );

  // The invitation designer's controls: everything that changes how the
  // invitation looks. The preview shows each change as it's made.
  const hostedByField = (hint?: string) =>
    hosts ? (
      <HostedByField value={shownHosts} onChange={setShownHosts} hosts={hosts} linkable={linkable} hint={hint} />
    ) : (
      <Field
        label="Hosted by (optional)"
        value={typedHostedBy}
        onChangeText={setHostedBy}
        maxLength={120}
        placeholder='e.g., "Aunt Linda & Grandma Jo"'
        hint={hint}
        autoCapitalize="words"
      />
    );
  const invitationControls = (
    <InvitationDesigner
      eventType={eventType}
      title={title}
      value={look}
      onChange={(next) => {
        setThemeColor(next.color);
        setHeaderPattern(next.pattern);
        setTitleFont(next.font);
      }}
      design={layout}
      onDesignChange={setLayout}
      picture={shownImage}
      uploading={uploading}
      pictureError={imageError}
      onAddPicture={() => void choosePicture()}
      onRemovePicture={removePicture}
      titleField={
        <Field
          label="Event name"
          value={title}
          onChangeText={(value) => {
            setTitle(value);
            if (value.trim()) setTitleError(false);
          }}
          maxLength={120}
          placeholder={typeOption.titlePlaceholder}
          autoCapitalize="words"
        />
      }
      wordsFields={
        <>
          {hostedByField()}
          <Field
            label="Message (optional)"
            value={message}
            onChangeText={setMessage}
            maxLength={2000}
            multiline
            placeholder="Parking, dress code, what to bring: anything guests should know."
          />
        </>
      }
      sectionsField={sectionsField}
      onPartChange={setDesignPart}
      onPlay={(what) => {
        setPreviewPlay((was) => ({ ...was, [what]: was[what] + 1 }));
        if (what === "reply") setPreviewGuest("replying");
      }}
    />
  );

  // Everything the designer can change, as it was when the designer opened,
  // so its X can put it back. The website's event form does the same.
  const designerFields = () => ({
    themeColor,
    headerPattern,
    titleFont,
    layout,
    imageUrl,
    picked,
    title,
    hostedBy: typedHostedBy,
    shownHosts,
    message,
    showGuestList,
    allowComments,
  });
  const [designerStart, setDesignerStart] = useState(() => (designerOnly ? designerFields() : null));
  const designerKey = (fields: ReturnType<typeof designerFields>) => JSON.stringify({ ...fields, picked: fields.picked?.uri ?? null });
  const designerChanged = designerStart !== null && designerKey(designerStart) !== designerKey(designerFields());

  const openStudio = () => {
    setDesignerStart(designerFields());
    setPreviewGuest("new");
    setStudioOpen(true);
  };

  const discardDesign = () => {
    const start = designerStart;
    if (designerOnly) {
      leave();
      router.back();
    } else {
      setStudioOpen(false);
    }
    if (!start) return;
    // With no form behind the designer, there are no fields to put back.
    if (!designerOnly) {
      setThemeColor(start.themeColor);
      setHeaderPattern(start.headerPattern);
      setTitleFont(start.titleFont);
      setLayout(start.layout);
      setPicked(start.picked);
      setTitle(start.title);
      if (start.title.trim()) setTitleError(false);
      setHostedBy(start.hostedBy);
      setShownHosts(start.shownHosts);
      setMessage(start.message);
      setShowGuestList(start.showGuestList);
      setAllowComments(start.allowComments);
      setImageError("");
    }
    if (!eventId || start.imageUrl === imageUrl) {
      setImageUrl(start.imageUrl);
      return;
    }
    // An existing event saved its new or removed picture straight away, so
    // putting the old one back saves too.
    setUploading(true);
    run("events.setEventImage", eventId, start.imageUrl)
      .then(() => setImageUrl(start.imageUrl))
      .catch((e) => Alert.alert("The picture wasn't put back", errorMessage(e)))
      .finally(() => setUploading(false));
  };

  // In the form, Done only closes the designer, and the form's own button
  // saves. Alone, Done saves. A new picture is saved already.
  const closeStudio = () => {
    if (!designerOnly) setStudioOpen(false);
    else if (current !== opened) void submit();
    else router.back();
  };

  const hidesAddress = hidesAddressUntilSignup(eventType);
  const studio = (
    <InvitationStudio
      screen={designerOnly}
      visible={studioOpen}
      onClose={closeStudio}
      onDiscard={discardDesign}
      // A picture still uploading would save after the host left.
      saving={designerOnly && (saving || uploading)}
      error={designerOnly && error ? error : null}
      hasChanges={designerChanged}
      controls={invitationControls}
      previewTools={
        <SegmentedControl
          accessibilityLabel="Preview as a guest who"
          role="tab"
          value={previewGuestChoice(previewGuest)}
          onChange={setPreviewGuest}
          options={PREVIEW_GUESTS}
        />
      }
      preview={() => (
        <InvitationPreview
          // The event as guests will see it, from what the form holds now.
          event={{
            event_type: eventType,
            title,
            hosted_by: hostedBy.trim() || null,
            hosted_by_people: hosts ? hostedByPeople(cleanHosts, linkTargets(hosts, linkable)) : null,
            event_date: eventDate || null,
            start_time: startTime || null,
            end_time: endTime || null,
            time_zone: timeZone || null,
            location_name: hidesAddress ? null : locationName.trim() || null,
            location_address: hidesAddress ? null : locationAddress.trim() || null,
            location_place_id: locationPlaceId,
            message: message.trim() || null,
            image_url: shownImage,
            rsvp_by: rsvpBy || null,
            gift_note: giftNote.trim() || null,
            theme_color: themeColor || null,
            video_url: hidesAddress ? null : videoUrl.trim() || null,
            header_pattern: headerPattern,
            title_font: titleFont,
            design: designToSend(data.event?.design, layout),
          }}
          registries={linked.map((r) => ({ title: r.title, slug: r.id, honoree: r.honoree ?? null }))}
          exchange={
            exchangeOn
              ? {
                  kind,
                  budget: budget.trim() || null,
                  draw_by: drawBy || null,
                  mailed,
                  drawn_at: exchange?.drawn_at ?? null,
                  address_audience: addresses,
                }
              : null
          }
          rsvp={{
            openRsvp,
            askToJoin: join === "ask",
            maxPartySize,
            askKids,
            questions,
            mealTrain: hidesAddress,
          }}
          showGuestList={showGuestList}
          allowComments={allowComments}
          guestListGroups={groups}
          guestListAfterRsvp={afterRsvp}
          signup={data.signup}
          showUpdates={editing}
          feedRsvps={feedRsvps}
          feedTimes={feedTimes}
          today={dateIn(timeZone || null)}
          highlight={designPart}
          guest={previewGuest}
          onReplied={() => setPreviewGuest((was) => (was === "replying" ? "replied" : was))}
          play={previewPlay}
        />
      )}
    />
  );

  /** In the form, the invitation is a small picture of it with a button that opens the designer. */
  const invitationSummary = (
    <View style={{ gap: spacing.md }}>
      {shownImage ? (
        <Image
          source={{ uri: shownImage }}
          style={{ width: "100%", height: 200, borderRadius: radius.md }}
          contentFit="contain"
          transition={150}
          accessibilityLabel="Invitation picture"
          accessibilityIgnoresInvertColors
        />
      ) : (
        <InvitationTopPreview eventType={eventType} title={title} value={look} design={layout} />
      )}
      {lookLabel && !shownImage ? (
        <Text variant="footnote" tone="secondary">
          {lookLabel}
        </Text>
      ) : null}
      <Button
        title="Design invitation"
        icon="palette"
        variant={editing ? "secondary" : "primary"}
        size="medium"
        onPress={openStudio}
      />
    </View>
  );

  const videoField = (
    <Field
      label="Link to join online (optional)"
      value={videoUrl}
      onChangeText={setVideoUrl}
      maxLength={500}
      placeholder="zoom.us/j/123456789"
      autoCapitalize="none"
      autoCorrect={false}
      keyboardType="url"
      textContentType="URL"
    />
  );

  /** Who can RSVP from the event link: anyone, people who ask, or only invited guests. */
  const joinField = (
    <View style={{ gap: 6 }}>
      <ValueRow
        label="Who can RSVP"
        value={JOIN_MODES.find((mode) => mode.value === join)?.label ?? ""}
        onPress={() => setSheet("join")}
      />
      <Text variant="footnote" tone="tertiary">
        {joinModeHint(join)}
      </Text>
    </View>
  );

  /** How many people one RSVP can count: 1 to 9, or no limit, as on the website. */
  const partySizeField = (
    <View style={{ gap: 6 }}>
      <ValueRow label="Max people per RSVP" value={partyLimitLabel(maxPartySize)} onPress={() => setSheet("party")} />
      <Text variant="footnote" tone="tertiary">
        {MAX_PEOPLE_HINT}
      </Text>
    </View>
  );

  const timeZoneField = (
    <ValueRow label="Time zone" value={timeZone ? timeZoneLabel(timeZone) : "Choose"} onPress={() => setSheet("zone")} />
  );

  const capacityField = (
    <Field
      label="Event guest limit (optional)"
      value={capacity}
      onChangeText={(value) => setCapacity(value.replace(/[^0-9]/g, ""))}
      keyboardType="number-pad"
      maxLength={4}
      placeholder="No limit"
      hint={GUEST_LIMIT_HINT}
      error={capacityWrong ? `Use a number from 1 to ${MAX_CAPACITY}.` : null}
    />
  );

  /** Under the address: who sees it. Next to what it hides, not among the RSVP settings. */
  const addressViewersField = (
    <View style={{ gap: 6 }}>
      <ValueRow
        label="Who sees the full address"
        value={addressViewerChoices(join).find((choice) => choice.value === whoSeesAddress)?.label ?? ""}
        onPress={() => setSheet("address")}
      />
      <Text variant="footnote" tone="tertiary">
        {ADDRESS_VIEWERS_HINT}
      </Text>
    </View>
  );

  const groupChips = (
    <View accessibilityLabel="Who the guest list shows" style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      {GUEST_LIST_GROUPS.map((group) => (
        <Chip
          key={group.value}
          label={group.label}
          selected={groups.includes(group.value)}
          onPress={() => toggleGroup(group.value)}
        />
      ))}
    </View>
  );

  /** The RSVP settings, the same in the new event's step and on the edit form. */
  const rsvpFields = (
    <>
      <DateField
        label="RSVP deadline (optional)"
        value={rsvpBy || null}
        onChange={(value) => setRsvpBy(value ?? "")}
        hint={RSVP_DEADLINE_HINT}
      />
      {partySizeField}
      {joinField}
      {capacityField}
      <Section>
        <SwitchRow label="Ask how many children are coming" value={askKids} onValueChange={changeAskKids} />
        {rsvpBy ? (
          <>
            <Divider inset={spacing.lg} />
            <SwitchRow
              label="Stop taking RSVPs after the deadline"
              description="If it's off, guests can still reply or change their answer until the event."
              value={closeAtRsvpBy}
              onValueChange={setCloseAtRsvpBy}
            />
          </>
        ) : null}
      </Section>
      <View style={{ gap: spacing.sm }}>
        <Label>Who sees what</Label>
        <Section>
          <SwitchRow
            label="Guests see the guest list"
            description={GUEST_LIST_HINT}
            value={showGuestList}
            onValueChange={setShowGuestList}
          />
        </Section>
        {showGuestList ? (
          <View style={{ gap: 6 }}>
            <View style={{ gap: spacing.sm, paddingBottom: spacing.xs }}>
              <Label>Show</Label>
              {groupChips}
            </View>
            <ValueRow
              label="When guests see it"
              value={GUEST_LIST_WHEN.find((choice) => choice.value === (afterRsvp ? "after" : "before"))?.label ?? ""}
              onPress={() => setSheet("when")}
            />
          </View>
        ) : null}
        <Section>
          <SwitchRow label="Guests can post comments on the invitation" value={allowComments} onValueChange={setAllowComments} />
          {allowComments && showGuestList ? (
            <>
              <Divider inset={spacing.lg} />
              <SwitchRow label="Show RSVPs in the comments" value={feedRsvps} onValueChange={setFeedRsvps} />
            </>
          ) : null}
          {allowComments ? (
            <>
              <Divider inset={spacing.lg} />
              <SwitchRow label="Show when comments were posted" value={feedTimes} onValueChange={setFeedTimes} />
            </>
          ) : null}
        </Section>
      </View>
      <View style={{ gap: spacing.sm }}>
        <Label>Emails and reminders</Label>
        <Section>
          <SwitchRow label="Email the hosts when someone RSVPs" value={emailHost} onValueChange={setEmailHost} />
          <Divider inset={spacing.lg} />
          <SwitchRow label="Email everyone going a reminder the day before" value={remindDayBefore} onValueChange={setRemindDayBefore} />
          {rsvpBy ? (
            <>
              <Divider inset={spacing.lg} />
              <SwitchRow
                label={`Email guests who haven't replied, ${reminderDays === 1 ? "the day" : `${reminderDays} days`} before the deadline`}
                value={autoRsvpReminder}
                onValueChange={setAutoRsvpReminder}
              />
            </>
          ) : null}
          <Divider inset={spacing.lg} />
          <SwitchRow
            label="Keep emailing addresses that bounce"
            description="Otherwise Regibee stops after an address bounces twice in a row."
            value={retryBounced}
            onValueChange={setRetryBounced}
          />
        </Section>
      </View>
      <RsvpQuestionsEditor questions={questions} onChange={changeQuestions} answerCounts={data.answerCounts ?? {}} />
    </>
  );

  /** The sheets the rows above open. */
  const sheets = (
    <>
      {sheet === "occasion" ? (
        <OccasionSheet value={eventType} onChoose={chooseType} onClose={() => setSheet(null)} />
      ) : null}
      <ChoiceSheet
        visible={sheet === "zone"}
        onClose={() => setSheet(null)}
        title="Time zone"
        choices={zoneOptions.map((zone) => ({
          key: zone.value,
          label: zone.label,
          selected: zone.value === timeZone,
          onPress: () => setTimeZone(zone.value),
        }))}
      />
      <ChoiceSheet
        visible={sheet === "party"}
        onClose={() => setSheet(null)}
        title="Max people per RSVP"
        choices={partyLimitChoices(savedPartySize).map((limit) => ({
          key: String(limit),
          label: partyLimitLabel(limit),
          selected: limit === maxPartySize,
          onPress: () => setMaxPartySize(limit),
        }))}
      />
      <ChoiceSheet
        visible={sheet === "join"}
        onClose={() => setSheet(null)}
        title="Who can RSVP from the event link"
        choices={JOIN_MODES.map((mode) => ({
          key: mode.value,
          label: mode.label,
          selected: mode.value === join,
          onPress: () => setJoin(mode.value),
        }))}
      />
      <ChoiceSheet
        visible={sheet === "address"}
        onClose={() => setSheet(null)}
        title="Who sees the full address"
        choices={addressViewerChoices(join).map((choice) => ({
          key: choice.value,
          label: choice.label,
          selected: choice.value === whoSeesAddress,
          onPress: () => setWhoSeesAddress(choice.value),
        }))}
      />
      <ChoiceSheet
        visible={sheet === "when"}
        onClose={() => setSheet(null)}
        title="When guests see the guest list"
        choices={GUEST_LIST_WHEN.map((choice) => ({
          key: choice.value,
          label: choice.label,
          selected: choice.value === (afterRsvp ? "after" : "before"),
          onPress: () => setAfterRsvp(choice.value === "after"),
        }))}
      />
    </>
  );

  // Wishlists on the event hide what's been reserved from their owners until
  // the day after, as on the website (src/lib/event-holds-server.ts). Left
  // out when only registries are on the event, since it does nothing for them.
  const hideGiftsField = offersHidingGifts({ eventType, lists: linked, exchange: exchangeOn }) ? (
    <Section>
      <SwitchRow
        label="Hide gifts from the people they're for"
        description="Their wishlists here hide what's been reserved from them until the day after."
        value={hideGifts}
        onValueChange={setHideGifts}
      />
    </Section>
  ) : null;

  const giftNoteField = (
    <View style={{ gap: spacing.sm }}>
      <View style={{ gap: 2 }}>
        {/* Alone on its screen, the screen's title already names it. */}
        {part === "giftNote" ? null : <Label>Note about gifts (optional)</Label>}
        <Text variant="footnote" tone="tertiary">
          {giftNoteUse({ eventType, lists: linked, everyoneGives: exchangeOn && kind === "everyone" })}
        </Text>
      </View>
      <View accessibilityLabel="Ready-made notes" style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {GIFT_NOTE_PRESETS.map((preset) => (
          <Chip
            key={preset.label}
            label={preset.label}
            selected={giftNotePresetChosen(giftNote, preset.text)}
            // Tapping the chosen note again clears it.
            onPress={() => setGiftNote(giftNoteAfterPreset(giftNote, preset.text))}
          />
        ))}
      </View>
      <Field
        accessibilityLabel="Note about gifts"
        value={giftNote}
        onChangeText={setGiftNote}
        maxLength={MAX_GIFT_NOTE_LENGTH}
        multiline
        placeholder="Instead of a card, bring a favorite children's book with a note inside."
      />
    </View>
  );

  /** Everything under "Guests give gifts to each other", once it's on. */
  const exchangeDetails = (brief: boolean) =>
    exchangeOn ? (
      <View style={{ gap: spacing.md }}>
        <View accessibilityLabel="How gifts work" style={{ gap: spacing.sm }}>
          {EXCHANGE_KINDS.map((option) => {
            const selected = kind === option.value;
            const disabled = drawn && !selected;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="button"
                accessibilityState={{ selected, disabled }}
                disabled={disabled}
                onPress={() => {
                  haptic();
                  setKind(option.value);
                }}
                style={({ pressed }) => ({
                  gap: 4,
                  padding: spacing.md,
                  borderRadius: radius.lg,
                  borderWidth: selected ? 2 : 1,
                  borderColor: selected ? theme.tint : theme.border,
                  backgroundColor: selected ? theme.tintSoft : theme.surface,
                  opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
                })}
              >
                <Text variant="callout" style={{ fontWeight: "600" }}>
                  {option.label}
                </Text>
                <Text variant="footnote" tone="tertiary">
                  {option.hint}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Field
          label={kind === "everyone" ? "Budget per gift (optional)" : "Budget (optional)"}
          value={budget}
          onChangeText={setBudget}
          maxLength={40}
          placeholder="$25"
        />
        {kind === "draw" ? (
          <DateField
            label="Draw names by (optional)"
            value={drawBy || null}
            onChange={(value) => setDrawBy(value ?? "")}
          />
        ) : null}
        {kind === "everyone" && !brief ? (
          <Text variant="footnote" tone="tertiary">
            Nobody sees what's been reserved from their own list until the day after.
          </Text>
        ) : null}
        <Section>
          {kind === "draw" ? (
            <>
              <ToggleRow
                label="People in the same family can draw each other"
                value={familyCanDraw}
                onValueChange={setFamilyCanDraw}
              />
              <Divider inset={spacing.lg} />
            </>
          ) : null}
          <ToggleRow
            label="There's no get-together: gifts are mailed"
            hint={
              brief || kind === "everyone"
                ? undefined
                : "Guests give a shipping address. Only the person who draws them sees it."
            }
            value={mailed}
            onValueChange={setMailed}
          />
        </Section>
        {kind === "everyone" && mailed ? (
          <View style={{ gap: spacing.sm }}>
            <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
              Who sees each guest&apos;s address
            </Text>
            {ADDRESS_AUDIENCES.map((option) => {
              const selected = addresses === option.value;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    haptic();
                    setAddresses(option.value);
                  }}
                  style={({ pressed }) => ({
                    gap: 4,
                    padding: spacing.md,
                    borderRadius: radius.lg,
                    borderWidth: selected ? 2 : 1,
                    borderColor: selected ? theme.tint : theme.border,
                    backgroundColor: selected ? theme.tintSoft : theme.surface,
                    opacity: pressed ? 0.8 : 1,
                  })}
                >
                  <Text variant="callout" style={{ fontWeight: "600" }}>
                    {option.label}
                  </Text>
                  {brief ? null : (
                    <Text variant="footnote" tone="tertiary">
                      {option.hint}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>
    ) : null;

  const changeNotice =
    eventId && pendingChange ? (
      <ChangeNoticeDialog
        visible={askingAboutChange}
        eventId={eventId}
        change={pendingChange}
        onDone={() => {
          setAskingAboutChange(false);
          router.back();
        }}
      />
    ) : null;

  if (designerOnly) {
    return (
      <>
        {studio}
        {changeNotice}
      </>
    );
  }

  if (!editing) {
    // Each step's card. They show in the order of newEventSteps
    // (src/lib/event-steps.ts), which puts gifts last for occasions without them.
    const stepCards: Record<EventStepId, ReactNode> = {
      what: (
        <StepCard {...stepCard("what")}>
          <OccasionChoices
            value={eventType}
            onChoose={(type) => {
              chooseType(type);
              advanceSoon("what");
            }}
          />
        </StepCard>
      ),
      details: (
        <StepCard {...stepCard("details")}>
          <Field
            label="Event name"
            value={title}
            onChangeText={(value) => {
              setTitle(value);
              if (value.trim()) setTitleError(false);
            }}
            error={titleError ? "Give your event a name." : null}
            maxLength={120}
            placeholder={typeOption.titlePlaceholder}
            autoCapitalize="words"
            autoFocus={!title}
            returnKeyType="next"
            onSubmitEditing={() => finish("details")}
          />
          <DateField label="Date (optional)" value={eventDate || null} onChange={(value) => setEventDate(value ?? "")} />
          <StepFooter label={footerLabel("details")} onPress={() => finish("details")} />
        </StepCard>
      ),
      when: (
        <StepCard {...stepCard("when")}>
          <DateField label="Starts" mode="time" value={startTime || null} onChange={(value) => setStartTime(value ?? "")} />
          <DateField label="Ends (optional)" mode="time" value={endTime || null} onChange={(value) => setEndTime(value ?? "")} />
          {timeZoneField}
          {hidesAddress ? (
            <PlaceFields
              value={place}
              onChange={setPlace}
              addressOnly
              addressLabel="Drop-off address"
              addressHint="Only people who sign up for a day see it."
            />
          ) : (
            <>
              <PlaceFields
                value={place}
                onChange={setPlace}
                namePlaceholder={`e.g., "Grandma's house"`}
                addressHint={addressFieldHint(whoSeesAddress)}
              />
              {videoField}
              {addressViewersField}
            </>
          )}
          <StepFooter label={footerLabel("when")} onPress={() => finish("when")} primary={stepInfo.when.hasContent} />
        </StepCard>
      ),
      invitation: (
        <StepCard {...stepCard("invitation")}>
          {invitationSummary}
          <StepFooter label={footerLabel("invitation")} onPress={() => finish("invitation")} primary={stepInfo.invitation.hasContent} />
        </StepCard>
      ),
      gifts: (
        <StepCard {...stepCard("gifts")}>
          <View style={{ gap: spacing.md }}>{registryFields(true)}</View>
          {hideGiftsField}
          {giftNoteField}
          <StepFooter label={footerLabel("gifts")} onPress={() => finish("gifts")} primary={stepInfo.gifts.hasContent} />
        </StepCard>
      ),
      exchange: (
        <StepCard {...stepCard("exchange")}>
          <Section>
            <ToggleRow
              label="Guests give gifts to each other"
              value={exchangeOn}
              onValueChange={(value) => {
                setExchangeOn(value);
                setTouched((t) => ({ ...t, exchange: true }));
              }}
            />
          </Section>
          {exchangeDetails(true)}
          <StepFooter label={footerLabel("exchange")} onPress={() => finish("exchange")} primary={stepInfo.exchange.hasContent} />
        </StepCard>
      ),
      // RSVPs shows the settings the event gets if the host skips it.
      rsvps: (
        <StepCard {...stepCard("rsvps", { showWhenUpcoming: true })}>
          {rsvpFields}
          <StepFooter label={footerLabel("rsvps")} onPress={() => finish("rsvps")} />
        </StepCard>
      ),
    };
    return (
      <>
        <KeyboardScrollView bottomOffset={keyboardFooter.bottomOffset} {...scrollProps} contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.md })} keyboardShouldPersistTaps="handled">
          {stepOrder.map((id) => (
            <Fragment key={id}>{stepCards[id]}</Fragment>
          ))}
        </KeyboardScrollView>
        <KeyboardFooter {...keyboardFooter.footerProps} style={{ padding: spacing.lg, paddingBottom: Math.max(insets.bottom, spacing.lg), gap: spacing.sm }}>
          {error ? (
            <Text variant="footnote" tone="danger" style={{ textAlign: "center" }}>
              {error}
            </Text>
          ) : null}
          <Button title="Create event" onPress={() => void submit()} loading={saving} />
        </KeyboardFooter>
        {sheets}
        {studio}
      </>
    );
  }

  const whenFields = (
    <>
      <DateField label="Date" value={eventDate || null} onChange={(value) => setEventDate(value ?? "")} />
      <DateField label="Starts" mode="time" value={startTime || null} onChange={(value) => setStartTime(value ?? "")} />
      <DateField label="Ends (optional)" mode="time" value={endTime || null} onChange={(value) => setEndTime(value ?? "")} />
      {timeZoneField}
    </>
  );
  const giftsFields = (
    <>
      <View style={{ gap: spacing.md }}>
        <View style={{ gap: 2 }}>
          <Label>Registries and wishlists</Label>
          <Text variant="footnote" tone="tertiary">
            Linking someone else's list emails them.
          </Text>
        </View>
        {registryFields(false)}
      </View>

      {hideGiftsField}
      {giftNoteField}
    </>
  );
  const exchangeGroupFields = (
    <>
      <Section>
        <ToggleRow
          label="Guests give gifts to each other"
          hint={
            drawn
              ? "Names have been drawn. Undo the draw on the event's page to turn this off."
              : undefined
          }
          value={exchangeOn}
          disabled={drawn}
          onValueChange={(value) => {
            setExchangeOn(value);
            setTouched((t) => ({ ...t, exchange: true }));
          }}
        />
      </Section>
      {exchangeDetails(false)}
    </>
  );
  const placeFields = hidesAddress ? (
    <PlaceFields
      value={place}
      onChange={setPlace}
      addressOnly
      addressLabel="Drop-off address"
      addressHint="Only people who sign up for a day see it."
    />
  ) : (
    <PlaceFields
      value={place}
      onChange={setPlace}
      namePlaceholder={`e.g., "Grandma's house" or "The Garden Room"`}
      addressHint={addressFieldHint(whoSeesAddress)}
    />
  );
  const nameField = (
    <Field
      label="Event name"
      value={title}
      onChangeText={setTitle}
      maxLength={120}
      placeholder={typeOption.titlePlaceholder}
      autoCapitalize="words"
    />
  );
  const occasionField = <ValueRow label="Occasion" value={typeOption.label} onPress={() => setSheet("occasion")} />;
  const hostsField = (
    <>
      {hostedByField()}
      <EmailNameField value={emailFrom} onChange={setEmailFrom} hostedBy={hostedBy} hostsShown={hosts ? cleanHosts : null} />
    </>
  );

  /** One part on its own. Its title is in the header, so most fields go without a label. */
  const partContent: Record<Exclude<EventFormPart, "invitation">, () => ReactNode> = {
    name: () => (
      <>
        {nameField}
        {occasionField}
      </>
    ),
    when: () => whenFields,
    where: () => (
      <>
        {placeFields}
        {/* Once there's a link, it has its own row and part. */}
        {hidesAddress || data.event?.video_url ? null : videoField}
      </>
    ),
    video: () => videoField,
    hosts: () => hostsField,
    message: () => (
      <Field
        accessibilityLabel="Message on the invitation"
        value={message}
        onChangeText={setMessage}
        maxLength={2000}
        multiline
        autoFocus
        placeholder="Parking, dress code, what to bring: anything guests should know."
        hint="Guests read this on the invitation. Your first invitation email starts with it too."
      />
    ),
    replyBy: () => <DateField label="RSVP deadline" value={rsvpBy || null} onChange={(value) => setRsvpBy(value ?? "")} />,
    guestLimit: () => (
      <Field
        accessibilityLabel="Event guest limit"
        value={capacity}
        onChangeText={(value) => setCapacity(value.replace(/[^0-9]/g, ""))}
        keyboardType="number-pad"
        maxLength={4}
        autoFocus
        placeholder="No limit"
        hint={`${GUEST_LIMIT_HINT} Raising it lets people in from the waitlist and emails them.`}
        error={capacityWrong ? `Use a number from 1 to ${MAX_CAPACITY}.` : null}
      />
    ),
    questions: () => (
      <RsvpQuestionsEditor questions={questions} onChange={changeQuestions} answerCounts={data.answerCounts ?? {}} hideTitle />
    ),
    guestList: () => groupChips,
    giftNote: () => giftNoteField,
    gifts: () => giftsFields,
    exchange: () => exchangeGroupFields,
  };

  return (
    <>
      <KeyboardScrollView bottomOffset={keyboardFooter.bottomOffset} contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xxl })} keyboardShouldPersistTaps="handled">
        {part ? (
          <View style={{ gap: spacing.md }}>{partContent[part]()}</View>
        ) : (
          <>
            <Group title="What are you celebrating?">
              {occasionField}
              {nameField}
              {hostsField}
            </Group>

            <Group title="Invitation">
              {invitationSummary}
            </Group>

            <Group title="When">
              {whenFields}
            </Group>

            {hidesAddress ? (
              <Group title="Where to drop off">
                {placeFields}
              </Group>
            ) : (
              <Group title="Where">
                {placeFields}
                {videoField}
                {addressViewersField}
              </Group>
            )}

            <Group title="Message on the invitation">
              <Field
                accessibilityLabel="Message on the invitation"
                value={message}
                onChangeText={setMessage}
                maxLength={2000}
                multiline
                placeholder="Join us for brunch and games as we celebrate Remi! Street parking is easiest."
              />
            </Group>

            <Group title="RSVPs">
              {rsvpFields}
            </Group>

            <Group title="Gifts">
              {giftsFields}
            </Group>

            <Group title="Gifts among the guests">
              {exchangeGroupFields}
            </Group>
          </>
        )}
      </KeyboardScrollView>
      <KeyboardFooter {...keyboardFooter.footerProps} style={{ padding: spacing.lg, paddingBottom: Math.max(insets.bottom, spacing.lg), gap: spacing.sm }}>
        {error ? (
          <Text variant="footnote" tone="danger" style={{ textAlign: "center" }}>
            {error}
          </Text>
        ) : null}
        <Button title={part ? "Save" : "Save changes"} onPress={() => void submit()} loading={saving} disabled={uploading} />
      </KeyboardFooter>
      {sheets}
      {studio}
      {changeNotice}
    </>
  );
}

/** A short random id for a question of the host's own. Copied from src/components/rsvp-questions-editor.tsx. */
function newId(): string {
  return `q${Math.random().toString(36).slice(2, 8)}`;
}

/** What a closed question shows beside its name. Like the website's questionTags. */
function questionTags(question: RsvpQuestion): string[] {
  if (isNamesQuestion(question)) return ["Names", "Each person"];
  const type = ANSWER_TYPES.find((t) => t.value === question.type)?.label ?? "";
  const per = ASK_PER.find((p) => p.value === question.per)?.short ?? "";
  return [question.other ? `${type} + Other` : type, per, ...(question.required ? ["Required"] : [])];
}

/**
 * What "Remove this question?" says: what removing it does, and how many
 * guests' answers stop showing. The website's removeQuestionText.
 */
function removeQuestionText(question: RsvpQuestion, answered: number): string {
  const name = question.label.trim() ? `"${question.label.trim()}"` : "This question";
  if (answered === 0) return `${name} comes off the RSVP form when you save.`;
  return `${answered === 1 ? "1 guest has" : `${answered} guests have`} answered ${name}. Their answers won't show anymore once you save.`;
}

/**
 * The host's RSVP questions. Each is a short answer, choose one or choose
 * any, asked once per RSVP or for each person (@shared/rsvp-questions). One
 * question is open at a time. The website's src/components/rsvp-questions-editor.tsx.
 *
 * Removing a question or a choice with words in it asks first. Remove sits at
 * the bottom of the open question, not on its row, so it's hard to hit by
 * mistake. `answerCounts` is how many guests answered each question, by id.
 * Older servers send none.
 */
function RsvpQuestionsEditor({
  questions,
  onChange,
  answerCounts,
  hideTitle = false,
}: {
  questions: RsvpQuestion[];
  onChange: (questions: RsvpQuestion[]) => void;
  answerCounts: Record<string, number>;
  /** Leaves out the "Questions" title, where the screen's own says it. */
  hideTitle?: boolean;
}) {
  const theme = useTheme();
  const [openId, setOpenId] = useState<string | null>(() => questions.find((q) => !q.label)?.id ?? null);
  const update = (id: string, changes: Partial<RsvpQuestion>) =>
    onChange(
      questions.map((q) => {
        if (q.id !== id) return q;
        const next = { ...q, ...changes };
        if (isChoice(next) && next.options.length < 2) next.options = [...next.options, "", ""].slice(0, 2);
        return isNamesQuestion(next) ? next : { ...next, kind: legacyKind(next.type, next.per, q.kind) };
      })
    );
  const remove = (id: string) => onChange(questions.filter((q) => q.id !== id));
  const confirmRemove = (question: RsvpQuestion) =>
    Alert.alert("Remove this question?", removeQuestionText(question, answerCounts[question.id] ?? 0), [
      { text: "Cancel", style: "cancel" },
      { text: "Remove question", style: "destructive", onPress: () => remove(question.id) },
    ]);
  const removeChoice = (question: RsvpQuestion, index: number) =>
    update(question.id, { options: question.options.filter((_, j) => j !== index) });
  // A choice with words in it asks before it goes. An empty one goes at once.
  const confirmRemoveChoice = (question: RsvpQuestion, index: number) => {
    const choice = (question.options[index] ?? "").trim();
    if (!choice) {
      removeChoice(question, index);
      return;
    }
    Alert.alert(
      "Remove this choice?",
      (answerCounts[question.id] ?? 0) > 0
        ? `Guests who picked "${choice}" keep their answer, but it shows as their own.`
        : `"${choice}" comes off the RSVP form when you save.`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Remove choice", style: "destructive", onPress: () => removeChoice(question, index) },
      ]
    );
  };
  const add = (question: RsvpQuestion) => {
    onChange([...questions, question]);
    setOpenId(question.id);
  };
  const presets = ADDABLE_PRESETS.filter((preset) => !questions.some((q) => q.id === preset));

  return (
    <View style={{ gap: spacing.md }}>
      {hideTitle ? null : <Label>Questions</Label>}
      {questions.map((question) => {
        const open = openId === question.id;
        const name = question.label || "New question";
        const names = isNamesQuestion(question);
        return (
          <Card key={question.id} style={{ padding: spacing.md, borderColor: open ? theme.tint : undefined }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              onPress={() => setOpenId(open ? null : question.id)}
              style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44 }}
            >
              <View style={{ flex: 1, gap: 4 }}>
                <Text variant="callout" tone={question.label ? undefined : "tertiary"} style={{ fontWeight: "600" }} numberOfLines={1}>
                  {name}
                </Text>
                {!open ? (
                  <Text variant="caption" tone="tertiary">
                    {questionTags(question).join(" · ")}
                  </Text>
                ) : null}
              </View>
              <Icon name={open ? "chevronUp" : "chevronDown"} size={16} color={theme.textTertiary} />
            </Pressable>
            {open ? (
              <View style={{ gap: spacing.md }}>
                <Field
                  label="Question"
                  value={question.label}
                  onChangeText={(label) => update(question.id, { label })}
                  maxLength={MAX_QUESTION_LABEL_LENGTH}
                  placeholder={question.type === "text" ? "What song gets you dancing?" : "Need a ride from the station?"}
                />
                {names ? (
                  <Text variant="footnote" tone="tertiary">
                    Asks for the name of each person a guest brings.
                  </Text>
                ) : (
                  <>
                    <View style={{ gap: 6 }}>
                      <Label>Answer</Label>
                      <SegmentedControl
                        accessibilityLabel="Answer"
                        options={ANSWER_TYPES}
                        value={question.type}
                        onChange={(type) => update(question.id, { type, ...(type === "text" ? { other: false } : {}) })}
                      />
                    </View>
                    {isChoice(question) ? (
                      <View style={{ gap: spacing.sm }}>
                        <Label>Choices</Label>
                        {question.options.map((option, i) => (
                          <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
                            <View style={{ flex: 1 }}>
                              <Field
                                accessibilityLabel={`Choice ${i + 1}`}
                                placeholder={`Choice ${i + 1}`}
                                value={option}
                                maxLength={MAX_OPTION_LENGTH}
                                onChangeText={(value) =>
                                  update(question.id, { options: question.options.map((o, j) => (j === i ? value : o)) })
                                }
                              />
                            </View>
                            {question.options.length > 2 ? (
                              <IconButton
                                icon="close"
                                size={16}
                                color={theme.textTertiary}
                                accessibilityLabel={`Remove ${option.trim() ? `"${option.trim()}"` : `choice ${i + 1}`}`}
                                onPress={() => confirmRemoveChoice(question, i)}
                              />
                            ) : null}
                          </View>
                        ))}
                        {question.options.length < MAX_OPTIONS ? (
                          <Button
                            title="Add a choice"
                            icon="add"
                            variant="ghost"
                            size="small"
                            onPress={() => update(question.id, { options: [...question.options, ""] })}
                            style={{ alignSelf: "flex-start" }}
                          />
                        ) : null}
                        <ToggleRow
                          label={'Let guests write in "Other"'}
                          value={question.other}
                          onValueChange={(other) => update(question.id, { other })}
                          padded={false}
                        />
                      </View>
                    ) : null}
                    <View style={{ gap: 6 }}>
                      <Label>Ask</Label>
                      <SegmentedControl
                        accessibilityLabel="Ask"
                        options={ASK_PER.map(({ value, label }) => ({ value, label }))}
                        value={question.per}
                        onChange={(per) => update(question.id, { per })}
                      />
                    </View>
                  </>
                )}
                <ToggleRow
                  label="Guests must answer"
                  value={question.required}
                  onValueChange={(required) => update(question.id, { required })}
                  padded={false}
                />
                <Divider />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove "${name}"`}
                  onPress={() => {
                    haptic();
                    confirmRemove(question);
                  }}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    alignSelf: "flex-start",
                    minHeight: 44,
                    opacity: pressed ? 0.6 : 1,
                  })}
                >
                  <Icon name="trash" size={16} color={theme.textTertiary} />
                  <Text variant="subhead" tone="tertiary" style={{ fontWeight: "500" }}>
                    Remove question
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </Card>
        );
      })}
      {questions.length < MAX_QUESTIONS ? (
        <View style={{ gap: spacing.sm }}>
          <Text variant="footnote" tone="tertiary">
            Add a question
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {ANSWER_TYPES.map(({ value, label }) => (
              <Button key={value} title={label} icon="add" variant="secondary" size="small" onPress={() => add(newQuestion(value, newId()))} />
            ))}
          </View>
          {presets.length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
              <Text variant="footnote" tone="tertiary">
                Or start from
              </Text>
              {presets.map((preset) => (
                <Button
                  key={preset}
                  title={QUESTION_PRESETS[preset].name}
                  variant="ghost"
                  size="small"
                  onPress={() => add(presetQuestion(preset, preset, preset !== "diet"))}
                />
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
