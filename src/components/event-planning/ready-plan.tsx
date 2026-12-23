"use client";

// An event's ready-made plan (src/lib/ready-plans.ts), on the Planning tab. The
// kind of event says which choices there are and what they make. Every choice is
// already made, so a host can use the plan from the first step. The steps show a
// few choices each, with pictures, and "See the whole plan" shows all of it as
// cards. Nothing is saved until a host uses it.
//
// Later, "Change the plan" on the Summary opens it again as the cards, with the
// choices it has. What the hosts changed or finished since then stays
// (src/lib/ready-plan.ts).
//
// The steps' choices are in ready-steps.tsx and the day's timeline in ready-day.tsx.

import { useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cx } from "@/lib/utils/cx";
import { USUAL_START, formatDollars, formatPlanDate, likelyTotal, partyTimes, shortName, timingLabel } from "@/lib/event-planning";
import { lookOf } from "@/lib/plan-looks";
import { FOOD, dayParts, helpersOf, pickedWords, withRow, type ReadyChoices, type ReadyPlan } from "@/lib/ready-plan";
import { roughly } from "./costs";
import { LookPicture, PlanPicture } from "./pictures";
import { DayStrip, DayTimeline } from "./ready-day";
import { Fold, KeepList, tileClass, useLast, type PlanLine } from "./ready-parts";
import { BasicsStep, FoodStep, GamesStep, HelpersStep, LookStep, WantsStep } from "./ready-steps";
import { TEXT_BUTTON, usePlan, type ReadyPlanContext } from "./shared";
import { ThemeColors } from "./theme";

const STEPS = [
  { id: "basics", label: "The basics", title: "The basics" },
  { id: "wants", label: "Must-haves", title: "Make it yours" },
  { id: "look", label: "The look", title: "Pick a look" },
  { id: "food", label: "Food", title: "What will you serve?" },
  { id: "gifts", label: "Gifts and games", title: "What will you do?" },
  { id: "helpers", label: "Helpers", title: "Who's helping?" },
  { id: "day", label: "The day", title: "Here's the day" },
] as const;
type StepId = (typeof STEPS)[number]["id"];

/** What a card on the whole plan opens, besides a step. */
type PanelId = Exclude<StepId, "day"> | "todos" | "supplies" | "notes";
const PANEL_TITLES: Record<PanelId, string> = { basics: "The basics", wants: "Must-haves", look: "The look", food: "Food", gifts: "Gifts and games", helpers: "Who's helping?", todos: "To-dos", supplies: "Things to get", notes: "Good to know" };

const WHEN: { label: string; from: number; to: number }[] = [
  { label: "Six weeks or more before", from: 38, to: Infinity },
  { label: "Three to five weeks before", from: 15, to: 37 },
  { label: "Two weeks before", from: 8, to: 14 },
  { label: "The last week", from: 0, to: 7 },
  { label: "After the party", from: -Infinity, to: -1 },
];

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What a host has picked in the setup so far, and where in it they are. Nothing here is saved. */
export interface SetupDraft {
  choices: ReadyChoices;
  step: StepId;
  /** The whole plan is open, not a step. */
  whole: boolean;
  /** "Use it on the invitation too" is on. */
  onInvite: boolean;
  /** What it was started from. It's dropped when the event's type or the saved plan has changed since. */
  from: string;
}

