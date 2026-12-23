// What every part of the app's Planning tab shares: the plan and how to change
// it, the people it can name, and the ready-made plan. The website's panel
// does the same (src/components/event-planning-panel.tsx), and the rules are
// in "Planning an event" (.claude/rules/event-planning.md).
//
// A change shows at once and is saved a moment later. The tab works out which
// rows and fields differ from what the server has (planChanges) and sends only
// those, through the website's own action (eventPlanning.saveEventPlan). After
// a save, the event's page loads again and its plan replaces the one on
// screen, unless the host made another change in the meantime.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Alert, AppState, type HostInstance } from "react-native";
import type { ImagePickerAsset } from "expo-image-picker";

import { eventDesign } from "@shared/event-design";
import { canEditEvent, canPlan, pageRole } from "@shared/event-host-roles";
import {
  guestKey,
  headcount,
  hostKey,
  isEmptyPlan,
  planChanges,
  planOnDay,
  planPeople,
  shortName,
  tidyMap,
  type EventPlan,
  type Headcount,
  type PersonKey,
  type PlanChange,
  type PlanSignupRow,
  type Supply,
  type Todo,
  type VenueOption,
} from "@shared/event-planning";
import { formatEventDate, formatEventTime } from "@shared/events";
import type { EventPageData } from "@shared/events-page-types";
import { isDoneAlready, withReadyPlan, type ReadyChoices, type ReadyPlanKind } from "@shared/ready-plan";
import { planFromStarter, readyPlanFor, readyPlanSetup } from "@shared/ready-plans";
import type { PendingChange } from "@shared/event-updates";
import { missedEmailsNotice, removalNotice } from "@shared/signups";

import { ChangeNoticeDialog } from "@/components/event/change-notice";
import { showToast } from "@/components/toast";
import { form } from "@/lib/api";
import { errorMessage } from "@/lib/data";
import { useRunEventAction } from "@/lib/events-data";
import { uploadEventImage } from "@/lib/photos";

/**
 * The parts of the tab. "setup" is the ready-made plan's choices. The place and
 * the theme open from the Summary, and the map and the day-of sheet from the
 * Schedule (OPENS_FROM).
 */
export type PlanSection = "setup" | "summary" | "place" | "theme" | "todos" | "supplies" | "activities" | "schedule" | "map" | "sheet" | "costs";

/** The part a host goes back to from one that isn't in the row at the top. */
export const OPENS_FROM: Partial<Record<PlanSection, { id: PlanSection; label: string }>> = {
  place: { id: "summary", label: "Summary" },
  theme: { id: "summary", label: "Summary" },
  map: { id: "schedule", label: "Schedule" },
  sheet: { id: "schedule", label: "Schedule" },
};

/** A row on one part of the tab, as a link names it. */
export interface PlanSpot {
  section: PlanSection;
  id: string;
  label: string;
}

/** Whose things the lists show: everyone's, one person's, or what nobody has. */
export type ListFilter = "all" | "open" | `who:${string}`;

export interface ReadyPlanContext {
  kind: ReadyPlanKind;
  /** What the plan was made from, or null when it wasn't. */
  choices: ReadyChoices | null;
  /** What to start with: the choices it has, or the usual ones for this event. */
  start: ReadyChoices;
  /** How long the invitation says the party is, in minutes, or null. */
  minutes: number | null;
  /** The plan as it would be with these choices, with its dates worked out. Nothing is saved. */
  preview: (choices: ReadyChoices) => EventPlan;
  /** Puts the plan for these choices on the event. */
  use: (choices: ReadyChoices) => void;
  /** Whether the event has what a to-do asks for already, like a date. */
  isDone: (todo: Pick<Todo, "key">) => boolean;
}

