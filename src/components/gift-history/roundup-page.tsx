"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, Heart, Loader2, MessageCircle, Plus, UserPlus, X } from "lucide-react";
import { Input } from "@/components/base/input/input";
import { GiftDialog, GIFT_ACTIONS, WaySwitch, type GiftActions } from "@/components/gift-history/gift-dialog";
import { GiftFaces, faceOf } from "@/components/gift-history/gift-faces";
import { PeoplePicker } from "@/components/gift-history/people-picker";
import { SayThanksDialog, type ThanksActions } from "@/components/gift-thanks";
import { ItemImage } from "@/components/item-image";
import { Button } from "@/components/ui/button";
import { MAY_HAVE_SAVED, answerFrom } from "@/lib/action-answer";
import { finishRoundup, setGiftThanked, setRoundupNothing } from "@/lib/actions/gift-history";
import {
  GIFTS_PATH,
  GIFT_TITLE_MAX,
  asPicked,
  entryName,
  knownPeople,
  nameKey,
  samePick,
  type GiftWay,
  type HistoryGift,
  type PickedPerson,
} from "@/lib/gift-history";
import {
  answeredRows,
  giftsToThank,
  isInRoundup,
  placeRows,
  roundupRows,
  roundupWayLabels,
  rowQuestion,
  rowTokens,
  thanksText,
  type RoundupRow,
} from "@/lib/gift-roundup";
import type { RoundupPageData } from "@/lib/gift-roundup-server";

export interface RoundupActions extends GiftActions {
  nothing: typeof setRoundupNothing;
  finish: typeof finishRoundup;
  thanked: typeof setGiftThanked;
  /** Sends a thank-you by email. */
  thanks?: ThanksActions;
}

const ROUNDUP_ACTIONS: RoundupActions = {
  ...GIFT_ACTIONS,
  nothing: setRoundupNothing,
  finish: finishRoundup,
  thanked: setGiftThanked,
};

type Props = RoundupPageData & {
  /** YYYY-MM-DD. */
  today: string;
  actions?: RoundupActions;
};

/**
 * "Who gave you what this Christmas?": everyone who likely gave the viewer
 * something, with a field for each, and then the thanks. `?step=thanks` is the
 * second half, so the browser's Back button works between them.
 */
export function RoundupPage(props: Props) {
  const thanking = useSearchParams()?.get("step") === "thanks";
  return (
    <div className="ph-no-capture container mx-auto max-w-2xl px-4 pt-4 pb-8">
      {thanking ? <ThanksStep {...props} /> : <FillStep {...props} />}
    </div>
  );
}

const CORNER =
  "inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-lg text-tertiary outline-focus-ring hover:bg-secondary hover:text-secondary focus-visible:outline-2";

function FillStep({ roundup, history, guests, nothing, thanked, today, actions = ROUNDUP_ACTIONS }: Props) {
  const router = useRouter();
  const partner = history.people.find((person) => person.isPartner);
  const [way, setWay] = useState<GiftWay>(roundup.ways[0]);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState("");

  const rows = useMemo(
    () =>
      Object.fromEntries(
        roundup.ways.map((side) => [side, roundupRows({ history, roundup, way: side, guests, nothing })]),
      ) as Partial<Record<GiftWay, RoundupRow[]>>,
    [history, roundup, guests, nothing],
  );
  const words = roundupWayLabels(Boolean(partner));
  const count = (side: GiftWay) => {
    const list = rows[side] ?? [];
    return `${answeredRows(list)} of ${list.length}`;
  };

  const done = async () => {
    setFinishing(true);
    setError("");
    const result = await answerFrom(actions.finish(roundup.key));
    setFinishing(false);
    if (!("success" in result)) return setError(result.error);
    if (giftsToThank(history.gifts, roundup, thanked).length > 0) {
      window.history.pushState(null, "", "?step=thanks");
      window.scrollTo(0, 0);
    } else {
      router.push(GIFTS_PATH);
    }
  };

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <Link href={GIFTS_PATH} aria-label="Close" className={`${CORNER} -ml-2`}>
          <X aria-hidden="true" className="size-5" />
        </Link>
        <h1 className="min-w-0 text-center font-display text-2xl font-bold break-words">{roundup.title}</h1>
        <Button variant="ghost" loading={finishing} onClick={done} className="-mr-2 text-brand-tertiary">
          Done
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-center text-sm text-error-primary">
          {error}
        </p>
      )}
      <div className="mt-4">
        {roundup.ways.length > 1 ? (
          <WaySwitch
            value={way}
            onChange={setWay}
            label="Which gifts"
            labels={{ in: `${words.in} · ${count("in")}`, out: `${words.out} · ${count("out")}` }}
          />
        ) : (
          <p className="text-center text-sm text-tertiary">{count(way)} filled in</p>
        )}
      </div>
      <Side
        key={way}
        way={way}
        rows={rows[way] ?? []}
        roundup={roundup}
        history={history}
        today={today}
        partner={partner ? asPicked(partner) : null}
        actions={actions}
      />
    </>
  );
}

