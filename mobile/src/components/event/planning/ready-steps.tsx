// The choices on the ready-made plan's setup screen, a step at a time
// (ready-setup.tsx): the basics, what has to be there, the look, the food, gifts
// and games, and who's helping. A card on the whole plan opens the same ones. The kind of event says which
// choices there are (@shared/ready-plan), so nothing here names one. The
// website's are in src/components/event-planning/ready-steps.tsx.

import { Children, useEffect, useMemo, useState, type ReactNode, type RefObject } from "react";
import { Pressable, ScrollView, Share, StyleSheet, View } from "react-native";

import { partyTimes } from "@shared/event-planning";
import { EVENT_SCENES, eventScene } from "@shared/event-scenes";
import type { HeaderOccasion } from "@shared/list-headers";
import { MOST_OWN_COLORS, OWN_LOOK, PLAIN_LOOKS, lookOf, sceneLooks } from "@shared/plan-looks";
import { FOOD, MOST_WORDS, WORDS_LENGTH, helperParts, helpersOf, partPicture, withHelper, type ChoiceCheck, type ChoiceField, type ChoiceStep, type ReadyActivity, type ReadyChoices, type ReadyPlanKind, type ReadyTheme } from "@shared/ready-plan";

import { Icon } from "@/components/icon";
import { SegmentedControl } from "@/components/segmented-control";
import { Sheet } from "@/components/sheet";
import { Button, Chip, CHIP_ROW, Field as TextField, GroupHeading, haptic, hitSlopFor, Stepper, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

import { PersonPicker, SheetBody } from "./controls";
import { ActivityCard, ActivitySheet, Box, ColorDots, Fold, KeepList, LookPicture, PictureCheck, PictureTile, PlanPicture, tileStyle, type PlanLine } from "./ready-parts";

export interface StepProps {
  kind: ReadyPlanKind;
  choices: ReadyChoices;
  set: (change: Partial<ReadyChoices>) => void;
  /** When the party starts, HH:MM, or null with no time yet. */
  startTime: string | null;
  /** How long the invitation says it is, in minutes, or null. */
  minutes: number | null;
  /** Adds the words a host has typed on the step and not added yet, or null. */
  typingRef: RefObject<(() => Partial<ReadyChoices>) | null>;
}

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ gap: spacing.md }}>
      <GroupHeading>{label}</GroupHeading>
      {children}
    </View>
  );
}

/** Its children two to a row, the same width. */
export function TwoUp({ children, gap = spacing.md }: { children: ReactNode; gap?: number }) {
  const items = Children.toArray(children);
  const rows: ReactNode[][] = [];
  for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2));
  return (
    <View style={{ gap }}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: "row", gap }}>
          {row.map((item, c) => (
            <View key={c} style={{ flex: 1, minWidth: 0 }}>
              {item}
            </View>
          ))}
          {row.length === 1 ? <View style={{ flex: 1 }} /> : null}
        </View>
      ))}
    </View>
  );
}

/** A box to tick under a choice, for an answer that brings up another question. */
function Check({ check, set }: { check: ChoiceCheck<ReadyChoices>; set: StepProps["set"] }) {
  return <CheckRow label={check.label} hint={check.hint} on={check.on} onChange={(on) => set(check.set(on))} />;
}