export interface PlanContextValue {
  /** The plan with its dates and times worked out from the party's (planOnDay). */
  plan: EventPlan;
  /** The plan as the server has it, with nothing worked out. */
  stored: EventPlan;
  /** Changes the plan. It's saved a moment later. Does nothing for a host who can't edit. */
  update: (change: (plan: EventPlan) => EventPlan) => void;
  eventId: string;
  hosts: PersonKey[];
  me: PersonKey;
  canEdit: boolean;
  guests: { key: PersonKey; name: string }[];
  /** A person's full name, or what was typed. */
  nameOf: (key: PersonKey) => string;
  /** The same, with "Me" for the viewer. */
  label: (key: PersonKey) => string;
  count: Headcount;
  /** YYYY-MM-DD, on the phone. */
  today: string;
  eventName: string;
  /** The date and the time, as the website's day-of sheet says them (eventWhen in src/components/event-planning.tsx). */
  eventWhen: string | null;
  eventDate: string | null;
  /** HH:MM. */
  startTime: string | null;
  endTime: string | null;
  signupRows: PlanSignupRow[];
  filter: ListFilter;
  setFilter: (filter: ListFilter) => void;
  /** Asks before removing something. */
  askRemove: (ask: { title: string; description: string; confirmLabel?: string; onConfirm: () => void }) => void;
  ready: ReadyPlanContext | null;
  /** "Saving…", "Saved", "Not saved" or nothing. */
  status: "idle" | "saving" | "saved" | "failed";
  /** The open part of the tab. */
  section: PlanSection;
  /** The row a link opened on it, like a supply's to-do. */
  opened: string | null;
  /** Opens another part of the tab, and a row on it when given. `from` is the row the link is on. */
  go: (section: PlanSection, rowId?: string, from?: PlanSpot) => void;
  /** The row a link just opened, and the row it came from. The row marks itself and scrolls into view. */
  arrival: { id: string; from: PlanSpot | null } | null;
  clearArrival: () => void;
  /** Scrolls the event's screen so this view is in the middle. */
  reveal: (view: HostInstance) => void;
  /** The place on the invitation now. */
  eventPlace: { name: string | null; address: string | null };
  /** Puts a picked place on the invitation, then asks whether to tell guests. Null for a host who can only plan. */
  putPlaceOnInvitation: ((venue: VenueOption) => Promise<void>) | null;
  /** The invitation's scene, or null. */
  sceneInUse: string | null;
  /** Puts a scene on the invitation. Guests see it at once. Null for a host who can only plan. */
  applyScene: ((scene: string) => Promise<void>) | null;
  /** Uploads a picture for the theme's board to the event's folder, and returns its address. */
  uploadPicture: (asset: ImagePickerAsset) => Promise<string>;
}

const PlanContext = createContext<PlanContextValue | null>(null);

export function usePlan(): PlanContextValue {
  const value = useContext(PlanContext);
  if (!value) throw new Error("usePlan needs the Planning tab around it");
  return value;
}

/** How long the tab waits after the last change before it saves, so typing a price is one save. */
const SAVE_AFTER_MS = 700;

/** An id for a new row. The app makes it, so a new to-do can name a new supply before either is saved. */
export function newId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID();
  const hex = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16));
  hex[12] = "4";
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const s = hex.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}

/** Today's date on the phone, YYYY-MM-DD. */
const localToday = () => new Date().toLocaleDateString("en-CA");

/** The plan with a tick on each to-do the event has done already, like sending the invitations. */
function withDone(plan: EventPlan, isDone: ReadyPlanContext["isDone"]): EventPlan {
  return { ...plan, todos: plan.todos.map((t) => (t.status !== "done" && isDone(t) ? { ...t, status: "done" } : t)) };
}

/** A part of the tab that a link on another tab opens. */
export interface AskedPart {
  section: PlanSection;
}

