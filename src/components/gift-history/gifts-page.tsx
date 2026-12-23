"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Cake, ChevronRight, Gift, Heart, Plus, Search } from "lucide-react";
import { Input } from "@/components/base/input/input";
import { GiftDialog, type GiftActions } from "@/components/gift-history/gift-dialog";
import { GiftFaces, faceOf } from "@/components/gift-history/gift-faces";
import { PartnerDialog } from "@/components/gift-history/people-dialogs";
import { WayArrow } from "@/components/gift-history/way-arrow";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { Button } from "@/components/ui/button";
import {
  entryPath,
  historyEntries,
  occasionLine,
  roundupPath,
  searchEntries,
  type GiftHistory,
  type GiftWhen,
  type HistoryEntry,
  type HistoryGift,
} from "@/lib/gift-history";
import type { OpenRoundup } from "@/lib/gift-roundup-server";

/** The next birthday, with what the viewer gave last time. */
export interface BirthdayLine {
  name: string;
  /** "In 9 days" */
  when: string;
  /** "Last year's gift: puzzle", or null when there was none. */
  lastGift: string | null;
  photoUrl: string | null;
  href: string;
}

export interface GiftsPageProps {
  history: GiftHistory;
  /** YYYY-MM-DD. */
  today: string;
  birthday: BirthdayLine | null;
  roundups: OpenRoundup[];
  /** What a new gift is for, until its line says something else. */
  startWhen?: GiftWhen;
  actions?: GiftActions;
}

/** Shown before the search has something to do. */
const SEARCH_FROM = 6;

