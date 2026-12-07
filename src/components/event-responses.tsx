"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { SegmentedControl } from "@/components/segmented-control";
import { TightSelect } from "@/components/ui/tight-select";
import type { RsvpQuestion } from "@/lib/rsvp-questions";
import {
  RESPONSE_AUDIENCES,
  answeredText,
  groupShare,
  guestResponses,
  questionResponses,
  respondingGuests,
  reviewedQuestions,
  type QuestionResponses,
  type Responder,
  type ResponseAudience,
  type ResponseGroup,
  type ResponseGuest,
} from "@/lib/rsvp-responses";
import { cx } from "@/lib/utils/cx";

type View = "question" | "guest";

const VIEWS: { value: View; label: string }[] = [
  { value: "question", label: "By question" },
  { value: "guest", label: "By guest" },
];

/** How many short answers show before "Show all". */
const SHORT_LIST = 5;

/**
 * The guests' answers to the RSVP questions, on the event's Guests tab
 * (src/lib/rsvp-responses.ts). By question shows how many gave each answer,
 * and who, on a click. By guest shows each guest's answers side by side.
 * Clicking a name opens that guest's details, when `onOpenGuest` is given.
 */
export function EventResponses({
  questions,
  guests,
  onOpenGuest,
}: {
  questions: RsvpQuestion[];
  guests: ResponseGuest[];
  onOpenGuest?: (guestId: string) => void;
}) {
  const [view, setView] = useState<View>("question");
  const [audience, setAudience] = useState<ResponseAudience>("yes");
  const shown = reviewedQuestions(questions);
  const anyMaybe = guests.some((g) => g.rsvp_status === "maybe");
  if (shown.length === 0 || respondingGuests(guests, "yes_maybe").length === 0) return null;
  const counted = respondingGuests(guests, audience);

  return (
    <section aria-labelledby="responses-heading" className="rounded-xl border border-secondary">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-secondary p-4">
        <h2 id="responses-heading" className="mr-auto font-semibold text-primary">
          Responses
        </h2>
        {anyMaybe && (
          <TightSelect ariaLabel="Whose answers" value={audience} onChange={setAudience} options={RESPONSE_AUDIENCES} />
        )}
        <SegmentedControl label="View" hideLabel options={VIEWS} value={view} onChange={setView} className="w-56" />
      </div>
      {counted.length === 0 ? (
        <p className="p-4 text-sm text-tertiary">Nobody&rsquo;s going yet.</p>
      ) : view === "question" ? (
        <ul className="divide-y divide-secondary">
          {questionResponses(questions, guests, audience).map((responses) => (
            <li key={responses.question.id} className="p-4">
              <QuestionBlock responses={responses} onOpenGuest={onOpenGuest} />
            </li>
          ))}
        </ul>
      ) : (
        <GuestTable questions={shown} rows={guestResponses(questions, guests, audience)} onOpenGuest={onOpenGuest} />
      )}
    </section>
  );
}

/** One question: its answers with how many gave each, and who on a click. */
function QuestionBlock({
  responses,
  onOpenGuest,
}: {
  responses: QuestionResponses;
  onOpenGuest?: (guestId: string) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const { question, groups, unanswered } = responses;
  const choice = question.type !== "text";
  const listed = choice || showAll ? groups : groups.slice(0, SHORT_LIST);
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="font-medium text-primary">{question.label}</h3>
        <p className="text-sm text-tertiary">{answeredText(responses)}</p>
      </div>
      {groups.length === 0 && !choice ? (
        <p className="mt-2 text-sm text-tertiary">No answers yet.</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-1">
          {listed.map((group) => (
            <li key={group.answer}>
              <AnswerRow
                label={group.own ? `Other: ${group.answer}` : group.answer}
                people={group.people}
                share={groupShare(group, responses)}
                bar={choice}
                onOpenGuest={onOpenGuest}
              />
            </li>
          ))}
          {unanswered.length > 0 && (
            <li>
              <AnswerRow label="No answer" people={unanswered} quiet onOpenGuest={onOpenGuest} />
            </li>
          )}
        </ul>
      )}
      {!choice && groups.length > SHORT_LIST && (
        <button
          type="button"
          onClick={() => setShowAll(!showAll)}
          className="mt-2 cursor-pointer text-sm font-medium text-brand-tertiary hover:underline max-sm:min-h-11"
        >
          {showAll ? "Show fewer" : `Show all ${groups.length} answers`}
        </button>
      )}
    </div>
  );
}