export function PlanProvider({
  data,
  asked,
  reveal,
  onShown,
  children,
}: {
  data: EventPageData;
  /** The part a link on another tab opened last. A new object opens it again. */
  asked: AskedPart | null;
  reveal: (view: HostInstance) => void;
  onShown?: (plan: EventPlan) => void;
  children: ReactNode;
}) {
  const page = data.plan!;
  const fromServer = page.plan;
  const { event } = data;
  const { run } = useRunEventAction();
  // A co-host who can plan changes the plan, not only one who can edit the event.
  const canEdit = canPlan(pageRole(data)) && !event.cancelled_at;
  const canChangeInvitation = canEditEvent(pageRole(data)) && !event.cancelled_at;
  const [stored, setStored] = useState(fromServer);
  useEffect(() => onShown?.(stored), [stored, onShown]);
  const [filter, setFilter] = useState<ListFilter>("all");
  const [status, setStatus] = useState<PlanContextValue["status"]>("idle");
  const [{ section, opened }, setPlace] = useState<{ section: PlanSection; opened: string | null }>({ section: asked?.section ?? "summary", opened: null });
  // The tab may have been open already, on another part.
  const [followed, setFollowed] = useState(asked);
  if (asked !== followed) {
    setFollowed(asked);
    if (asked) setPlace({ section: asked.section, opened: null });
  }
  // The screen's own, kept in a ref so a new one each draw doesn't draw every row again.
  const revealRef = useRef(reveal);
  useEffect(() => {
    revealRef.current = reveal;
  });
  const revealView = useCallback((view: HostInstance) => revealRef.current(view), []);
  const [arrival, setArrival] = useState<PlanContextValue["arrival"]>(null);
  const clearArrival = useCallback(() => setArrival(null), []);
  const go = useCallback((next: PlanSection, rowId?: string, from?: PlanSpot) => {
    setPlace({ section: next, opened: rowId ?? null });
    setArrival(rowId ? { id: rowId, from: from ?? null } : null);
    // A filter that would hide the row goes back to everyone.
    if (rowId) setFilter("all");
  }, []);
  // A place just put on the invitation: whether to tell guests, as the event form asks.
  const [change, setChange] = useState<PendingChange | null>(null);
  const [today, setToday] = useState(localToday);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") setToday(localToday());
    });
    return () => sub.remove();
  }, []);

  // ── Saving ──
  // `shown` is the plan on screen, `saved` what the server is known to have,
  // and `latest` the newest one the page loaded.
  const shown = useRef(fromServer);
  const saved = useRef(fromServer);
  const latest = useRef(fromServer);
  const adopted = useRef(fromServer);
  const saving = useRef(false);
  const failed = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const eventId = event.id;

  /** Shows the page's newest plan, unless the host has changes it doesn't hold yet. */
  const adopt = useCallback(() => {
    if (latest.current === adopted.current || saving.current) return;
    if (!failed.current && planChanges(saved.current, shown.current).length > 0) return;
    failed.current = false;
    adopted.current = latest.current;
    saved.current = latest.current;
    shown.current = latest.current;
    setStored(latest.current);
  }, []);

  useEffect(() => {
    latest.current = fromServer;
    adopt();
  }, [fromServer, adopt]);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (saving.current) return;
    saving.current = true;
    try {
      // A change made while one is being saved goes in the next round.
      for (;;) {
        const target = shown.current;
        const changes: PlanChange[] = planChanges(saved.current, target);
        if (changes.length === 0) break;
        setStatus("saving");
        const result = await run<{ missed?: number } | undefined>("eventPlanning.saveEventPlan", eventId, changes);
        saved.current = target;
        const missed = missedEmailsNotice(result?.missed);
        if (missed) Alert.alert("Email not sent", missed);
        if (shown.current === target) {
          setStatus("saved");
          break;
        }
      }
    } catch (e) {
      // What the server holds is unknown now, so show what the page loads next.
      failed.current = true;
      setStatus("failed");
      showToast({ message: "Not saved", detail: errorMessage(e), icon: "error" });
    } finally {
      saving.current = false;
    }
    adopt();
  }, [adopt, eventId, run]);

  const update = useCallback(
    (change: (plan: EventPlan) => EventPlan) => {
      if (!canEdit) return;
      // What's on the map goes with its supply and its time.
      const next = tidyMap(change(shown.current));
      shown.current = next;
      setStored(next);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_AFTER_MS);
    },
    [canEdit, flush],
  );

  // A change made just before leaving the screen or the app is still sent.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active" && timer.current) void flush();
    });
    return () => {
      sub.remove();
      if (timer.current) void flush();
    };
  }, [flush]);

  // ── The ready-made plan ──
  const readySetup = useMemo(() => readyPlanSetup(event, data.guests, data.registries, data.hosts), [event, data.guests, data.registries, data.hosts]);
  const kind = readySetup ? readyPlanFor(readySetup.eventType) : null;
  const count = useMemo(() => headcount(data.guests), [data.guests]);
  const choices = useMemo(() => kind?.read(stored.starter) ?? null, [kind, stored.starter]);
  const sceneInUse = eventDesign(event.design).scene || null;
  const facts = readySetup?.facts ?? null;
  const isDone = useMemo(() => (facts ? (todo: Pick<Todo, "key">) => isDoneAlready(todo.key, facts) : null), [facts]);
  const ready: ReadyPlanContext | null = useMemo(() => {
    if (!kind || !readySetup || !isDone) return null;
    const { minutes, title, hosting } = readySetup;
    const made = (on: EventPlan, next: ReadyChoices) =>
      withReadyPlan(on, kind.plan(next), planFromStarter(on.starter), { newId, today, starter: kind.store(next) });
    const day = event.event_date;
    const start = event.start_time ? event.start_time.slice(0, 5) : null;
    return {
      kind,
      choices,
      start: choices ?? kind.start({ expected: count.coming + count.waiting, count, minutes, scene: sceneInUse, title, hosting }),
      minutes,
      preview: (next) => withDone(planOnDay(made(stored, next), day, start), isDone),
      use: (next) => update((p) => made(p, next)),
      isDone,
    };
  }, [kind, readySetup, isDone, choices, count, sceneInUse, today, update, stored, event.event_date, event.start_time]);

  const eventPlace = useMemo(() => ({ name: event.location_name, address: event.location_address }), [event.location_name, event.location_address]);
  const putPlaceOnInvitation = useCallback(
    async (venue: VenueOption) => {
      try {
        // Typed, not picked from Google's suggestions, so it has no map place of its own.
        const saved = await run<{ change?: PendingChange | null } | undefined>(
          "events.updateEventSettings",
          eventId,
          form({ locationName: venue.name, locationAddress: venue.address, locationPlaceId: "", notifyGuests: "ask" }),
        );
        if (saved?.change) setChange(saved.change);
        else showToast({ message: `${venue.name} is on the invitation`, icon: "check" });
      } catch (e) {
        showToast({ message: "Not saved", detail: errorMessage(e), icon: "error" });
      }
    },
    [eventId, run],
  );
  const applyScene = useCallback(
    async (scene: string) => {
      try {
        await run("eventPlanning.putSceneOnInvitation", eventId, scene);
        showToast({ message: "The design is on the invitation", icon: "check" });
      } catch (e) {
        showToast({ message: "Not changed", detail: errorMessage(e), icon: "error" });
      }
    },
    [eventId, run],
  );
  const uploadPicture = useCallback((asset: ImagePickerAsset) => uploadEventImage(eventId, asset), [eventId]);

  const eventName = event.title;
  const eventDate = event.event_date;
  const eventWhen = eventDate ? [formatEventDate(eventDate), formatEventTime(event)].filter(Boolean).join(" · ") : null;
  const startTime = event.start_time ? event.start_time.slice(0, 5) : null;
  const endTime = event.end_time ? event.end_time.slice(0, 5) : null;
  // What the tab shows: dates and times from the party's own, and to-dos the event has done already.
  const plan = useMemo(() => {
    const onDay = planOnDay(stored, eventDate, startTime);
    return isDone ? withDone(onDay, isDone) : onDay;
  }, [stored, eventDate, startTime, isDone]);

  const value = useMemo<PlanContextValue>(() => {
    const people = page.people;
    const me = hostKey(data.viewerId);
    const nameOf = (key: PersonKey) => people[key] ?? (/^(host|guest):/.test(key) ? "Someone" : key);
    return {
      plan,
      stored,
      update,
      eventId,
      hosts: data.hosts.map((host) => hostKey(host.userId)),
      me,
      canEdit,
      guests: data.guests.map((guest) => ({ key: guestKey(guest.id), name: people[guestKey(guest.id)] ?? guest.name })),
      nameOf,
      label: (key) => (key === me ? "Me" : nameOf(key)),
      count,
      today,
      eventName,
      eventWhen,
      eventDate,
      startTime,
      endTime,
      signupRows: (data.signupSheet?.rows ?? []).map((row) => ({
        id: row.id,
        label: row.label,
        needed: row.needed,
        names: row.claims.map((claim) => claim.name),
        removal: removalNotice(row.claims),
      })),
      filter,
      setFilter,
      askRemove: ({ title, description, confirmLabel = "Remove", onConfirm }) =>
        Alert.alert(title, description, [
          { text: "Keep it", style: "cancel" },
          { text: confirmLabel, style: "destructive", onPress: onConfirm },
        ]),
      ready,
      status,
      section,
      opened,
      go,
      arrival,
      clearArrival,
      reveal: revealView,
      eventPlace,
      // These change the event, which takes a host who can edit it.
      putPlaceOnInvitation: canChangeInvitation ? putPlaceOnInvitation : null,
      sceneInUse,
      applyScene: canChangeInvitation ? applyScene : null,
      uploadPicture,
    };
  }, [canChangeInvitation, eventPlace, putPlaceOnInvitation, sceneInUse, applyScene, uploadPicture, section, opened, go, arrival, clearArrival, revealView, plan, stored, update, eventId, data.viewerId, data.hosts, data.guests, data.signupSheet, page.people, canEdit, count, today, eventName, eventWhen, eventDate, startTime, endTime, filter, ready, status]);

  return (
    <PlanContext.Provider value={value}>
      {children}
      {change ? <ChangeNoticeDialog visible eventId={eventId} change={change} onDone={() => setChange(null)} /> : null}
    </PlanContext.Provider>
  );
}