export function CheckRow({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: on }}
      onPress={() => {
        haptic();
        onChange(!on);
      }}
      style={({ pressed }) => [styles.check, { opacity: pressed ? 0.6 : 1 }]}
    >
      <View style={{ paddingTop: 1 }}>
        <Box on={on} />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="subhead">{label}</Text>
        {hint ? (
          <Text variant="footnote" tone="tertiary">
            {hint}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

// ── Any choice ───────────────────────────────────────────────

function Field({ field, set, startTime, minutes, typingRef }: { field: ChoiceField<ReadyChoices> } & Pick<StepProps, "set" | "startTime" | "minutes" | "typingRef">) {
  const theme = useTheme();
  if (field.look === "number") {
    return (
      <Labeled label={field.label}>
        <View style={{ alignSelf: "flex-start" }}>
          <Stepper label={field.label} value={field.value} min={field.min} max={field.max} onChange={(value) => set(field.set(value))} />
        </View>
      </Labeled>
    );
  }
  if (field.look === "hours") {
    const said = startTime && minutes ? partyTimes(startTime, minutes / 60) : null;
    const tiles = field.options.map((option) => {
      const on = option.open ? field.value >= option.value : field.value === option.value;
      // The longest one is as long as the invitation says.
      const hours = option.open ? Math.max(option.value, on ? field.value : 0, (minutes ?? 0) / 60) : option.value;
      const or = option.open && hours === option.value && minutes !== option.value * 60;
      const times = startTime ? `${partyTimes(startTime, hours)}${or ? " or later" : ""}` : null;
      return (
        <Pressable
          key={option.value}
          accessibilityRole="radio"
          accessibilityLabel={times ? `${option.label}, ${times}` : option.label}
          accessibilityState={{ checked: on }}
          onPress={() => {
            haptic();
            set(field.set(hours));
          }}
          style={({ pressed }) => [tileStyle(on, theme, pressed), styles.hours, on && { backgroundColor: theme.tintSoft }]}
        >
          <Text variant="subhead" style={{ fontWeight: "600" }}>
            {option.label}
          </Text>
          {times ? (
            <Text variant="footnote" tone="tertiary" style={{ textAlign: "center" }}>
              {times}
            </Text>
          ) : null}
        </Pressable>
      );
    });
    return (
      <Labeled label={field.label}>
        {tiles.length > 3 ? <TwoUp gap={spacing.sm}>{tiles}</TwoUp> : <View style={{ flexDirection: "row", gap: spacing.sm }}>{tiles.map((tile) => <View key={tile.key} style={{ flex: 1 }}>{tile}</View>)}</View>}
        {said && minutes !== Math.round(field.value * 60) ? (
          <Text variant="footnote" tone="tertiary">
            Your invitation says {said}.
          </Text>
        ) : null}
      </Labeled>
    );
  }
  if (field.look === "many") {
    return (
      <Labeled label={field.label}>
        <View style={{ gap: spacing.sm }}>
          {field.options.map((option) => (
            <PictureCheck key={option.value} picture={option.picture!} label={option.label} on={option.on} onPress={() => set(field.set(option.value))} />
          ))}
        </View>
        {field.check ? <Check check={field.check} set={set} /> : null}
      </Labeled>
    );
  }
  if (field.look === "words") return <WordsField field={field} set={set} typingRef={typingRef} />;
  const pick = (value: string) => set(field.set(value));
  let control: ReactNode;
  if (field.look === "pictures") {
    // Three fit one under another with the picture beside the words. More go two to a row.
    const tiles = field.options.map((option) => (
      <PictureTile
        key={option.value}
        picture={<PlanPicture name={option.picture!} />}
        label={option.label}
        sub={option.sub}
        on={option.value === field.value}
        onPress={() => pick(option.value)}
        wide={field.options.length <= 3}
      />
    ));
    control = field.options.length <= 3 ? <View style={{ gap: spacing.sm }}>{tiles}</View> : <TwoUp gap={spacing.sm}>{tiles}</TwoUp>;
  } else if (field.look === "chips") {
    control = (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {field.options.map((option) => (
          <Chip key={option.value} label={option.label} selected={option.value === field.value} onPress={() => pick(option.value)} />
        ))}
      </View>
    );
  } else {
    control = <SegmentedControl accessibilityLabel={field.label} options={field.options.map(({ value, label }) => ({ value, label }))} value={field.value} onChange={pick} />;
  }
  const picked = field.look === "pictures" ? null : field.options.find((option) => option.value === field.value);
  return (
    <Labeled label={field.label}>
      {control}
      {picked?.sub ? (
        <Text variant="footnote" tone="tertiary">
          {picked.sub}
        </Text>
      ) : null}
      {field.check ? <Check check={field.check} set={set} /> : null}
    </Labeled>
  );
}

/**
 * Common answers to tick, and a field for words of the host's own. Done on the
 * keyboard, Add or leaving the field adds them. A tap on another button leaves
 * the keyboard up, so what's typed waits in `typingRef` for "Use this plan", and
 * is added when another step opens.
 */
function WordsField({ field, set, typingRef }: { field: Extract<ChoiceField<ReadyChoices>, { look: "words" }> } & Pick<StepProps, "set" | "typingRef">) {
  const theme = useTheme();
  const [typed, setTyped] = useState("");
  useEffect(() => {
    if (!typed.trim()) return;
    const words = () => field.setWords([...field.words, typed]);
    typingRef.current = words;
    return () => {
      if (typingRef.current === words) typingRef.current = null;
    };
  }, [typed, field, typingRef]);
  const add = () => {
    if (typed.trim()) set(field.setWords([...field.words, typed]));
    setTyped("");
  };
  return (
    <Labeled label={field.label}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {field.options.map((option) => (
          <Chip key={option.value} label={option.label} selected={option.on} onPress={() => set(field.set(option.value))} />
        ))}
        {field.words.map((words) => (
          <Pressable
            key={words}
            accessibilityRole="button"
            accessibilityLabel={`Remove ${words}`}
            hitSlop={hitSlopFor(36)}
            onPress={() => {
              haptic();
              set(field.setWords(field.words.filter((other) => other !== words)));
            }}
            style={({ pressed }) => [styles.word, { backgroundColor: theme.tintSoft, borderColor: theme.tint, opacity: pressed ? 0.7 : 1 }]}
          >
            <Text variant="subhead" tone="tint" style={{ flexShrink: 1, fontWeight: "600" }}>
              {words}
            </Text>
            <Icon name="close" size={12} color={theme.tint} weight="bold" />
          </Pressable>
        ))}
      </View>
      {field.words.length < MOST_WORDS ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <TextField
              accessibilityLabel={`Something else for "${field.label}"`}
              placeholder={field.placeholder}
              maxLength={WORDS_LENGTH}
              value={typed}
              onChangeText={setTyped}
              onSubmitEditing={add}
              onBlur={add}
              returnKeyType="done"
            />
          </View>
          <Button title="Add" variant="secondary" size="medium" onPress={add} />
        </View>
      ) : null}
    </Labeled>
  );
}

/** A kind's choices for one step. */
function Fields({ step, ...props }: StepProps & { step: ChoiceStep }) {
  return (
    <View style={{ gap: spacing.xl }}>
      {props.kind
        .fields(props.choices)
        .filter((field) => field.step === step)
        .map((field) => (
          <Field key={field.label} field={field} {...props} />
        ))}
    </View>
  );
}

// ── The basics ───────────────────────────────────────────────

export function BasicsStep(props: StepProps) {
  return <Fields step="basics" {...props} />;
}

// ── What has to be there ─────────────────────────────────────

export function WantsStep(props: StepProps) {
  const theme = useTheme();
  const questions = props.kind.questions?.(props.choices);
  return (
    <View style={{ gap: spacing.xl }}>
      <Fields step="wants" {...props} />
      {/* For a host who's planning it for someone else: the questions as text, to send them. */}
      {questions ? (
        <View style={[styles.lookCard, { borderColor: theme.border }]}>
          <Text variant="headline">Not sure? Ask {questions.who}.</Text>
          <Text variant="footnote" tone="secondary">
            A few questions to text them. Add their answers here.
          </Text>
          <Button
            title="Send the questions"
            variant="secondary"
            size="medium"
            style={{ alignSelf: "flex-start" }}
            onPress={() => {
              haptic();
              void Share.share({ title: questions.title, message: questions.text });
            }}
          />
        </View>
      ) : null}
    </View>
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
/** How many pictures show before "Show all", for a group with more than fit in a few more rows. */
const FIRST_LOOKS = 12;

const groupOf = (look: ReadyTheme, occasion: HeaderOccasion): LookGroup =>
  look.id === OWN_LOOK ? "own" : PLAIN_LOOKS.some((plain) => plain.id === look.id) ? "plain" : eventScene(look.scene)?.suits.includes(occasion) ? occasion : look.scene ? "all" : occasion;

export function LookStep({ kind, choices, set, sceneInUse, onInvite, setOnInvite }: StepProps & { sceneInUse: string | null; onInvite: boolean; setOnInvite: ((on: boolean) => void) | null }) {
  const theme = useTheme();
  const look = lookOf(kind.themes, choices);
  const [group, setGroup] = useState<LookGroup>(() => groupOf(look, kind.occasion));
  const [all, setAll] = useState(false);
  const pictures = sceneLooks(kind.themes, kind.occasion);
  // The kind's own look with no picture, such as "Simple and soft", is with its pictures.
  const simple = kind.themes.filter((t) => !t.scene);
  const onInvitation = (t: ReadyTheme) => t.scene !== null && t.scene === sceneInUse;
  const inGroup = pictures.filter((t) => group === "all" || eventScene(t.scene)!.suits.includes(group as HeaderOccasion));
  // The one on the invitation first.
  const ordered = [...inGroup.filter(onInvitation), ...inGroup.filter((t) => !onInvitation(t)), ...(group === kind.occasion ? simple : [])];
  let shown = all || ordered.length <= FIRST_LOOKS + 4 ? ordered : ordered.slice(0, FIRST_LOOKS);
  // The picked one always shows.
  const picked = ordered.find((t) => t.id === look.id);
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
    <View style={{ gap: spacing.lg }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Kinds of look" {...CHIP_ROW}>
        {groups.map((g) => (
          <Chip key={g.id} label={g.label} selected={group === g.id} onPress={() => openGroup(g.id)} />
        ))}
      </ScrollView>

      {group === "own" ? (
        <OwnLook choices={choices} set={set} />
      ) : (
        <TwoUp gap={spacing.sm}>
          {(group === "plain" ? PLAIN_LOOKS : shown).map((t) => (
            <PictureTile
              key={t.id}
              picture={<LookPicture look={t} />}
              label={t.name}
              flag={onInvitation(t) ? "On your invitation" : undefined}
              on={t.id === look.id}
              onPress={() => set({ theme: t.id })}
            />
          ))}
        </TwoUp>
      )}
      {group !== "own" && group !== "plain" && ordered.length > shown.length ? (
        <Button title={`Show all ${ordered.length}`} variant="secondary" size="medium" style={{ alignSelf: "flex-start" }} onPress={() => setAll(true)} />
      ) : null}

      <View style={[styles.lookCard, { borderColor: theme.border }]}>
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.md }}>
          <Text variant="headline">{look.name}</Text>
          <ColorDots colors={look.colors} />
        </View>
        {look.note ? (
          <Text variant="footnote" tone="secondary">
            {look.note}
          </Text>
        ) : null}
        {look.scene && !onInvitation(look) && setOnInvite ? <CheckRow label="Use it on the invitation too" hint="Guests see it once you use the plan." on={onInvite} onChange={setOnInvite} /> : null}
      </View>
    </View>
  );
}

/** The colors a host can pick for their own look: every set of colors's, once each. */
const SWATCHES = [...new Set(PLAIN_LOOKS.flatMap((l) => l.colors.map((c) => c.toLowerCase())))];

function OwnLook({ choices, set }: Pick<StepProps, "choices" | "set">) {
  const theme = useTheme();
  const { colors } = lookOf([], { ...choices, theme: OWN_LOOK });
  // The color being changed, or the next one when adding.
  const [editing, setEditing] = useState<number | null>(null);
  const setColors = (ownColors: string[]) => set({ ownColors });
  const pickColor = (color: string) => {
    if (editing === null) return;
    setColors(editing >= colors.length ? [...colors, color] : colors.map((c, i) => (i === editing ? color : c)));
    setEditing(null);
  };
  return (
    <View style={{ gap: spacing.lg }}>
      <TextField label="Name it" placeholder="Wildflowers and linen" maxLength={60} value={choices.ownName ?? ""} onChangeText={(ownName) => set({ ownName })} />
      <View style={{ gap: 6 }}>
        <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
          Colors
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
          {colors.map((color, i) => (
            <View key={i}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Color ${i + 1}`}
                onPress={() => {
                  haptic();
                  setEditing(i);
                }}
                style={({ pressed }) => [styles.swatch, { backgroundColor: color, borderColor: theme.border, opacity: pressed ? 0.7 : 1 }]}
              />
              {colors.length > 1 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove color ${i + 1}`}
                  hitSlop={hitSlopFor(24)}
                  onPress={() => {
                    haptic();
                    setColors(colors.filter((_, j) => j !== i));
                  }}
                  style={[styles.removeColor, { backgroundColor: theme.surface, borderColor: theme.border }]}
                >
                  <Icon name="close" size={11} color={theme.textTertiary} weight="bold" />
                </Pressable>
              ) : null}
            </View>
          ))}
          {colors.length < MOST_OWN_COLORS ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add a color"
              onPress={() => {
                haptic();
                setEditing(colors.length);
              }}
              style={({ pressed }) => [styles.swatch, styles.addColor, { borderColor: theme.textTertiary, opacity: pressed ? 0.7 : 1 }]}
            >
              <Icon name="add" size={20} color={theme.textTertiary} />
            </Pressable>
          ) : null}
        </View>
      </View>
      <Sheet visible={editing !== null} onClose={() => setEditing(null)} title={editing !== null && editing >= colors.length ? "Add a color" : "Pick a color"}>
        <SheetBody>
          <View style={styles.palette}>
            {SWATCHES.map((color) => {
              const on = editing !== null && colors[editing]?.toLowerCase() === color;
              return (
                <Pressable
                  key={color}
                  accessibilityRole="radio"
                  accessibilityLabel={color}
                  accessibilityState={{ checked: on }}
                  onPress={() => {
                    haptic();
                    pickColor(color);
                  }}
                  style={({ pressed }) => [styles.swatch, { backgroundColor: color, borderColor: on ? theme.tint : theme.border, borderWidth: on ? 3 : 1, opacity: pressed ? 0.7 : 1 }]}
                />
              );
            })}
          </View>
        </SheetBody>
      </Sheet>
    </View>
  );
}