function Side({
  way,
  rows,
  roundup,
  history,
  today,
  partner,
  actions,
}: {
  way: GiftWay;
  rows: RoundupRow[];
  roundup: Props["roundup"];
  history: Props["history"];
  today: string;
  partner: PickedPerson | null;
  actions: RoundupActions;
}) {
  // People added here with "Someone else". Once they have a gift, the server's row for them takes over.
  const [added, setAdded] = useState<RoundupRow[]>([]);
  const all = useMemo(() => {
    const have = new Set(rows.flatMap((row) => rowTokens(row).filter((token) => !token.startsWith("k:"))));
    return [...rows, ...added.filter((row) => !rowTokens(row).some((token) => have.has(token)))];
  }, [rows, added]);

  // Saving a gift can give someone their own row, with a new key and another
  // place in the list. Here each row stays where it was when the page opened.
  const [places, setPlaces] = useState<string[][]>([]);
  const placed = useMemo(() => placeRows(all, places), [all, places]);
  if (JSON.stringify(placed.places) !== JSON.stringify(places)) setPlaces(placed.places);

  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState<HistoryGift | null>(null);
  const [edited, setEdited] = useState<HistoryGift | undefined>();
  const listRef = useRef<HTMLUListElement>(null);

  const addPeople = (people: PickedPerson[]) => {
    if (people.length === 0) return;
    setPicking(false);
    setAdded((before) => [
      ...before,
      { key: `n-${nameKey(people.map((person) => person.name).join(" & "))}`.slice(0, 120), name: entryName(people), people, gifts: [], lastTime: null, nothing: false },
    ]);
  };

  /** Enter in one field goes to the next empty one. */
  const focusNext = (from: HTMLInputElement) => {
    const fields = [...(listRef.current?.querySelectorAll("input") ?? [])];
    fields.slice(fields.indexOf(from) + 1).find((field) => !field.disabled)?.focus();
  };

  return (
    <>
      {placed.rows.length === 0 && (
        <p className="mt-8 text-center text-tertiary">Nobody here yet. Add the first person below.</p>
      )}
      <ul ref={listRef} className="mt-2 divide-y divide-secondary">
        {placed.rows.map(({ place, row }) => (
          <Row
            key={place}
            row={row}
            way={way}
            roundup={roundup}
            partner={partner}
            actions={actions}
            onEdit={(gift) => {
              setEdited(gift);
              setEditing(gift);
            }}
            onNext={focusNext}
          />
        ))}
      </ul>
      <div className="mt-4">
        {picking ? (
          <SomeoneElse history={history} onAdd={addPeople} onCancel={() => setPicking(false)} />
        ) : (
          <Button variant="outline" onClick={() => setPicking(true)}>
            <span className="inline-flex items-center gap-2">
              <UserPlus aria-hidden="true" className="size-4" />
              Someone else
            </span>
          </Button>
        )}
      </div>
      <GiftDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        history={history}
        today={today}
        gift={edited}
        actions={actions}
      />
    </>
  );
}

