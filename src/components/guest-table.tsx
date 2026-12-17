"use client";

import Link from "next/link";
import { Fragment, useId, useRef, useState, type ReactNode } from "react";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, GripVertical, Lock, Mail, MessageCircle, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { GuestTagChip } from "@/components/guest-tags";
import { CELL_DOTS, Dot } from "@/components/send-dot";
import { PhotoAskLine } from "@/components/photo-ask-line";
import { GuestFollowButton, type FollowActions } from "@/components/follow-button";
import { RSVP_LABELS, type EventGuest } from "@/lib/events";
import { RSVP_STATUS_STYLES } from "@/lib/rsvp-status-styles";
import { familiesTogether, familyOf, householdKey, householdName } from "@/lib/households";
import { emailLabel } from "@/lib/guest-emails";
import { formatPhone } from "@/lib/text-invites";
import { initialsFor } from "@/lib/initials";
import { guestPartyLimitNote } from "@/lib/events";
import { answerLines, storedAnswers, type RsvpQuestion } from "@/lib/rsvp-questions";
import { tagsOf, type GuestTag } from "@/lib/guest-tags";
import { MESSAGE_SOURCE_LABELS, messageOf, type GuestMessage } from "@/lib/guest-messages";
import { STOPPED_LABEL, bounceNote } from "@/lib/email-bounces";
import { EMAIL_OPEN_HINT, SEEN_LABELS, guestTimeline } from "@/lib/guest-opens";
import { sendKindLabel, type EventSendSummary, type SendKind } from "@/lib/event-sends";
import {
  SEND_CELL_LABELS,
  familySendCell,
  familySharedFacts,
  guestProgress,
  lastSent,
  type FamilySharedFacts,
  type ProgressTone,
  type SendCell,
  type Sort,
  type SortKey,
} from "@/lib/guest-table";
import { firstAndMore } from "@/lib/guest-density";
import { dropTargetIn, type DropTarget } from "@/lib/manual-order";
import { cx } from "@/lib/utils/cx";

export type GuestTableView = "answers" | "emails";

function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** Every step so far with its date, for the RSVP cell's tooltip. */
function progressTitle(guest: EventGuest): string | undefined {
  const steps = guestTimeline(guest).map((step) => `${step.label} ${shortDate(step.at)}`);
  if (guest.first_opened_at && guest.last_opened_at && shortDate(guest.last_opened_at) !== shortDate(guest.first_opened_at)) {
    steps.push(`Last viewed ${shortDate(guest.last_opened_at)}`);
  }
  if (guest.rsvp_status === "pending" && guest.email_opened_at && !guest.first_opened_at) steps.push(EMAIL_OPEN_HINT);
  if (guest.email_bounced_at) {
    const note = bounceNote(guest);
    if (note) steps.push(note);
  }
  return steps.length > 0 ? steps.join("\n") : undefined;
}

/**
 * The message a guest or family left with their RSVP, or else their newest
 * comment (src/lib/guest-messages.ts), with a lock when only the hosts see it.
 */
function GuestMessageView({ message, compact = false }: { message: GuestMessage | null; compact?: boolean }) {
  if (!message) return null;
  const label = MESSAGE_SOURCE_LABELS[message.from];
  const Icon = message.from === "note" ? Lock : MessageCircle;
  return (
    <span className={cx("flex items-start gap-1.5", compact && "items-center")}>
      <Icon aria-hidden="true" className={cx("mt-0.5 size-3.5 shrink-0 text-fg-quaternary", compact && "mt-0")} />
      <span className="sr-only">{label}:</span>
      <span className={compact ? "line-clamp-1" : "line-clamp-2 whitespace-pre-line"} title={`${message.text}\n\n${label}`}>
        “{message.text}”
      </span>
    </span>
  );
}

// The further a guest got, the stronger the dot. A bounce stands out.
const TONE_DOTS: Record<ProgressTone, string> = {
  strong: "bg-brand-solid",
  medium: "bg-fg-brand-secondary",
  light: "bg-utility-brand-200",
  outline: "ring-1 ring-inset ring-fg-quaternary",
  error: "bg-error-solid",
};

/** A compact row's tags: the first, and how many more, with all of them in the tooltip. */
function CompactTags({ names }: { names: string[] }) {
  const { first, more } = firstAndMore(names);
  if (!first) return null;
  return (
    <span className="flex items-center gap-1 whitespace-nowrap" title={names.join(" · ")}>
      <GuestTagChip name={first} />
      {more > 0 && (
        <span className="text-xs text-tertiary">
          +{more}
          <span className="sr-only"> more: {names.slice(1).join(", ")}</span>
        </span>
      )}
    </span>
  );
}

/** A column heading that sorts the table. */
function SortHeading({
  label,
  sortKey,
  sort,
  onSort,
  className,
}: {
  label: string;
  sortKey: SortKey;
  sort: Sort | null;
  onSort: (key: SortKey) => void;
  className?: string;
}) {
  const active = sort?.key === sortKey;
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
      className={cx("px-3 py-2.5 text-left text-xs font-semibold whitespace-nowrap text-tertiary in-data-compact:py-1.5", className)}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cx(
          "inline-flex cursor-pointer items-center gap-1 rounded outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-brand-solid",
          active && "text-primary",
        )}
      >
        {label}
        {active && (sort.dir === "asc" ? <ArrowUp aria-hidden="true" className="size-3" /> : <ArrowDown aria-hidden="true" className="size-3" />)}
      </button>
    </th>
  );
}