// ── Food ─────────────────────────────────────────────────────

/** The notes about what's safe to serve, by key. */
const FOOD_NOTES = ["note.food-safety", "note.choking", "note.allergies"];

export function FoodStep({ rows, onKeep, ...props }: StepProps & { rows: PlanLine[]; onKeep: (key: string, on: boolean) => void }) {
  const theme = useTheme();
  const notes = props.kind.plan(props.choices).notes.filter((note) => FOOD_NOTES.includes(note.key));
  return (
    <View style={{ gap: spacing.xl }}>
      <Fields step="food" {...props} />
      <Labeled label={FOOD}>
        <KeepList rows={rows} off={props.choices.off ?? []} onKeep={onKeep} />
      </Labeled>
      {notes.length > 0 ? (
        <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.border }}>
          {notes.map((note) => (
            <Fold key={note.key} title={note.title}>
              <Text variant="footnote" tone="secondary">
                {note.body}
              </Text>
            </Fold>
          ))}
        </View>
      ) : null}
    </View>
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
    <View style={{ gap: spacing.sm }}>
      {list.map((activity) => (
        <ActivityCard key={activity.id} activity={activity} added={isOn(activity)} onToggle={() => toggle(activity)} onOpen={() => setHow(activity)} />
      ))}
    </View>
  );
  return (
    <View style={{ gap: spacing.xl }}>
      <Fields step="gifts" {...props} />
      <Labeled label="Games and activities on your plan">
        {picked.length > 0 ? (
          cards(picked)
        ) : (
          <Text variant="subhead" tone="secondary">
            None, and that&apos;s fine too.
          </Text>
        )}
        <CheckRow label={kind.favorsLabel} on={choices.favors} onChange={(favors) => set({ favors })} />
      </Labeled>
      <Labeled label="More ideas">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Kinds of activity" {...CHIP_ROW}>
          {IDEA_FILTERS.map((f) => (
            <Chip key={f.id} label={f.label} selected={filter === f.id} onPress={() => setFilter(f.id)} />
          ))}
        </ScrollView>
        {cards(shown)}
        {ideas.length > shown.length ? (
          <Button title={`Show ${ideas.length - shown.length} more`} variant="ghost" size="medium" style={{ alignSelf: "flex-start", paddingHorizontal: 0 }} onPress={() => setAll(true)} />
        ) : null}
      </Labeled>
      <ActivitySheet activity={how} people={people} added={how !== null && isOn(how)} onToggle={() => how && toggle(how)} onClose={() => setHow(null)} />
    </View>
  );
}

