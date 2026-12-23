"use client";

// The choices on the ready-made plan's setup screen, a step at a time
// (ready-plan.tsx): the basics, what has to be there, the look, the food, gifts
// and games, and who's helping. The whole-plan view opens the same ones in a dialog. The kind of event says
// which choices there are (src/lib/ready-plan.ts), so nothing here names one.

import { useMemo, useState, type ReactNode } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Input } from "@/components/base/input/input";
import { QuantityField } from "@/components/base/input/quantity-field";
import { SegmentedControl } from "@/components/segmented-control";
import { USUAL_START, partyTimes } from "@/lib/event-planning";
import { EVENT_SCENES, eventScene } from "@/lib/event-scenes";
import type { HeaderOccasion } from "@/lib/list-headers";
import { MOST_OWN_COLORS, OWN_LOOK, PLAIN_LOOKS, lookOf, sceneLooks } from "@/lib/plan-looks";
import {
  FOOD,
  MOST_WORDS,
  WORDS_LENGTH,
  helperParts,
  helpersOf,
  partPicture,
  withHelper,
  type ChoiceField,
  type ChoiceStep,
  type ReadyActivity,
  type ReadyChoices,
  type ReadyPlanKind,
  type ReadyQuestions,
  type ReadyTheme,
} from "@/lib/ready-plan";
import { cx } from "@/lib/utils/cx";
import { PersonChip } from "./controls";
import { LookPicture, PlanPicture } from "./pictures";
import { ActivityCard, ActivityDialog, Crowd, Fold, KeepList, PartyClock, PictureCheck, PictureTile, tileClass, type PlanLine } from "./ready-parts";
import { ShareText } from "./share-text";
import { TEXT_BUTTON, chipClass } from "./shared";
import { ThemeColors } from "./theme";

export interface StepProps {
  kind: ReadyPlanKind;
  choices: ReadyChoices;
  set: (change: Partial<ReadyChoices>) => void;
  /** When the party starts, HH:MM, or null with no time yet. */
  startTime: string | null;
  /** How long the invitation says it is, in minutes, or null. */
  minutes: number | null;
}

function Labeled({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cx("flex min-w-0 flex-col gap-3", className)}>
      <h3 aria-hidden="true" className="text-lg font-semibold text-primary">
        {label}
      </h3>
      {children}
    </div>
  );
}

// ── Any choice ───────────────────────────────────────────────