function SomeoneElse({
  history,
  onAdd,
  onCancel,
}: {
  history: Props["history"];
  onAdd: (people: PickedPerson[]) => void;
  onCancel: () => void;
}) {
  const [people, setPeople] = useState<PickedPerson[]>([]);
  return (
    <div className="space-y-3 rounded-2xl border border-secondary bg-primary p-4 shadow-xs">
      <PeoplePicker value={people} onChange={setPeople} known={knownPeople(history)} label="Who else?" autoFocus />
      <div className="flex gap-2">
        <Button size="sm" disabled={people.length === 0} onClick={() => onAdd(people)}>
          Add
        </Button>
        <Button size="sm" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function Row({
  row,
  way,
  roundup,
  partner,
  actions,
  onEdit,
  onNext,
}: {
  row: RoundupRow;
  way: GiftWay;
  roundup: Props["roundup"];
  partner: PickedPerson | null;
  actions: RoundupActions;
  onEdit: (gift: HistoryGift) => void;
  onNext: (from: HTMLInputElement) => void;
}) {
  const [text, setText] = useState("");
  const [another, setAnother] = useState(false);
  const [busy, setBusy] = useState<"gift" | "nothing" | null>(null);
  const [error, setError] = useState("");
  // Enter saves and then moves on, which also leaves the field. This stops the second save.
  const saving = useRef(false);
  const asks = another || (row.gifts.length === 0 && !row.nothing);

  const save = async () => {
    const title = text.trim();
    if (!title || saving.current) return;
    saving.current = true;
    setBusy("gift");
    setError("");
    const result = await answerFrom(
      actions.save({
        way,
        title,
        note: "",
        occasion: roundup.occasion,
        year: roundup.year,
        month: roundup.month,
        ours: partner && !row.people.some((person) => samePick(person, partner)) ? "both" : "me",
        people: row.people.map(({ id, publicId, name }) => ({ id, publicId, name })),
      }),
      MAY_HAVE_SAVED,
    );
    saving.current = false;
    setBusy(null);
    if (!("success" in result)) return setError(result.error);
    setText("");
    setAnother(false);
  };

  const sayNothing = async (nothing: boolean) => {
    setBusy("nothing");
    setError("");
    const result = await answerFrom(actions.nothing(roundup.key, way, row.key, nothing));
    setBusy(null);
    if (!("success" in result)) setError(result.error);
  };

  return (
    <li className="py-4">
      <div className="flex items-center gap-3">
        <GiftFaces people={row.people.map(faceOf)} />
        <h2 className="min-w-0 flex-1 font-body text-md font-semibold tracking-normal break-words text-primary">{row.name}</h2>
        {row.lastTime && <p className="line-clamp-2 max-w-[45%] text-right text-sm text-tertiary">Last year: {row.lastTime}</p>}
      </div>
      {row.gifts.map((gift) => (
        <div key={gift.id} className="mt-3 flex items-center gap-3">
          <ItemImage imageUrl={gift.imageUrl} title={gift.title} giftArt={gift.giftArt} className="size-14!" />
          <div className="min-w-0 flex-1">
            {gift.source === "noted" ? (
              <button
                type="button"
                onClick={() => onEdit(gift)}
                aria-label={`Edit ${gift.title}`}
                className="cursor-pointer rounded text-left font-medium break-words text-primary outline-focus-ring hover:underline focus-visible:outline-2"
              >
                {gift.title}
              </button>
            ) : (
              <p className="font-medium break-words text-primary">{gift.title}</p>
            )}
            {gift.list && (
              <p className="text-sm break-words text-tertiary">
                {way === "in" ? `From your ${gift.list.isRegistry ? "registry" : "wishlist"}` : gift.list.title}
              </p>
            )}
          </div>
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-mint-700 text-white">
            <Check aria-hidden="true" className="size-4" strokeWidth={3} />
          </span>
        </div>
      ))}
      {asks && (
        <div className="mt-3 flex items-center gap-2">
          <Input
            aria-label={rowQuestion(way, row)}
            placeholder={rowQuestion(way, row)}
            value={text}
            onChange={(next) => {
              setText(next);
              setError("");
            }}
            maxLength={GIFT_TITLE_MAX}
            autoComplete="off"
            enterKeyHint="next"
            autoFocus={another}
            isDisabled={busy === "nothing"}
            className="min-w-0 flex-1"
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              const field = event.currentTarget as HTMLInputElement;
              void save();
              onNext(field);
            }}
            onBlur={() => void save()}
          />
          {busy === "gift" ? (
            <span role="status" className="flex w-20 justify-center text-tertiary">
              <Loader2 aria-hidden="true" className="size-5 animate-spin" />
              <span className="sr-only">Saving</span>
            </span>
          ) : (
            <Button
              variant="ghost"
              className="w-20 text-brand-tertiary"
              loading={busy === "nothing"}
              // Keeps the field from saving half a word on the way here.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => (another ? (setAnother(false), setText("")) : void sayNothing(true))}
            >
              {another ? "Cancel" : "Nothing"}
            </Button>
          )}
        </div>
      )}
      {!asks && (
        <p className="mt-2 flex flex-wrap items-center gap-x-3 text-sm text-tertiary">
          {row.nothing && row.gifts.length === 0 && <span>Nothing this time</span>}
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => (row.nothing && row.gifts.length === 0 ? void sayNothing(false) : setAnother(true))}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded font-medium text-brand-tertiary outline-focus-ring hover:underline focus-visible:outline-2"
          >
            <Plus aria-hidden="true" className="size-4" />
            {row.gifts.length > 0 ? "Another gift" : "Add a gift"}
          </button>
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-error-primary">
          {error}
        </p>
      )}
    </li>
  );
}

const LINK_BUTTON =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold text-secondary outline-focus-ring ring-1 ring-primary ring-inset hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2";

