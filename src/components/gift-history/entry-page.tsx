"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Lightbulb, Lock, Pencil, Plus, Trash2, Users } from "lucide-react";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import { GiftDialog, type GiftActions, type GiftStart } from "@/components/gift-history/gift-dialog";
import { GiftFaces, faceOf } from "@/components/gift-history/gift-faces";
import { EditPeopleDialog, SamePersonDialog } from "@/components/gift-history/people-dialogs";
import { WayArrow } from "@/components/gift-history/way-arrow";
import { ItemImage } from "@/components/item-image";
import { ProfileAvatar } from "@/components/profile-avatar";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { Button } from "@/components/ui/button";
import { answerFrom } from "@/lib/action-answer";
import { mergeHistoryPeople, removeHistoryPeople, saveHistoryPeople } from "@/lib/actions/gift-history";
import {
  GIFTS_PATH,
  asPicked,
  byOccasion,
  entryPath,
  giftPeopleLine,
  oursLabel,
  shortName,
  wayLabels,
  type GiftHistory,
  type GiftWay,
  type HistoryEntry,
  type HistoryGift,
  type OccasionGroup,
} from "@/lib/gift-history";
import { namesList } from "@/lib/households";

export interface EntryActions extends GiftActions {
  savePeople: typeof saveHistoryPeople;
  merge: typeof mergeHistoryPeople;
  removePeople: typeof removeHistoryPeople;
}