/** The Gifts view of the Friends tab: everyone the viewer has given to or got from, newest first. */
export function GiftsPage({ history, today, birthday, roundups, startWhen, actions }: GiftsPageProps) {
  const entries = useMemo(() => historyEntries(history), [history]);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [partnerOpen, setPartnerOpen] = useState(false);
  const partner = history.people.find((person) => person.isPartner);
  // A partner with no gift yet has nothing to show.
  const shown = searchEntries(entries, query).filter((entry) => entry.gifts.length > 0 || !entry.people.some((person) => person.isPartner));
  const empty = history.gifts.length === 0 && shown.length === 0 && !query;
  const aside = birthday || roundups.length > 0;

  return (
    <div className="ph-no-capture container mx-auto px-4 pt-6 pb-8">
      <h1 className="sr-only">Gifts</h1>
      <div className={aside ? "grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-x-12" : "max-w-3xl"}>
        {aside && (
          <div className="flex min-w-0 flex-col gap-3 lg:order-last">
            {roundups.map((roundup) => (
              <Link
                key={roundup.key}
                href={`${roundupPath(roundup.key)}${roundup.thanks ? "?step=thanks" : ""}`}
                className="flex items-center gap-3 rounded-2xl border border-secondary bg-brand-primary p-4 outline-focus-ring transition hover:brightness-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                <Gift aria-hidden="true" className="size-6 shrink-0 text-brand-tertiary" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold break-words text-primary">{roundup.question}</span>
                  <span className="block text-sm break-words text-tertiary">{roundup.line}</span>
                </span>
                <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-fg-quaternary" />
              </Link>
            ))}
            {birthday && (
              <Link
                href={birthday.href}
                className="flex items-center gap-3 rounded-2xl border border-sunshine-200 bg-sunshine-50 p-4 outline-focus-ring transition hover:brightness-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 dark:border-sunshine-400/30 dark:bg-sunshine-400/10"
              >
                <Cake aria-hidden="true" className="size-6 shrink-0 text-sunshine-700 dark:text-sunshine-200" />
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-primary">
                    <strong className="font-semibold">{birthday.name}</strong> has a birthday {birthday.when.toLowerCase()}
                  </span>
                  {birthday.lastGift && <span className="block text-sm break-words text-secondary">{birthday.lastGift}</span>}
                </span>
                <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-fg-quaternary" />
              </Link>
            )}
          </div>
        )}

        <div className="min-w-0">
          {empty ? (
            <div className="flex flex-col items-center rounded-2xl border border-secondary bg-primary px-4 py-12 text-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-brand-primary">
                <Gift aria-hidden="true" className="size-6 text-brand-tertiary" />
              </span>
              <h2 className="mt-3 font-semibold text-primary">Remember who gave what</h2>
              <p className="mt-1 max-w-md text-sm text-secondary">
                Write down gifts you got and gifts you gave. Ones from Regibee lists show up here too. Only you see them.
              </p>
              <Button className="mt-4" onClick={() => setAdding(true)}>
                Add a gift
              </Button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2">
                {entries.length >= SEARCH_FROM ? (
                  <Input
                    aria-label="Find a person or a gift"
                    placeholder="Find a person or a gift"
                    icon={Search}
                    value={query}
                    onChange={setQuery}
                    autoComplete="off"
                    className="min-w-0 flex-1"
                  />
                ) : (
                  <p className="min-w-0 flex-1 text-sm text-tertiary">Only you see this.</p>
                )}
                <Button onClick={() => setAdding(true)} aria-label="Add a gift" className="max-sm:size-11 max-sm:p-0">
                  <span className="inline-flex items-center gap-1.5">
                    <Plus aria-hidden="true" className="size-4 shrink-0" />
                    <span className="max-sm:hidden">Add a gift</span>
                  </span>
                </Button>
                <RowActionsMenu
                  label="More actions"
                  className="size-10"
                  actions={[{ id: "partner", label: partner ? "Your partner" : "Add your partner", icon: Heart }]}
                  onAction={() => setPartnerOpen(true)}
                />
              </div>
              {shown.length === 0 ? (
                <p role="status" className="mt-6 text-center text-tertiary">
                  Nothing matches &ldquo;{query}&rdquo;.
                </p>
              ) : (
                <ul aria-label="Gifts by person" className="mt-4 divide-y divide-secondary rounded-2xl border border-secondary bg-primary shadow-xs">
                  {shown.map((entry) => (
                    <EntryRow key={entry.key} entry={entry} />
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>
      <GiftDialog
        open={adding}
        onOpenChange={setAdding}
        history={history}
        today={today}
        start={{ when: startWhen }}
        actions={actions}
      />
      <PartnerDialog open={partnerOpen} onOpenChange={setPartnerOpen} history={history} setPartner={actions?.setPartner} />
    </div>
  );
}

function EntryRow({ entry }: { entry: HistoryEntry }) {
  const latest = entry.gifts[0];
  return (
    <li className="clickable-card flex items-center gap-4 px-4 py-3.5 first:rounded-t-2xl last:rounded-b-2xl">
      <span className="flex w-17 shrink-0 justify-center">
        <GiftFaces people={entry.people.map(faceOf)} />
      </span>
      <div className="min-w-0 flex-1">
        {/* The occasion goes under a name that needs the room, on a small phone. */}
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h2 className="max-w-full font-semibold tracking-normal break-words text-primary">
            <Link href={entryPath(entry.key)} className="card-link">
              {entry.name}
            </Link>
          </h2>
          {latest && <span className="shrink-0 text-sm text-tertiary">{occasionLine(latest)}</span>}
        </div>
        <LatestLine way="in" gift={entry.gifts.find((gift) => gift.way === "in")} />
        <LatestLine way="out" gift={entry.gifts.find((gift) => gift.way === "out")} />
      </div>
    </li>
  );
}

/** The last gift one way, with its arrow: in for one that came to the viewer. */
function LatestLine({ way, gift }: { way: "in" | "out"; gift: HistoryGift | undefined }) {
  return (
    <p className="mt-0.5 flex items-center gap-1.5 text-sm text-secondary">
      <WayArrow way={way} />
      <span className="sr-only">{way === "in" ? "You got:" : "You gave:"}</span>
      <span className={gift ? "truncate" : "text-tertiary"}>{gift?.title ?? "Nothing yet"}</span>
    </p>
  );
}
