// The supplies on the app's Planning tab: the things the party needs, under
// headings the hosts choose. Ticking one means it's got. A tap on a tile opens
// it across the whole width, with where it comes from, who brings it and what
// it cost. The website's are in src/components/event-planning/supplies.tsx.
// Rental quotes are only on the website for now.

import { useState } from "react";
import { Alert, Pressable, StyleSheet, Switch, TextInput, View } from "react-native";

import {
  formatClock,
  formatDollars,
  newSupply,
  newTodo,
  openTodosFor,
  shortName,
  sortSchedule,
  sourceLabel,
  suppliedBy,
  supplyGroups,
  supplyNeedsSomeone,
  SUPPLY_SOURCES,
  type PlanSignupRow,
  type Supply,
} from "@shared/event-planning";
import { dueLabel, notYet, readSupply, SUPPLY_SUGGESTIONS } from "@shared/plan-quick-add";

import { ChoiceSheet } from "@/components/choice-sheet";
import { Icon } from "@/components/icon";
import { Sheet } from "@/components/sheet";
import { Button, haptic, hitSlopFor, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

import {
  dollarsFrom,
  EmptyList,
  FilterChip,
  GuestsBadge,
  ListHeading,
  NumberField,
  OpenRow,
  PersonPicker,
  PlanChip,
  QuickAdd,
  SavedText,
  SheetBody,
  Suggestions,
  Tick,
  useFilterWho,
  wholeFrom,
  WhoseFilter,
} from "./controls";
import { HeadcountNotice } from "./headcount";
import { newId, shownBy, signupFor, signupGoes, useEmptyText, usePlan, useStopAsking, type PlanSpot } from "./plan-context";
import { activityIcon, IconTile, PlanGlyph, supplyIcon, timeIcon, todoIcon, useTone } from "./plan-icons";
import { RentalQuotes } from "./rentals";

/** The supplies the filter shows. */
export function useShownSupplies(): Supply[] {
  const { plan, filter, signupRows } = usePlan();
  return plan.supplies.filter((supply) =>
    // Someone with a to-do to get it has it too, as the tile shows.
    shownBy(filter, suppliedBy(supply, plan.todos), supplyNeedsSomeone(supply, plan.todos, signupFor(supply, signupRows))),
  );
}

/** Changes to one supply. */
export function useSupplies() {
  const { plan, update, askRemove, signupRows, go } = usePlan();
  const stopAsking = useStopAsking();
  const patch = (id: string, change: Partial<Supply>) => update((p) => ({ ...p, supplies: p.supplies.map((s) => (s.id === id ? { ...s, ...change } : s)) }));
  return {
    patch,
    ask: (supply: Supply, asking: boolean) =>
      asking
        ? patch(supply.id, { askGuests: true, who: null })
        : stopAsking(supply.label, signupFor(supply, signupRows), () => patch(supply.id, { askGuests: false })),
    addTodo: (supply: Supply) => {
      const verb = supply.source === "rent" ? "Book" : supply.source === "borrow" ? "Pick up" : "Get";
      const todo = { ...newTodo(`${verb} the ${supply.label.toLowerCase()}`, newId()), supplyIds: [supply.id] };
      update((p) => ({ ...p, todos: [...p.todos, todo] }));
      go("todos", todo.id);
    },
    remove: (supply: Supply) =>
      askRemove({
        title: `Remove "${supply.label}"?`,
        description: [
          signupGoes(signupFor(supply, signupRows), supply.askGuests) || "It comes off the supplies, and off whatever uses it.",
          plan.things.some((t) => t.supplyId === supply.id) && "It comes off the map too.",
        ]
          .filter(Boolean)
          .join(" "),
        // Rows that named it are left as they are: the plan drops a link to a supply that's gone when it's read.
        onConfirm: () =>
          update((p) => ({
            ...p,
            supplies: p.supplies.filter((s) => s.id !== supply.id),
            // A section stays after its last supply goes, until the host removes it.
            groups: supplyGroups(p),
          })),
      }),
    // The section it left stays too.
    move: (supply: Supply, group: string) => update((p) => ({ ...p, groups: supplyGroups(p), supplies: p.supplies.map((s) => (s.id === supply.id ? { ...s, group } : s)) })),
    groups: supplyGroups(plan),
  };
}

export type SupplyActions = ReturnType<typeof useSupplies>;

function SupplySuggestions() {
  const { plan, update, count } = usePlan();
  return (
    <Suggestions
      kind="supply"
      items={notYet(SUPPLY_SUGGESTIONS, plan.supplies).map((s) => s.label)}
      onAdd={(item) => {
        const found = SUPPLY_SUGGESTIONS.find((s) => s.label === item)!;
        const each = found.perGuest && count.coming > 0;
        update((p) => ({ ...p, supplies: [...p.supplies, { ...newSupply(found.group, item, newId()), ...(each && { quantity: count.coming, perGuest: true }) }] }));
      }}
    />
  );
}

function supplyParts(text: string) {
  const typed = readSupply(text);
  return [
    ...(typed.quantity !== null ? [{ key: "count", text: `× ${typed.quantity}` }] : []),
    ...(typed.cost !== null ? [{ key: "cost", text: formatDollars(typed.cost) }] : []),
  ];
}

export function PlanSupplies() {
  const { plan, update, askRemove, filter, canEdit, opened } = usePlan();
  const emptyText = useEmptyText("No supplies yet.");
  const actions = useSupplies();
  const who = useFilterWho();
  const [open, setOpen] = useState<string | null>(opened);
  const [naming, setNaming] = useState(false);
  // Hides what's got. One ticked while it's on stays until the host turns it on again, so a wrong tap is easy to take back.
  const [gotBefore, setGotBefore] = useState<Set<string> | null>(null);

  const whose = useShownSupplies();
  const shown = gotBefore ? whose.filter((s) => !gotBefore.has(s.id) || s.id === open) : whose;
  const got = plan.supplies.filter((s) => s.got).length;

  const add = (group: string, text: string, plain: boolean) => {
    const typed = plain ? { label: text, quantity: null, cost: null } : readSupply(text);
    update((p) => ({ ...p, supplies: [...p.supplies, { ...newSupply(group, typed.label, newId()), quantity: typed.quantity, cost: typed.cost, who }] }));
  };

  return (
    <View style={{ gap: spacing.lg }}>
      {plan.supplies.length > 0 ? (
        <Text variant="subhead" tone="tertiary">
          {got} of {plan.supplies.length} got
        </Text>
      ) : null}
      {plan.supplies.length > 0 ? (
        <WhoseFilter>
          {got > 0 || gotBefore ? (
            <FilterChip
              on={gotBefore !== null}
              label="Hide what we have"
              onPress={() => setGotBefore(gotBefore ? null : new Set(plan.supplies.filter((s) => s.got).map((s) => s.id)))}
            />
          ) : null}
        </WhoseFilter>
      ) : null}
      {canEdit ? <HeadcountNotice /> : null}

      {actions.groups.map((group) => {
        const rows = shown.filter((s) => s.group === group);
        if ((filter !== "all" || (gotBefore && plan.supplies.some((s) => s.group === group))) && rows.length === 0) return null;
        const left = rows.filter((s) => !s.got).length;
        return (
          <View key={group} style={{ gap: spacing.sm }}>
            <ListHeading
              title={group}
              aside={
                rows.length > 0 ? (
                  <Text variant="footnote" tone="tertiary">
                    {left === 0 ? "All got" : `${left} to get`}
                  </Text>
                ) : filter === "all" && canEdit ? (
                  // A section with supplies goes when its last one does. An empty one is only in the list of sections.
                  <Text
                    variant="footnote"
                    tone="tint"
                    accessibilityRole="button"
                    onPress={() =>
                      askRemove({
                        title: `Remove "${group}"?`,
                        description: "The section has no supplies.",
                        onConfirm: () => update((p) => ({ ...p, groups: p.groups.filter((g) => g !== group) })),
                      })
                    }
                  >
                    Remove section
                  </Text>
                ) : null
              }
            />
            {rows.length > 0 ? (
              <View style={styles.grid}>
                {rows.map((supply) =>
                  open === supply.id ? (
                    <View key={supply.id} style={styles.wide}>
                      <OpenSupply supply={supply} actions={actions} onClose={() => setOpen(null)} />
                    </View>
                  ) : (
                    <SupplyTile key={supply.id} supply={supply} actions={actions} onOpen={() => setOpen(supply.id)} />
                  ),
                )}
              </View>
            ) : null}
            {filter !== "open" ? <QuickAdd label={`Add to ${group}`} hint="12 plates" read={supplyParts} onAdd={(text, plain) => add(group, text, plain)} /> : null}
          </View>
        );
      })}

      {shown.length === 0 && (filter !== "all" || actions.groups.length === 0) ? (
        <EmptyList text={emptyText}>{filter === "all" ? <SupplySuggestions /> : null}</EmptyList>
      ) : null}

      {filter === "all" && canEdit ? (
        naming || actions.groups.length === 0 ? (
          <QuickAdd
            label="Add a section, like Decorations"
            onAdd={(name) => {
              update((p) => ({ ...p, groups: supplyGroups({ groups: [...supplyGroups(p), name], supplies: [] }) }));
              setNaming(false);
            }}
          />
        ) : (
          <Button title="Add a section" icon="add" variant="ghost" size="small" style={{ alignSelf: "flex-start" }} onPress={() => setNaming(true)} />
        )
      ) : null}

      <RentalQuotes />
    </View>
  );
}

/** A supply as a tile: its icon, its name and how many, with the box to tick and who brings it above. */
export function SupplyTile({ supply, actions, onOpen }: { supply: Supply; actions: SupplyActions; onOpen: () => void }) {
  const theme = useTheme();
  const { plan, hosts, count, signupRows } = usePlan();
  const signup = signupFor(supply, signupRows);
  // Nobody brings it, but someone has a to-do for it.
  const through = supply.who || supply.got ? [] : suppliedBy(supply, plan.todos);
  const short = !supply.got && supply.perGuest && supply.quantity !== null && supply.quantity < count.coming && supply.source !== "place";
  const guess = supply.estimate && !supply.askGuests && (supply.source === "buy" || supply.source === "rent" || supply.source === null);
  // Most things are bought, so only the rest say where they come from.
  const details = [supply.source !== "buy" && sourceLabel(supply.source), supply.cost ? formatDollars(supply.cost) : guess && `about ${formatDollars(supply.estimate!)}`].filter(Boolean);
  const icon = supplyIcon(supply);
  const tone = useTone(icon.tone);
  return (
    <View style={[styles.tile, { backgroundColor: supply.got ? theme.surfaceAlt : tone.bg }]}>
      <View style={styles.tileTop}>
        <Tick on={supply.got} label={`Got ${supply.label}`} onChange={(got) => actions.patch(supply.id, { got })} />
        {!signup && supply.source !== "place" && (supply.who || through.length > 0 || (!supply.got && hosts.length > 1)) ? (
          <PersonPicker
            action="Who brings it"
            what={supply.label}
            value={supply.who ? [supply.who] : through}
            onChange={(who) => actions.patch(supply.id, { who: who[0] ?? null })}
            compact
          />
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[supply.label, supply.quantity !== null ? `${supply.quantity}` : null, ...details].filter(Boolean).join(", ")}
        accessibilityHint="Opens it"
        onPress={() => {
          haptic();
          onOpen();
        }}
        style={({ pressed }) => ({ gap: 4, opacity: pressed ? 0.6 : 1 })}
      >
        <View style={{ alignItems: "center", paddingVertical: spacing.xs }}>
          <PlanGlyph name={icon.name} size={34} color={supply.got ? theme.textTertiary : tone.fg} />
        </View>
        <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 4 }}>
          <Text
            variant="subhead"
            style={[{ fontWeight: "600", flexShrink: 1 }, supply.got && { color: theme.textTertiary, textDecorationLine: "line-through" }]}
          >
            {supply.label}
          </Text>
          {supply.quantity !== null ? (
            <Text variant="subhead" tone={supply.got ? "tertiary" : "secondary"}>
              × {supply.quantity}
            </Text>
          ) : null}
        </View>
        {!supply.got && details.length > 0 ? (
          <Text variant="caption" tone="secondary">
            {details.join(" · ")}
          </Text>
        ) : null}
      </Pressable>
      {short ? (
        <Text variant="footnote" tone="tint" accessibilityRole="button" onPress={() => actions.patch(supply.id, { quantity: count.coming })} style={{ fontWeight: "600" }}>
          {count.coming - supply.quantity!} short. Make it {count.coming}
        </Text>
      ) : null}
      {signup ? <GuestsBadge names={signup.names} needed={signup.needed} /> : null}
    </View>
  );
}