function PlainHeading({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <th scope="col" className={cx("px-3 py-2.5 text-left text-xs font-semibold text-tertiary in-data-compact:py-1.5", className)}>
      {children}
    </th>
  );
}

// Guest stays narrow, so a guest's RSVP sits beside their name. It's 288px, and
// grows to 320px when someone's email line needs the room. Every other
// column has a width too, except the one that takes the spare room: Message,
// or the buttons at the end when no guest left one.
const GUEST_WIDTH = "md:w-72 md:max-w-80";
const COMPACT_GUEST_WIDTH = "md:w-60 md:max-w-72";
const ANSWER_WIDTH = "md:w-48 md:max-w-56";
const MESSAGE_WIDTH = "md:min-w-56";

// On a phone the table turns into a card per guest: each row is a block, and
// each cell that has a label shows it in front of its value.
const CELL = "px-3 py-2.5 align-middle max-md:block max-md:p-0 max-md:empty:hidden";
const FAMILY_CELL = "px-3 pt-3 pb-1.5 align-middle max-md:block max-md:p-0 max-md:text-xs max-md:empty:hidden";
const LABELLED = "max-md:before:mr-1.5 max-md:before:font-medium max-md:before:text-tertiary max-md:before:content-[attr(data-label)]";

// Compact rows: one line per guest, with no avatar or contact line. On a phone
// the cards become one list, with the name, the RSVP and, in the Emails view,
// how each email went. The rest is a tap away, in the guest's details.
const COMPACT_CELL = "px-3 py-1 align-middle max-md:hidden";
const COMPACT_FAMILY_CELL = "px-3 pt-1.5 pb-0.5 align-middle max-md:hidden";
const COMPACT_SHOWN_CELL = "px-3 py-1 align-middle max-md:block max-md:shrink-0 max-md:p-0";

// ── Dragging rows into order ─────────────────────────────────
//
// With `reorder`, the host drags a family by its name row, a guest on their
// own by their row, and a family's people inside it by their rows. A mouse
// drag starts once the pointer moves; on a phone, hold first. The keyboard
// uses the grip button at the start of the row (Space, arrows, Space).
// Each family, or guest on their own, is its own <tbody>, so the family's
// rows move together.

type SortableDrag = Pick<ReturnType<typeof useSortable>, "listeners" | "attributes" | "setActivatorNodeRef"> & {
  label: string;
};

/** Hold this long on a touch screen before a drag starts. */
const TOUCH_HOLD_MS = 250;

/** What a draggable row needs on its <tr>: the pointer listeners and the guard against the click a drag ends with. */
function rowDragProps(drag: SortableDrag | null, justDragged: React.RefObject<boolean>): React.HTMLAttributes<HTMLTableRowElement> {
  if (!drag) return {};
  const { onKeyDown: _keys, ...pointer } = drag.listeners ?? {};
  return {
    ...(pointer as React.HTMLAttributes<HTMLTableRowElement>),
    onClickCapture: (event) => {
      if (justDragged.current) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    // The browser's own drag of a link would take over.
    onDragStart: (event) => event.preventDefault(),
    // A long press on a phone would otherwise open the link menu.
    onContextMenu: (event) => {
      if (window.matchMedia("(pointer: coarse)").matches) event.preventDefault();
    },
  };
}

/**
 * A click anywhere on a guest's row opens the guest, or picks them while
 * selecting. The name's own click layer (`card-link`) only covers its cell,
 * so the other cells keep their tooltips. The row's buttons, links and
 * checkbox do their own thing, and so does a dialog one of them opened, whose
 * clicks React also sends here.
 */
function rowClick(main: (() => void) | undefined): React.MouseEventHandler<HTMLTableRowElement> | undefined {
  if (!main) return undefined;
  return (event) => {
    const target = event.target as Element;
    if (!event.currentTarget.contains(target) || target.closest("button, a, input, label")) return;
    main();
  };
}

/** The grip at the start of a draggable row: shows on hover, and is the keyboard's way to move it. */
function DragGrip({ drag }: { drag: SortableDrag | null }) {
  if (!drag) return null;
  const { onKeyDown } = drag.listeners ?? {};
  return (
    <button
      type="button"
      ref={drag.setActivatorNodeRef}
      {...drag.attributes}
      onKeyDown={onKeyDown as React.KeyboardEventHandler<HTMLButtonElement> | undefined}
      aria-label={`Move ${drag.label}`}
      className="absolute top-1/2 left-0 z-[2] -translate-y-1/2 cursor-grab rounded text-fg-quaternary opacity-0 outline-none group-hover/row:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-brand-solid max-md:sr-only"
    >
      <GripVertical aria-hidden="true" className="size-3" />
    </button>
  );
}

/** A family, or a guest on their own: one <tbody> that drags as a whole. */
function GuestUnit({
  id,
  label,
  disabled,
  acceptsDrop,
  compact,
  children,
}: {
  id: string;
  label: string;
  disabled: boolean;
  compact: boolean;
  /** Off while one of a family's people is being moved inside it. */
  acceptsDrop: boolean;
  children: (drag: SortableDrag | null) => ReactNode;
}) {
  const { attributes, listeners, setActivatorNodeRef, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled: disabled ? true : { draggable: false, droppable: !acceptsDrop },
  });
  return (
    <tbody
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cx(
        "max-md:flex max-md:flex-col md:[&:last-child>tr:last-child]:border-b-0",
        compact ? "max-md:[&:last-child>tr:last-child]:border-b-0" : "max-md:gap-3",
        !disabled && "touch-manipulation pointer-coarse:select-none [-webkit-touch-callout:none]",
        isDragging && "relative z-10 bg-primary opacity-90 shadow-lg",
      )}
    >
      {children(disabled ? null : { attributes, listeners, setActivatorNodeRef, label })}
    </tbody>
  );
}