/** One person's or couple's page: what they gave the viewer beside what the viewer gave them, by occasion. */
export function EntryPage({
  entry,
  history,
  ideas,
  today,
  addOnOpen = false,
  actions,
}: {
  entry: HistoryEntry;
  history: GiftHistory;
  /** How many gift ideas the viewer saved for them. */
  ideas: number;
  /** YYYY-MM-DD. */
  today: string;
  /** Opens with the add dialog up, from "Add a gift" on their profile. */
  addOnOpen?: boolean;
  actions?: EntryActions;
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<{ start?: GiftStart; gift?: HistoryGift } | null>(() =>
    addOnOpen ? { start: { way: "in", people: entry.people.map(asPicked) } } : null,
  );
  // Kept while the dialog fades out, so its words don't change.
  const [last, setLast] = useState<{ start?: GiftStart; gift?: HistoryGift }>(dialog ?? {});
  const [open, setOpen] = useState<"people" | "same" | "remove" | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState("");

  // Someone known only from Regibee gets a page of their own once a gift is
  // added, at a new address. The old one still opens this page. It also drops
  // "?add=1", so a reload doesn't open the dialog again.
  useEffect(() => {
    const path = entryPath(entry.key);
    const { pathname, search } = window.location;
    if (pathname.startsWith(`${GIFTS_PATH}/`) && (pathname !== path || search)) {
      window.history.replaceState(null, "", path);
    }
  }, [entry.key]);

  const partner = history.people.find((person) => person.isPartner);
  const isPartner = entry.people.some((person) => person.isPartner);
  const labels = wayLabels(Boolean(partner) && !isPartner);
  const groups = byOccasion(entry.gifts);
  const profiles = entry.people.filter((person) => person.path);
  const stored = entry.people.flatMap((person) => person.id ?? []);
  const people = entry.people.map(asPicked);
  const them = entry.people.length === 1 ? shortName(entry.people[0].name) : "them";
  const written = entry.gifts.filter((gift) => gift.source === "noted" && gift.people.every((key) => entry.people.some((person) => person.key === key)));
  const fromLists = entry.gifts.some((gift) => gift.source === "regibee");

  const show = (next: { start?: GiftStart; gift?: HistoryGift }) => {
    setLast(next);
    setDialog(next);
  };
  const add = (way: GiftWay, group?: OccasionGroup) => {
    const like = group && (group.in[0] ?? group.out[0]);
    show({ start: { way, people, ...(like ? { when: { occasion: like.occasion, year: like.year, month: like.month } } : {}) } });
  };
  const goTo = (entryKey: string) => {
    if (entryKey !== entry.key) router.replace(entryPath(entryKey));
  };

  const remove = async () => {
    setRemoving(true);
    setRemoveError("");
    const result = await answerFrom((actions?.removePeople ?? removeHistoryPeople)(stored));
    setRemoving(false);
    if ("error" in result && result.error) return setRemoveError(result.error);
    setOpen(null);
    router.replace(GIFTS_PATH);
  };

  return (
    <div className="ph-no-capture container mx-auto max-w-3xl px-4 pt-4 pb-8">
      <div className="flex items-center justify-between gap-2">
        <Link
          href={GIFTS_PATH}
          className="-ml-2 inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-tertiary outline-focus-ring hover:text-secondary focus-visible:outline-2"
        >
          <ChevronLeft aria-hidden="true" className="size-5" />
          Gifts
        </Link>
        <RowActionsMenu
          label={`More actions for ${entry.name}`}
          className="size-10"
          actions={[
            { id: "people", label: "Edit people", icon: Pencil },
            ...(entry.people.length === 1 ? [{ id: "same", label: "Same person as…", icon: Users }] : []),
            ...(stored.length > 0 ? [{ id: "remove", label: "Remove from Gifts", icon: Trash2, destructive: true }] : []),
          ]}
          onAction={(id) => setOpen(id as "people" | "same" | "remove")}
        />
      </div>

      <header className="flex flex-col items-center gap-2 text-center">
        <GiftFaces people={entry.people.map(faceOf)} size="lg" />
        <h1 className="font-display text-3xl font-bold break-words">{entry.name}</h1>
        <p className="flex items-center gap-1.5 text-sm text-tertiary">
          <Lock aria-hidden="true" className="size-4 shrink-0" />
          Only you see this.
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {profiles.map((person) => (
            <Link
              key={person.key}
              href={person.path!}
              aria-label={`${person.name}'s profile`}
              className="inline-flex min-h-10 items-center gap-2 rounded-full bg-primary pr-4 pl-1.5 text-sm font-semibold text-brand-secondary outline-focus-ring ring-1 ring-primary ring-inset hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <ProfileAvatar name={person.name} photoUrl={person.photoUrl} className="size-7" fallbackClassName="bg-brand-secondary text-xs text-brand-secondary" />
              {shortName(person.name)}
            </Link>
          ))}
          <Button onClick={() => add("in")}>
            <span className="inline-flex items-center gap-1.5">
              <Plus aria-hidden="true" className="size-4 shrink-0" />
              Add a gift
            </span>
          </Button>
        </div>
      </header>

      {ideas > 0 && (
        <Link
          href="/dashboard/saved/ideas"
          className="mt-6 flex min-h-12 items-center gap-3 rounded-xl bg-brand-primary px-4 py-2.5 font-medium text-brand-secondary outline-focus-ring hover:brightness-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <Lightbulb aria-hidden="true" className="size-5 shrink-0 text-brand-tertiary" />
          <span className="min-w-0 flex-1 break-words">
            {ideas} gift {ideas === 1 ? "idea" : "ideas"} saved for {them}
          </span>
          <ChevronRight aria-hidden="true" className="size-5 shrink-0" />
        </Link>
      )}

      <div aria-hidden="true" className="mt-6 grid grid-cols-2 gap-3 font-display font-semibold text-primary sm:gap-4">
        <p className="flex items-center gap-2">
          <WayArrow way="in" className="size-5" />
          {labels.in}
        </p>
        <p className="flex items-center gap-2">
          <WayArrow way="out" className="size-5" />
          {labels.out}
        </p>
      </div>
      {groups.length === 0 && (
        <div className="mt-3 grid grid-cols-2 gap-3 sm:gap-4">
          <AddTile label={labels.in} onClick={() => add("in")} />
          <AddTile label={labels.out} onClick={() => add("out")} />
        </div>
      )}
      {groups.map((group) => (
        <section key={group.key} aria-label={group.title} className="mt-4">
          <h2 className="font-body text-base font-semibold tracking-normal text-secondary">{group.title}</h2>
          <div className="mt-2 grid grid-cols-2 gap-3 sm:gap-4">
            {(["in", "out"] as const).map((way) => (
              <ul key={way} aria-label={labels[way]} className="flex min-w-0 flex-col gap-3">
                {group[way].length === 0 ? (
                  <li className="flex flex-1">
                    <AddTile label={`${labels[way]}, ${group.title}`} onClick={() => add(way, group)} />
                  </li>
                ) : (
                  group[way].map((gift) => (
                    <GiftCard
                      key={gift.id}
                      gift={gift}
                      line={[
                        gift.note,
                        giftPeopleLine(gift, entry, history.people),
                        partner && !isPartner && gift.source === "noted" && gift.ours !== "both" ? oursLabel(gift.ours, partner.name) : null,
                        gift.list?.title,
                      ].filter((part): part is string => Boolean(part))}
                      onEdit={() => show({ gift })}
                    />
                  ))
                )}
              </ul>
            ))}
          </div>
        </section>
      ))}

      <GiftDialog
        open={dialog !== null}
        onOpenChange={(next) => !next && setDialog(null)}
        history={history}
        today={today}
        gift={last.gift}
        start={last.start}
        single
        onSaved={({ entryKey }) => {
          // Changing who a gift is from can move it to another page. Stay here then.
          if (!last.gift && !stored.length) goTo(entryKey);
        }}
        actions={actions}
      />
      <EditPeopleDialog
        open={open === "people"}
        onOpenChange={(next) => setOpen(next ? "people" : null)}
        entry={entry}
        history={history}
        onSaved={goTo}
        saveAction={actions?.savePeople}
      />
      <SamePersonDialog
        open={open === "same"}
        onOpenChange={(next) => setOpen(next ? "same" : null)}
        person={people[0]}
        history={history}
        onSaved={goTo}
        mergeAction={actions?.merge}
      />
      <ConfirmDeleteDialog
        open={open === "remove"}
        onOpenChange={(next) => {
          setRemoveError("");
          setOpen(next ? "remove" : null);
        }}
        title={`Remove ${entry.name}?`}
        description={
          <span className="ph-no-capture">
            {written.length > 0
              ? `This deletes ${written.length === 1 ? "the gift" : `the ${written.length} gifts`} you wrote down for ${namesList(entry.people.map((person) => shortName(person.name)))}. You can't undo this.`
              : "You haven't written down any gifts for them."}
            {fromLists && " Gifts from Regibee lists stay."}
          </span>
        }
        phrase={null}
        confirmLabel="Remove"
        cancelLabel="Keep"
        working={removing}
        workingLabel="Removing…"
        error={removeError}
        onConfirm={remove}
      />
    </div>
  );
}

/** Where a gift would go when only the other side has one. */
function AddTile({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Add a gift: ${label}`}
      className="flex min-h-20 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-primary text-sm font-medium text-tertiary outline-focus-ring transition hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      <Plus aria-hidden="true" className="size-4" />
      Add
    </button>
  );
}

function GiftCard({ gift, line, onEdit }: { gift: HistoryGift; line: string[]; onEdit: () => void }) {
  const href = gift.source === "regibee" ? gift.list?.href : null;
  const opens = gift.source === "noted" || href;
  return (
    <li
      className={`flex flex-1 items-center gap-3 rounded-xl border border-secondary bg-primary p-3 shadow-xs max-sm:flex-col max-sm:items-start max-sm:gap-2 ${opens ? "clickable-card" : ""}`}
    >
      <ItemImage imageUrl={gift.imageUrl} title={gift.title} giftArt={gift.giftArt} className="size-14!" />
      <div className="min-w-0 max-w-full flex-1">
        <h3 className="text-sm font-semibold tracking-normal break-words text-primary">
          {gift.source === "noted" ? (
            <button type="button" onClick={onEdit} className="card-link cursor-pointer text-left" aria-label={`Edit ${gift.title}`}>
              {gift.title}
            </button>
          ) : href ? (
            <Link href={href} className="card-link">
              {gift.title}
            </Link>
          ) : (
            gift.title
          )}
        </h3>
        {line.map((part, i) => (
          <p key={i} className="mt-0.5 line-clamp-2 text-sm break-words text-tertiary">
            {part}
          </p>
        ))}
      </div>
    </li>
  );
}
