"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Eye, Gift, Loader2, Palette, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { PlaceFields, type PlaceValue } from "@/components/place-fields";
import { SelectField } from "@/components/base/select/select-field";
import { ListSwatch } from "@/components/list-swatch";
import { answerFrom } from "@/lib/action-answer";
import type { PickableList } from "@/lib/list-look";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { createEvent, lookupRegistryLink, setEventImage, updateEvent } from "@/lib/actions/events";
import { uploadEventImage } from "@/lib/upload-event-image";
import type { PhotoUploadResult } from "@/lib/upload-registry-photo";
import {
  EVENT_TYPE_OPTIONS,
  EXCHANGE_KINDS,
  exchangeKind,
  MAX_PARTY_SIZE_LIMIT,
  partyLimitChoices,
  timeZoneOptions,
  type EventDetails,
  type EventType,
  type ExchangeKind,
  type GiftExchange,
} from "@/lib/events";
import { ADDRESS_AUDIENCES, addressAudience, type AddressAudience } from "@/lib/exchange-addresses";
import { giftNoteUse } from "@/lib/event-gifts";
import { offersHidingGifts } from "@/lib/gifts";
import { startingExchange } from "@/lib/occasions";
import {
  ADDRESS_VIEWERS_HINT,
  addressFieldHint,
  addressViewerChoices,
  addressViewers,
  GUEST_LIMIT_HINT,
  isAddressViewers,
  isJoinMode,
  JOIN_MODES,
  joinMode,
  joinModeHint,
  MAX_PEOPLE_HINT,
  RSVP_DEADLINE_HINT,
  type AddressViewers,
  type JoinMode,
} from "@/lib/event-rsvp-rules";
import {
  DEFAULT_GUEST_LIST_GROUPS,
  GUEST_LIST_GROUPS,
  GUEST_LIST_HINT,
  GUEST_LIST_WHEN,
  guestListGroups,
  type GuestListGroup,
} from "@/lib/event-guest-list";
import { hidesAddressUntilSignup } from "@/lib/signups";
import { RsvpQuestionsEditor } from "@/components/rsvp-questions-editor";
import { defaultQuestions, storedQuestions, type RsvpQuestion } from "@/lib/rsvp-questions";
import type { PendingChange } from "@/lib/event-updates";
import { ChangeNoticeDialog } from "@/components/change-notice-dialog";
import { cx } from "@/lib/utils/cx";
import { OccasionChoices, OccasionField } from "@/components/occasion-field";
import { InvitationTopPreview, type InvitationDesign } from "@/components/invitation-design-field";
import { InvitationDesigner, type InvitationPart } from "@/components/invitation-designer";
import {
  DEFAULT_EVENT_PATTERN,
  DEFAULT_TITLE_FONT,
  designToSend,
  eventDesign,
  matchingStyle,
  startingReplyEffect,
  type EventDesign,
} from "@/lib/event-design";
import { InvitationStudio, Segmented } from "@/components/invitation-studio";
import { DesignerSkeleton } from "@/components/page-skeletons";
import { InvitationPreview, type PreviewPlay } from "@/components/invitation-preview";
import { InvitationSectionsField } from "@/components/invitation-sections-field";
import { GiftNoteField } from "@/components/gift-note-field";
import { EmailNameInput, HostedByField } from "@/components/hosted-by-field";
import { hostedByPeople, hostedByText, linkTargets, readShownHosts, startingShownHosts, type LinkablePerson, type ShownHost } from "@/lib/shown-hosts";
import type { EventFormHost } from "@/lib/events-page-types";
import type { InvitationSignup } from "@/lib/invitation-page-types";
import { PREVIEW_GUESTS, previewGuestChoice, type PreviewGuest } from "@/lib/invitation-samples";
import { StepFooter, StepSection, useStepSections } from "@/components/step-sections";
import {
  eventStepInfo,
  eventStepSummaries,
  eventStepTitle,
  newEventSteps,
  type EventStepId,
  type EventStepValues,
} from "@/lib/event-steps";
import { isFinishedDate } from "@/lib/step-nav";
import { useUnsavedChangesWarning } from "@/components/unsaved-changes-warning";
import { type EditEventSection } from "@/lib/edit-event-sections";
import {
  SECTION_NAV_GRID,
  SECTION_SCROLL_MARGIN,
  SectionNav,
  SectionTitle,
  sectionTitleId,
  type PageSection,
} from "@/components/section-nav";

type Values = Pick<
  EventDetails,
  | "event_type"
  | "title"
  | "hosted_by"
  | "hosts_shown"
  | "email_name"
  | "event_date"
  | "start_time"
  | "end_time"
  | "time_zone"
  | "location_name"
  | "location_address"
  | "location_place_id"
  | "message"
  | "image_url"
  | "rsvp_by"
  | "max_party_size"
  | "open_rsvp"
  | "ask_to_join"
  | "hide_address"
  | "address_after_rsvp"
  | "email_host_on_rsvp"
  | "retry_bounced_emails"
  | "gift_note"
  | "ask_kids"
  | "rsvp_questions"
  | "remind_day_before"
  | "day_before_days"
  | "auto_rsvp_reminder"
  | "theme_color"
  | "capacity"
  | "close_at_rsvp_by"
  | "video_url"
  | "show_guest_list"
  | "guest_list_shows"
  | "guest_list_groups"
  | "guest_list_after_rsvp"
  | "allow_comments"
  | "feed_rsvps"
  | "feed_times"
  | "hide_gifts"
  | "header_pattern"
  | "title_font"
  | "design"
>;

/** A registry on the form's list of links. */
export interface FormRegistry {
  id: string;
  title: string;
  /** Whose list it is, when it isn't the host's: "Remi & Max". */
  honoree?: string | null;
  /** Set for a registry added by pasting its link, which is how the server checks it. */
  link?: string;
  /** An event can hide its gifts (eventCanHide in src/lib/gifts.ts). Missing from older servers. */
  eventCanHide?: boolean;
  /** A registry, not a wishlist (isRegistry in src/lib/occasions.ts). Missing from older servers. */
  isRegistry?: boolean;
}

type LookupAction = (
  link: string,
) => Promise<
  | { error: string }
  | { error: null; registry: { id: string; title: string; honoree: string | null; eventCanHide?: boolean; isRegistry?: boolean } }
>;

type ActionResult = { error: string | null };

