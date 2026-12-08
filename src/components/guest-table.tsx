"use client";

import { Fragment, useState } from "react";
import { ArrowDown, ArrowUp, ChevronRight, Eye, Mail, Pencil, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { GuestTagChip } from "@/components/guest-tags";
import { GuestFollowButton, type FollowActions } from "@/components/follow-button";
import { RSVP_LABELS, type EventGuest } from "@/lib/events";
import { RSVP_STATUS_STYLES } from "@/lib/rsvp-status-styles";
import { goingMembers, isHousehold, membersLine, storedMembers } from "@/lib/households";
import { hostMembers, moreEmailsLabel } from "@/lib/family-emails";
import { emailLabel } from "@/lib/guest-emails";
import { formatPhone } from "@/lib/text-invites";
import { initialsFor } from "@/lib/initials";
import { partyEmailCount, partyEmailsLine, partyLine, partyNames, storedParty } from "@/lib/rsvp-party";
import { guestPartyLimitNote } from "@/lib/events";
import { answerLines, storedAnswers, type RsvpQuestion } from "@/lib/rsvp-questions";
import { tagsOf, type GuestTag } from "@/lib/guest-tags";
import { STOPPED_LABEL, bounceNote } from "@/lib/email-bounces";
import { EMAIL_OPEN_HINT, SEEN_LABELS, guestTimeline } from "@/lib/guest-opens";
import { sendKindLabel, type EventSendSummary, type SendKind } from "@/lib/event-sends";
import {
  SEND_CELL_LABELS,
  guestProgress,
  lastSent,
  peopleText,
  sendCell,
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

/** Every step so far with its date, for the Email cell's tooltip. */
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

// The further a guest got, the stronger the dot. A bounce stands out.
const TONE_DOTS: Record<ProgressTone, string> = {
  strong: "bg-brand-solid",
  medium: "bg-fg-brand-secondary",
  light: "bg-utility-brand-200",
  outline: "ring-1 ring-inset ring-fg-quaternary",
  error: "bg-error-solid",
  done: "bg-mint-500",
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
const LABELLED = "max-md:before:mr-1.5 max-md:before:font-medium max-md:before:text-tertiary max-md:before:content-[attr(data-label)]";

export interface GuestTableProps {
  guests: EventGuest[];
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
 * The host's guest list as a table: one row per invitation, a family's people
 * under it when opened. Its Emails view swaps the answer columns for one per
 * email the host sent (src/lib/guest-table.ts).
 */
export function GuestTable({
  guests,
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
  const [open, setOpen] = useState<Set<string>>(new Set());
  const answers = view === "answers";
  // Only the columns some guest has something in.
  const showSignups = answers && Boolean(signups) && guests.some((g) => (signups?.[g.id] ?? []).length > 0);
  const showExchange = answers && hasExchange;
  const showTags = answers && tags.length > 0 && guests.some((g) => tagsOf(g, tags).length > 0);
  const showNotes = answers && guests.some((g) => g.rsvp_note);
  const answerColumns = answers ? questions.filter((q) => guests.some((g) => storedAnswers(g.answers)[q.id] !== undefined)) : [];
  const toggle = (id: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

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
                <SortHeading label="People" sortKey="people" sort={sort} onSort={onSort} />
                <SortHeading label="Last sent" sortKey="sent" sort={sort} onSort={onSort} />
                <SortHeading label="Email" sortKey="email" sort={sort} onSort={onSort} />
                {answerColumns.map((q) => (
                  <PlainHeading key={q.id} className="max-w-48">
                    <span className="line-clamp-2">{q.label}</span>
                  </PlainHeading>
                ))}
                {showSignups && <PlainHeading>Signed up for</PlainHeading>}
                {showExchange && <PlainHeading>Gift exchange</PlainHeading>}
                {showTags && <PlainHeading>Tags</PlainHeading>}
                {showNotes && <PlainHeading>Note</PlainHeading>}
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
          {guests.map((guest) => {
            const members = storedMembers(guest.members);
            const family = isHousehold(members);
            const expanded = family && open.has(guest.id);
            const coming = guest.rsvp_status === "yes" || guest.rsvp_status === "maybe" || guest.rsvp_status === "waitlist";
            const party = storedParty(guest.party);
            const sent = lastSent(guest);
            const progress = guestProgress(guest, SEEN_LABELS, STOPPED_LABEL);
            const more = moreEmailsLabel(hostMembers(guest.members), partyEmailCount(party));
            const lines = coming
              ? answerLines(
                  questions,
                  storedAnswers(guest.answers),
                  guest.name,
                  goingMembers(members).map((m) => m.name),
                  Array.isArray(guest.party) ? partyNames(party) : null,
                )
              : [];
            const isSelected = selected.has(guest.id);
            const main = selecting
              ? () => onSelect(guest.id, !isSelected)
              : onOpen
                ? () => onOpen(guest.id)
                : undefined;
            return (
              <Fragment key={guest.id}>
                <tr
                  className={cx(
                    "relative border-b border-secondary last:border-b-0 max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-4 max-md:gap-y-1.5 max-md:rounded-xl max-md:border max-md:p-3",
                    main && "cursor-pointer hover:bg-primary_hover",
                    isSelected && "bg-brand-primary hover:bg-brand-primary",
                    expanded && "border-b-0",
                  )}
                >
                  {selecting && (
                    <td className={cx(CELL, "w-10 max-md:order-first")}>
                      <Checkbox
                        aria-label={`Select ${guest.name}`}
                        size="md"
                        isSelected={isSelected}
                        onChange={(on) => onSelect(guest.id, on)}
                        className="card-action max-sm:p-1"
                      />
                    </td>
                  )}
                  <td className={cx(CELL, "max-md:w-full")}>
                    <div className="flex items-start gap-3">
                      <span
                        aria-hidden="true"
                        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary"
                      >
                        {family ? <Users className="size-4" /> : initialsFor(guest.name)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {main ? (
                            <button
                              type="button"
                              onClick={main}
                              className="card-link cursor-pointer text-left font-medium text-primary"
                            >
                              {guest.name}
                            </button>
                          ) : (
                            <span className="font-medium text-primary">{guest.name}</span>
                          )}
                          {family && (
                            <button
                              type="button"
                              aria-expanded={expanded}
                              aria-label={`${expanded ? "Hide" : "Show"} ${guest.name}'s people`}
                              onClick={() => toggle(guest.id)}
                              className="card-action inline-flex cursor-pointer items-center gap-0.5 rounded px-1 text-xs font-medium text-tertiary outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-brand-solid"
                            >
                              <ChevronRight aria-hidden="true" className={cx("size-3.5 transition-transform", expanded && "rotate-90")} />
                              {members.length}
                            </button>
                          )}
                        </div>
                        <p className="truncate text-xs text-tertiary">
                          {emailLabel(guest)}
                          {more ? ` ${more}` : ""}
                          {guest.phone ? ` · ${formatPhone(guest.phone)}` : ""}
                          {guestPartyLimitNote(guest.max_party_size) ? ` · ${guestPartyLimitNote(guest.max_party_size)}` : ""}
                        </p>
                        {family && !expanded && <p className="text-xs text-secondary">{membersLine(members, guest.rsvp_status)}</p>}
                        {!family && coming && partyLine(party) && <p className="text-xs text-secondary">{partyLine(party)}</p>}
                        {coming && partyEmailsLine(party, family ? goingMembers(members).length : 1) && (
                          <p className="text-xs break-words text-tertiary">{partyEmailsLine(party, family ? goingMembers(members).length : 1)}</p>
                        )}
                      </div>
                    </div>
                  </td>
                  {answers ? (
                    <>
                      <td className={cx(CELL, "whitespace-nowrap")}>
                        <span className={cx("rounded-full px-2 py-0.5 text-xs font-medium", RSVP_STATUS_STYLES[guest.rsvp_status])}>
                          {RSVP_LABELS[guest.rsvp_status]}
                        </span>
                      </td>
                      <td className={cx(CELL, LABELLED, "whitespace-nowrap text-secondary")} data-label="People">
                        {peopleText(guest, family ? members.length : 1, askKids)}
                      </td>
                      <td className={cx(CELL, LABELLED, "whitespace-nowrap")} data-label="Last sent">
                        <span className={cx(sent.none ? "text-tertiary" : "text-primary")}>{sent.label}</span>
                        {sent.at && <span className="text-tertiary md:block md:text-xs"> {shortDate(sent.at)}</span>}
                      </td>
                      <td className={cx(CELL, "whitespace-nowrap")} title={progressTitle(guest)}>
                        {progress && (
                          <span className={cx("inline-flex items-center gap-1.5", progress.tone === "error" ? "font-medium text-error-primary" : "text-secondary")}>
                            <Dot className={TONE_DOTS[progress.tone]} />
                            {progress.label}
                            {progress.at && <span className="text-tertiary">{shortDate(progress.at)}</span>}
                          </span>
                        )}
                      </td>
                      {answerColumns.map((q) => {
                        const value = lines.find((line) => line.label === q.label)?.value;
                        return (
                          <td key={q.id} className={cx(CELL, LABELLED, "max-w-56 text-secondary")} data-label={q.label}>
                            {value && <span className="line-clamp-2" title={value}>{value}</span>}
                          </td>
                        );
                      })}
                      {showSignups && (
                        <td className={cx(CELL, LABELLED, "max-w-56 text-secondary")} data-label="Signed up for">
                          {(signups?.[guest.id] ?? []).length > 0 ? (signups?.[guest.id] ?? []).join(" · ") : null}
                        </td>
                      )}
                      {showExchange && (
                        <td className={cx(CELL, "whitespace-nowrap text-secondary")}>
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
                        <td className={CELL}>
                          {tagsOf(guest, tags).length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {tagsOf(guest, tags).map((tag) => (
                                <GuestTagChip key={tag.id} name={tag.name} />
                              ))}
                            </div>
                          ) : null}
                        </td>
                      )}
                      {showNotes && (
                        <td className={cx(CELL, "max-w-64 text-secondary")}>
                          {guest.rsvp_note ? (
                            <span className="line-clamp-2 whitespace-pre-line" title={guest.rsvp_note}>
                              “{guest.rsvp_note}”
                            </span>
                          ) : null}
                        </td>
                      )}
                    </>
                  ) : (
                    <>
                      {sends.map((send) => {
                        const cell = sendCell(send, guest.id);
                        const label = send.automatic ? "Auto reminder" : sendKindLabel(send.kind as SendKind);
                        return (
                          <td key={send.id} className={cx(CELL, LABELLED, "whitespace-nowrap")} data-label={cell ? `${label}:` : undefined}>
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
                      <td className={cx(CELL, "whitespace-nowrap")}>
                        <span className={cx("rounded-full px-2 py-0.5 text-xs font-medium", RSVP_STATUS_STYLES[guest.rsvp_status])}>
                          {RSVP_LABELS[guest.rsvp_status]}
                        </span>
                      </td>
                    </>
                  )}
                  <td className={cx(CELL, "w-px whitespace-nowrap max-md:absolute max-md:top-2 max-md:right-2")}>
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
                      {onOpen && !selecting && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={onlyLook ? `See ${guest.name}` : `Edit ${guest.name}`}
                          onClick={() => onOpen(guest.id)}
                          className="card-action"
                        >
                          {onlyLook ? <Eye className="size-4" /> : <Pencil className="size-4" />}
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
                {expanded &&
                  hostMembers(guest.members).map((member, index, all) => (
                    <tr
                      key={`${guest.id}:${member.id}`}
                      className={cx(
                        "bg-secondary_subtle text-sm max-md:-mt-3 max-md:flex max-md:gap-3 max-md:border-x max-md:px-3 max-md:py-1.5 max-md:first:rounded-t-none",
                        index === all.length - 1 ? "border-b border-secondary max-md:rounded-b-xl max-md:border-b" : "",
                      )}
                    >
                      {selecting && <td className="max-md:hidden" />}
                      <td className="py-1.5 pr-3 pl-14 max-md:p-0 max-md:pl-11">
                        <span className="text-secondary">{member.name}</span>
                        {member.kid && <span className="text-tertiary"> · kid</span>}
                        {member.email && <span className="block truncate text-xs text-tertiary">{member.email}</span>}
                      </td>
                      {answers ? (
                        <td className="px-3 py-1.5 text-xs font-medium whitespace-nowrap max-md:p-0">
                          {member.going === true ? (
                            <span className="text-mint-800 dark:text-mint-300">Going</span>
                          ) : member.going === false && coming ? (
                            <span className="text-tertiary">Not going</span>
                          ) : null}
                        </td>
                      ) : null}
                      <td colSpan={99} className="max-md:hidden" />
                    </tr>
                  ))}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
