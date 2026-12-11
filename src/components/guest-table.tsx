"use client";

import { Fragment, useState } from "react";
import { ArrowDown, ArrowUp, Lock, Mail, MessageCircle, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { GuestTagChip } from "@/components/guest-tags";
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
  familySharedFacts,
  guestProgress,
  lastSent,
  sendCell,
  type FamilySharedFacts,
  type ProgressTone,
  type SendCell,
  type Sort,
  type SortKey,
} from "@/lib/guest-table";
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
function GuestMessageView({ message }: { message: GuestMessage | null }) {
  if (!message) return null;
  const label = MESSAGE_SOURCE_LABELS[message.from];
  const Icon = message.from === "note" ? Lock : MessageCircle;
  return (
    <span className="flex items-start gap-1.5">
      <Icon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-fg-quaternary" />
      <span className="sr-only">{label}:</span>
      <span className="line-clamp-2 whitespace-pre-line" title={`${message.text}\n\n${label}`}>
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

const CELL_DOTS: Record<Exclude<SendCell, null>, string> = {
  opened: "bg-fg-brand-secondary",
  delivered: "bg-utility-brand-200",
  sent: "ring-1 ring-inset ring-fg-quaternary",
  bounced: "bg-error-solid rounded-[3px]",
  skipped: "border border-dashed border-fg-quaternary",
  scheduled: "ring-2 ring-inset ring-fg-brand-secondary",
};

function Dot({ className }: { className: string }) {
  return <span aria-hidden="true" className={cx("inline-block size-2.5 shrink-0 rounded-full", className)} />;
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
      className={cx("px-3 py-2.5 text-left text-xs font-semibold whitespace-nowrap text-tertiary", className)}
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
    <th scope="col" className={cx("px-3 py-2.5 text-left text-xs font-semibold text-tertiary", className)}>
      {children}
    </th>
  );
}

// On a phone the table turns into a card per guest: each row is a block, and
// each cell that has a label shows it in front of its value.
const CELL = "px-3 py-2.5 align-middle max-md:block max-md:p-0 max-md:empty:hidden";
const FAMILY_CELL = "px-3 pt-3 pb-1.5 align-middle max-md:block max-md:p-0 max-md:text-xs max-md:empty:hidden";
const LABELLED = "max-md:before:mr-1.5 max-md:before:font-medium max-md:before:text-tertiary max-md:before:content-[attr(data-label)]";

export interface GuestTableProps {
  /** The guests to show, filtered and sorted. */
  guests: EventGuest[];
  /** Every guest on the event, for naming each family. Defaults to `guests`. */
  everyone?: EventGuest[];
  /** Keep families together under a family header row, even when sorted. */
  groupFamilies?: boolean;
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
  /** On the support page: the details are only to look at, and there's no follow button. */
  onlyLook?: boolean;
  /** Writes to one guest. Left out where the guest can't be emailed. */
  onMessage?: (guest: EventGuest) => void;
  canMessage: (guest: EventGuest) => boolean;
  selecting: boolean;
  selected: Set<string>;
  onSelect: (guestId: string, on: boolean) => void;
}

/**
 * The host's guest list as a table: one row per person. With `groupFamilies`,
 * a family's people sit together under a line with the family's name
 * (src/lib/households.ts), even when sorted; otherwise rows are flat and each
 * person says which family they're in. Its Emails view swaps the answer columns
 * for one per email the host sent (src/lib/guest-table.ts).
 */
export function GuestTable({
  guests: shown,
  everyone,
  groupFamilies = true,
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
  onlyLook = false,
  onMessage,
  canMessage,
  selecting,
  selected,
  onSelect,
}: GuestTableProps) {
  const all = everyone ?? shown;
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

  return (
    <div className="mt-4 md:overflow-x-auto md:rounded-xl md:border md:border-secondary">
      <table className="w-full border-collapse text-sm max-md:block">
        <thead className="bg-secondary_subtle max-md:hidden">
          <tr className="border-b border-secondary">
            {selecting && <th scope="col" className="w-10 px-3"><span className="sr-only">Select</span></th>}
            <SortHeading label="Guest" sortKey="name" sort={sort} onSort={onSort} className="min-w-56" />
            {answers ? (
              <>
                <SortHeading label="RSVP" sortKey="rsvp" sort={sort} onSort={onSort} />
                <SortHeading label="Last sent" sortKey="sent" sort={sort} onSort={onSort} />
                {answerColumns.map((q) => (
                  <PlainHeading key={q.id} className="max-w-48">
                    <span className="line-clamp-2">{q.label}</span>
                  </PlainHeading>
                ))}
                {showSignups && <PlainHeading>Signed up for</PlainHeading>}
                {showExchange && <PlainHeading>Gift exchange</PlainHeading>}
                {showTags && <PlainHeading>Tags</PlainHeading>}
                {showMessages && <PlainHeading>Message</PlainHeading>}
              </>
            ) : (
              <>
                {sends.map((send) => (
                  <PlainHeading key={send.id} className="min-w-32">
                    <span className="block text-primary">
                      {send.automatic ? "Auto reminder" : sendKindLabel(send.kind as SendKind)}
                    </span>
                    <span className="block font-medium whitespace-nowrap">
                      {send.status === "sent" && send.sentAt ? shortDate(send.sentAt) : send.sendAt ? `${shortDate(send.sendAt)} · scheduled` : "Sending"}
                    </span>
                  </PlainHeading>
                ))}
                <SortHeading label="RSVP" sortKey="rsvp" sort={sort} onSort={onSort} />
              </>
            )}
            <th scope="col" className="w-px px-3">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="max-md:flex max-md:flex-col max-md:gap-3">
          {guests.map((guest, index) => {
            const family = familyOfGuest(guest);
            const inFamily = family.length >= 2;
            const inFamilyTree = groupFamilies && inFamily;
            const familyKey = householdKey(guest);
            // The first of a family's people on the list starts it with the family's name.
            const startsFamily = inFamilyTree && guests.findIndex((g) => householdKey(g) === familyKey) === index;
            const lastOfFamily =
              inFamilyTree && guests[index + 1] && householdKey(guests[index + 1]) === familyKey ? false : true;
            const familyFacts = inFamilyTree ? familyFactsByKey.get(familyKey) : undefined;
            const familyRowPad = inFamilyTree ? (lastOfFamily ? "md:pt-2 md:pb-3" : "md:py-2") : undefined;
            const innerDivider = inFamilyTree && !lastOfFamily ? "md:border-b md:border-tertiary" : undefined;
            const coming = guest.rsvp_status === "yes" || guest.rsvp_status === "maybe" || guest.rsvp_status === "waitlist";
            const sent = lastSent(guest);
            const progress = guestProgress(guest, SEEN_LABELS, STOPPED_LABEL);
            const lines = coming ? answerLines(questions, storedAnswers(guest.answers)) : [];
            const memberSignups = inFamilyTree && familyFacts?.signups ? [] : (signups?.[guest.id] ?? []);
            const memberMessage = inFamilyTree && familyFacts?.message ? null : messageOf(guest);
            const isSelected = selected.has(guest.id);
            const main = selecting
              ? () => onSelect(guest.id, !isSelected)
              : onOpen
                ? () => onOpen(guest.id)
                : undefined;
            return (
              <Fragment key={guest.id}>
                {startsFamily && (
                  <tr className="max-md:-mb-1.5 max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:gap-y-1 max-md:border-0 max-md:bg-transparent">
                    {selecting && <td className="w-10 max-md:hidden" />}
                    <td
                      colSpan={answers ? 3 : sends.length + 3}
                      className="px-3 align-middle md:h-px md:py-0 max-md:w-full max-md:p-0"
                    >
                      <div className="relative flex items-center md:h-full md:pt-3 md:pb-1.5">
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
                              className={cx(FAMILY_CELL, LABELLED, "max-w-56 text-secondary")}
                              data-label={q.label}
                            >
                              {value && (
                                <span className="line-clamp-2" title={value}>
                                  {value}
                                </span>
                              )}
                            </td>
                          );
                        })}
                        {showSignups && (
                          <td
                            className={cx(FAMILY_CELL, LABELLED, "max-w-56 text-secondary")}
                            data-label="Signed up for"
                          >
                            {familyFacts?.signups ? familyFacts.signups.join(" · ") : null}
                          </td>
                        )}
                        {showExchange && <td className="max-md:hidden" />}
                        {showTags && <td className="max-md:hidden" />}
                        {showMessages && (
                          <td className={cx(FAMILY_CELL, "max-w-64 text-secondary")}>
                            <GuestMessageView message={familyFacts?.message ?? null} />
                          </td>
                        )}
                        <td className="max-md:hidden" />
                      </>
                    )}
                  </tr>
                )}
                <tr
                  className={cx(
                    "relative border-b border-secondary last:border-b-0 max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-4 max-md:gap-y-1.5 max-md:rounded-xl max-md:border max-md:p-3",
                    main && "cursor-pointer hover:bg-primary_hover",
                    isSelected && "bg-brand-primary hover:bg-brand-primary",
                    inFamilyTree && !lastOfFamily && "md:border-b-0",
                  )}
                >
                  {selecting && (
                    <td className={cx(CELL, "w-10 max-md:order-first", familyRowPad)}>
                      <Checkbox
                        aria-label={`Select ${guest.name}`}
                        size="md"
                        isSelected={isSelected}
                        onChange={(on) => onSelect(guest.id, on)}
                        className="card-action max-sm:p-1"
                      />
                    </td>
                  )}
                  <td className={cx(CELL, "max-md:w-full", inFamilyTree && "md:h-px md:py-0")}>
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
                      <div className={cx("flex min-w-0 flex-1 items-start gap-3", inFamilyTree && "md:self-center", familyRowPad)}>
                        <span
                          aria-hidden="true"
                          className={cx(
                            "flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                            guest.unnamed ? "border border-dashed border-primary text-quaternary" : "bg-secondary text-secondary",
                          )}
                        >
                          {guest.unnamed ? "?" : initialsFor(guest.name)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            {main ? (
                              <button
                                type="button"
                                onClick={main}
                                // The whole row opens the guest, so it needs no button of its own.
                                aria-label={selecting ? undefined : onlyLook ? `See ${guest.name}` : `Edit ${guest.name}`}
                                className={cx(
                                  "card-link cursor-pointer text-left font-medium",
                                  guest.unnamed ? "text-tertiary italic" : "text-primary",
                                )}
                              >
                                {guest.name}
                              </button>
                            ) : (
                              <span className={cx("font-medium", guest.unnamed ? "text-tertiary italic" : "text-primary")}>{guest.name}</span>
                            )}
                            {guest.is_kid && <span className="rounded-full bg-secondary px-1.5 text-xs font-medium text-tertiary">Child</span>}
                          </div>
                          <p className="truncate text-xs text-tertiary">
                            {guest.unnamed
                              ? `Added by their family · ${onOpen && !onlyLook ? "add their details" : "no details yet"}`
                              : [
                                  emailLabel(guest),
                                  guest.phone ? formatPhone(guest.phone) : "",
                                  guestPartyLimitNote(guest.max_party_size) ?? "",
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                          </p>
                          {!groupFamilies && inFamily && <p className="truncate text-xs text-secondary">{householdName(family)}</p>}
                        </div>
                      </div>
                    </div>
                  </td>
                  {answers ? (
                    <>
                      <td className={cx(CELL, "whitespace-nowrap", familyRowPad, innerDivider)} title={progressTitle(guest)}>
                        {/* The answer, then how far a guest who hasn't replied got, or a bounce. */}
                        <div className="flex items-center gap-x-3 gap-y-1 md:flex-col md:items-start">
                          <span className={cx("rounded-full px-2 py-0.5 text-xs font-medium", RSVP_STATUS_STYLES[guest.rsvp_status])}>
                            {RSVP_LABELS[guest.rsvp_status]}
                          </span>
                          {progress && (
                            <span
                              className={cx(
                                "inline-flex items-center gap-1.5 text-xs",
                                progress.tone === "error" ? "font-medium text-error-primary" : "text-secondary",
                              )}
                            >
                              <Dot className={TONE_DOTS[progress.tone]} />
                              {progress.label}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className={cx(CELL, LABELLED, "whitespace-nowrap", familyRowPad, innerDivider)} data-label="Last sent">
                        <span className={cx(sent.none ? "text-tertiary" : "text-primary")}>{sent.label}</span>
                        {sent.at && <span className="text-tertiary md:block md:text-xs"> {shortDate(sent.at)}</span>}
                      </td>
                      {answerColumns.map((q) => {
                        const value = inFamilyTree && familyFacts?.answers[q.id] ? undefined : lines.find((line) => line.label === q.label)?.value;
                        return (
                          <td key={q.id} className={cx(CELL, LABELLED, "max-w-56 text-secondary", familyRowPad, innerDivider)} data-label={q.label}>
                            {value && <span className="line-clamp-2" title={value}>{value}</span>}
                          </td>
                        );
                      })}
                      {showSignups && (
                        <td className={cx(CELL, LABELLED, "max-w-56 text-secondary", familyRowPad, innerDivider)} data-label="Signed up for">
                          {memberSignups.length > 0 ? memberSignups.join(" · ") : null}
                        </td>
                      )}
                      {showExchange && (
                        <td className={cx(CELL, "whitespace-nowrap text-secondary", familyRowPad, innerDivider)}>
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
                        <td className={cx(CELL, familyRowPad, innerDivider)}>
                          {tagsOf(guest, tags).length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {tagsOf(guest, tags).map((tag) => (
                                <GuestTagChip key={tag.id} name={tag.name} />
                              ))}
                            </div>
                          ) : null}
                        </td>
                      )}
                      {showMessages && (
                        <td className={cx(CELL, "max-w-64 text-secondary", familyRowPad, innerDivider)}>
                          <GuestMessageView message={memberMessage} />
                        </td>
                      )}
                    </>
                  ) : (
                    <>
                      {sends.map((send) => {
                        const cell = sendCell(send, guest.id);
                        const label = send.automatic ? "Auto reminder" : sendKindLabel(send.kind as SendKind);
                        return (
                          <td key={send.id} className={cx(CELL, LABELLED, "whitespace-nowrap", familyRowPad, innerDivider)} data-label={cell ? `${label}:` : undefined}>
                            {cell ? (
                              <span className={cx("inline-flex items-center gap-1.5", cell === "bounced" ? "font-medium text-error-primary" : "text-secondary")}>
                                <Dot className={CELL_DOTS[cell]} />
                                {SEND_CELL_LABELS[cell]}
                              </span>
                            ) : (
                              <span className="text-quaternary max-md:hidden">—</span>
                            )}
                          </td>
                        );
                      })}
                      <td className={cx(CELL, "whitespace-nowrap", familyRowPad, innerDivider)}>
                        <span className={cx("rounded-full px-2 py-0.5 text-xs font-medium", RSVP_STATUS_STYLES[guest.rsvp_status])}>
                          {RSVP_LABELS[guest.rsvp_status]}
                        </span>
                      </td>
                    </>
                  )}
                  <td className={cx(CELL, "w-px whitespace-nowrap max-md:absolute max-md:top-2 max-md:right-2", familyRowPad, innerDivider)}>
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
                            {...followActions}
                          />
                        </span>
                      )}
                      {onMessage && canMessage(guest) && !selecting && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Message ${guest.name}`}
                          onClick={() => onMessage(guest)}
                          className="card-action"
                        >
                          <Mail className="size-4" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