/** One of a family's people, dragged into a new place in the family. */
function MemberRow({
  id,
  label,
  acceptsDrop,
  className,
  justDragged,
  onClick,
  children,
}: {
  id: string;
  label: string;
  acceptsDrop: boolean;
  className: string;
  justDragged: React.RefObject<boolean>;
  onClick?: React.MouseEventHandler<HTMLTableRowElement>;
  children: (drag: SortableDrag | null) => ReactNode;
}) {
  const { attributes, listeners, setActivatorNodeRef, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled: { draggable: false, droppable: !acceptsDrop },
  });
  const drag = { attributes, listeners, setActivatorNodeRef, label };
  return (
    <tr
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...rowDragProps(drag, justDragged)}
      onClick={onClick}
      className={cx(className, isDragging && "z-10 bg-primary opacity-90 shadow-lg")}
    >
      {children(drag)}
    </tr>
  );
}

/** Saves where a host dropped a row. The page shows the move at once and puts it back if it doesn't save. */
export interface GuestReorder {
  /** Moves a guest's whole family, or the guest alone, before or after another guest's family. */
  moveFamily: (guestId: string, target: DropTarget) => void;
  /** Moves one of a family's people inside the family. */
  moveInFamily: (guestId: string, target: DropTarget) => void;
}

const UNIT = "unit:";

export interface GuestTableProps {
  /** The guests to show, filtered and sorted. */
  guests: EventGuest[];
  /** Every guest on the event, for naming each family. Defaults to `guests`. */
  everyone?: EventGuest[];
  /** Keep families together under a family header row, even when sorted. */
  groupFamilies?: boolean;
  /** One short line per guest, to scroll a long list quickly. */
  compact?: boolean;
  view: GuestTableView;
  sort: Sort | null;
  onSort: (key: SortKey) => void;
  /** The sends that get a column in the Emails view (gridSends), oldest first. */
  sends: EventSendSummary[];
  askKids: boolean;
  questions: RsvpQuestion[];
  signups?: Record<string, string[]>;
  hasExchange: boolean;
  everyoneGives: boolean;
  tags: GuestTag[];
  followActions?: FollowActions;
  /** Opens a guest's details. Left out for a co-host who can only view. */
  onOpen?: (guestId: string) => void;
  /**
   * Whether the viewer can change this guest, so their row opens and can be
   * picked. A co-host who can only add guests changes the ones they added.
   */
  canChange?: (guest: EventGuest) => boolean;
  /** On the support page: the details are only to look at, and there's no follow button. */
  onlyLook?: boolean;
  /** Writes to one guest. Left out where the guest can't be emailed. */
  onMessage?: (guest: EventGuest) => void;
  canMessage: (guest: EventGuest) => boolean;
  selecting: boolean;
  selected: Set<string>;
  onSelect: (guestId: string, on: boolean) => void;
  /**
   * Lets the host drag rows into order. Left out while a sort shows another
   * order, families aren't grouped, guests are being picked, or the viewer
   * can't change the list.
   */
  reorder?: GuestReorder;
}

/**
 * The host's guest list as a table: one row per person. With `groupFamilies`,
 * a family's people sit together under a line with the family's name
 * (src/lib/households.ts), even when sorted; otherwise rows are flat and each
 * person says which family they're in. Its Emails view swaps the answer columns
 * for one per email the host sent (src/lib/guest-table.ts). With `compact`,
 * each person is one short line in either view.
 */