export interface EventFormProps {
  /** The event being edited. Without it, the form makes a new one. */
  eventId?: string;
  initial?: Partial<Values>;
  /** Registries the person manages, to pick from. */
  registries: PickableList[];
  /** The registries the event links now, in order. */
  linkedRegistries?: FormRegistry[];
  /**
   * Without linkedRegistries, the form starts with this registry linked:
   * "Plan an event" on a registry's page, and the demo's events.
   */
  startRegistryId?: string | null;
  /** The event's gift exchange, when it has one. */
  exchange?: Pick<GiftExchange, "kind" | "budget" | "draw_by" | "mailed" | "drawn_at" | "address_audience" | "family_can_draw"> | null;
  /** The event's sign-up sheet as guests see it, when it has one. */
  signup?: InvitationSignup | null;
  /**
   * The event's owner and co-hosts (for a new event, the person making it),
   * whom "Hosted by" can name with a link to their profile. Without it, as in
   * the demo, "Hosted by" is a text box.
   */
  hosts?: EventFormHost[];
  /** Who else a name on "Hosted by" can link to. */
  linkable?: LinkablePerson[];
  /** How many guests answered each RSVP question, for the warning before one is removed. */
  answerCounts?: Record<string, number>;
  createAction?: (formData: FormData) => Promise<ActionResult & { id?: string }>;
  lookupAction?: LookupAction;
  updateAction?: (eventId: string, formData: FormData) => Promise<ActionResult & { change?: PendingChange | null }>;
  /** Sends the email about a new date, time or place, from the prompt after saving. */
  changeActions?: React.ComponentProps<typeof ChangeNoticeDialog>["actions"];
  setImageAction?: (eventId: string, url: string | null) => Promise<ActionResult>;
  uploadImage?: (eventId: string, file: File) => Promise<PhotoUploadResult>;
  /**
   * For the support pages: the edit form shows every choice the host made,
   * but nothing in it can be changed or saved. The section links stay.
   */
  readOnly?: boolean;
  /** Today's date (YYYY-MM-DD), for the countdown in the invitation designer's preview. Stories pass a fixed date. */
  today?: string;
  /**
   * Editing: the invitation designer alone, with no form around it, for the
   * event page's "Edit design" (designerHref). Done saves, and Done and the X
   * both go back to `backHref`.
   */
  designerOnly?: boolean;
  /** Where saving and Cancel go when editing: the tab the edit started on. The Settings tab unless given. */
  backHref?: string;
  /** Editing: show this section alone, with no section navigation. Save still saves the whole form. */
  only?: EditEventSection;
}

/** One section of the edit page. Its id is its #fragment, which the page's navigation and other pages link to. */
function Section({
  id,
  title,
  readOnly,
  children,
}: {
  id: EditEventSection;
  title: string;
  /** The support pages: nothing in the section works. */
  readOnly?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={sectionTitleId(id)}
      className={cx("rounded-xl border border-secondary bg-primary p-5", SECTION_SCROLL_MARGIN)}
    >
      <SectionTitle sectionId={id} className="text-md font-semibold text-primary">
        {title}
      </SectionTitle>
      <div className="mt-4 flex flex-col gap-4" inert={readOnly}>
        {children}
      </div>
    </section>
  );
}