/** The plan has nothing on it yet and the event has a ready-made one, so the tab offers it first. */
export function useStarting(): boolean {
  const { ready, stored } = usePlan();
  return ready !== null && isEmptyPlan(stored);
}

// ── Who has what ─────────────────────────────────────────────

/** The person a filter is for, or null. */
export const filterPerson = (filter: ListFilter): PersonKey | null => (filter.startsWith("who:") ? filter.slice("who:".length) : null);

/** Whether the filter shows something, from who has it and whether it still needs someone. */
export function shownBy(filter: ListFilter, who: PersonKey[], needsSomeone: boolean): boolean {
  const person = filterPerson(filter);
  return person ? who.includes(person) : filter === "open" ? needsSomeone : true;
}

/** What a list says when the filter leaves nothing in it. `none` is for a list with nothing at all. */
export function useEmptyText(none: string): string {
  const { filter, me, label } = usePlan();
  const person = filterPerson(filter);
  if (person) return person === me ? "Nothing here is yours." : `Nothing here is for ${shortName(person, label(person))}.`;
  return filter === "open" ? "Everything has someone." : none;
}

/** Everyone the filter can pick: the viewer, the hosts and anyone named on the plan. */
export function useFilterPeople(): PersonKey[] {
  const { plan, hosts, me, filter } = usePlan();
  const chosen = filterPerson(filter);
  return [...new Set([me, ...hosts, ...planPeople(plan), ...(chosen ? [chosen] : [])])];
}

// ── The sign-up sheet ────────────────────────────────────────

/** The sign-up sheet's row for something guests were asked for. */
export function signupFor(item: Pick<Supply | Todo, "askGuests" | "signupItemId">, rows: PlanSignupRow[]) {
  return item.askGuests && item.signupItemId ? rows.find((row) => row.id === item.signupItemId) : undefined;
}

/** What removing something says about its row on the sign-up sheet, or "". */
export function signupGoes(row: PlanSignupRow | undefined, asked: boolean): string {
  if (row && row.names.length > 0) {
    return `It comes off the sign-up sheet too. ${row.names.join(", ")} signed up for it. ${row.removal ?? "They'll get an email."}`;
  }
  return asked ? "It comes off the sign-up sheet too." : "";
}

/** Stops asking guests for something, asking first when someone signed up for it. */
export function useStopAsking() {
  const { askRemove } = usePlan();
  return (label: string, signup: PlanSignupRow | undefined, apply: () => void) => {
    if (!signup || signup.names.length === 0) return apply();
    askRemove({
      title: `Stop asking guests for "${label}"?`,
      description: signupGoes(signup, true),
      confirmLabel: "Stop asking",
      onConfirm: apply,
    });
  };
}