function OpenSupply({ supply, actions, onClose }: { supply: Supply; actions: SupplyActions; onClose: () => void }) {
  const theme = useTheme();
  const { plan, signupRows, go, count, today, label } = usePlan();
  const [choosing, setChoosing] = useState<"source" | "group" | null>(null);
  const here: PlanSpot = { section: "supplies", id: supply.id, label: supply.label };
  const activities = plan.activities.filter((a) => a.supplyIds.includes(supply.id));
  const times = sortSchedule(plan.schedule.filter((row) => row.supplyIds.includes(supply.id)));
  const todos = openTodosFor(supply.id, plan.todos);
  const set = (change: Partial<Supply>) => actions.patch(supply.id, change);
  const source = sourceLabel(supply.source);
  const signup = signupFor(supply, signupRows);
  return (
    <View style={[styles.open, { borderColor: theme.border }]}>
      <OpenRow
        id={supply.id}
        label={supply.label}
        onClose={onClose}
        actions={[
          { label: "Add a to-do for this", icon: "checklist", onPress: () => actions.addTodo(supply) },
          { label: "Remove", icon: "trash", destructive: true, onPress: () => actions.remove(supply) },
        ]}
      >
        <View style={{ flexDirection: "row", gap: spacing.md, alignItems: "flex-start" }}>
          <View style={{ paddingTop: 8 }}>
            <Tick on={supply.got} label={`Got ${supply.label}`} onChange={(got) => set({ got })} />
          </View>
          <IconTile icon={supplyIcon(supply)} size={36} />
          <View style={{ flex: 1 }}>
            <SavedText label="Supply" value={supply.label} onSave={(label) => set({ label })} onSubmit={onClose} required maxLength={100} size={18} bold />
            <SavedText label="Note" value={supply.note ?? ""} onSave={(note) => set({ note: note || null })} placeholder="Add a note" maxLength={500} size={15} multiline />
          </View>
        </View>

        <View style={styles.fields}>
          <View style={{ gap: 4, flex: 1 }}>
            <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
              How many
            </Text>
            <NumberField label={`${supply.label}: how many`} value={supply.quantity} read={wholeFrom} onSave={(quantity) => set({ quantity })} placeholder="Any" />
          </View>
          <View style={{ gap: 4, flex: 1 }}>
            <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
              Cost
            </Text>
            <NumberField
              label={`${supply.label}: cost`}
              value={supply.cost}
              read={dollarsFrom}
              onSave={(cost) => set(cost === null ? { cost, paidBy: null } : { cost })}
              prefix="$"
              placeholder={supply.estimate ? `about ${supply.estimate}` : undefined}
            />
          </View>
        </View>
        <View style={styles.switchRow}>
          <Text variant="subhead" style={{ flex: 1 }}>
            One for each person{" "}
            <Text variant="subhead" tone="tertiary">
              {count.coming} coming
            </Text>
          </Text>
          <Switch
            accessibilityLabel="One for each person"
            value={supply.perGuest}
            onValueChange={(on) => set(on ? { quantity: Math.max(count.coming, supply.quantity ?? 1, 1), perGuest: true } : { perGuest: false })}
            trackColor={{ true: theme.tint, false: theme.border }}
          />
        </View>

        <View style={styles.chips}>
          {supply.source === "place" ? (
            <Text variant="subhead" tone="tertiary">
              Comes with the place
            </Text>
          ) : (
            <PlanChip label={source ?? "Buy, rent, borrow"} icon="store" on={source !== null} onPress={() => setChoosing("source")} />
          )}
          {!supply.askGuests && supply.source !== "place" ? (
            <PersonPicker action="Who brings it" what={supply.label} value={supply.who ? [supply.who] : []} onChange={(who) => set({ who: who[0] ?? null })} />
          ) : null}
          {supply.cost ? (
            <PersonPicker action="Who paid" empty="Who paid?" what={supply.label} value={supply.paidBy ? [supply.paidBy] : []} onChange={(who) => set({ paidBy: who[0] ?? null })} hostsOnly />
          ) : null}
          <AskGuests help="Ask guests to bring it" asking={supply.askGuests} signup={signup} onAsk={(ask) => actions.ask(supply, ask)} />
          {actions.groups.length > 1 ? <PlanChip label={supply.group} icon="folder" onPress={() => setChoosing("group")} /> : null}
        </View>
        {todos.length + activities.length + times.length > 0 ? (
          <View style={styles.chips}>
            {todos.map((todo) => (
              <LinkChip
                key={todo.id}
                label={todo.label}
                icon={todoIcon(todo)}
                aside={[todo.due && dueLabel(todo.due, today), ...todo.who.map((key) => shortName(key, label(key)))].filter(Boolean).join(" · ")}
                onPress={() => go("todos", todo.id, here)}
              />
            ))}
            {activities.map((activity) => (
              <LinkChip key={activity.id} label={activity.label} icon={activityIcon(activity)} onPress={() => go("activities", activity.id, here)} />
            ))}
            {times.map((row) => (
              <LinkChip key={row.id} label={row.label} aside={formatClock(row.time)} icon={timeIcon(row, plan)} onPress={() => go("schedule", row.id, here)} />
            ))}
          </View>
        ) : null}
      </OpenRow>

      <ChoiceSheet
        visible={choosing === "source"}
        onClose={() => setChoosing(null)}
        title="Where it comes from"
        choices={SUPPLY_SOURCES.map((choice) => ({
          label: choice.label,
          selected: supply.source === choice.value,
          onPress: () => set({ source: supply.source === choice.value ? null : choice.value }),
        }))}
      />
      <ChoiceSheet
        visible={choosing === "group"}
        onClose={() => setChoosing(null)}
        title="Move it to"
        choices={actions.groups.map((group) => ({
          label: group,
          selected: group === supply.group,
          onPress: () => group !== supply.group && actions.move(supply, group),
        }))}
      />
    </View>
  );
}