/** Creates or edits an event. The picture uploads once the event is saved. */
export function EventForm({
  eventId,
  initial = {},
  registries,
  linkedRegistries,
  startRegistryId = null,
  exchange = null,
  signup = null,
  hosts,
  linkable = [],
  answerCounts,
  createAction = createEvent,
  lookupAction = lookupRegistryLink,
  updateAction = updateEvent,
  changeActions,
  setImageAction = setEventImage,
  uploadImage = uploadEventImage,
  readOnly,
  today,
  designerOnly = false,
  backHref,
  only,
}: EventFormProps) {
  const editing = Boolean(eventId);
  const [eventType, setEventType] = useState<EventType>(initial.event_type ?? "baby_shower");
  const [title, setTitle] = useState(initial.title ?? "");
  // "Hosted by": a list of people (src/lib/shown-hosts.ts) or, without
  // `hosts`, the text box it used to be. A new event starts with whoever is
  // making it.
  const [typedHostedBy, setHostedBy] = useState(initial.hosted_by ?? "");
  const [shownHosts, setShownHosts] = useState<ShownHost[]>(() => {
    const start = startingShownHosts(initial, hosts ?? [], linkable);
    if (start.length > 0 || editing) return start;
    const you = hosts?.find((h) => h.isYou);
    return you ? [{ user_id: you.userId, name: you.name, link: true }] : [];
  });
  const cleanHosts = readShownHosts(shownHosts) ?? [];
  const hostedBy = hosts ? hostedByText(cleanHosts) : typedHostedBy;
  // The name emails come from (events.email_name). Empty works it out from the line.
  const [emailFrom, setEmailFrom] = useState(initial.email_name ?? "");
  const [eventDate, setEventDate] = useState(initial.event_date ?? "");
  const [startTime, setStartTime] = useState(initial.start_time?.slice(0, 5) ?? "");
  const [endTime, setEndTime] = useState(initial.end_time?.slice(0, 5) ?? "");
  const [timeZone, setTimeZone] = useState(initial.time_zone ?? "");
  const [locationName, setLocationName] = useState(initial.location_name ?? "");
  const [locationAddress, setLocationAddress] = useState(initial.location_address ?? "");
  const [locationPlaceId, setLocationPlaceId] = useState<string | null>(initial.location_place_id ?? null);
  const place: PlaceValue = { name: locationName, address: locationAddress, placeId: locationPlaceId };
  const setPlace = (next: PlaceValue) => {
    setLocationName(next.name);
    setLocationAddress(next.address);
    setLocationPlaceId(next.placeId);
  };
  const [message, setMessage] = useState(initial.message ?? "");
  const [rsvpBy, setRsvpBy] = useState(initial.rsvp_by ?? "");
  const [maxPartySize, setMaxPartySize] = useState(String(initial.max_party_size ?? 2));
  // Who can RSVP from the plain link (src/lib/event-rsvp-rules.ts).
  const [join, setJoin] = useState<JoinMode>(joinMode({ open_rsvp: initial.open_rsvp ?? true, ask_to_join: initial.ask_to_join }));
  const openRsvp = join !== "invited";
  const [whoSeesAddress, setWhoSeesAddress] = useState<AddressViewers>(addressViewers(initial));
  const [emailHost, setEmailHost] = useState(initial.email_host_on_rsvp ?? true);
  const [askKids, setAskKids] = useState(initial.ask_kids ?? false);
  const [giftNote, setGiftNote] = useState(initial.gift_note ?? "");
  // The invitation's color: "" for none.
  const [themeColor, setThemeColor] = useState(initial.theme_color ?? "");
  // A new event starts with its occasion's questions; an existing one keeps its own.
  const [questions, setQuestions] = useState<RsvpQuestion[]>(() =>
    eventId
      ? storedQuestions(initial.rsvp_questions)
      : defaultQuestions(EVENT_TYPE_OPTIONS.find((o) => o.value === (initial.event_type ?? "baby_shower"))?.defaults?.questions),
  );
  const reminderDays = initial.day_before_days ?? 1;
  const [remindDayBefore, setRemindDayBefore] = useState(initial.remind_day_before ?? true);
  const [autoRsvpReminder, setAutoRsvpReminder] = useState(initial.auto_rsvp_reminder ?? true);
  const [retryBounced, setRetryBounced] = useState(initial.retry_bounced_emails ?? false);
  // A new date, time or place the host just saved, while the page asks whether to tell guests.
  const [pendingChange, setPendingChange] = useState<PendingChange | null>(null);
  // A limit on how many come: "" for none. A yes past it joins the waitlist.
  const [capacity, setCapacity] = useState(initial.capacity ? String(initial.capacity) : "");
  const [closeAtRsvpBy, setCloseAtRsvpBy] = useState(initial.close_at_rsvp_by ?? false);
  const [videoUrl, setVideoUrl] = useState(initial.video_url ?? "");
  // A new event shows guests who's coming and takes comments. Events made
  // before these existed keep them off until the host turns them on.
  const [showGuestList, setShowGuestList] = useState(eventId ? Boolean(initial.show_guest_list) : true);
  const [allowComments, setAllowComments] = useState(eventId ? Boolean(initial.allow_comments) : true);
  // Who the guest list shows, and what the comments show (src/lib/event-guest-list.ts).
  // A new event shows going, maybe and invited.
  const [groups, setGroups] = useState<GuestListGroup[]>(eventId ? guestListGroups(initial) : DEFAULT_GUEST_LIST_GROUPS);
  // The guest list always lists one group at least, so the last ticked box stays ticked.
  const toggleGroup = (group: GuestListGroup, on: boolean) =>
    setGroups((current) => {
      const next = GUEST_LIST_GROUPS.map((g) => g.value).filter((g) => (g === group ? on : current.includes(g)));
      return next.length > 0 ? next : current;
    });
  const [afterRsvp, setAfterRsvp] = useState(Boolean(initial.guest_list_after_rsvp));
  const [feedRsvps, setFeedRsvps] = useState(initial.feed_rsvps !== false);
  const [feedTimes, setFeedTimes] = useState(initial.feed_times !== false);
  const [hideGifts, setHideGifts] = useState(initial.hide_gifts !== false);
  const [design, setDesign] = useState<Omit<InvitationDesign, "color">>({
    pattern: initial.header_pattern ?? DEFAULT_EVENT_PATTERN,
    font: initial.title_font ?? DEFAULT_TITLE_FONT,
  });
  // The rest of the design, and the order of the invitation's sections (src/lib/event-design.ts).
  const [layout, setLayout] = useState<EventDesign>(() => {
    const saved = eventDesign(initial.design);
    // A new event starts with something for Going and Maybe. One planned
    // again keeps what it had.
    return editing || initial.design ? saved : { ...saved, replyEffect: startingReplyEffect(eventType) };
  });
  // The invitation designer, which fills the screen (InvitationStudio).
  const backTo = backHref ?? `/dashboard/events/${eventId}?tab=settings`;
  const [studioOpen, setStudioOpen] = useState(designerOnly);
  // The part of the invitation open in the designer, which its preview outlines.
  const [designPart, setDesignPart] = useState<InvitationPart | null>(null);
  // Each goes up to play the opening or the reply effect in the preview.
  const [previewPlay, setPreviewPlay] = useState<PreviewPlay>({ opening: 0, reply: 0 });
  // Which guest the preview shows. Picking a reply effect plays a guest answering Going.
  const [previewGuest, setPreviewGuest] = useState<PreviewGuest>("new");

  // Linked registries. "Plan an event" on a registry's page starts with that one.
  const [linked, setLinked] = useState<FormRegistry[]>(() => {
    if (linkedRegistries) return linkedRegistries;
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
    exchange ? exchangeKind(exchange) : startingExchange(initial.event_type ?? "baby_shower").kind,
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

  // The picture: the saved one, or a new file waiting to upload on save.
  const [imageUrl, setImageUrl] = useState<string | null>(initial.image_url ?? null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [titleError, setTitleError] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // New events start in the browser's own time zone. Done after the first
  // render, so the server's HTML and the browser's agree.
  // The zone filled in that way, which the edit page doesn't count as a change.
  const [browserZone, setBrowserZone] = useState<string | null>(null);
  useEffect(() => {
    if (!initial.time_zone) {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      setTimeZone(zone);
      setBrowserZone(zone);
    }
  }, [initial.time_zone]);

  useEffect(() => {
    if (!imageFile) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  const zoneOptions = timeZoneOptions(timeZone);

  const typeOption = EVENT_TYPE_OPTIONS.find((o) => o.value === eventType) ?? EVENT_TYPE_OPTIONS[0];
  const shownImage = preview ?? imageUrl;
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
    const result = await answerFrom(lookupAction(link));
    setLookingUp(false);
    if (result.error !== null) {
      setLinkError(result.error);
      return;
    }
    if (!linked.some((l) => l.id === result.registry.id)) {
      setLinked([...linked, { ...result.registry, link }]);
    }
    setPasted("");
  };

  const pickImage = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("That file isn't a picture. Choose a JPEG, PNG, WebP or GIF image.");
      return;
    }
    setError("");
    setImageFile(file);
  };

  // ── A new event's steps ──────────────────────────────────────

  // The steps and what they say are shared with the phone app (src/lib/event-steps.ts).
  // Editing an event shows every section at once instead.
  const hidesAddress = hidesAddressUntilSignup(eventType);
  // The design's name for the Invitation step and section: a style's, or "Custom design".
  const look = { color: themeColor, ...design };
  const chosenStyle = matchingStyle(look, layout);
  const defaultLook = eventDesign(null);
  const customLook =
    Boolean(themeColor) ||
    design.pattern !== DEFAULT_EVENT_PATTERN ||
    design.font !== DEFAULT_TITLE_FONT ||
    (["backdrop", "shape", "frame", "bodyFont", "icon", "countdown", "scene", "cover", "opening", "coverMotion"] as const).some((key) => layout[key] !== defaultLook[key]);
  const lookLabel = chosenStyle ? (layout.scene ? chosenStyle.label : `${chosenStyle.label} style`) : customLook ? "Custom design" : "";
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
    maxPartySize: Number(maxPartySize),
    openRsvp,
    askToJoin: join === "ask",
    rsvpBy,
  };
  const steps = eventStepInfo(stepValues);
  const stepOrder = newEventSteps(eventType, exchangeOn);

  const { nav, move, advanceSoon, cancelAdvance, finish, footerLabel, sectionProps, createRef } = useStepSections({
    order: stepOrder,
    start: { open: editing ? null : "what", visited: new Set<EventStepId>() },
    steps,
    canFinish: (id) => {
      if (id === "details" && !title.trim()) {
        setTitleError(true);
        titleRef.current?.focus();
        return false;
      }
      return true;
    },
  });

  // A finished date moves on to the next step, once the event has a name.
  const changeEventDate = (value: string) => {
    setEventDate(value);
    cancelAdvance();
    if (!isFinishedDate(value)) return;
    if (title.trim()) {
      advanceSoon("details", 500);
    } else {
      titleRef.current?.focus();
    }
  };

  const stepSummaries = eventStepSummaries(stepValues, typeOption.label);
  const summaries: Record<EventStepId, React.ReactNode> = {
    ...stepSummaries,
    details: stepSummaries.details || <span className="text-error-primary">Needs a name</span>,
  };
  /** A step's header, title and summary. */
  const stepProps = (id: EventStepId, options?: { showWhenUpcoming?: boolean }) => ({
    title: eventStepTitle(id, eventType),
    ...sectionProps(id, summaries[id], options),
  });

  const formData = () => {
    const data = new FormData();
    data.set("eventType", eventType);
    data.set("title", title);
    data.set("hostedBy", hostedBy);
    if (hosts) data.set("hostsShown", JSON.stringify(cleanHosts));
    data.set("emailName", emailFrom);
    data.set("eventDate", eventDate);
    data.set("startTime", startTime);
    data.set("endTime", endTime);
    data.set("timeZone", timeZone);
    data.set("locationName", locationName);
    data.set("locationAddress", locationAddress);
    data.set("locationPlaceId", locationPlaceId ?? "");
    data.set("message", message);
    data.set("rsvpBy", rsvpBy);
    data.set("maxPartySize", maxPartySize);
    data.set("openRsvp", String(openRsvp));
    data.set("joinMode", join);
    data.set("addressViewers", whoSeesAddress);
    data.set("emailHostOnRsvp", String(emailHost));
    data.set("askKids", String(askKids));
    data.set("rsvpQuestions", JSON.stringify(questions));
    data.set("remindDayBefore", String(remindDayBefore));
    data.set("autoRsvpReminder", String(autoRsvpReminder));
    data.set("retryBouncedEmails", String(retryBounced));
    // A new date, time or place isn't emailed on save. The server says what
    // changed, and the page asks whether to tell guests (ChangeNoticeDialog).
    data.set("notifyGuests", "ask");
    data.set("giftNote", giftNote);
    data.set("themeColor", themeColor);
    data.set("headerPattern", design.pattern);
    data.set("titleFont", design.font);
    data.set("design", JSON.stringify(designToSend(initial.design, layout)));
    data.set("capacity", capacity);
    data.set("closeAtRsvpBy", String(closeAtRsvpBy && Boolean(rsvpBy)));
    data.set("videoUrl", videoUrl);
    data.set("showGuestList", String(showGuestList));
    data.set("allowComments", String(allowComments));
    data.set("guestListGroups", groups.join(","));
    data.set("guestListAfterRsvp", String(afterRsvp));
    data.set("feedRsvps", String(feedRsvps));
    data.set("feedTimes", String(feedTimes));
    data.set("hideGifts", String(hideGifts));
    data.set("registryLinks", JSON.stringify(linked.map((r) => (r.link ? { link: r.link } : { id: r.id }))));
    data.set("exchangeEnabled", String(exchangeOn));
    data.set("exchangeKind", kind);
    data.set("exchangeBudget", budget);
    data.set("exchangeDrawBy", drawBy);
    data.set("exchangeMailed", String(mailed));
    data.set("exchangeFamilyCanDraw", String(familyCanDraw));
    data.set("exchangeAddresses", addresses);
    return data;
  };


  // ── Unsaved changes ──────────────────────────────────────────

  // Everything a save would send, as one string. The edit page compares it
  // with what the page opened with, to show a Save button once something
  // changed. A new event compares it too, to ask before someone leaves.
  const sent = formData();
  if (browserZone && timeZone === browserZone) sent.set("timeZone", initial.time_zone ?? "");
  // A new event's occasion, and the defaults it fills in, as the form opened.
  const [openedWith] = useState(() => ({ eventType, askKids, questions, exchangeOn, kind }));
  if (!editing) {
    // Picking an occasion isn't worth asking about: it's one click to pick
    // again. So it, and what it filled in by itself, don't count as changes.
    const defaults = typeOption.defaults ?? {};
    const start = startingExchange(eventType);
    sent.set("eventType", openedWith.eventType);
    if (askKids === Boolean(defaults.askKids)) sent.set("askKids", String(openedWith.askKids));
    if (JSON.stringify(questions) === JSON.stringify(defaultQuestions(defaults.questions))) {
      sent.set("rsvpQuestions", JSON.stringify(openedWith.questions));
    }
    if (exchangeOn === start.on) sent.set("exchangeEnabled", String(openedWith.exchangeOn));
    if (kind === start.kind) sent.set("exchangeKind", openedWith.kind);
  }
  const current = JSON.stringify([
    [...sent.entries()],
    imageUrl,
    imageFile && [imageFile.name, imageFile.size, imageFile.lastModified],
  ]);
  // What the page opened with, from the first render. Taking it any later,
  // such as in an effect, could take in the host's first change.
  const [baseline, setBaseline] = useState(current);
  const unsaved = !readOnly && current !== baseline;
  // Leaving with unsaved changes, by a link, Back, a reload or closing the
  // tab, asks first. `leave` moves on after saving or creating (see the hook).
  const { warning: leaveWarning, leave, close } = useUnsavedChangesWarning(unsaved && !saving);
  // Once an edit is saved. The designer's page doesn't stay in the history:
  // Back from the event would open the designer again.
  const leaveSaved = () => (designerOnly ? close(backTo) : leave(backTo));

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void save();
  };

  const save = async () => {
    if (!title.trim()) {
      if (editing) {
        setError("Give your event a name.");
      } else {
        // The name's step shows what's missing.
        setTitleError(true);
        if (nav.open === "details") {
          titleRef.current?.focus();
        } else {
          move({ type: "open", id: "details" });
        }
      }
      return;
    }
    setSaving(true);
    setError("");

    if (eventId) {
      const data = formData();
      if (imageFile) {
        const upload = await answerFrom(uploadImage(eventId, imageFile), "The picture didn't upload. Try again.");
        if ("error" in upload) {
          setError(upload.error);
          setSaving(false);
          return;
        }
        data.set("imageUrl", upload.url);
      } else if (!imageUrl && initial.image_url) {
        data.set("imageUrl", "");
      }
      const result = await answerFrom(updateAction(eventId, data));
      if (result.error) {
        setError(result.error);
        setSaving(false);
        return;
      }
      if (result.change) {
        // Saved: the Save button goes while the page asks whether to tell guests.
        setBaseline(current);
        setPendingChange(result.change);
        return;
      }
      leaveSaved();
      return;
    }

    const created = await answerFrom(
      createAction(formData()),
      "Your event may have been made. Check your events before you try again.",
    );
    if (created.error || !created.id) {
      setError(created.error ?? "The event wasn't saved. Try again.");
      setSaving(false);
      return;
    }
    // The event exists now, so its folder takes uploads. If the picture fails,
    // the event is still saved: the event page asks for the picture again.
    let imageFailed = false;
    if (imageFile) {
      const upload = await answerFrom(uploadImage(created.id, imageFile), "The picture didn't upload. Try again.");
      imageFailed = "error" in upload || Boolean((await answerFrom(setImageAction(created.id, upload.url))).error);
    }
    leave(`/dashboard/events/${created.id}${imageFailed ? "?image=failed" : ""}`);
  };

  // ── Fields both layouts show ─────────────────────────────────

  const partySizeOptions = partyLimitChoices(initial.max_party_size).map((limit) => ({
    value: String(limit),
    label: limit === 1 ? "1 (just the guest)" : limit >= MAX_PARTY_SIZE_LIMIT ? "No limit" : String(limit),
  }));
  const changeAskKids = (value: boolean) => {
    setAskKids(value);
    setTouched((t) => ({ ...t, askKids: true }));
  };
  const changeQuestions = (next: RsvpQuestion[]) => {
    setQuestions(next);
    setTouched((t) => ({ ...t, questions: true }));
  };

  // The designer's photo slot opens this.
  const pictureInput = (
    <input
      ref={fileRef}
      type="file"
      accept="image/jpeg,image/png,image/webp,image/gif"
      className="hidden"
      tabIndex={-1}
      aria-hidden="true"
      onChange={(e) => {
        pickImage(e.target.files?.[0]);
        e.target.value = "";
      }}
    />
  );

  /** The new event's steps leave out the longer explanations. */
  const registryFields = (brief: boolean) => (
    <>
      {linked.length > 0 && (
        <ul className="flex flex-col gap-2">
          {linked.map((registry) => {
            // One of the person's own lists shows its header; a pasted one keeps the gift.
            const look = registries.find((r) => r.id === registry.id)?.look;
            return (
            <li
              key={registry.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-secondary px-3 py-2"
            >
              <span className={cx("flex min-w-0 items-center", look ? "gap-3" : "gap-2")}>
                {look ? (
                  <ListSwatch look={look} size="sm" />
                ) : (
                  <Gift aria-hidden="true" className="size-4 shrink-0 text-brand-tertiary" />
                )}
                <span className="min-w-0">
                  <span className="block truncate font-medium text-primary">{registry.title}</span>
                  {registry.honoree && <span className="block truncate text-sm text-tertiary">{registry.honoree}</span>}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setLinked(linked.filter((l) => l.id !== registry.id))}
                aria-label={`Unlink ${registry.title}`}
                className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-md text-tertiary hover:bg-secondary hover:text-primary max-sm:size-11"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </li>
            );
          })}
        </ul>
      )}
      {pickable.length > 0 && (
        <SelectField
          aria-label="Add one of your registries"
          value=""
          onChange={(value) => {
            const picked = registries.find((r) => r.id === value);
            if (!picked) return;
            const { id, title, eventCanHide, isRegistry } = picked;
            setLinked([...linked, { id, title, eventCanHide, isRegistry }]);
          }}
          placeholder={linked.length > 0 ? "Add another of your registries…" : "Add one of your registries…"}
          options={pickable.map((r) => ({
            value: r.id,
            label: r.title,
            icon: <ListSwatch look={r.look} size="sm" />,
            description: r.look?.kind,
          }))}
        />
      )}
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Input
            label="Or paste a registry link"
            value={pasted}
            onChange={(value) => {
              setPasted(value);
              setLinkError("");
            }}
            placeholder="regibee.com/r/remi-and-max-1a2b"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void addPastedLink();
              }
            }}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-10 shrink-0"
          onClick={addPastedLink}
          disabled={lookingUp || !pasted.trim()}
        >
          {lookingUp ? "Finding…" : "Link"}
        </Button>
      </div>
      {brief && <p className="-mt-1 text-sm text-tertiary">Linking someone else&apos;s list emails them.</p>}
      {linkError && (
        <p role="alert" className="text-sm text-error-primary">
          {linkError}
        </p>
      )}
      {registries.length === 0 && linked.length === 0 && (
        <p className="text-sm text-tertiary">
          Don&apos;t have a registry yet?{" "}
          <Link href="/dashboard/registry/new" className="font-medium text-brand-tertiary hover:underline">
            Create one
          </Link>{" "}
          and link it here later.
        </p>
      )}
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
        hasSignup: signup !== null,
      }}
      showGuestList={showGuestList}
      onShowGuestListChange={setShowGuestList}
      allowComments={allowComments}
      onAllowCommentsChange={setAllowComments}
      alwaysOpen
    />
  );

  // The invitation designer's controls: everything that changes how the
  // invitation looks. The preview beside them shows each change as it's made.
  const hostedByField = (hint?: string) =>
    hosts ? (
      <HostedByField value={shownHosts} onChange={setShownHosts} hosts={hosts} linkable={linkable} hint={hint} />
    ) : (
      <Input
        label="Hosted by (optional)"
        value={typedHostedBy}
        onChange={setHostedBy}
        maxLength={120}
        placeholder='e.g., "Aunt Linda & Grandma Jo"'
        hint={hint}
      />
    );
  const invitationControls = (
    <>
      {pictureInput}
      <InvitationDesigner
        eventType={eventType}
        title={title}
        value={look}
        onChange={(next) => {
          setThemeColor(next.color);
          setDesign({ pattern: next.pattern, font: next.font });
        }}
        design={layout}
        onDesignChange={setLayout}
        picture={shownImage}
        onAddPicture={() => fileRef.current?.click()}
        onDropPicture={pickImage}
        onRemovePicture={() => {
          setImageFile(null);
          setImageUrl(null);
        }}
        titleField={
          <Input
            label="Event name"
            value={title}
            onChange={(value) => {
              setTitle(value);
              if (value.trim()) setTitleError(false);
            }}
            isRequired
            maxLength={120}
            placeholder={typeOption.titlePlaceholder}
          />
        }
        wordsFields={
          <>
            {hostedByField()}
            <TextArea
              label="Message (optional)"
              value={message}
              onChange={setMessage}
              maxLength={2000}
              rows={4}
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
        readOnly={readOnly}
      />
    </>
  );

  // The event as guests will see it, from what the form holds now.
  const previewEvent = {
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
    header_pattern: design.pattern,
    title_font: design.font,
    design: designToSend(initial.design, layout),
  };

  // Everything the designer can change, as it was when the designer opened,
  // so its X can put it back.
  const designerFields = () => ({
    themeColor,
    design,
    layout,
    imageUrl,
    imageFile,
    title,
    hostedBy: typedHostedBy,
    shownHosts,
    message,
    showGuestList,
    allowComments,
  });
  const [designerStart, setDesignerStart] = useState(() => (designerOnly ? designerFields() : null));
  const designerKey = (fields: ReturnType<typeof designerFields>) =>
    JSON.stringify({ ...fields, imageFile: fields.imageFile && [fields.imageFile.name, fields.imageFile.size, fields.imageFile.lastModified] });
  const designerChanged = designerStart !== null && designerKey(designerStart) !== designerKey(designerFields());

  const openStudio = () => {
    setDesignerStart(designerFields());
    setPreviewGuest("new");
    setStudioOpen(true);
  };

  const discardDesign = () => {
    if (designerOnly) {
      close(backTo);
      return;
    }
    if (designerStart) {
      setThemeColor(designerStart.themeColor);
      setDesign(designerStart.design);
      setLayout(designerStart.layout);
      setImageUrl(designerStart.imageUrl);
      setImageFile(designerStart.imageFile);
      setTitle(designerStart.title);
      setHostedBy(designerStart.hostedBy);
      setShownHosts(designerStart.shownHosts);
      setMessage(designerStart.message);
      setShowGuestList(designerStart.showGuestList);
      setAllowComments(designerStart.allowComments);
    }
    setStudioOpen(false);
  };

  const studio = (
    <InvitationStudio
      isOpen={studioOpen}
      onClose={() => {
        if (!designerOnly) setStudioOpen(false);
        else if (unsaved) void save();
        else close(backTo);
      }}
      onDiscard={discardDesign}
      hasChanges={designerChanged}
      // In the form, its own buttons save and its own line shows the error.
      saving={designerOnly && saving}
      error={designerOnly && error ? error : null}
      readOnly={readOnly}
      controls={invitationControls}
      previewTools={
        <Segmented label="Preview as a guest who" value={previewGuestChoice(previewGuest)} onChange={setPreviewGuest} options={PREVIEW_GUESTS} />
      }
      preview={(device) => (
        <InvitationPreview
          device={device}
          event={previewEvent}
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
            maxPartySize: Number(maxPartySize),
            askKids,
            questions,
            mealTrain: hidesAddress,
          }}
          showGuestList={showGuestList}
          allowComments={allowComments}
          guestListGroups={groups}
          guestListAfterRsvp={afterRsvp}
          signup={signup}
          showUpdates={editing}
          feedRsvps={feedRsvps}
          feedTimes={feedTimes}
          today={today}
          highlight={designPart}
          guest={previewGuest}
          onReplied={() => setPreviewGuest((was) => (was === "replying" ? "replied" : was))}
          play={previewPlay}
        />
      )}
    />
  );

  /**
   * In the form, the invitation is a small picture of it with a button that
   * opens the designer. Support accounts can open it too, to look.
   */
  const invitationSummary = (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div className={cx("shrink-0", shownImage ? "self-start max-sm:self-center" : "w-full sm:w-60")}>
        {shownImage ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local preview or an uploaded picture
          <img
            src={shownImage}
            alt="Invitation picture"
            className="max-h-48 w-auto max-w-full rounded-lg shadow-sm ring-1 ring-black/5 dark:ring-white/10"
          />
        ) : (
          <InvitationTopPreview eventType={eventType} title={title} value={look} design={layout} />
        )}
      </div>
      <div className="flex min-w-0 flex-col items-start gap-3">
        {lookLabel && !shownImage && <p className="text-sm text-secondary">{lookLabel}</p>}
        <Button type="button" variant={editing ? "outline" : "default"} onClick={openStudio}>
          <span className="inline-flex items-center gap-1.5">
            {readOnly ? <Eye aria-hidden="true" className="size-4 shrink-0" /> : <Palette aria-hidden="true" className="size-4 shrink-0" />}
            {readOnly ? "View invitation" : "Design invitation"}
          </span>
        </Button>
      </div>
    </div>
  );

  const videoField = (
    <Input
      label="Link to join online (optional)"
      type="url"
      value={videoUrl}
      onChange={setVideoUrl}
      maxLength={500}
      placeholder="zoom.us/j/123456789"
      className="sm:col-span-2"
    />
  );

  /**
   * Under the address: who sees it. Next to what it hides, not
   * among the RSVP settings.
   */
  const addressViewersField = (
    <SelectField
      label="Who sees the full address"
      value={whoSeesAddress}
      onChange={(value) => setWhoSeesAddress(isAddressViewers(value) ? value : "anyone")}
      options={addressViewerChoices(join)}
      hint={ADDRESS_VIEWERS_HINT}
      className="sm:col-span-2"
    />
  );

  /** The RSVP settings, the same in the new event's step and on the edit page. */
  const rsvpFields = (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="RSVP deadline (optional)"
          type="date"
          value={rsvpBy}
          onChange={setRsvpBy}
          hint={RSVP_DEADLINE_HINT}
        />
        {/* A dropdown, not a number field: it also offers No limit. */}
        <SelectField
          label="Max people per RSVP"
          hint={MAX_PEOPLE_HINT}
          value={maxPartySize}
          onChange={setMaxPartySize}
          options={partySizeOptions}
        />
        <Input
          label="Event guest limit (optional)"
          type="number"
          inputMode="numeric"
          value={capacity}
          onChange={setCapacity}
          placeholder="No limit"
          hint={GUEST_LIMIT_HINT}
        />
        {/* Who can RSVP from the plain link. */}
        <SelectField
          label="Who can RSVP from the event link"
          value={join}
          onChange={(value) => setJoin(isJoinMode(value) ? value : "open")}
          options={JOIN_MODES.map((mode) => ({ value: mode.value, label: mode.label }))}
          hint={joinModeHint(join)}
        />
      </div>
      <Checkbox
        isSelected={askKids}
        onChange={changeAskKids}
        label={<span className="font-normal">Ask how many children are coming</span>}
      />
      {rsvpBy && (
        <Checkbox
          isSelected={closeAtRsvpBy}
          onChange={setCloseAtRsvpBy}
          label={<span className="font-normal">Stop taking RSVPs after the deadline</span>}
          hint="If it's off, guests can still reply or change their answer until the event."
        />
      )}
      <fieldset>
        <legend className="text-sm font-medium text-secondary">Who sees what</legend>
        <div className="mt-3 flex flex-col gap-3">
          <Checkbox
            isSelected={showGuestList}
            onChange={setShowGuestList}
            label={<span className="font-normal">Guests see the guest list</span>}
            hint={GUEST_LIST_HINT}
          />
          {showGuestList && (
            <div className="flex flex-col gap-4 pl-7">
              <fieldset>
                <legend className="text-sm font-medium text-secondary">Show</legend>
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
                  {GUEST_LIST_GROUPS.map((group) => {
                    const on = groups.includes(group.value);
                    return (
                      <Checkbox
                        key={group.value}
                        isSelected={on}
                        isReadOnly={on && groups.length === 1}
                        onChange={(checked) => toggleGroup(group.value, checked)}
                        label={<span className="font-normal">{group.label}</span>}
                      />
                    );
                  })}
                </div>
              </fieldset>
              <div className="sm:w-1/2 sm:pr-2">
                <SelectField
                  label="When guests see it"
                  value={afterRsvp ? "after" : "before"}
                  onChange={(value) => setAfterRsvp(value === "after")}
                  options={GUEST_LIST_WHEN}
                />
              </div>
            </div>
          )}
          <Checkbox
            isSelected={allowComments}
            onChange={setAllowComments}
            label={<span className="font-normal">Guests can post comments on the invitation</span>}
          />
          {allowComments && (
            <div className="flex flex-col gap-3 pl-7">
              {showGuestList && (
                <Checkbox
                  isSelected={feedRsvps}
                  onChange={setFeedRsvps}
                  label={<span className="font-normal">Show RSVPs in the comments</span>}
                />
              )}
              <Checkbox
                isSelected={feedTimes}
                onChange={setFeedTimes}
                label={<span className="font-normal">Show when comments were posted</span>}
              />
            </div>
          )}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-sm font-medium text-secondary">Emails and reminders</legend>
        <div className="mt-3 flex flex-col gap-3">
          <Checkbox
            isSelected={emailHost}
            onChange={setEmailHost}
            label={<span className="font-normal">Email the hosts when someone RSVPs</span>}
          />
          <Checkbox
            isSelected={remindDayBefore}
            onChange={setRemindDayBefore}
            label={<span className="font-normal">{`Email guests a reminder ${reminderDays === 1 ? "the day" : `${reminderDays} days`} before`}</span>}
          />
          {rsvpBy && (
            <Checkbox
              isSelected={autoRsvpReminder}
              onChange={setAutoRsvpReminder}
              label={<span className="font-normal">Email guests who haven&apos;t replied, before the deadline</span>}
            />
          )}
          <Checkbox
            isSelected={retryBounced}
            onChange={setRetryBounced}
            label={<span className="font-normal">Keep emailing addresses that bounce</span>}
            hint="Otherwise Regibee stops after an address bounces twice in a row."
          />
        </div>
      </fieldset>
      <RsvpQuestionsEditor questions={questions} onChange={changeQuestions} answerCounts={answerCounts} />
    </>
  );

  // Wishlists on the event hide what's been reserved from their owners until
  // the day after (src/lib/event-holds-server.ts). Left out when only
  // registries are on the event, since it does nothing for them. The saved
  // choice stays, and shows again once a wishlist is linked.
  const hideGiftsField = offersHidingGifts({ eventType, lists: linked, exchange: exchangeOn }) && (
    <Checkbox
      isSelected={hideGifts}
      onChange={setHideGifts}
      label="Hide gifts from the people they're for"
      hint="Their wishlists here hide what's been reserved from them until the day after."
    />
  );

  const giftNoteField = (
    <div className="flex flex-col gap-2">
      <div>
        <p className="text-sm font-medium text-secondary">Note about gifts (optional)</p>
        <p className="text-sm text-tertiary">
          {giftNoteUse({ eventType, lists: linked, everyoneGives: exchangeOn && kind === "everyone" })}
        </p>
      </div>
      <GiftNoteField value={giftNote} onChange={setGiftNote} />
    </div>
  );

  const exchangeFields = (brief: boolean) => (
    <>
      <Checkbox
        isSelected={exchangeOn}
        isDisabled={drawn}
        onChange={(value) => {
          setExchangeOn(value);
          setTouched((t) => ({ ...t, exchange: true }));
        }}
        label={<span className="font-normal">Guests give gifts to each other</span>}
        hint={
          drawn
            ? "Names have been drawn. Undo the draw on the event's page to turn this off."
            : undefined
        }
      />
      {exchangeOn && (
        <>
          <div role="group" aria-label="How gifts work" className="grid gap-2 sm:grid-cols-2">
            {EXCHANGE_KINDS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={kind === option.value}
                disabled={drawn && kind !== option.value}
                onClick={() => setKind(option.value)}
                className={cx(
                  "flex cursor-pointer flex-col gap-1 rounded-xl border p-3 text-left transition outline-none focus-visible:ring-2 focus-visible:ring-brand-solid disabled:cursor-not-allowed disabled:opacity-50",
                  kind === option.value
                    ? "border-brand-solid bg-brand-primary ring-1 ring-brand-solid"
                    : "border-secondary hover:border-primary",
                )}
              >
                <span className="font-medium text-primary">{option.label}</span>
                <span className="text-sm text-tertiary">{option.hint}</span>
              </button>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label={kind === "everyone" ? "Budget per gift (optional)" : "Budget (optional)"}
              value={budget}
              onChange={setBudget}
              maxLength={40}
              placeholder="$25"
            />
            {kind === "draw" && (
              <Input
                label="Draw names by (optional)"
                type="date"
                value={drawBy}
                onChange={setDrawBy}
              />
            )}
          </div>
          {kind === "everyone" && !brief && (
            <p className="text-sm text-tertiary">
              Nobody sees what&apos;s been reserved from their own list until the day after.
            </p>
          )}
          {kind === "draw" && (
            <Checkbox
              isSelected={familyCanDraw}
              onChange={setFamilyCanDraw}
              label={<span className="font-normal">People in the same family can draw each other</span>}
            />
          )}
          <Checkbox
            isSelected={mailed}
            onChange={setMailed}
            label={<span className="font-normal">There&apos;s no get-together: gifts are mailed</span>}
            hint={
              brief || kind === "everyone"
                ? undefined
                : "Guests give a shipping address. Only the person who draws them sees it."
            }
          />
          {kind === "everyone" && mailed && (
            <div className="flex flex-col gap-2">
              <p id="exchange-addresses-label" className="text-sm font-medium text-secondary">
                Who sees each guest&apos;s address
              </p>
              <div role="group" aria-labelledby="exchange-addresses-label" className="grid gap-2 sm:grid-cols-2">
                {ADDRESS_AUDIENCES.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={addresses === option.value}
                    onClick={() => setAddresses(option.value)}
                    className={cx(
                      "flex cursor-pointer flex-col gap-1 rounded-xl border p-3 text-left transition outline-none focus-visible:ring-2 focus-visible:ring-brand-solid",
                      addresses === option.value
                        ? "border-brand-solid bg-brand-primary ring-1 ring-brand-solid"
                        : "border-secondary hover:border-primary",
                    )}
                  >
                    <span className="font-medium text-primary">{option.label}</span>
                    {!brief && <span className="text-sm text-tertiary">{option.hint}</span>}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </>
  );

  // Each step's section. They show in the order of newEventSteps
  // (src/lib/event-steps.ts), which puts gifts last for occasions without them.
  const stepContent: Record<EventStepId, React.ReactNode> = {
    what: (
      <StepSection {...stepProps("what")}>
        <OccasionChoices
          value={eventType}
          onChoose={(type) => {
            chooseType(type);
            advanceSoon("what");
          }}
        />
      </StepSection>
    ),
    details: (
      <StepSection {...stepProps("details")}>
        <div className="space-y-4">
          <Input
            ref={titleRef}
            label="Event name"
            value={title}
            onChange={(value) => {
              setTitle(value);
              if (value.trim()) setTitleError(false);
            }}
            isRequired
            isInvalid={titleError}
            hint={titleError ? "Give your event a name." : undefined}
            maxLength={120}
            placeholder={typeOption.titlePlaceholder}
          />
          <Input label="Date (optional)" type="date" value={eventDate} onChange={changeEventDate} />
        </div>
        <StepFooter label={footerLabel("details")} onClick={() => finish("details")} enterHint />
      </StepSection>
    ),
    when: (
      <StepSection {...stepProps("when")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Starts" type="time" value={startTime} onChange={setStartTime} />
          <Input label="Ends (optional)" type="time" value={endTime} onChange={setEndTime} />
          <SelectField
            label="Time zone"
            value={timeZone}
            onChange={setTimeZone}
            options={zoneOptions}
            className="sm:col-span-2"
          />
          {hidesAddress ? (
            <PlaceFields
              value={place}
              onChange={setPlace}
              addressOnly
              addressLabel="Drop-off address"
              addressHint="Only people who sign up for a day see it."
              fieldClassName="sm:col-span-2"
            />
          ) : (
            <>
              <PlaceFields
                value={place}
                onChange={setPlace}
                namePlaceholder={`e.g., "Grandma's house"`}
                addressHint={addressFieldHint(whoSeesAddress)}
                fieldClassName="sm:col-span-2"
              />
              {videoField}
              {addressViewersField}
            </>
          )}
        </div>
        <StepFooter
          label={footerLabel("when")}
          onClick={() => finish("when")}
          primary={steps.when.hasContent}
          enterHint={steps.when.hasContent}
        />
      </StepSection>
    ),
    invitation: (
      <StepSection {...stepProps("invitation")}>
        {invitationSummary}
        <StepFooter
          label={footerLabel("invitation")}
          onClick={() => finish("invitation")}
          primary={steps.invitation.hasContent}
        />
      </StepSection>
    ),
    gifts: (
      <StepSection {...stepProps("gifts")}>
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-3">{registryFields(true)}</div>
          {hideGiftsField}
          {giftNoteField}
        </div>
        <StepFooter label={footerLabel("gifts")} onClick={() => finish("gifts")} primary={steps.gifts.hasContent} />
      </StepSection>
    ),
    exchange: (
      <StepSection {...stepProps("exchange")}>
        <div className="flex flex-col gap-4">{exchangeFields(true)}</div>
        <StepFooter
          label={footerLabel("exchange")}
          onClick={() => finish("exchange")}
          primary={steps.exchange.hasContent}
        />
      </StepSection>
    ),
    // RSVPs shows the settings the event gets if the host skips it.
    rsvps: (
      <StepSection {...stepProps("rsvps", { showWhenUpcoming: true })}>
        <div className="flex flex-col gap-4">{rsvpFields}</div>
        <StepFooter label={footerLabel("rsvps")} onClick={() => finish("rsvps")} />
      </StepSection>
    ),
  };

  if (!editing) {
    return (
      // noValidate, because the browser can't point at a required field in a
      // closed step. handleSubmit checks the name instead.
      <form onSubmit={handleSubmit} noValidate>
        <div className="space-y-3">
          {stepOrder.map((id) => (
            <Fragment key={id}>{stepContent[id]}</Fragment>
          ))}
        </div>
        {studio}
        {leaveWarning}

        <div ref={createRef} className="mt-6 space-y-3">
          {error && (
            <p role="alert" className="text-sm text-error-primary">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={saving}>
            <span className="inline-flex items-center gap-1.5">
              {saving && <Loader2 className="size-4 animate-spin" />}
              {saving ? "Creating…" : "Create event"}
            </span>
          </Button>
        </div>
      </form>
    );
  }

  const changeNotice = eventId && (
    <ChangeNoticeDialog eventId={eventId} change={pendingChange} actions={changeActions} onDone={leaveSaved} />
  );

  if (designerOnly) {
    return (
      <>
        {/* The designer draws only in the browser, so this shows until it does. */}
        <DesignerSkeleton />
        {studio}
        {leaveWarning}
        {changeNotice}
      </>
    );
  }

  // The edit page's sections, in the order below, for its navigation.
  const editSections: (PageSection & { id: EditEventSection })[] = [
    { id: "details", label: "Occasion and name" },
    { id: "invitation", label: "Invitation" },
    { id: "when", label: "When" },
    { id: "where", label: hidesAddress ? "Where to drop off" : "Where" },
    { id: "message", label: "Message on the invitation" },
    { id: "rsvps", label: "RSVPs" },
    { id: "gifts", label: "Gifts" },
    { id: "exchange", label: "Gifts among the guests" },
  ];

  // Laid out like the Account page: the sections in a column on the left from
  // lg, and a row of links under the top bar below that. The page around it
  // is max-w-2xl, and lg:max-w-5xl.
  const shows = (id: EditEventSection) => !only || only === id;
  return (
    <div className={only ? undefined : SECTION_NAV_GRID}>
      {/* From lg, the left column stays in view, and a Save button shows in it
          under the sections once something changed. Below lg the wrapper
          drops out of the layout, so the row of links still sticks. */}
      {!only && (
        <div className="contents lg:sticky lg:top-24 lg:block">
          <SectionNav sections={editSections} label="Event sections" />
          {unsaved && (
            <section
              aria-labelledby="unsaved-changes"
              className="mt-6 hidden rounded-xl border border-secondary bg-primary p-4 shadow-xs lg:block"
            >
              <p id="unsaved-changes" className="text-sm font-medium text-primary">
                Unsaved changes
              </p>
              <Button className="mt-3 w-full" disabled={saving} onClick={() => formRef.current?.requestSubmit()}>
                <span className="inline-flex items-center gap-1.5">
                  {saving && <Loader2 className="size-4 animate-spin" />}
                  {saving ? "Saving…" : "Save changes"}
                </span>
              </Button>
              {/* The form's own error, at its end, is the one screen readers hear. */}
              {error && (
                <p className="mt-2 text-sm text-error-primary" aria-hidden="true">
                  {error}
                </p>
              )}
            </section>
          )}
        </div>
      )}
      {/* On the support pages, every section but the invitation is inert.
          The invitation's button stays, to look at it in the designer. */}
      <form ref={formRef} onSubmit={handleSubmit} className="flex min-w-0 flex-col gap-5" noValidate>
        {shows("details") && (
          <Section id="details" title="What are you celebrating?" readOnly={readOnly}>
            <OccasionField value={eventType} onChange={chooseType} />
            <Input
              label="Event name"
              value={title}
              onChange={setTitle}
              isRequired
              maxLength={120}
              placeholder={typeOption.titlePlaceholder}
            />
            {hostedByField()}
            <EmailNameInput value={emailFrom} onChange={setEmailFrom} hostedBy={hostedBy} hostsShown={hosts ? cleanHosts : null} />
          </Section>
        )}

        {shows("invitation") && (
          <Section id="invitation" title="Invitation">
            {invitationSummary}
          </Section>
        )}
        {studio}

        {shows("when") && (
          <Section id="when" title="When" readOnly={readOnly}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Date" type="date" value={eventDate} onChange={setEventDate} className="sm:col-span-2" />
              <Input label="Starts" type="time" value={startTime} onChange={setStartTime} />
              <Input label="Ends (optional)" type="time" value={endTime} onChange={setEndTime} />
              <SelectField
                label="Time zone"
                value={timeZone}
                onChange={setTimeZone}
                options={zoneOptions}
                className="sm:col-span-2"
              />
            </div>
          </Section>
        )}

        {!shows("where") ? null : hidesAddress ? (
          <Section id="where" title="Where to drop off" readOnly={readOnly}>
            <PlaceFields
              value={place}
              onChange={setPlace}
              addressOnly
              addressLabel="Drop-off address"
              addressHint="Only people who sign up for a day see it."
            />
          </Section>
        ) : (
          <Section id="where" title="Where" readOnly={readOnly}>
            <PlaceFields
              value={place}
              onChange={setPlace}
              namePlaceholder={`e.g., "Grandma's house" or "The Garden Room"`}
              addressHint={addressFieldHint(whoSeesAddress)}
            />
            {videoField}
            {addressViewersField}
          </Section>
        )}

        {shows("message") && (
          <Section id="message" title="Message on the invitation" readOnly={readOnly}>
            <TextArea
              aria-label="Message on the invitation"
              value={message}
              onChange={setMessage}
              maxLength={2000}
              rows={4}
              placeholder="Join us for brunch and games as we celebrate Remi! Street parking is easiest."
            />
          </Section>
        )}

        {shows("rsvps") && (
          <Section id="rsvps" title="RSVPs" readOnly={readOnly}>
            {rsvpFields}
          </Section>
        )}

        {shows("gifts") && (
          <Section id="gifts" title="Gifts" readOnly={readOnly}>
            <div className="flex flex-col gap-3">
              <div>
                <p className="text-sm font-medium text-secondary">Registries and wishlists</p>
                <p className="text-sm text-tertiary">
                  Linking someone else&apos;s list emails them.
                </p>
              </div>
              {registryFields(false)}
            </div>

            {hideGiftsField}
            {giftNoteField}
          </Section>
        )}

        {shows("exchange") && (
          <Section id="exchange" title="Gifts among the guests" readOnly={readOnly}>
            {exchangeFields(false)}
          </Section>
        )}

        {error && (
          <p role="alert" className="text-sm text-error-primary">
            {error}
          </p>
        )}

        {/* On phones the buttons stay in a bar at the bottom of the screen,
            so saving doesn't mean scrolling past every section first. On
            tablets the bar sticks once something changed. */}
        <div
          inert={readOnly}
          className={cx(
            "flex flex-wrap gap-2",
            unsaved &&
              "sm:max-lg:sticky sm:max-lg:bottom-0 sm:max-lg:z-10 sm:max-lg:-mx-4 sm:max-lg:border-t sm:max-lg:border-secondary sm:max-lg:bg-primary sm:max-lg:px-4 sm:max-lg:py-3",
            "max-sm:sticky max-sm:bottom-0 max-sm:z-10 max-sm:-mx-4 max-sm:flex-nowrap max-sm:border-t max-sm:border-secondary max-sm:bg-primary max-sm:px-4 max-sm:pt-3 max-sm:pb-[calc(0.75rem+env(safe-area-inset-bottom))] max-sm:*:flex-1",
          )}
        >
          <Button type="submit" disabled={saving}>
            <span className="inline-flex items-center gap-1.5">
              {saving && <Loader2 className="size-4 animate-spin" />}
              {saving ? "Saving…" : editing ? "Save changes" : "Create event"}
            </span>
          </Button>
          <Button variant="outline" asChild>
            <Link href={eventId ? backTo : "/dashboard/events"}>Cancel</Link>
          </Button>
        </div>
      </form>

      {leaveWarning}

      {changeNotice}
    </div>
  );
}