export function ReadyPlanSetup({ ready, draft, setDraft }: { ready: ReadyPlanContext; draft: SetupDraft | null; setDraft: Dispatch<SetStateAction<SetupDraft | null>> }) {
  const { go, startTime, sceneInUse, applyScene, label } = usePlan();
  const { kind, minutes } = ready;
  const changing = ready.choices !== null;
  // Kept by the tab, so looking at another part and coming back loses nothing.
  const from = `${kind.id}:${JSON.stringify(ready.choices)}`;
  const fresh: SetupDraft = { choices: ready.start, step: "basics", whole: changing, onInvite: false, from };
  const { choices, step, whole, onInvite } = draft?.from === from ? draft : fresh;
  const change = (next: (now: SetupDraft) => Partial<SetupDraft>) =>
    setDraft((now) => {
      const base = now?.from === from ? now : fresh;
      return { ...base, ...next(base) };
    });
  const setChoices = (next: (now: ReadyChoices) => ReadyChoices) => change((now) => ({ choices: next(now.choices) }));
  const setOnInvite = (on: boolean) => change(() => ({ onInvite: on }));
  const [panel, setPanel] = useState<PanelId | null>(null);
  const top = useRef<HTMLElement>(null);
  const set = (change: Partial<ReadyChoices>) => setChoices((now) => ({ ...now, ...change }));
  const onKeep = (key: string, on: boolean) => setChoices((now) => withRow(now, key, on));

  const made = useMemo(() => kind.plan(choices), [kind, choices]);
  // With what the host left out still in it, so the lists can put it back.
  const everything = useMemo(() => kind.plan({ ...choices, off: [] }), [kind, choices]);
  const shown = useMemo(() => ready.preview(choices), [ready, choices]);
  const dated = useMemo(() => new Map(ready.preview({ ...choices, off: [] }).todos.map((todo) => [todo.key, todo])), [ready, choices]);
  const look = lookOf(kind.themes, choices);
  const likely = likelyTotal(shown);
  const cost = likely > 0 ? `about ${formatDollars(roughly(likely))}` : "";
  const todos = shown.todos.filter((todo) => todo.status !== "done");
  const supplyLines = (group: string): PlanLine[] =>
    everything.supplies
      .filter((supply) => supply.group === group)
      .map((supply) => ({ key: supply.key, label: supply.label, extra: supply.quantity !== null && supply.quantity > 1 ? `× ${supply.quantity}` : undefined, note: supply.note }));

  // On a phone a long step can be scrolled far down, so the next one starts at its top.
  const toTop = () => requestAnimationFrame(() => top.current && top.current.getBoundingClientRect().top < 0 && top.current.scrollIntoView());
  const openStep = (next: StepId) => {
    change(() => ({ step: next, whole: false }));
    setPanel(null);
    toTop();
  };
  const use = () => {
    if (onInvite && applyScene && look.scene && look.scene !== sceneInUse) applyScene(look.scene);
    ready.use(choices);
    setDraft(null);
    go("summary");
  };
  const cancel = () => {
    setDraft(null);
    go("summary");
  };

  const props = { kind, choices, set, startTime, minutes };
  const open = useLast(panel);
  const wants = wantsLines(kind, choices);
  const helpers = [...new Set(helpersOf(choices.helpers).values())].map((key) => shortName(key, label(key)));
  const picked = kind.activitiesFor(choices).filter((a) => choices.activities.includes(a.id));
  // A kind with nothing to ask there has no such step.
  const flow = STEPS.filter((s) => s.id !== "wants" || kind.fields(choices).some((field) => field.step === "wants"));
  const at = flow.findIndex((s) => s.id === step);
  // The first step also says what this is. Later on, a host knows.
  const welcome = !whole && at === 0 && !changing;
  const last = at === flow.length - 1;
  const steps: Record<Exclude<StepId, "day">, ReactNode> = {
    basics: <BasicsStep {...props} />,
    wants: <WantsStep {...props} />,
    look: <LookStep {...props} sceneInUse={sceneInUse} onInvite={onInvite} setOnInvite={applyScene ? setOnInvite : null} />,
    food: <FoodStep {...props} rows={supplyLines(FOOD)} onKeep={onKeep} />,
    gifts: <GamesStep {...props} />,
    helpers: <HelpersStep {...props} />,
  };
  const panels: Record<PanelId, ReactNode> = {
    ...steps,
    todos: (
      <div className="divide-y divide-secondary">
        {WHEN.map((when) => ({
          ...when,
          rows: everything.todos
            .filter((todo) => todo.daysBefore >= when.from && todo.daysBefore <= when.to && dated.get(todo.key)?.status !== "done")
            .map((todo) => ({ key: todo.key, label: todo.label, extra: dated.get(todo.key)?.due ? formatPlanDate(dated.get(todo.key)!.due!) : timingLabel(todo.daysBefore), note: todo.note })),
        }))
          .filter((when) => when.rows.length > 0)
          .map(({ label, rows }, i) => (
            <Fold key={label} title={label} sub={String(rows.filter((row) => !choices.off?.includes(row.key)).length)} start={i === 0}>
              <KeepList label={label} rows={rows} off={choices.off ?? []} onKeep={onKeep} />
            </Fold>
          ))}
      </div>
    ),
    supplies: (
      <div className="divide-y divide-secondary">
        {everything.groups.map((group, i) => {
          const rows = supplyLines(group);
          return (
            <Fold key={group} title={group} sub={String(rows.filter((row) => !choices.off?.includes(row.key)).length)} start={i === 0}>
              <KeepList label={group} rows={rows} off={choices.off ?? []} onKeep={onKeep} />
            </Fold>
          );
        })}
      </div>
    ),
    notes: (
      <ul className="flex flex-col gap-5">
        {made.notes.map((note) => (
          <li key={note.key}>
            <h3 className="font-semibold text-primary">{note.title}</h3>
            <p className="whitespace-pre-line text-secondary">{note.body}</p>
          </li>
        ))}
      </ul>
    ),
  };

  const listCards = (
    <>
      <PlanCard label="To-dos" value={String(todos.length)} sub={todos.length > 0 ? `First: ${[...todos].sort((a, b) => (b.timing?.daysBefore ?? 0) - (a.timing?.daysBefore ?? 0))[0].label}` : undefined} onClick={() => setPanel("todos")} />
      <PlanCard label="Things to get" value={String(shown.supplies.filter((s) => !s.got).length)} sub={cost && `${cost.charAt(0).toUpperCase()}${cost.slice(1)} in all`} onClick={() => setPanel("supplies")} />
      <PlanCard label="Good to know" value={count(made.notes.length, "note", "notes")} sub={made.notes[0]?.title} onClick={() => setPanel("notes")} />
    </>
  );

  return (
    <section ref={top} aria-label="Ready-made plan" className="flex scroll-mt-20 flex-col gap-6">
      <nav aria-label="Steps" className="flex items-center gap-1">
        {flow.map((s, i) => {
          const on = !whole && s.id === step;
          const done = !whole && i < at;
          return (
            <button
              key={s.id}
              type="button"
              aria-label={s.label}
              aria-current={on ? "step" : undefined}
              onClick={() => openStep(s.id)}
              className={cx(
                "flex min-h-11 cursor-pointer items-center gap-2 rounded-full text-sm font-medium whitespace-nowrap outline-focus-ring focus-visible:outline-2 max-lg:flex-1 lg:pr-3 lg:pl-1.5 lg:hover:bg-secondary lg:max-xl:gap-1.5 lg:max-xl:pr-1.5",
                on ? "font-semibold text-primary" : "text-tertiary",
              )}
            >
              <span
                className={cx(
                  "flex items-center justify-center rounded-full text-xs font-semibold max-lg:h-1.5 max-lg:w-full max-lg:text-[0px] lg:size-6.5 lg:border",
                  on ? "border-brand bg-brand-solid text-primary_on-brand" : done ? "border-transparent max-lg:bg-brand-solid lg:bg-tertiary" : "border-primary max-lg:bg-tertiary",
                )}
              >
                {done ? <Check aria-hidden="true" className="size-3.5 max-lg:hidden" strokeWidth={3} /> : i + 1}
              </span>
              <span className="max-lg:hidden">{s.label}</span>
            </button>
          );
        })}
        <button type="button" onClick={() => (whole ? openStep(step) : (change(() => ({ whole: true })), toTop()))} className={cx(TEXT_BUTTON, "ml-auto min-h-11 shrink-0 pl-2 whitespace-nowrap max-lg:pl-3")}>
          {whole ? "Go step by step" : "See the whole plan"}
        </button>
      </nav>

      {!welcome && (
        <div>
          <h2 className="font-display text-2xl font-semibold text-primary sm:text-3xl">{whole ? (changing ? "Change the plan" : "The whole plan") : flow[at].title}</h2>
          {whole && <p className="text-secondary">{changing ? "What you've edited, finished or given to someone stays." : "Tap a card to change it."}</p>}
        </div>
      )}

      {welcome ? (
        // Beside the choices when there's room, so the first one shows without scrolling.
        <div className="grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-8 xl:grid-cols-[20rem_minmax(0,1fr)]">
          <Welcome title={kind.title} intro={kind.intro}>
            <PlanPicture name="food-dessert" />
            <PlanPicture name={(picked.find((a) => a.kind === "game") ?? picked[0])?.picture ?? "photos"} />
            <LookPicture look={look} />
            <PlanPicture name={pickedPicture(kind, choices, "food")?.picture ?? "food-meal"} />
            <PlanPicture name={pickedPicture(kind, choices, "gifts")?.picture ?? "gifts-open"} />
          </Welcome>
          {steps.basics}
        </div>
      ) : whole ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <PlanCard className="lg:col-span-2" picture={<LookPicture look={look} />} label="The look" value={look.name} onClick={() => setPanel("look")}>
            <ThemeColors colors={look.colors} size="size-5" />
          </PlanCard>
          <div className="flex flex-col gap-4 lg:col-span-4">
            <div className="grid gap-4 sm:auto-cols-fr sm:grid-flow-col">
              <PlanCard label="The basics" value={kind.line(choices)} onClick={() => setPanel("basics")} />
              {wants.length > 0 && <PlanCard label="Must-haves" value={wants[0] || "Nothing yet"} sub={wants[1] ? `Skip: ${wants[1]}` : undefined} onClick={() => setPanel("wants")} />}
            </div>
            <PlanCard className="flex-1" label="The day" value={startTime ? partyTimes(startTime, dayEnd(made) / 60) : "Set a time on the event"} onClick={() => openStep("day")}>
              <DayStrip kind={kind} choices={choices} plan={made} className="h-10 w-full" />
              <span className="line-clamp-2 text-sm text-secondary">
                {dayParts(made)
                  .map((part) => part.label)
                  .join(" · ")}
              </span>
            </PlanCard>
          </div>
          <PictureCard className="lg:col-span-2" step="food" label="Food" {...{ kind, choices }} fallback="food-meal" onClick={() => setPanel("food")} />
          <PlanCard
            className="lg:col-span-2"
            picture={<PlanPicture name={picked[0]?.picture ?? "photos"} />}
            label="Games and activities"
            value={picked.length > 0 ? namesOf(picked.map((a) => a.name)) : "None"}
            onClick={() => setPanel("gifts")}
          />
          <PictureCard className="lg:col-span-2" step="gifts" label="Gifts" {...{ kind, choices }} fallback="gifts-open" onClick={() => setPanel("gifts")} />
          <div className="grid gap-4 sm:col-span-2 sm:grid-cols-2 lg:col-span-6 lg:grid-cols-4">
            <PlanCard label="Helpers" value={helpers.length > 0 ? namesOf(helpers) : "Nobody yet"} onClick={() => setPanel("helpers")} />
            {listCards}
          </div>
        </div>
      ) : step === "day" ? (
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <DayTimeline kind={kind} choices={choices} setChoices={setChoices} plan={made} startTime={startTime} openStep={openStep} />
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1">{listCards}</div>
        </div>
      ) : (
        steps[step]
      )}

      {/* From scratch, the other parts are there to fill in, and the plan stays on offer here. */}
      {welcome && (
        <button type="button" onClick={() => go("todos")} className={cx(TEXT_BUTTON, "self-start text-tertiary")}>
          Start from scratch
        </button>
      )}

      <div className="sticky bottom-0 z-20 -mx-4 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-t border-secondary bg-primary px-4 py-3 sm:bottom-4 sm:mx-0 sm:rounded-2xl sm:border sm:px-5 sm:shadow-lg">
        {/* A phone has no room for it under the first step's welcome. */}
        <div className={cx("max-w-md min-w-0 flex-1 max-sm:max-w-none max-sm:basis-full", welcome && "max-sm:hidden")}>
          <DayStrip kind={kind} choices={choices} plan={made} />
          <p className="mt-1 flex justify-between text-sm text-tertiary">
            <span>{partyTimes(startTime ?? USUAL_START, dayEnd(made) / 60)}</span>
            <span>{cost}</span>
          </p>
        </div>
        <div className="flex items-center gap-2 max-sm:w-full max-sm:*:flex-1">
          {changing ? (
            <>
              <Button variant="outline" onClick={cancel}>
                Cancel
              </Button>
              <Button onClick={use}>Update the plan</Button>
            </>
          ) : (
            <>
              {!whole && at > 0 && (
                <Button variant="ghost" onClick={() => openStep(flow[at - 1].id)}>
                  Back
                </Button>
              )}
              <Button variant={whole || last ? "default" : "outline"} onClick={use}>
                Use this plan
              </Button>
              {!whole && !last && <Button onClick={() => openStep(flow[at + 1].id)}>Next</Button>}
            </>
          )}
        </div>
      </div>

      <Dialog open={panel !== null} onOpenChange={(now) => !now && setPanel(null)}>
        <DialogContent size={open === "todos" || open === "supplies" || open === "notes" ? "default" : "wider"} className="sm:max-h-[calc(100dvh-4rem)] sm:overflow-y-auto">
          {open && (
            <>
              <DialogHeader className="pr-8 text-left">
                <DialogTitle>{PANEL_TITLES[open]}</DialogTitle>
                {(open === "todos" || open === "supplies") && <p className="text-sm text-secondary">Untick what you don&apos;t need.</p>}
              </DialogHeader>
              {panels[open]}
              <Button className="sticky bottom-0 sm:justify-self-end" onClick={() => setPanel(null)}>
                Done
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

/** How many minutes the day runs, from when guests arrive. */
const dayEnd = (plan: Pick<ReadyPlan, "schedule">) => dayParts(plan).reduce((sum, part) => sum + part.minutes, 0);

const namesOf = (names: string[]) => (names.length <= 2 ? names.join(", ") : `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`);

/** What this is, and a few pictures of what's in it, on the first step. It's short, or the first choice ends up below the window. */
function Welcome({ title, intro, children }: { title: string; intro: string; children: ReactNode[] }) {
  const PLACES = [
    "top-1 left-0 -rotate-8",
    "top-0 right-[2%] rotate-7",
    "top-[20%] left-[28.5%] z-10 w-[43%]! -rotate-1",
    "bottom-0 left-[9%] rotate-5",
    "right-[8%] bottom-0 -rotate-5",
  ];
  return (
    <header className="grid grid-cols-[minmax(0,1fr)_8.5rem] items-center gap-x-4 gap-y-3 overflow-hidden rounded-3xl bg-linear-[105deg] from-[#fdf3e6] via-[#fbe9e6] to-[#e9f5f1] p-5 sm:grid-cols-[minmax(0,1fr)_16rem] sm:gap-x-6 lg:sticky lg:top-20 lg:grid-cols-1 lg:self-start dark:from-[#2d2620] dark:via-[#302325] dark:to-[#1e2b2a]">
      <h2 className="font-display text-2xl leading-tight font-semibold text-primary sm:self-end sm:text-3xl lg:text-2xl">{title}</h2>
      <p className="text-secondary max-sm:col-span-2 max-sm:row-start-2 sm:self-start">{intro}</p>
      <div aria-hidden="true" className="relative h-24 max-sm:col-start-2 max-sm:row-start-1 sm:col-start-2 sm:row-span-2 sm:row-start-1 sm:h-40 lg:col-start-1 lg:row-span-1 lg:row-start-3 lg:h-44">
        {children.map((picture, i) => (
          <span key={PLACES[i]} className={cx("absolute w-1/3 overflow-hidden rounded-lg border-2 border-white shadow-lg sm:rounded-xl sm:border-3", PLACES[i])}>
            {picture}
          </span>
        ))}
      </div>
    </header>
  );
}

/** One part of the whole plan. A click opens its choices. */
function PlanCard({ picture, label, value, sub, onClick, className, children }: { picture?: ReactNode; label: string; value: string; sub?: string; onClick: () => void; className?: string; children?: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={cx(tileClass(false), "w-full", className)}>
      {picture}
      <span className="flex w-full flex-1 flex-col gap-1 px-4 py-3">
        <span className="text-sm text-tertiary">{label}</span>
        <span className="font-display text-lg leading-snug font-semibold text-primary">{value}</span>
        {sub && <span className="text-sm text-secondary">{sub}</span>}
        {children && <span className="mt-1 flex flex-col gap-2">{children}</span>}
      </span>
    </button>
  );
}

/** The picked choice of a step that has pictures, or undefined, such as the food at a venue. */
function pickedPicture(kind: ReadyPlanContext["kind"], choices: ReadyChoices, step: "food" | "gifts") {
  for (const field of kind.fields(choices)) if (field.step === step && field.look === "pictures") return field.options.find((option) => option.value === field.value);
}

/** What a host said has to be there, and what to skip: the two "words" choices, or nothing for a kind without them. */
function wantsLines(kind: ReadyPlanContext["kind"], choices: ReadyChoices): string[] {
  return kind.fields(choices).flatMap((field) => (field.look === "words" ? [pickedWords(field).join(", ")] : []));
}

/** The card for a choice that's made from pictures, with the picked one. */
function PictureCard({ step, kind, choices, fallback, ...card }: { step: "food" | "gifts"; fallback: string; label: string; onClick: () => void; className?: string } & Pick<ReadyPlanContext, "kind"> & { choices: ReadyChoices }) {
  const option = pickedPicture(kind, choices, step);
  return <PlanCard picture={<PlanPicture name={option?.picture ?? fallback} />} value={option?.label ?? "From the venue"} sub={option?.sub} {...card} />;
}