function ThanksStep({ roundup, history, thanked, actions = ROUNDUP_ACTIONS }: Props) {
  const router = useRouter();
  const [thanking, setThanking] = useState<HistoryGift | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const todo = giftsToThank(history.gifts, roundup, thanked);
  const todoIds = new Set(todo.map((gift) => gift.id));
  const said = history.gifts.filter((gift) => gift.way === "in" && isInRoundup(gift, roundup) && !todoIds.has(gift.id));
  const peopleOf = (gift: HistoryGift) => history.people.filter((person) => gift.people.includes(person.key));

  const mark = async (gift: HistoryGift, done: boolean) => {
    setBusy(gift.id);
    setError("");
    const result = await answerFrom(actions.thanked({ id: gift.id, source: gift.source }, roundup.key, done));
    setBusy(null);
    if (!("success" in result)) setError(result.error);
  };

  return (
    <>
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Back" onClick={() => window.history.replaceState(null, "", window.location.pathname)} className={`${CORNER} -ml-2 cursor-pointer`}>
          <ChevronLeft aria-hidden="true" className="size-5" />
        </button>
        <Button asChild variant="ghost" className="-mr-2 text-brand-tertiary">
          <Link href={GIFTS_PATH}>{todo.length > 0 ? "Later" : "Done"}</Link>
        </Button>
      </div>
      <h1 className="mt-2 font-display text-3xl font-bold">Say thanks</h1>
      <p role="status" className="mt-1 text-tertiary">
        {todo.length > 0 ? `${todo.length} left for ${roundup.title}.` : "That's everyone."}
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-error-primary">
          {error}
        </p>
      )}
      {todo.length > 0 && (
        <ul className="mt-4 divide-y divide-secondary rounded-2xl border border-secondary bg-primary shadow-xs">
          {todo.map((gift) => {
            const people = peopleOf(gift);
            return (
              <li key={gift.id} className="space-y-3 p-4">
                <div className="flex items-center gap-3">
                  <ItemImage imageUrl={gift.imageUrl} title={gift.title} giftArt={gift.giftArt} className="size-14!" />
                  <div className="min-w-0 flex-1">
                    <h2 className="font-body text-md font-semibold tracking-normal break-words text-primary">{entryName(people)}</h2>
                    <p className="text-sm break-words text-tertiary">{gift.title}</p>
                  </div>
                  <GiftFaces people={people.map(faceOf)} />
                </div>
                <div className="flex flex-wrap gap-2">
                  {gift.thank ? (
                    <Button onClick={() => setThanking(gift)}>
                      <span className="inline-flex items-center gap-2">
                        <Heart aria-hidden="true" className="size-4" />
                        Email thanks
                      </span>
                    </Button>
                  ) : (
                    // Only a phone or a tablet is sure to have an app for texts.
                    <a href={`sms:?&body=${encodeURIComponent(thanksText(gift))}`} className={`${LINK_BUTTON} pointer-fine:hidden`}>
                      <MessageCircle aria-hidden="true" className="size-4" />
                      Text
                    </a>
                  )}
                  <Button variant="outline" loading={busy === gift.id} onClick={() => mark(gift, true)}>
                    <span className="inline-flex items-center gap-2">
                      <Check aria-hidden="true" className="size-4" />
                      Already thanked
                    </span>
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {said.length > 0 && (
        <ul aria-label="Thanked" className="mt-4 space-y-1">
          {said.map((gift) => (
            <li key={gift.id} className="flex min-h-9 items-center gap-2 text-sm text-tertiary">
              <Check aria-hidden="true" className="size-4 shrink-0 text-mint-700 dark:text-mint-300" />
              <span className="min-w-0 break-words">
                {entryName(peopleOf(gift))}, {gift.title}
              </span>
              {/* Marked here, so it can be taken back here. A thank-you Regibee sent can't. */}
              {(gift.source === "noted" || thanked.includes(gift.id)) && (
                <button
                  type="button"
                  disabled={busy === gift.id}
                  onClick={() => mark(gift, false)}
                  aria-label={`Undo thanks for ${gift.title}`}
                  className="min-h-9 shrink-0 cursor-pointer rounded px-1 font-medium text-brand-tertiary outline-focus-ring hover:underline focus-visible:outline-2"
                >
                  Undo
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {thanking?.thank && (
        <SayThanksDialog
          open
          onClose={() => {
            setThanking(null);
            // The thank-you is saved on the list, so this page asks for its gifts again.
            router.refresh();
          }}
          gift={{ id: thanking.id, buyer_name: thanking.thank.giverName, message: thanking.thank.message }}
          registryId={thanking.thank.registryId}
          {...(actions.thanks ? { actions: actions.thanks } : {})}
        />
      )}
    </>
  );
}