// ── Who's helping ────────────────────────────────────────────

/** A card for each part of the plan, to give to one person. Nobody is told: the host sends each their part from the Summary. */
export function HelpersStep({ kind, choices, set }: StepProps) {
  const theme = useTheme();
  // Without the helpers, so a part lists the same to-dos whoever has it.
  const parts = useMemo(() => helperParts(kind.plan({ ...choices, helpers: [] })), [kind, choices]);
  const given = helpersOf(choices.helpers);
  return (
    <View style={{ gap: spacing.md }}>
      <Text variant="subhead" tone="secondary">
        Nobody hears about it until you send them their part, from the Summary.
      </Text>
      {parts.map(({ id, label, todos }) => {
        const who = given.get(id);
        const picture = partPicture(kind, choices, id);
        return (
          <View key={id} style={[styles.part, { borderColor: theme.border, backgroundColor: theme.surface }]}>
            <View style={{ width: 104 }}>
              {picture ? <PlanPicture name={picture} style={styles.partPicture} /> : <LookPicture look={lookOf(kind.themes, choices)} style={styles.partPicture} />}
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 4, padding: spacing.md }}>
              <Text variant="headline">{label}</Text>
              {todos.length > 0 ? (
                <Text variant="footnote" tone="tertiary" numberOfLines={2}>
                  {todos.join(" · ")}
                </Text>
              ) : null}
              <View style={{ flexDirection: "row", marginTop: spacing.xs }}>
                <PersonPicker action="Choose someone" what={label} value={who ? [who] : []} onChange={([next]) => set(withHelper(choices, id, next ?? null))} />
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  part: { flexDirection: "row", borderWidth: 1, borderRadius: radius.lg, overflow: "hidden" },
  // As tall as the words beside it.
  partPicture: { flex: 1, aspectRatio: undefined },
  check: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md, minHeight: 44, paddingVertical: spacing.sm },
  hours: { alignItems: "center", justifyContent: "center", gap: 2, paddingVertical: spacing.md, paddingHorizontal: spacing.xs, minHeight: 64 },
  word: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 36, maxWidth: "100%", borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 6 },
  lookCard: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
  swatch: { width: 52, height: 52, borderRadius: radius.md, borderWidth: 1 },
  addColor: { borderStyle: "dashed", alignItems: "center", justifyContent: "center" },
  removeColor: { position: "absolute", top: -8, right: -8, width: 24, height: 24, borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  palette: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md, paddingBottom: spacing.lg },
});
