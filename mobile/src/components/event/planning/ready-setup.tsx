// The ready-made plan on the app's Planning tab: a baby shower's or a
// birthday's, with every choice already made, so a host can use it from the
// first step. It goes a step at a time: the basics, what has to be there, the
// look, food, gifts and games, who's helping, and the day. "Use this plan" is on
// every step, and "See the whole plan" shows all of it as cards. Nothing is
// saved until a host uses it.
// "Change the plan" on the Summary opens it again as the cards, and what the
// hosts changed or finished since then stays (@shared/ready-plan).
//
// The kind of event says which choices there are and what they make, so
// nothing here names one. The website's is ReadyPlanSetup
// (src/components/event-planning/ready-plan.tsx), and the rules are in "The
// ready-made plan" and "The setup screen" (.claude/rules/event-planning.md).
// The steps' choices are in ready-steps.tsx, the day in ready-day.tsx and the
// shared pieces in ready-parts.tsx.
//
// Where the app differs: a card on the whole plan opens its step, not a
// dialog over the cards, since a step can open a sheet of its own and a phone
// shows one sheet at a time. The to-dos, the things to get and the notes do
// open in a sheet. The bar with "Use this plan" ends the step, since the
// event's screen scrolls the whole tab.

import { useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { formatDollars, formatPlanDate, likelyTotal, partyTimes, shortName, timingLabel, USUAL_START } from "@shared/event-planning";
import { lookOf } from "@shared/plan-looks";
import { FOOD, dayParts, helpersOf, pickedWords, withRow, type ReadyChoices, type ReadyPlan } from "@shared/ready-plan";

import { Icon } from "@/components/icon";
import { Sheet } from "@/components/sheet";
import { Button, haptic, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

import { SheetBody } from "./controls";
import { roughly } from "./costs";
import { usePlan, type ReadyPlanContext } from "./plan-context";
import { DayStrip, DayTimeline } from "./ready-day";
import { ColorDots, Fold, KeepList, LookPicture, PlanPicture, tileStyle, useLast, type PlanLine } from "./ready-parts";
import { BasicsStep, FoodStep, GamesStep, HelpersStep, LookStep, TwoUp, WantsStep } from "./ready-steps";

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

/** What a card on the whole plan opens in a sheet. */
type PanelId = "todos" | "supplies" | "notes";
const PANEL_TITLES: Record<PanelId, string> = { todos: "To-dos", supplies: "Things to get", notes: "Good to know" };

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

export function ReadySetup({
  ready,
  draft,
  setDraft,
  onStep,
}: {
  ready: ReadyPlanContext;
  draft: SetupDraft | null;
  setDraft: Dispatch<SetStateAction<SetupDraft | null>>;
  /** Called when another step opens or the plan is used, so the screen can show its top. */
  onStep?: () => void;
}) {
  const theme = useTheme();
  const { go, startTime, sceneInUse, applyScene, label } = usePlan();
  const { kind, minutes } = ready;
  const changing = ready.choices !== null;
  // Kept by the tab, so looking at another part and coming back loses nothing.
  const from = `${kind.id}:${JSON.stringify(ready.choices)}`;
  const kept = draft?.from === from ? draft : null;
  const choices = kept?.choices ?? ready.start;
  const step = kept?.step ?? "basics";
  const whole = kept?.whole ?? changing;
  const onInvite = kept?.onInvite ?? false;
  const change = (next: (now: SetupDraft) => Partial<SetupDraft>) =>
    setDraft((now) => {
      const base: SetupDraft = now?.from === from ? now : { choices: ready.start, step: "basics", whole: changing, onInvite: false, from };
      return { ...base, ...next(base) };
    });
  const setChoices = (next: (now: ReadyChoices) => ReadyChoices) => change((now) => ({ choices: next(now.choices) }));
  const setOnInvite = (on: boolean) => change(() => ({ onInvite: on }));
  const [panel, setPanel] = useState<PanelId | null>(null);
  const set = (change: Partial<ReadyChoices>) => setChoices((now) => ({ ...now, ...change }));
  // Words a host has typed on a step and not added yet.
  const typingRef = useRef<(() => Partial<ReadyChoices>) | null>(null);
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

  const openStep = (next: StepId) => {
    const typed = typingRef.current?.();
    change((now) => ({ choices: { ...now.choices, ...typed }, step: next, whole: false }));
    setPanel(null);
    onStep?.();
  };
  const showWhole = () => {
    const typed = typingRef.current?.();
    change((now) => ({ choices: { ...now.choices, ...typed }, whole: true }));
    onStep?.();
  };
  const use = () => {
    haptic("success");
    if (onInvite && applyScene && look.scene && look.scene !== sceneInUse) void applyScene(look.scene);
    ready.use({ ...choices, ...typingRef.current?.() });
    setDraft(null);
    go("summary");
    // The first time, the setup is already on the summary, so `go` opens no other part.
    onStep?.();
  };
  const cancel = () => {
    setDraft(null);
    go("summary");
  };

  const props = { kind, choices, set, startTime, minutes, typingRef };
  const open = useLast(panel);
  const wants = wantsLines(kind, choices);
  const helpers = [...new Set(helpersOf(choices.helpers).values())].map((key) => shortName(key, label(key)));
  const picked = kind.activitiesFor(choices).filter((a) => choices.activities.includes(a.id));
  // A kind with nothing to ask there has no such step.
  const flow = STEPS.filter((s) => s.id !== "wants" || kind.fields(choices).some((field) => field.step === "wants"));
  const at = flow.findIndex((s) => s.id === step);
  const first = !whole && at === 0;
  const last = at === flow.length - 1;
  const end = dayEnd(made);

  const steps: Record<Exclude<StepId, "day">, ReactNode> = {
    basics: <BasicsStep {...props} />,
    wants: <WantsStep {...props} />,
    look: <LookStep {...props} sceneInUse={sceneInUse} onInvite={onInvite} setOnInvite={applyScene ? setOnInvite : null} />,
    food: <FoodStep {...props} rows={supplyLines(FOOD)} onKeep={onKeep} />,
    gifts: <GamesStep {...props} />,
    helpers: <HelpersStep {...props} />,
  };
  const panels: Record<PanelId, ReactNode> = {
    todos: WHEN.map((when) => ({
      ...when,
      rows: everything.todos
        .filter((todo) => todo.daysBefore >= when.from && todo.daysBefore <= when.to && dated.get(todo.key)?.status !== "done")
        .map((todo) => {
          const due = dated.get(todo.key)?.due;
          return { key: todo.key, label: todo.label, extra: due ? formatPlanDate(due) : timingLabel(todo.daysBefore), note: todo.note };
        }),
    }))
      .filter((when) => when.rows.length > 0)
      .map(({ label, rows }, i) => (
        <Fold key={label} title={label} sub={String(rows.filter((row) => !choices.off?.includes(row.key)).length)} start={i === 0}>
          <KeepList rows={rows} off={choices.off ?? []} onKeep={onKeep} />
        </Fold>
      )),
    supplies: everything.groups.map((group, i) => {
      const rows = supplyLines(group);
      return (
        <Fold key={group} title={group} sub={String(rows.filter((row) => !choices.off?.includes(row.key)).length)} start={i === 0}>
          <KeepList rows={rows} off={choices.off ?? []} onKeep={onKeep} />
        </Fold>
      );
    }),
    notes: (
      <View style={{ gap: spacing.lg }}>
        {made.notes.map((note) => (
          <View key={note.key} style={{ gap: 2 }}>
            <Text variant="subhead" style={{ fontWeight: "600" }}>
              {note.title}
            </Text>
            <Text variant="subhead" tone="secondary">
              {note.body}
            </Text>
          </View>
        ))}
      </View>
    ),
  };

  const firstTodo = [...todos].sort((a, b) => (b.timing?.daysBefore ?? 0) - (a.timing?.daysBefore ?? 0))[0];
  const listCards = (
    <View style={{ gap: spacing.md }}>
      <PlanCard label="To-dos" value={String(todos.length)} sub={firstTodo ? `First: ${firstTodo.label}` : undefined} onPress={() => setPanel("todos")} />
      <PlanCard label="Things to get" value={String(shown.supplies.filter((s) => !s.got).length)} sub={cost ? `${cost.charAt(0).toUpperCase()}${cost.slice(1)} in all` : undefined} onPress={() => setPanel("supplies")} />
      <PlanCard label="Good to know" value={count(made.notes.length, "note", "notes")} sub={made.notes[0]?.title} onPress={() => setPanel("notes")} />
    </View>
  );

  const foodPick = pickedPicture(kind, choices, "food");
  const giftsPick = pickedPicture(kind, choices, "gifts");

  return (
    <View style={{ gap: spacing.xl }} accessibilityLabel="Ready-made plan">
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <View accessibilityLabel="Steps" style={{ flex: 1, flexDirection: "row", gap: 4 }}>
          {flow.map((s, i) => {
            const on = !whole && s.id === step;
            const done = !whole && i < at;
            return (
              <Pressable
                key={s.id}
                accessibilityRole="button"
                accessibilityLabel={s.label}
                accessibilityState={{ selected: on }}
                onPress={() => {
                  haptic();
                  openStep(s.id);
                }}
                style={styles.stepTap}
              >
                <View style={[styles.stepBar, { backgroundColor: on || done ? theme.solid : theme.surfaceAlt, opacity: done ? 0.55 : 1 }]} />
              </Pressable>
            );
          })}
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            haptic();
            if (whole) openStep(step);
            else showWhole();
          }}
          hitSlop={8}
          style={({ pressed }) => ({ minHeight: 44, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
        >
          <Text variant="subhead" tone="tint" style={{ fontWeight: "600" }}>
            {whole ? "Go step by step" : "See the whole plan"}
          </Text>
        </Pressable>
      </View>

      {first && !changing ? (
        <Welcome title={kind.title} intro={kind.intro}>
          <PlanPicture name="food-dessert" />
          <PlanPicture name={(picked.find((a) => a.kind === "game") ?? picked[0])?.picture ?? "photos"} />
          <LookPicture look={look} />
          <PlanPicture name={foodPick?.picture ?? "food-meal"} />
          <PlanPicture name={giftsPick?.picture ?? "gifts-open"} />
        </Welcome>
      ) : (
        <View style={{ gap: spacing.xs }}>
          {!whole ? (
            <Text variant="footnote" tone="tertiary">
              {`Step ${at + 1} of ${flow.length}`}
            </Text>
          ) : null}
          <Text variant="title" accessibilityRole="header">
            {whole ? (changing ? "Change the plan" : "The whole plan") : flow[at].title}
          </Text>
          {whole ? (
            <Text variant="subhead" tone="secondary">
              {changing ? "What you've edited, finished or given to someone stays." : "Tap a card to change it."}
            </Text>
          ) : null}
        </View>
      )}

      {whole ? (
        <View style={{ gap: spacing.md }}>
          <PlanCard picture={<LookPicture look={look} />} label="The look" value={look.name} onPress={() => openStep("look")}>
            <ColorDots colors={look.colors} />
          </PlanCard>
          <PlanCard label="The basics" value={kind.line(choices)} onPress={() => openStep("basics")} />
          {wants.length > 0 ? <PlanCard label="Must-haves" value={wants[0] || "Nothing yet"} sub={wants[1] ? `Skip: ${wants[1]}` : undefined} onPress={() => openStep("wants")} /> : null}
          <PlanCard label="The day" value={startTime ? partyTimes(startTime, end / 60) : "Set a time on the event"} onPress={() => openStep("day")}>
            <DayStrip kind={kind} choices={choices} plan={made} style={{ height: 16 }} />
            <Text variant="footnote" tone="secondary" numberOfLines={2}>
              {dayParts(made)
                .map((part) => part.label)
                .join(" · ")}
            </Text>
          </PlanCard>
          <TwoUp>
            <PlanCard picture={<PlanPicture name={foodPick?.picture ?? "food-meal"} />} label="Food" value={foodPick?.label ?? "From the venue"} sub={foodPick?.sub} onPress={() => openStep("food")} />
            <PlanCard picture={<PlanPicture name={giftsPick?.picture ?? "gifts-open"} />} label="Gifts" value={giftsPick?.label ?? "From the venue"} sub={giftsPick?.sub} onPress={() => openStep("gifts")} />
          </TwoUp>
          <PlanCard picture={<PlanPicture name={picked[0]?.picture ?? "photos"} />} label="Games and activities" value={picked.length > 0 ? namesOf(picked.map((a) => a.name)) : "None"} onPress={() => openStep("gifts")} />
          <PlanCard label="Helpers" value={helpers.length > 0 ? namesOf(helpers) : "Nobody yet"} onPress={() => openStep("helpers")} />
          {listCards}
        </View>
      ) : step === "day" ? (
        <View style={{ gap: spacing.xl }}>
          <DayTimeline kind={kind} choices={choices} setChoices={setChoices} plan={made} startTime={startTime} openStep={openStep} />
          {listCards}
        </View>
      ) : (
        steps[step]
      )}

      {/* From scratch, the other parts are there to fill in, and the plan stays on offer here. */}
      {first && !changing ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            haptic();
            go("todos");
          }}
          hitSlop={8}
          style={({ pressed }) => ({ alignSelf: "flex-start", minHeight: 44, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
        >
          <Text variant="subhead" tone="tertiary" style={{ fontWeight: "600" }}>
            Start from scratch
          </Text>
        </Pressable>
      ) : null}

      <View style={[styles.bar, { borderColor: theme.border, backgroundColor: theme.surface }]}>
        <View style={{ gap: 6 }}>
          <DayStrip kind={kind} choices={choices} plan={made} />
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md }}>
            <Text variant="footnote" tone="tertiary">
              {partyTimes(startTime ?? USUAL_START, end / 60)}
            </Text>
            <Text variant="footnote" tone="tertiary">
              {cost}
            </Text>
          </View>
        </View>
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          {changing ? (
            <>
              <Button title="Cancel" variant="secondary" size="medium" style={{ flex: 1 }} onPress={cancel} />
              <Button title="Update the plan" size="medium" style={{ flex: 1 }} onPress={use} />
            </>
          ) : (
            <>
              {!whole && at > 0 ? <Button title="Back" variant="ghost" size="medium" style={{ flex: 0.8, paddingHorizontal: 0 }} onPress={() => openStep(flow[at - 1].id)} /> : null}
              <Button title="Use this plan" variant={whole || last ? "primary" : "secondary"} size="medium" style={{ flex: 1.7, paddingHorizontal: 0 }} onPress={use} />
              {!whole && !last ? <Button title="Next" size="medium" style={{ flex: 1 }} onPress={() => openStep(flow[at + 1].id)} /> : null}
            </>
          )}
        </View>
      </View>

      <Sheet visible={panel !== null} onClose={() => setPanel(null)} title={open ? PANEL_TITLES[open] : ""}>
        {open ? (
          <SheetBody>
            {open === "todos" || open === "supplies" ? (
              <Text variant="footnote" tone="tertiary" style={{ paddingBottom: spacing.sm }}>
                Untick what you don&apos;t need.
              </Text>
            ) : null}
            {panels[open]}
            <Button title="Done" style={{ marginTop: spacing.md, marginBottom: spacing.sm }} onPress={() => setPanel(null)} />
          </SheetBody>
        ) : null}
      </Sheet>
    </View>
  );
}

/** How many minutes the day runs, from when guests arrive. */
const dayEnd = (plan: Pick<ReadyPlan, "schedule">) => dayParts(plan).reduce((sum, part) => sum + part.minutes, 0);

const namesOf = (names: string[]) => (names.length <= 2 ? names.join(", ") : `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`);

/** Where each of the welcome's pictures sits, and how it's turned. The middle one is the look, on top. */
const PLACES: { left: `${number}%`; top: `${number}%`; width: `${number}%`; rotate: string; z?: number }[] = [
  { left: "0%", top: "2%", width: "34%", rotate: "-8deg" },
  { left: "64%", top: "0%", width: "34%", rotate: "7deg" },
  { left: "28%", top: "18%", width: "44%", rotate: "-1deg", z: 1 },
  { left: "8%", top: "52%", width: "33%", rotate: "5deg" },
  { left: "59%", top: "52%", width: "33%", rotate: "-5deg" },
];

/** The top of the first step: what this is, and a few pictures of what's in it. It's short, so the first choice is close by. */
function Welcome({ title, intro, children }: { title: string; intro: string; children: ReactNode[] }) {
  const theme = useTheme();
  return (
    <View style={[styles.welcome, { backgroundColor: theme.dark ? "#302325" : "#fbe9e6" }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Text variant="title" accessibilityRole="header" style={{ flex: 1, fontSize: 24, lineHeight: 30 }}>
          {title}
        </Text>
        <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ width: 140, height: 100 }}>
          {children.map((picture, i) => (
            <View
              key={i}
              style={[
                styles.welcomePicture,
                { left: PLACES[i].left, top: PLACES[i].top, width: PLACES[i].width, zIndex: PLACES[i].z ?? 0, transform: [{ rotate: PLACES[i].rotate }] },
              ]}
            >
              {picture}
            </View>
          ))}
        </View>
      </View>
      <Text variant="callout" tone="secondary">
        {intro}
      </Text>
    </View>
  );
}

/** One part of the whole plan. A tap opens its choices. */
function PlanCard({ picture, label, value, sub, onPress, children }: { picture?: ReactNode; label: string; value: string; sub?: string; onPress: () => void; children?: ReactNode }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[label, value, sub].filter(Boolean).join(", ")}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => tileStyle(false, theme, pressed)}
    >
      {picture}
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="footnote" tone="tertiary">
            {label}
          </Text>
          <Text variant="title" style={{ fontSize: 18, lineHeight: 23 }}>
            {value}
          </Text>
          {sub ? (
            <Text variant="footnote" tone="secondary">
              {sub}
            </Text>
          ) : null}
          {children ? <View style={{ gap: spacing.sm, marginTop: 4 }}>{children}</View> : null}
        </View>
        <Icon name="chevronRight" size={14} color={theme.textTertiary} />
      </View>
    </Pressable>
  );
}

/** What a host said has to be there, and what to skip: the two "words" choices, or nothing for a kind without them. */
function wantsLines(kind: ReadyPlanContext["kind"], choices: ReadyChoices): string[] {
  return kind.fields(choices).flatMap((field) => (field.look === "words" ? [pickedWords(field).join(", ")] : []));
}

/** The picked choice of a step that has pictures, or undefined, such as the food at a venue. */
function pickedPicture(kind: ReadyPlanContext["kind"], choices: ReadyChoices, step: "food" | "gifts") {
  for (const field of kind.fields(choices)) if (field.step === step && field.look === "pictures") return field.options.find((option) => option.value === field.value);
}

const styles = StyleSheet.create({
  stepTap: { flex: 1, minHeight: 44, justifyContent: "center" },
  stepBar: { height: 6, borderRadius: 3 },
  welcome: { borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md, overflow: "hidden" },
  welcomePicture: { position: "absolute", borderRadius: radius.sm, borderWidth: 2, borderColor: "#FFFFFF", overflow: "hidden" },
  bar: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.md, gap: spacing.md },
});