/** A link to a row on another part of the tab, with its icon. */
export function LinkChip({
  label,
  icon,
  onPress,
  done = false,
  aside,
}: {
  label: string;
  icon: ReturnType<typeof supplyIcon>;
  onPress: () => void;
  done?: boolean;
  /** After the name, quieter, like a to-do's date and who does it. */
  aside?: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Open ${label}`}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [styles.link, { borderColor: theme.border, backgroundColor: theme.surface, opacity: pressed ? 0.7 : 1 }]}
    >
      <IconTile icon={icon} size={24} faded={done} />
      <Text variant="subhead" numberOfLines={1} style={[{ flexShrink: 1 }, done && { color: theme.textTertiary, textDecorationLine: "line-through" }]}>
        {label}
      </Text>
      {aside ? (
        <Text variant="footnote" tone="tertiary" numberOfLines={1} style={{ flexShrink: 2 }}>
          {aside}
        </Text>
      ) : null}
      <Icon name="chevronRight" size={12} color={theme.textTertiary} />
    </Pressable>
  );
}

/**
 * The supplies a to-do covers, or an activity or a time uses: a link to each,
 * and a chip that picks them. One that isn't on the plan yet can be added
 * there, under `group`.
 */
export function SupplyLinks({
  what,
  value,
  onChange,
  group = "Other",
  from,
}: {
  what: string;
  value: string[];
  onChange: (ids: string[]) => void;
  group?: string;
  /** The row they're on, for the link back. */
  from?: PlanSpot;
}) {
  const { plan, update, go, canEdit } = usePlan();
  const [open, setOpen] = useState(false);
  const linked = plan.supplies.filter((s) => value.includes(s.id));
  return (
    <View style={styles.chips}>
      {linked.map((supply) => (
        <LinkChip key={supply.id} label={supply.label} icon={supplyIcon(supply)} done={supply.got} onPress={() => go("supplies", supply.id, from)} />
      ))}
      {canEdit ? (
        <PlanChip
          label={value.length === 0 ? "Supplies" : "Change supplies"}
          icon="truck"
          accessibilityLabel={`${what}: choose its supplies`}
          onPress={() => setOpen(true)}
        />
      ) : null}
      <PickSheet
        visible={open}
        onClose={() => setOpen(false)}
        title="Supplies"
        find="Find or add a supply"
        items={plan.supplies.map((s) => ({ id: s.id, label: s.label, icon: supplyIcon(s) }))}
        value={value}
        onChange={onChange}
        onCreate={(label) => {
          const id = newId();
          update((p) => ({ ...p, supplies: [...p.supplies, newSupply(group, label, id)] }));
          return id;
        }}
      />
    </View>
  );
}

/** Picks several of the plan's rows, with a search that can add one that isn't there. */
export function PickSheet({
  visible,
  onClose,
  title,
  find,
  items,
  value,
  onChange,
  onCreate,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  find: string;
  items: { id: string; label: string; icon: ReturnType<typeof supplyIcon>; aside?: string }[];
  value: string[];
  onChange: (ids: string[]) => void;
  onCreate?: (label: string) => string;
}) {
  const theme = useTheme();
  const [typed, setTyped] = useState("");
  const wanted = typed.trim().toLowerCase();
  const shown = items.filter((item) => !wanted || item.label.toLowerCase().includes(wanted));
  const exact = items.some((item) => item.label.toLowerCase() === wanted);
  const toggle = (id: string) => {
    haptic();
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <SheetBody>
        <View style={[styles.search, { borderColor: theme.border, backgroundColor: theme.surface }]}>
          <Icon name="search" size={16} color={theme.textTertiary} />
          <TextInput
            accessibilityLabel={find}
            placeholder={find}
            placeholderTextColor={theme.placeholder}
            selectionColor={theme.tint}
            value={typed}
            onChangeText={setTyped}
            maxLength={100}
            returnKeyType="done"
            onSubmitEditing={() => {
              if (!wanted) return;
              if (shown[0]) toggle(shown[0].id);
              else if (onCreate) onChange([...value, onCreate(typed.trim())]);
              setTyped("");
            }}
            style={{ flex: 1, color: theme.text, fontSize: 17, paddingVertical: 0 }}
          />
        </View>
        {shown.slice(0, 30).map((item) => {
          const on = value.includes(item.id);
          return (
            <Pressable
              key={item.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() => toggle(item.id)}
              style={({ pressed }) => [styles.pickRow, { opacity: pressed ? 0.6 : 1 }]}
            >
              <IconTile icon={item.icon} size={28} />
              <Text variant="body" numberOfLines={1} style={{ flex: 1 }}>
                {item.label}
              </Text>
              {item.aside ? (
                <Text variant="footnote" tone="tertiary">
                  {item.aside}
                </Text>
              ) : null}
              {on ? <Icon name="check" size={18} color={theme.tint} weight="semibold" /> : null}
            </Pressable>
          );
        })}
        {wanted && !exact && onCreate ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              haptic();
              onChange([...value, onCreate(typed.trim())]);
              setTyped("");
            }}
            style={({ pressed }) => [styles.pickRow, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Icon name="add" size={20} color={theme.tint} />
            <Text variant="body" tone="tint">
              Add "{typed.trim()}"
            </Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" onPress={onClose} hitSlop={hitSlopFor(60, 32)} style={{ alignSelf: "flex-end", paddingVertical: spacing.sm }}>
          <Text variant="callout" tone="tint" style={{ fontWeight: "600" }}>
            Done
          </Text>
        </Pressable>
      </SheetBody>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  wide: { width: "100%" },
  tile: { width: "48%", maxWidth: 220, borderRadius: radius.lg, padding: spacing.md, gap: 4 },
  tileTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 30 },
  open: { borderRadius: radius.lg, borderWidth: 1, overflow: "hidden" },
  fields: { flexDirection: "row", gap: spacing.md },
  switchRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 44 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, alignItems: "center" },
  link: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36, paddingLeft: 6, paddingRight: 10, borderRadius: radius.pill, borderWidth: 1, maxWidth: "100%" },
  search: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44, paddingHorizontal: spacing.md, borderRadius: radius.md, borderWidth: 1, marginBottom: spacing.xs },
  pickRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 48 },
});

/**
 * Asks guests for something, or stops. It goes on the invitation's sign-up
 * sheet, which guests see, so turning it on asks first.
 */
export function AskGuests({
  help,
  asking,
  signup,
  onAsk,
}: {
  /** "Ask guests to help" or "Ask guests to bring it". */
  help: string;
  asking: boolean;
  signup: PlanSignupRow | undefined;
  onAsk: (ask: boolean) => void;
}) {
  return (
    <PlanChip
      label={asking ? (signup ? `Guests · ${signup.names.length} of ${signup.needed}` : "Asking guests") : "Ask guests"}
      icon="hand"
      on={asking}
      accessibilityLabel={asking ? "Guests are asked. Stop asking guests" : help}
      onPress={() =>
        asking
          ? onAsk(false)
          : Alert.alert(`${help}?`, "It goes on the invitation's sign-up sheet.", [
              { text: "Cancel", style: "cancel" },
              { text: help, onPress: () => onAsk(true) },
            ])
      }
    />
  );
}