/** An answer, how many gave it, and a bar for their share. Opens to list who gave it. */
function AnswerRow({
  label,
  people,
  share = 0,
  bar = false,
  quiet = false,
  onOpenGuest,
}: {
  label: string;
  people: ResponseGroup["people"];
  share?: number;
  bar?: boolean;
  quiet?: boolean;
  onOpenGuest?: (guestId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const count = people.length;
  return (
    <div>
      <button
        type="button"
        aria-expanded={count > 0 ? open : undefined}
        disabled={count === 0}
        onClick={() => setOpen(!open)}
        className="relative flex min-h-10 w-full cursor-pointer items-center gap-2 overflow-hidden rounded-lg px-3 py-2 text-left text-sm outline-none hover:bg-primary_hover focus-visible:ring-2 focus-visible:ring-brand-solid disabled:cursor-default disabled:hover:bg-transparent"
      >
        {bar && (
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 rounded-lg bg-brand-primary"
            style={{ width: `${share}%` }}
          />
        )}
        <span className={cx("relative min-w-0 flex-1 break-words", quiet ? "text-tertiary" : "text-primary")}>{label}</span>
        <span className={cx("relative shrink-0 font-semibold tabular-nums", count === 0 ? "text-quaternary" : "text-primary")}>
          {count}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cx("relative size-4 shrink-0 text-tertiary transition-transform", open && "rotate-180", count === 0 && "invisible")}
        />
      </button>
      {open && count > 0 && <PeopleList people={people} onOpenGuest={onOpenGuest} />}
    </div>
  );
}

/** Who gave an answer. Each name opens the guest's details. */
function PeopleList({ people, onOpenGuest }: { people: Responder[]; onOpenGuest?: (guestId: string) => void }) {
  return (
    <ul className="flex flex-wrap gap-1.5 px-3 pt-1 pb-2">
      {people.map((who, i) => (
        <li key={`${who.guestId}:${who.person ?? ""}:${i}`}>
          {onOpenGuest ? (
            <button
              type="button"
              onClick={() => onOpenGuest(who.guestId)}
              className="cursor-pointer rounded-full bg-secondary px-2.5 py-1 text-sm text-secondary outline-none hover:bg-primary_hover hover:text-primary focus-visible:ring-2 focus-visible:ring-brand-solid"
            >
              <PersonName who={who} />
            </button>
          ) : (
            <span className="inline-block rounded-full bg-secondary px-2.5 py-1 text-sm text-secondary">
              <PersonName who={who} />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function PersonName({ who }: { who: Responder }) {
  return who.person ? (
    <>
      {who.person} <span className="text-tertiary">· {who.guestName}</span>
    </>
  ) : (
    <>{who.guestName}</>
  );
}

/** Each guest's answers, one row each, one column for each question. */
function GuestTable({
  questions,
  rows,
  onOpenGuest,
}: {
  questions: RsvpQuestion[];
  rows: ReturnType<typeof guestResponses>;
  onOpenGuest?: (guestId: string) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-max text-left text-sm">
        <thead>
          <tr className="border-b border-secondary">
            <th scope="col" className="sticky left-0 bg-primary px-4 py-2 font-medium text-tertiary">
              Guest
            </th>
            {questions.map((q) => (
              <th key={q.id} scope="col" className="max-w-56 px-4 py-2 font-medium text-tertiary">
                {q.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-secondary">
          {rows.map((row) => (
            <tr key={row.guestId} className="align-top">
              <th scope="row" className="sticky left-0 bg-primary px-4 py-2 font-medium text-primary">
                {onOpenGuest ? (
                  <button
                    type="button"
                    onClick={() => onOpenGuest(row.guestId)}
                    className="cursor-pointer text-left outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand-solid"
                  >
                    {row.guestName}
                  </button>
                ) : (
                  row.guestName
                )}
                {row.rsvp_status === "maybe" && <span className="block text-xs font-normal text-tertiary">Maybe</span>}
              </th>
              {questions.map((q) => (
                <td key={q.id} className="max-w-56 px-4 py-2 text-secondary">
                  {row.cells[q.id].map((cell, i) => (
                    <p key={i} className="break-words">
                      {cell.person && <span className="text-tertiary">{cell.person}: </span>}
                      {cell.value || <span className="text-quaternary">—</span>}
                    </p>
                  ))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