export function GuestTable({
  guests: shown,
  everyone,
  groupFamilies = true,
  compact = false,
  view,
  sort,
  onSort,
  sends,
  askKids,
  questions,
  signups,
  hasExchange,
  everyoneGives,
  tags,
  followActions,
  onOpen,
  canChange = () => true,
  onlyLook = false,
  onMessage,
  canMessage,
  selecting,
  selected,
  onSelect,
  reorder,
}: GuestTableProps) {
  const all = everyone ?? shown;
  const cell = compact ? COMPACT_CELL : CELL;
  const shownCell = compact ? COMPACT_SHOWN_CELL : CELL;
  const familyCell = compact ? COMPACT_FAMILY_CELL : FAMILY_CELL;
  const clamp = compact ? "line-clamp-1" : "line-clamp-2";
  // With groupFamilies, keep each family's people contiguous under its header.
  const guests = groupFamilies ? familiesTogether(shown) : shown;
  const familyOfGuest = (guest: EventGuest) => (guest.household_id ? familyOf(guest, all) : [guest]);
  const answers = view === "answers";
  // Only the columns some guest has something in.
  const showSignups = answers && Boolean(signups) && guests.some((g) => (signups?.[g.id] ?? []).length > 0);
  const showExchange = answers && hasExchange;
  const showTags = answers && tags.length > 0 && guests.some((g) => tagsOf(g, tags).length > 0);
  const showMessages = answers && guests.some((g) => messageOf(g));
  const answerColumns = answers ? questions.filter((q) => guests.some((g) => storedAnswers(g.answers)[q.id] !== undefined)) : [];

  // Single RSVP-wide values (once-per-RSVP answers, a family-wide signup or
  // message) lift onto the family's tree header row when families are grouped,
  // so they show once for the whole family instead of repeating or hiding on one person.
  const familyFactsByKey = new Map<string, FamilySharedFacts>();
  if (groupFamilies && answers) {
    const visibleByKey = new Map<string, EventGuest[]>();
    for (const guest of guests) {
      if (familyOfGuest(guest).length < 2) continue;
      const key = householdKey(guest);
      const list = visibleByKey.get(key);
      if (list) list.push(guest);
      else visibleByKey.set(key, [guest]);
    }
    for (const [key, members] of visibleByKey) {
      familyFactsByKey.set(key, familySharedFacts(members, answerColumns, showSignups ? signups : undefined));
    }
  }

  // Each family, or guest on their own, in the order shown: the rows that move together.
  const units: EventGuest[][] = [];
  for (const guest of guests) {
    const last = units[units.length - 1];
    if (groupFamilies && last && householdKey(last[0]) === householdKey(guest)) last.push(guest);
    else units.push([guest]);
  }
  const unitIds = units.map((unit) => UNIT + householdKey(unit[0]));
  const unitLabel = (unit: EventGuest[]) =>
    groupFamilies && familyOfGuest(unit[0]).length >= 2 ? householdName(familyOfGuest(unit[0])) : unit[0].name;
  const labelOf = (id: string) => {
    if (id.startsWith(UNIT)) {
      const unit = units[unitIds.indexOf(id)];
      return unit ? unitLabel(unit) : "guest";
    }
    return guests.find((g) => g.id === id)?.name ?? "guest";
  };

  // dnd-kit numbers its screen reader notes. A fixed id keeps the server's and the browser's the same.
  const contextId = useId();
  // What's being dragged: a family (or a guest on their own), or one of a family's people.
  const [active, setActive] = useState<{ type: "unit" } | { type: "member"; family: string } | null>(null);
  // A mouse drag ends with a click on the row it dropped. That click mustn't open the guest.
  const justDragged = useRef(false);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: TOUCH_HOLD_MS, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragStart = ({ active: dragged }: DragStartEvent) => {
    const id = String(dragged.id);
    if (id.startsWith(UNIT)) setActive({ type: "unit" });
    else {
      const guest = guests.find((g) => g.id === id);
      if (guest) setActive({ type: "member", family: householdKey(guest) });
    }
  };

  const finish = () => {
    setActive(null);
    justDragged.current = true;
    setTimeout(() => {
      justDragged.current = false;
    }, 0);
  };

  const onDragEnd = ({ active: dragged, over }: DragEndEvent) => {
    finish();
    if (!reorder || !over) return;
    const id = String(dragged.id);
    const overId = String(over.id);
    if (id === overId) return;
    if (id.startsWith(UNIT)) {
      const from = unitIds.indexOf(id);
      const to = unitIds.indexOf(overId);
      if (from < 0 || to < 0) return;
      const target = dropTargetIn(arrayMove(unitIds, from, to), id);
      // The server takes any guest in a family to name it.
      const guestIn = (unitId: string) => units[unitIds.indexOf(unitId)][0].id;
      reorder.moveFamily(
        guestIn(id),
        "before" in target ? { before: guestIn(target.before) } : "after" in target ? { after: guestIn(target.after) } : target,
      );
      return;
    }
    const guest = guests.find((g) => g.id === id);
    if (!guest) return;
    const family = guests.filter((g) => householdKey(g) === householdKey(guest)).map((g) => g.id);
    const from = family.indexOf(id);
    const to = family.indexOf(overId);
    if (from < 0 || to < 0) return;
    reorder.moveInFamily(id, dropTargetIn(arrayMove(family, from, to), id));
  };

  const indexOf = new Map(guests.map((guest, index) => [guest.id, index]));
  const renderGuest = (guest: EventGuest, unitDrag: SortableDrag | null, memberDrag: boolean) => {
    const index = indexOf.get(guest.id) ?? 0;
    const family = familyOfGuest(guest);
    const inFamily = family.length >= 2;
    const inFamilyTree = groupFamilies && inFamily;
    const familyKey = householdKey(guest);
    // The first of a family's people on the list starts it with the family's name.
    const startsFamily = inFamilyTree && guests.findIndex((g) => householdKey(g) === familyKey) === index;
    const lastOfFamily =
      inFamilyTree && guests[index + 1] && householdKey(guests[index + 1]) === familyKey ? false : true;
    const familyFacts = inFamilyTree ? familyFactsByKey.get(familyKey) : undefined;
    const familyRowPad = inFamilyTree && !compact ? (lastOfFamily ? "md:pt-2 md:pb-3" : "md:py-2") : undefined;
    const coming = guest.rsvp_status === "yes" || guest.rsvp_status === "maybe" || guest.rsvp_status === "waitlist";
    const sent = lastSent(guest);
    const progress = guestProgress(guest, SEEN_LABELS, STOPPED_LABEL, all);
    const lines = coming ? answerLines(questions, storedAnswers(guest.answers)) : [];
    const memberSignups = inFamilyTree && familyFacts?.signups ? [] : (signups?.[guest.id] ?? []);
    const memberMessage = inFamilyTree && familyFacts?.message ? null : messageOf(guest);
    const changeable = canChange(guest);
    const details = guest.unnamed
      ? `Added by their family · ${onOpen && changeable && !onlyLook ? "add their details" : "no details yet"}`
      : [emailLabel(guest), guest.phone ? formatPhone(guest.phone) : "", guestPartyLimitNote(guest.max_party_size, inFamily) ?? ""]
          .filter(Boolean)
          .join(" · ");
    const isSelected = selected.has(guest.id);
    const main = !changeable
      ? undefined
      : selecting
        ? () => onSelect(guest.id, !isSelected)
        : onOpen
          ? () => onOpen(guest.id)
          : undefined;
    return (
      <Fragment key={guest.id}>
        {startsFamily && (
          <tr
            {...rowDragProps(unitDrag, justDragged)}
            className={cx(
              "group/row max-md:flex max-md:flex-wrap max-md:items-center",
              compact
                ? "max-md:border-b max-md:border-secondary max-md:bg-secondary_subtle max-md:px-3 max-md:py-1.5"
                : "max-md:-mb-1.5 max-md:gap-x-3 max-md:gap-y-1 max-md:border-0 max-md:bg-transparent",
              unitDrag && "md:cursor-grab",
            )}
          >
            {selecting && <td className="w-10 max-md:hidden" />}
            <td
              colSpan={answers ? 3 : sends.length + 3}
              className="px-3 align-middle md:relative md:h-px md:py-0 max-md:w-full max-md:p-0"
            >
              <DragGrip drag={unitDrag} />
              <div className={cx("relative flex items-center md:h-full", compact ? "md:pt-1.5 md:pb-0.5" : "md:pt-3 md:pb-1.5")}>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 bottom-0 left-2 border-l-[1.5px] border-primary max-md:hidden"
                />
                <span className="relative z-10 inline-flex items-center gap-1.5 rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-secondary ring-1 ring-inset ring-secondary max-md:bg-transparent max-md:p-0 max-md:text-tertiary max-md:ring-0">
                  <Users aria-hidden="true" className="size-3.5 text-tertiary" />
                  {householdName(family)} · {family.length} people
                </span>
              </div>
            </td>
            {answers && (
              <>
                {answerColumns.map((q) => {
                  const value = familyFacts?.answers[q.id];
                  return (
                    <td
                      key={q.id}
                      className={cx(familyCell, LABELLED, "max-w-56 text-secondary")}
                      data-label={q.label}
                    >
                      {value && (
                        <span className={clamp} title={value}>
                          {value}
                        </span>
                      )}
                    </td>
                  );
                })}
                {showSignups && (
                  <td
                    className={cx(familyCell, LABELLED, "max-w-56 text-secondary")}
                    data-label="Signed up for"
                  >
                    {familyFacts?.signups ? (
                      <span className={cx(compact && clamp)} title={compact ? familyFacts.signups.join(" · ") : undefined}>
                        {familyFacts.signups.join(" · ")}
                      </span>
                    ) : null}
                  </td>
                )}
                {showExchange && <td className="max-md:hidden" />}
                {showTags && <td className="max-md:hidden" />}
                {showMessages && (
                  <td className={cx(familyCell, MESSAGE_WIDTH, "text-secondary")}>
                    <GuestMessageView message={familyFacts?.message ?? null} compact={compact} />
                  </td>
                )}
                <td className="max-md:hidden" />
              </>
            )}
          </tr>
        )}
        {(() => {
          const rowClass = cx(
            "group/row relative border-b border-secondary max-md:flex max-md:items-center",
            compact
              ? cx(
                  "max-md:min-h-11 max-md:gap-x-3 max-md:gap-y-1 max-md:px-3 max-md:py-1.5 md:h-8",
                  !answers && "max-md:flex-wrap",
                  // Set in from the family's name, so the next guest on their own doesn't look like one of them.
                  inFamilyTree && "max-md:pl-8",
                )
              : "max-md:flex-wrap max-md:gap-x-4 max-md:gap-y-1.5 max-md:rounded-xl max-md:border max-md:p-3",
            main && "cursor-pointer hover:bg-primary_hover",
            isSelected && "bg-brand-primary hover:bg-brand-primary",
            // The line between a family's people starts under the name, clear of the connectors.
            inFamilyTree &&
              !lastOfFamily &&
              cx(
                "md:border-b-0 md:after:pointer-events-none md:after:absolute md:after:right-0 md:after:bottom-0 md:after:border-b md:after:border-tertiary",
                selecting ? "md:after:left-32" : "md:after:left-21",
              ),
          );
          // A guest on their own drags with their whole row; a family's people move inside the family.
          const ownDrag = inFamilyTree ? null : unitDrag;
          const cells = (drag: SortableDrag | null) => (
            <>
              {selecting && (
                <td className={cx(shownCell, "w-10 max-md:order-first", compact && "max-md:w-auto", familyRowPad)}>
                  {changeable && (
                    <Checkbox
                      aria-label={`Select ${guest.name}`}
                      size="md"
                      isSelected={isSelected}
                      onChange={(on) => onSelect(guest.id, on)}
                      className="card-action max-sm:p-1"
                    />
                  )}
                </td>
              )}
              <td
                className={cx(
                  shownCell,
                  compact
                    ? cx("max-md:min-w-0 max-md:flex-1 max-md:shrink", !answers && "max-md:basis-[calc(100%-9rem)]")
                    : "max-md:w-full",
                  compact ? COMPACT_GUEST_WIDTH : GUEST_WIDTH,
                  "md:relative",
                  inFamilyTree && "md:h-px md:py-0",
                )}
              >
                <DragGrip drag={drag} />
                <div className={cx(inFamilyTree && "md:flex md:h-full md:items-stretch")}>
                  {inFamilyTree && (
                    <span aria-hidden="true" className="relative w-7 shrink-0 max-md:hidden">
                      {lastOfFamily ? (
                        <span className="pointer-events-none absolute top-0 left-2 h-[calc(50%-1px)] w-3.5 rounded-bl-[7px] border-b-[1.5px] border-l-[1.5px] border-primary" />
                      ) : (
                        <>
                          <span className="pointer-events-none absolute top-0 bottom-0 left-2 border-l-[1.5px] border-primary" />
                          <span className="pointer-events-none absolute top-1/2 left-2 w-3.5 border-t-[1.5px] border-primary" />
                        </>
                      )}
                    </span>
                  )}
                  <div
                    className={cx("flex min-w-0 flex-1 items-start gap-3", inFamilyTree && "md:self-center", familyRowPad)}
                    title={compact ? details || undefined : undefined}
                  >
                    {!compact && (
                      <span
                        aria-hidden="true"
                        className={cx(
                          "flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                          guest.unnamed ? "border border-dashed border-primary text-quaternary" : "bg-secondary text-secondary",
                        )}
                      >
                        {guest.unnamed ? "?" : initialsFor(guest.name)}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {main ? (
                          <button
                            type="button"
                            onClick={main}
                            // The whole row opens the guest, so it needs no button of its own.
                            aria-label={selecting ? undefined : `See ${guest.name}`}
                            className={cx(
                              "card-link cursor-pointer text-left font-medium",
                              compact && "truncate",
                              guest.unnamed ? "text-tertiary italic" : "text-primary",
                            )}
                          >
                            {guest.name}
                          </button>
                        ) : guest.follow ? (
                          // A guest this co-host can't change has no details to open, so the name opens the profile.
                          <Link href={guest.follow.path} className={cx("font-medium text-primary underline decoration-current/40 underline-offset-3 hover:decoration-current", compact && "truncate")}>
                            {guest.name}
                          </Link>
                        ) : (
                          <span className={cx("font-medium", compact && "truncate", guest.unnamed ? "text-tertiary italic" : "text-primary")}>{guest.name}</span>
                        )}
                        {guest.is_kid && <span className="rounded-full bg-secondary px-1.5 text-xs font-medium text-tertiary">Child</span>}
                        {compact && !groupFamilies && inFamily && (
                          <span className="min-w-0 flex-1 truncate text-xs text-tertiary">{householdName(family)}</span>
                        )}
                      </div>
                      {!compact && (
                        <p className="truncate text-xs text-tertiary" title={details}>
                          {details}
                        </p>
                      )}
                      {!compact && !groupFamilies && inFamily && <p className="truncate text-xs text-secondary">{householdName(family)}</p>}
                    </div>
                  </div>
                </div>
              </td>
              {answers ? (
                <>
                  <td className={cx(shownCell, "whitespace-nowrap", familyRowPad)} title={progress?.detail ?? progressTitle(guest)}>
                    {/* The answer, then how far a guest who hasn't replied got, or a bounce. */}
                    <div className={cx("flex items-center", compact ? "gap-x-2 max-md:flex-row-reverse" : "gap-x-3 gap-y-1 md:flex-col md:items-start")}>
                      <span className={cx("rounded-full px-2 py-0.5 text-xs font-medium", RSVP_STATUS_STYLES[guest.rsvp_status])}>
                        {RSVP_LABELS[guest.rsvp_status]}
                      </span>
                      {progress && (
                        <span
                          className={cx(
                            "inline-flex items-center gap-1.5 text-xs",
                            progress.tone === "error" ? "font-medium text-error-primary" : "text-secondary",
                            // A phone's line only has room for what went wrong.
                            compact && progress.tone !== "error" && "max-md:hidden",
                          )}
                        >
                          <Dot className={TONE_DOTS[progress.tone]} />
                          {progress.label}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className={cx(cell, LABELLED, "whitespace-nowrap", familyRowPad)} data-label="Last sent">
                    <span className={cx(sent.none ? "text-tertiary" : "text-primary")}>{sent.label}</span>
                    {sent.at && <span className={cx("text-tertiary", !compact && "md:block md:text-xs")}> {shortDate(sent.at)}</span>}
                  </td>
                  {answerColumns.map((q) => {
                    const value = inFamilyTree && familyFacts?.answers[q.id] ? undefined : lines.find((line) => line.label === q.label)?.value;
                    return (
                      <td key={q.id} className={cx(cell, LABELLED, "max-w-56 text-secondary", familyRowPad)} data-label={q.label}>
                        {value && <span className={clamp} title={value}>{value}</span>}
                      </td>
                    );
                  })}
                  {showSignups && (
                    <td className={cx(cell, LABELLED, "max-w-56 text-secondary", familyRowPad)} data-label="Signed up for">
                      {memberSignups.length > 0 ? (
                        <span className={cx(compact && clamp)} title={compact ? memberSignups.join(" · ") : undefined}>
                          {memberSignups.join(" · ")}
                        </span>
                      ) : null}
                    </td>
                  )}
                  {showExchange && (
                    <td className={cx(cell, "whitespace-nowrap text-secondary", familyRowPad)}>
                      {guest.in_exchange
                        ? everyoneGives
                          ? guest.wishlist_url
                            ? "Wishlist added"
                            : "No wishlist yet"
                          : `In${guest.wishlist_url || guest.gift_ideas ? " · wishlist added" : ""}`
                        : null}
                    </td>
                  )}
                  {showTags && (
                    <td className={cx(cell, familyRowPad)}>
                      {compact ? (
                        <CompactTags names={tagsOf(guest, tags).map((tag) => tag.name)} />
                      ) : tagsOf(guest, tags).length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {tagsOf(guest, tags).map((tag) => (
                            <GuestTagChip key={tag.id} name={tag.name} />
                          ))}
                        </div>
                      ) : null}
                    </td>
                  )}
                  {showMessages && (
                    <td className={cx(cell, MESSAGE_WIDTH, "text-secondary", familyRowPad)}>
                      <GuestMessageView message={memberMessage} compact={compact} />
                    </td>
                  )}
            </>
          ) : (
            <>
              {sends.map((send) => {
                // Someone with no address shows how the family member's email went (src/lib/guest-table.ts).
                const { cell: went, via } = familySendCell(send, guest, all);
                const label = send.automatic ? "Auto reminder" : sendKindLabel(send.kind as SendKind);
                return (
                  <td key={send.id} className={cx(shownCell, LABELLED, "whitespace-nowrap", compact && cx("max-md:order-2 max-md:text-xs", !went && "max-md:hidden"), familyRowPad)} data-label={went ? `${label}:` : undefined}>
                    {went ? (
                      <span className={cx("inline-flex items-center gap-1.5", went === "bounced" ? "font-medium text-error-primary" : "text-secondary")}>
                        <Dot className={CELL_DOTS[went]} />
                        {SEND_CELL_LABELS[went]}
                        {via && <span className="text-xs font-normal text-tertiary">{via}</span>}
                      </span>
                    ) : (
                      <span className="text-quaternary max-md:hidden">—</span>
                    )}
                  </td>
                );
              })}
              <td className={cx(shownCell, "whitespace-nowrap", compact && "max-md:order-1", familyRowPad)}>
                <span className={cx("rounded-full px-2 py-0.5 text-xs font-medium", RSVP_STATUS_STYLES[guest.rsvp_status])}>
                  {RSVP_LABELS[guest.rsvp_status]}
                </span>
              </td>
            </>
          )}
          <td
            className={cx(
              cell,
              showMessages && "w-px",
              "whitespace-nowrap",
              // Compact rows on a phone have no room for these. Message is in the guest's details.
              compact ? "py-0.5" : "max-md:absolute max-md:top-2 max-md:right-2",
              familyRowPad,
            )}
          >
            <div className="flex items-center justify-end gap-0.5">
              {/* A guest with a Regibee account this host may be shown (src/lib/guest-follow-rules.ts). */}
              {guest.follow && !onlyLook && !selecting && (
                <span className="card-action">
                  <GuestFollowButton
                    key={`${guest.follow.publicId}:${guest.follow.state}`}
                    publicId={guest.follow.publicId}
                    name={guest.name}
                    state={guest.follow.state}
                    followsYou={guest.follow.followsYou}
                    photoAskSpot="guest-list"
                    size={compact ? "xs" : "sm"}
                    {...followActions}
                  />
                </span>
              )}
              {onMessage && canMessage(guest) && !selecting && (
                <Button
                  variant="ghost"
                  size={compact ? "icon-xs" : "icon-sm"}
                  aria-label={`Message ${guest.name}`}
                  onClick={() => onMessage(guest)}
                  className="card-action"
                >
                  <Mail className={compact ? "size-3.5" : "size-4"} />
                </Button>
              )}
            </div>
          </td>
            </>
          );
          return memberDrag ? (
            <MemberRow
              id={guest.id}
              label={guest.name}
              acceptsDrop={active?.type === "member" && active.family === familyKey}
              className={rowClass}
              justDragged={justDragged}
              onClick={rowClick(main)}
            >
              {cells}
            </MemberRow>
          ) : (
            <tr {...rowDragProps(ownDrag, justDragged)} onClick={rowClick(main)} className={rowClass}>
              {cells(ownDrag)}
            </tr>
          );
        })()}
      </Fragment>
    );
  };

  return (
    <>
    <PhotoAskLine spot="guest-list" className="mt-4" />
    <div
      data-compact={compact || undefined}
      className={cx(
        "mt-4 md:overflow-x-auto md:rounded-xl md:border md:border-secondary",
        compact && "max-md:overflow-hidden max-md:rounded-xl max-md:border max-md:border-secondary",
      )}
    >
      <DndContext
        id={contextId}
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={finish}
        accessibility={{
          screenReaderInstructions: {
            draggable:
              "To move this, press Space or Enter. Move it with the arrow keys, then press Space or Enter again to drop it, or Escape to cancel.",
          },
          announcements: {
            onDragStart: ({ active: a }) => `Picked up ${labelOf(String(a.id))}.`,
            onDragOver: ({ active: a, over }) => (over ? `${labelOf(String(a.id))} is next to ${labelOf(String(over.id))}.` : undefined),
            onDragEnd: ({ active: a }) => `Dropped ${labelOf(String(a.id))}.`,
            onDragCancel: ({ active: a }) => `Put ${labelOf(String(a.id))} back where it was.`,
          },
        }}
      >
        <table className={cx("w-full border-collapse text-sm max-md:flex max-md:flex-col", !compact && "max-md:gap-3")}>
          <thead className="bg-secondary_subtle max-md:hidden">
            <tr className="border-b border-secondary">
              {selecting && <th scope="col" className="w-10 px-3"><span className="sr-only">Select</span></th>}
              <SortHeading label="Guest" sortKey="name" sort={sort} onSort={onSort} className={cx("min-w-56", compact ? COMPACT_GUEST_WIDTH : GUEST_WIDTH)} />
              {answers ? (
                <>
                  {/* Wider in compact rows, where the RSVP and how far they got share a line, and so do the email and its date. */}
                  <SortHeading label="RSVP" sortKey="rsvp" sort={sort} onSort={onSort} className={compact ? "md:w-60" : "md:w-40"} />
                  <SortHeading label="Last sent" sortKey="sent" sort={sort} onSort={onSort} className={compact ? "md:w-44" : "md:w-36"} />
                  {answerColumns.map((q) => (
                    <PlainHeading key={q.id} className={ANSWER_WIDTH}>
                      <span className="line-clamp-2">{q.label}</span>
                    </PlainHeading>
                  ))}
                  {showSignups && <PlainHeading className={ANSWER_WIDTH}>Signed up for</PlainHeading>}
                  {showExchange && <PlainHeading className="md:w-40">Gift exchange</PlainHeading>}
                  {showTags && <PlainHeading className="md:w-48">Tags</PlainHeading>}
                  {showMessages && <PlainHeading className={MESSAGE_WIDTH}>Message</PlainHeading>}
                </>
              ) : (
                <>
                  {sends.map((send) => (
                    <PlainHeading key={send.id} className="min-w-32 md:w-40">
                      <span className="block text-primary">
                        {send.automatic ? "Auto reminder" : sendKindLabel(send.kind as SendKind)}
                      </span>
                      <span className="block font-medium whitespace-nowrap">
                        {send.status === "sent" && send.sentAt ? shortDate(send.sentAt) : send.sendAt ? `${shortDate(send.sendAt)} · scheduled` : "Sending"}
                      </span>
                    </PlainHeading>
                  ))}
                  <SortHeading label="RSVP" sortKey="rsvp" sort={sort} onSort={onSort} className="md:w-40" />
                </>
              )}
              <th scope="col" className={cx("px-3", showMessages && "w-px")}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <SortableContext items={unitIds} strategy={verticalListSortingStrategy} disabled={!reorder}>
            {units.map((unit) => {
              const key = householdKey(unit[0]);
              const familyRows = groupFamilies && familyOfGuest(unit[0]).length >= 2;
              const memberIds = familyRows ? unit.map((g) => g.id) : [];
              const memberDrag = Boolean(reorder) && memberIds.length >= 2;
              return (
                <GuestUnit
                  key={key}
                  id={UNIT + key}
                  label={unitLabel(unit)}
                  disabled={!reorder}
                  compact={compact}
                  acceptsDrop={active?.type !== "member"}
                >
                  {(unitDrag) => (
                    <SortableContext items={memberIds} strategy={verticalListSortingStrategy} disabled={!memberDrag}>
                      {unit.map((guest) => renderGuest(guest, unitDrag, memberDrag))}
                    </SortableContext>
                  )}
                </GuestUnit>
              );
            })}
          </SortableContext>
        </table>
      </DndContext>
    </div>
    </>
  );
}