function Field({ field, set, startTime, minutes }: { field: ChoiceField<ReadyChoices> } & Pick<StepProps, "set" | "startTime" | "minutes">) {
  if (field.look === "number") {
    return (
      <Labeled label={field.label}>
        <div className="flex flex-1 items-center justify-between gap-5 rounded-2xl border border-primary p-4 max-sm:flex-col">
          <Crowd count={field.value} />
          <QuantityField aria-label={field.label} value={field.value} min={field.min} max={field.max} onChange={(value) => set(field.set(value))} className="shrink-0" />
        </div>
      </Labeled>
    );
  }
  if (field.look === "hours") {
    const said = startTime && minutes ? partyTimes(startTime, minutes / 60) : null;
    return (
      <Labeled label={field.label}>
        <div className={cx("grid flex-1 gap-3", field.options.length > 3 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3")}>
          {field.options.map((option) => {
            const on = option.open ? field.value >= option.value : field.value === option.value;
            // The longest one is as long as the invitation says.
            const hours = option.open ? Math.max(option.value, on ? field.value : 0, (minutes ?? 0) / 60) : option.value;
            const or = option.open && hours === option.value && minutes !== option.value * 60;
            return (
              <button key={option.value} type="button" aria-pressed={on} onClick={() => set(field.set(hours))} className={cx(tileClass(on), "items-center px-1.5 pt-4 pb-3 text-center")}>
                <PartyClock from={startTime ?? "12:00"} hours={hours} on={on} />
                <span className="mt-2 block font-semibold text-primary">{option.label}</span>
                {startTime && (
                  <span className="block text-sm text-tertiary">
                    {partyTimes(startTime, hours)}
                    {or && " or later"}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {said && minutes !== Math.round(field.value * 60) && <p className="text-sm text-tertiary">Your invitation says {said}.</p>}
      </Labeled>
    );
  }
  if (field.look === "words") return <WordsField field={field} set={set} />;
  const check = field.check && <Checkbox size="md" label={field.check.label} hint={field.check.hint} isSelected={field.check.on} onChange={(on) => set(field.check!.set(on))} />;
  if (field.look === "many") {
    return (
      <Labeled label={field.label}>
        <div className="flex flex-wrap items-center gap-3">
          {field.options.map((option) => (
            <PictureCheck key={option.value} picture={option.picture!} label={option.label} on={option.on} onClick={() => set(field.set(option.value))} />
          ))}
          {check && <div className="px-2 py-2">{check}</div>}
        </div>
      </Labeled>
    );
  }
  const pick = (value: string) => set(field.set(value));
  // A picture has its own words under it.
  const sub = field.look === "pictures" ? undefined : field.options.find((option) => option.value === field.value)?.sub;
  return (
    <Labeled label={field.label}>
      {field.look === "pictures" ? (
        <div className={cx("grid gap-3", field.options.length === 3 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2 sm:grid-cols-4")}>
          {field.options.map((option) => (
            <PictureTile
              key={option.value}
              picture={<PlanPicture name={option.picture!} />}
              label={option.label}
              sub={option.sub}
              on={option.value === field.value}
              onClick={() => pick(option.value)}
              wide={field.options.length === 3}
            />
          ))}
        </div>
      ) : field.look === "chips" ? (
        <div className="flex flex-wrap gap-2">
          {field.options.map((option) => (
            <button key={option.value} type="button" aria-pressed={option.value === field.value} onClick={() => pick(option.value)} className={cx(chipClass(option.value === field.value), "min-h-11 px-4 text-md")}>
              {option.label}
            </button>
          ))}
        </div>
      ) : (
        <SegmentedControl label={field.label} hideLabel options={field.options} value={field.value} onChange={pick} className="max-w-md" />
      )}
      {sub && <p className="text-sm text-tertiary">{sub}</p>}
      {check}
    </Labeled>
  );
}

/** Common answers to tick, and a field for words of the host's own. Enter, Add or leaving the field adds them. */
function WordsField({ field, set }: { field: Extract<ChoiceField<ReadyChoices>, { look: "words" }> } & Pick<StepProps, "set">) {
  const [typed, setTyped] = useState("");
  const add = () => {
    if (typed.trim()) set(field.setWords([...field.words, typed]));
    setTyped("");
  };
  return (
    <Labeled label={field.label}>
      <div className="flex flex-wrap gap-2">
        {field.options.map((option) => (
          <button key={option.value} type="button" aria-pressed={option.on} onClick={() => set(field.set(option.value))} className={cx(chipClass(option.on), "min-h-11 px-4 text-left text-md")}>
            {option.label}
          </button>
        ))}
        {field.words.map((words) => (
          <span key={words} className={cx(chipClass(true), "inline-flex min-h-11 min-w-0 cursor-auto items-center gap-1 pr-1 pl-4 text-md")}>
            <span className="min-w-0 break-words">{words}</span>
            <button
              type="button"
              aria-label={`Remove ${words}`}
              onClick={() => set(field.setWords(field.words.filter((other) => other !== words)))}
              className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full outline-focus-ring hover:bg-primary focus-visible:outline-2"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </span>
        ))}
      </div>
      {field.words.length < MOST_WORDS && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
          className="flex max-w-md items-center gap-2"
        >
          <Input aria-label={`Something else for "${field.label}"`} placeholder={field.placeholder} maxLength={WORDS_LENGTH} value={typed} onChange={setTyped} onBlur={add} className="flex-1" />
          <Button type="submit" variant="outline">
            Add
          </Button>
        </form>
      )}
    </Labeled>
  );
}

/** A kind's choices for one step. */
function Fields({ step, className, ...props }: StepProps & { step: ChoiceStep; className?: string }) {
  return (
    <div className={cx("flex flex-col gap-8", className)}>
      {props.kind
        .fields(props.choices)
        .filter((field) => field.step === step)
        .map((field) => (
          <Field key={field.label} field={field} {...props} />
        ))}
    </div>
  );
}

// ── The basics ───────────────────────────────────────────────

/** Pictures take the whole row. So do more than three lengths, or their times break onto two lines, and a choice that says what it means underneath. */
const isWide = (field: ChoiceField<ReadyChoices>) => field.look === "pictures" || (field.look === "segments" && field.options.some((option) => option.sub)) || field.look === "many" || (field.look === "hours" && field.options.length > 3);

export function BasicsStep(props: StepProps) {
  const fields = props.kind.fields(props.choices).filter((field) => field.step === "basics");
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      {fields.map((field) => (
        <div key={field.label} className={cx("grid min-w-0", isWide(field) && "lg:col-span-2")}>
          <Field field={field} {...props} />
        </div>
      ))}
    </div>
  );
}

// ── What has to be there ─────────────────────────────────────

export function WantsStep(props: StepProps) {
  const questions = props.kind.questions?.(props.choices);
  return (
    <div className="flex flex-col gap-8">
      <Fields step="wants" {...props} className="lg:grid lg:grid-cols-2 lg:gap-x-10" />
      {questions && <AskThem questions={questions} />}
    </div>
  );
}

/** For a host who's planning it for someone else: the questions as text, to send them. */
function AskThem({ questions }: { questions: ReadyQuestions }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl border border-secondary px-4 py-3">
      <p>
        <span className="block font-semibold text-primary">Not sure? Ask {questions.who}.</span>
        <span className="text-sm text-secondary">A few questions to text them. Add their answers here.</span>
      </p>
      <ShareText title={questions.title} text={() => questions.text} copyLabel="Copy the questions" shareLabel="Send the questions" failed="Couldn't copy the questions." />
    </div>
  );
}

// ── The look ─────────────────────────────────────────────────

type LookGroup = HeaderOccasion | "all" | "plain" | "own";
const GROUPS: { id: HeaderOccasion; label: string }[] = [
  { id: "baby", label: "Baby" },
  { id: "birthday", label: "Birthday" },
  { id: "party", label: "Party" },
  { id: "outdoors", label: "Outdoors" },
  { id: "food", label: "Food" },
  { id: "wedding", label: "Flowers" },
  { id: "christmas", label: "Winter" },
];
/** How many pictures show before "Show all", for a group with more than fit in another row. */
const FIRST_LOOKS = 12;

const groupOf = (look: ReadyTheme, occasion: HeaderOccasion): LookGroup =>
  look.id === OWN_LOOK ? "own" : PLAIN_LOOKS.some((plain) => plain.id === look.id) ? "plain" : eventScene(look.scene)?.suits.includes(occasion) ? occasion : look.scene ? "all" : occasion;

export function LookStep({ kind, choices, set, sceneInUse, onInvite, setOnInvite }: StepProps & { sceneInUse: string | null; onInvite: boolean; setOnInvite: ((on: boolean) => void) | null }) {
  const look = lookOf(kind.themes, choices);
  const [group, setGroup] = useState<LookGroup>(() => groupOf(look, kind.occasion));
  const [all, setAll] = useState(false);
  const pictures = sceneLooks(kind.themes, kind.occasion);
  // The kind's own look with no picture, such as "Simple and soft", is with its pictures.
  const simple = kind.themes.filter((theme) => !theme.scene);
  const onInvitation = (theme: ReadyTheme) => theme.scene !== null && theme.scene === sceneInUse;
  const inGroup = pictures.filter((theme) => group === "all" || eventScene(theme.scene)!.suits.includes(group as HeaderOccasion));
  // The one on the invitation first.
  const ordered = [...inGroup.filter(onInvitation), ...inGroup.filter((theme) => !onInvitation(theme)), ...(group === kind.occasion ? simple : [])];
  let shown = all || ordered.length <= FIRST_LOOKS + 4 ? ordered : ordered.slice(0, FIRST_LOOKS);
  // The picked one always shows.
  const picked = ordered.find((theme) => theme.id === look.id);
  if (picked && !shown.includes(picked)) shown = [...shown.slice(0, -1), picked];

  const groups: { id: LookGroup; label: string }[] = [
    ...GROUPS.filter((g) => g.id === kind.occasion),
    { id: "all", label: `All ${EVENT_SCENES.length} pictures` },
    ...GROUPS.filter((g) => g.id !== kind.occasion),
    { id: "plain", label: "Just colors" },
    { id: "own", label: "Your own" },
  ];
  const openGroup = (id: LookGroup) => {
    setGroup(id);
    setAll(false);
    if (id === "own") set({ theme: OWN_LOOK });
  };

  return (
    <div className="flex flex-col gap-5">
      <div role="group" aria-label="Kinds of look" className="scrollbar-hide -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        {groups.map((g) => (
          <button key={g.id} type="button" aria-pressed={group === g.id} onClick={() => openGroup(g.id)} className={cx(chipClass(group === g.id), "shrink-0")}>
            {g.label}
          </button>
        ))}
      </div>

      {group === "own" ? (
        <OwnLook choices={choices} set={set} />
      ) : (
        <div role="group" aria-label="Looks" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {(group === "plain" ? PLAIN_LOOKS : shown).map((theme) => (
            <PictureTile
              key={theme.id}
              picture={<LookPicture look={theme} />}
              label={theme.name}
              flag={onInvitation(theme) ? "On your invitation" : undefined}
              on={theme.id === look.id}
              onClick={() => set({ theme: theme.id })}
            />
          ))}
        </div>
      )}
      {group !== "own" && group !== "plain" && ordered.length > shown.length && (
        <Button variant="outline" className="self-start" onClick={() => setAll(true)}>
          Show all {ordered.length}
        </Button>
      )}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-secondary px-4 py-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-3 font-semibold text-primary">
            {look.name}
            <ThemeColors colors={look.colors} size="size-5" />
          </p>
          {look.note && <p className="text-sm text-secondary">{look.note}</p>}
        </div>
        {look.scene && !onInvitation(look) && setOnInvite && (
          <Checkbox size="md" label="Use it on the invitation too" hint="Guests see it once you use the plan." isSelected={onInvite} onChange={setOnInvite} className="sm:ml-auto" />
        )}
      </div>
    </div>
  );
}

function OwnLook({ choices, set }: Pick<StepProps, "choices" | "set">) {
  const { colors } = lookOf([], { ...choices, theme: OWN_LOOK });
  const setColors = (ownColors: string[]) => set({ ownColors });
  return (
    <div className="flex max-w-xl flex-col gap-5">
      <Input label="Name it" placeholder="Wildflowers and linen" maxLength={60} value={choices.ownName ?? ""} onChange={(ownName) => set({ ownName })} />
      <div role="group" aria-label="Colors" className="flex flex-col gap-1.5">
        <span aria-hidden="true" className="text-sm font-medium text-secondary">
          Colors
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {colors.map((color, i) => (
            <span key={i} className="relative">
              <input
                type="color"
                aria-label={`Color ${i + 1}`}
                value={color}
                onChange={(e) => setColors(colors.map((c, j) => (j === i ? e.target.value : c)))}
                className="size-13 cursor-pointer rounded-xl border border-primary bg-primary p-1"
              />
              {colors.length > 1 && (
                <button
                  type="button"
                  aria-label={`Remove color ${i + 1}`}
                  onClick={() => setColors(colors.filter((_, j) => j !== i))}
                  className="absolute -top-2 -right-2 flex size-6 cursor-pointer items-center justify-center rounded-full border border-primary bg-primary text-tertiary after:absolute after:-inset-2 hover:text-primary"
                >
                  <X aria-hidden="true" className="size-3.5" />
                </button>
              )}
            </span>
          ))}
          {colors.length < MOST_OWN_COLORS && (
            <button type="button" onClick={() => setColors([...colors, "#f6cf6b"])} className="flex size-13 cursor-pointer items-center justify-center rounded-xl border border-dashed border-primary text-tertiary hover:text-primary" aria-label="Add a color">
              <Plus aria-hidden="true" className="size-5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Food ─────────────────────────────────────────────────────

/** The notes about what's safe to serve, by key. */
const FOOD_NOTES = ["note.food-safety", "note.choking", "note.allergies"];

export function FoodStep({ rows, onKeep, ...props }: StepProps & { rows: PlanLine[]; onKeep: (key: string, on: boolean) => void }) {
  const notes = props.kind.plan(props.choices).notes.filter((note) => FOOD_NOTES.includes(note.key));
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <Fields step="food" {...props} />
      <div className="flex flex-col gap-4">
        <Labeled label={FOOD}>
          <KeepList label={FOOD} rows={rows} off={props.choices.off ?? []} onKeep={onKeep} />
        </Labeled>
        <div className="divide-y divide-secondary border-y border-secondary">
          {notes.map((note) => (
            <Fold key={note.key} title={note.title}>
              <p className="text-sm whitespace-pre-line text-secondary">{note.body}</p>
            </Fold>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Gifts and games ──────────────────────────────────────────

type IdeaFilter = "all" | "easy" | "game" | "party" | "nothing";
const IDEA_FILTERS: { id: IdeaFilter; label: string; fits: (activity: ReadyActivity, people: number) => boolean }[] = [
  { id: "all", label: "All", fits: () => true },
  { id: "easy", label: "Easygoing", fits: (a) => a.kind === "easy" },
  { id: "game", label: "Games", fits: (a) => a.kind === "game" },
  { id: "party", label: "Runs all party", fits: (a) => a.minutes === 0 },
  { id: "nothing", label: "Little to buy", fits: (a, people) => a.needs(people).reduce((sum, need) => sum + (need.estimate ?? 0), 0) <= 12 },
];

export const ACTIVITY_GRID = "grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";

export function GamesStep(props: StepProps) {
  const { kind, choices, set } = props;
  const [filter, setFilter] = useState<IdeaFilter>("all");
  const [how, setHow] = useState<ReadyActivity | null>(null);
  const [all, setAll] = useState(false);
  const activities = kind.activitiesFor(choices);
  const people = kind.players(choices);
  const isOn = (activity: ReadyActivity) => choices.activities.includes(activity.id);
  const toggle = (activity: ReadyActivity) =>
    set({ activities: isOn(activity) ? choices.activities.filter((id) => id !== activity.id) : [...choices.activities, activity.id] });
  const picked = activities.filter(isOn);
  const fits = IDEA_FILTERS.find((f) => f.id === filter)!.fits;
  const ideas = activities.filter((a) => !isOn(a) && fits(a, people));
  const shown = all ? ideas : ideas.slice(0, 8);
  const cards = (list: ReadyActivity[]) => (
    <div className={ACTIVITY_GRID}>
      {list.map((activity) => (
        <ActivityCard key={activity.id} activity={activity} added={isOn(activity)} onToggle={() => toggle(activity)} onOpen={() => setHow(activity)} />
      ))}
    </div>
  );
  return (
    <div className="flex flex-col gap-8">
      <Fields step="gifts" {...props} className="max-w-3xl" />
      <Labeled label="Games and activities on your plan">
        {picked.length > 0 ? cards(picked) : <p className="text-secondary">None, and that&apos;s fine too.</p>}
        <Checkbox size="md" label={kind.favorsLabel} isSelected={choices.favors} onChange={(favors) => set({ favors })} />
      </Labeled>
      <Labeled label="More ideas">
        <div role="group" aria-label="Kinds of activity" className="flex flex-wrap gap-2">
          {IDEA_FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)} className={chipClass(filter === f.id)}>
              {f.label}
            </button>
          ))}
        </div>
        {cards(shown)}
        {ideas.length > shown.length && (
          <button type="button" onClick={() => setAll(true)} className={cx(TEXT_BUTTON, "self-start")}>
            Show {ideas.length - shown.length} more
          </button>
        )}
      </Labeled>
      <ActivityDialog activity={how} people={people} added={how !== null && isOn(how)} onToggle={() => how && toggle(how)} onClose={() => setHow(null)} />
    </div>
  );
}

// ── Who's helping ────────────────────────────────────────────

/** A card for each part of the plan, to give to one person. Nobody is told: the host sends each their part from the Summary. */
export function HelpersStep({ kind, choices, set }: StepProps) {
  // Without the helpers, so a part lists the same to-dos whoever has it.
  const parts = useMemo(() => helperParts(kind.plan({ ...choices, helpers: [] })), [kind, choices]);
  const given = helpersOf(choices.helpers);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-secondary">Nobody hears about it until you send them their part, from the Summary.</p>
      <ul className="grid gap-3 lg:grid-cols-2">
        {parts.map(({ id, label, todos }) => {
          const who = given.get(id);
          const picture = partPicture(kind, choices, id);
          return (
            <li key={id} aria-label={label} className="flex items-stretch overflow-hidden rounded-2xl border border-primary bg-primary">
              <span aria-hidden="true" className="w-28 shrink-0 overflow-hidden sm:w-40 [&>*]:size-full [&>*]:object-cover">
                {picture ? <PlanPicture name={picture} /> : <LookPicture look={lookOf(kind.themes, choices)} />}
              </span>
              <div className="flex min-w-0 flex-1 flex-col items-start gap-1 px-4 py-3">
                <h3 className="text-lg leading-snug font-semibold text-primary">{label}</h3>
                <p className="line-clamp-2 text-sm text-tertiary">{todos.join(" · ")}</p>
                <span className="mt-auto max-w-full pt-2">
                  <PersonChip action="Choose someone" what={label} value={who ? [who] : []} onChange={([next]) => set(withHelper(choices, id, next ?? null))} />
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
