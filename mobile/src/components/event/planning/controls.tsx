// The small pieces every part of the app's Planning tab uses: words that save
// themselves, picking people, the add line, suggestions, whose things a list
// shows and an open row. The website's are in
// src/components/event-planning/controls.tsx and rows.tsx.
//
// Nothing here has a Save button. A pick is kept as it's made, and words when
// the host leaves the field, so guests never see half a name on the sign-up
// sheet.

import { useCallback, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View, type HostInstance } from "react-native";

import { shortName, type PersonKey, type PlanRowKind } from "@shared/event-planning";
import { initialsFor } from "@shared/initials";
import { listLines } from "@shared/plan-quick-add";
import { planIcon, type PlanIcon } from "@shared/plan-icons";

import { DateField } from "@/components/date-field";
import { HeaderMenu, type HeaderMenuChoice } from "@/components/header-menu";
import { Icon, type IconName } from "@/components/icon";
import { Sheet } from "@/components/sheet";
import { Divider, haptic, hitSlopFor, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

import { filterPerson, useFilterPeople, usePlan, type ListFilter } from "./plan-context";
import { IconTile } from "./plan-icons";

// ── Words that save themselves ───────────────────────────────

/**
 * One line or a few lines of text with no box around it, like a row's name or
 * its note. What's typed is saved when the host leaves the field, or when it
 * goes away. A required one that's left empty goes back to what it was.
 */
export function SavedText({
  label,
  value,
  onSave,
  required = false,
  multiline = false,
  placeholder,
  maxLength,
  size = 17,
  bold = false,
  onSubmit,
}: {
  label: string;
  value: string;
  onSave: (text: string) => void;
  required?: boolean;
  multiline?: boolean;
  placeholder?: string;
  maxLength?: number;
  size?: number;
  bold?: boolean;
  /** Return on one line, after it's saved. */
  onSubmit?: () => void;
}) {
  const theme = useTheme();
  const { canEdit } = usePlan();
  const [draft, setDraft] = useState<string | null>(null);
  const state = useRef({ draft, value, onSave, required });
  useEffect(() => {
    state.current = { draft, value, onSave, required };
  });
  const keep = useCallback(() => {
    const now = state.current;
    if (now.draft === null) return;
    const text = now.draft.trim();
    state.current = { ...now, draft: null };
    if (text !== now.value && (text || !now.required)) now.onSave(text);
  }, []);
  // Leaving the row, or the screen, keeps what was typed.
  useEffect(() => keep, [keep]);
  return (
    <TextInput
      accessibilityLabel={label}
      editable={canEdit}
      value={draft ?? value}
      // A name wraps like a note does, but stays one line: Return keeps it.
      onChangeText={(text) => setDraft(multiline ? text : text.replace(/\s*\n\s*/g, " "))}
      onBlur={() => {
        keep();
        setDraft(null);
      }}
      onSubmitEditing={
        multiline
          ? undefined
          : () => {
              keep();
              setDraft(null);
              onSubmit?.();
            }
      }
      multiline
      submitBehavior={multiline ? "newline" : "blurAndSubmit"}
      scrollEnabled={false}
      placeholder={placeholder}
      placeholderTextColor={theme.placeholder}
      selectionColor={theme.tint}
      maxLength={maxLength}
      returnKeyType={multiline ? "default" : "done"}
      style={{
        color: multiline ? theme.textSecondary : theme.text,
        fontSize: size,
        fontWeight: bold ? "600" : "400",
        paddingVertical: 4,
        minHeight: multiline ? 44 : undefined,
        textAlignVertical: multiline ? "top" : "center",
      }}
    />
  );
}

/** A dollar amount from what was typed, or null for none. */
export function dollarsFrom(text: string): number | null {
  const amount = Number(text.replace(/[$,\s]/g, ""));
  return text.trim() === "" || !Number.isFinite(amount) || amount < 0 ? null : Math.round(amount * 100) / 100;
}

/** A whole number from what was typed, or null for none. */
export function wholeFrom(text: string): number | null {
  const amount = Number(text.replace(/[,\s]/g, ""));
  return text.trim() === "" || !Number.isFinite(amount) || amount < 0 ? null : Math.min(Math.round(amount), 9999);
}

/** A number typed in a small box, kept when the host leaves it. */
export function NumberField({
  label,
  value,
  onSave,
  read,
  placeholder,
  prefix,
}: {
  label: string;
  value: number | null;
  onSave: (value: number | null) => void;
  read: (text: string) => number | null;
  placeholder?: string;
  prefix?: string;
}) {
  const theme = useTheme();
  const { canEdit } = usePlan();
  const [draft, setDraft] = useState<string | null>(null);
  const keep = () => {
    if (draft === null) return;
    const next = read(draft);
    setDraft(null);
    if (next !== value) onSave(next);
  };
  return (
    <View style={[styles.numberBox, { borderColor: theme.border, backgroundColor: theme.surface }]}>
      {prefix ? (
        <Text variant="callout" tone="tertiary">
          {prefix}
        </Text>
      ) : null}
      <TextInput
        accessibilityLabel={label}
        editable={canEdit}
        value={draft ?? (value === null ? "" : String(value))}
        onChangeText={setDraft}
        onBlur={keep}
        onSubmitEditing={keep}
        keyboardType="decimal-pad"
        returnKeyType="done"
        placeholder={placeholder}
        placeholderTextColor={theme.placeholder}
        selectionColor={theme.tint}
        style={{ flex: 1, color: theme.text, fontSize: 17, paddingVertical: 0, minWidth: 48 }}
      />
    </View>
  );
}

// ── Chips ────────────────────────────────────────────────────

/** A small rounded button in an open row, for a choice that opens a sheet or turns on. */
export function PlanChip({
  label,
  icon,
  on = false,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  icon?: IconName;
  /** Something is set. */
  on?: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  const { canEdit } = usePlan();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: on, disabled: !canEdit }}
      disabled={!canEdit}
      hitSlop={{ top: 4, bottom: 4 }}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [
        styles.chip,
        {
          borderColor: on ? theme.tint : theme.border,
          backgroundColor: on ? theme.tintSoft : theme.surface,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      {icon ? <Icon name={icon} size={15} color={on ? theme.tint : theme.textSecondary} /> : null}
      <Text variant="subhead" numberOfLines={1} style={{ color: on ? theme.tint : theme.textSecondary, fontWeight: on ? "600" : "400", flexShrink: 1 }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** What a sheet holds: padded, and scrolling when it's long. */
export function SheetBody({ children }: { children: ReactNode }) {
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.xs }}>
      {children}
    </ScrollView>
  );
}

// ── People ───────────────────────────────────────────────────

/** A person's initials in a circle. */
export function Face({ who, size = 28 }: { who: PersonKey; size?: number }) {
  const theme = useTheme();
  const { nameOf } = usePlan();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: theme.tintSoft, alignItems: "center", justifyContent: "center" }}
    >
      <Text style={{ fontSize: size * 0.4, fontWeight: "600", color: theme.tint }}>{initialsFor(nameOf(who))}</Text>
    </View>
  );
}

/** Up to three faces, overlapping. */
export function Faces({ who, size = 28 }: { who: PersonKey[]; size?: number }) {
  return (
    <View style={{ flexDirection: "row" }}>
      {who.slice(0, 3).map((key, i) => (
        <View key={key} style={{ marginLeft: i === 0 ? 0 : -size / 3 }}>
          <Face who={key} size={size} />
        </View>
      ))}
    </View>
  );
}

/**
 * Who does something, brings it or paid for it. Tapping it opens a sheet of
 * the hosts, then the guests a search finds, and anyone typed in. `compact`
 * shows only the faces, at the end of a closed row.
 */
export function PersonPicker({
  action,
  what,
  value,
  onChange,
  many = false,
  hostsOnly = false,
  empty,
  compact = false,
}: {
  /** "Who does it", "Who brings it", "Who paid". */
  action: string;
  what: string;
  value: PersonKey[];
  onChange: (who: PersonKey[]) => void;
  many?: boolean;
  /** For money, which only hosts split. */
  hostsOnly?: boolean;
  /** What the chip says with nobody picked. */
  empty?: string;
  compact?: boolean;
}) {
  const theme = useTheme();
  const { label, canEdit, hosts } = usePlan();
  const [open, setOpen] = useState(false);
  const [others, setOthers] = useState<PersonKey[]>([]);
  const show = () => {
    haptic();
    setOthers(value.filter((key) => !hosts.includes(key)));
    setOpen(true);
  };
  const names = value.map(label).join(", ");
  const a11y = value.length > 0 ? `${what}: ${names}. Change` : `${what}: ${action.toLowerCase()}`;
  const face = compact ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      disabled={!canEdit}
      hitSlop={hitSlopFor(32)}
      onPress={show}
    >
      {value.length > 0 ? (
        <Faces who={value} />
      ) : (
        <View style={[styles.emptyFace, { borderColor: theme.border }]}>
          <Icon name="personAdd" size={14} color={theme.textTertiary} />
        </View>
      )}
    </Pressable>
  ) : (
    <PlanChip
      label={value.length > 0 ? names : (empty ?? action)}
      icon="person1"
      on={value.length > 0}
      accessibilityLabel={a11y}
      onPress={show}
    />
  );
  return (
    <>
      {face}
      <PeopleSheet visible={open} onClose={() => setOpen(false)} title={action} value={value} others={others} many={many} hostsOnly={hostsOnly} onChange={onChange} />
    </>
  );
}

function PeopleSheet({
  visible,
  onClose: close,
  title,
  value,
  others,
  many,
  hostsOnly,
  onChange,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  value: PersonKey[];
  /** Whoever was picked when the sheet opened, who stay listed so a tap can put them back. */
  others: PersonKey[];
  many: boolean;
  hostsOnly: boolean;
  onChange: (who: PersonKey[]) => void;
}) {
  const theme = useTheme();
  const { hosts, guests, label, nameOf } = usePlan();
  const [typed, setTyped] = useState("");
  const onClose = () => {
    setTyped("");
    close();
  };
  const wanted = typed.trim().toLowerCase();
  const fits = (name: string) => name.toLowerCase().includes(wanted);
  const listed = [...new Set([...hosts, ...others, ...value])];
  const shown = [
    ...listed.filter((key) => !wanted || fits(nameOf(key)) || fits(label(key))),
    ...(wanted ? guests.filter((guest) => !listed.includes(guest.key) && fits(guest.name)).map((guest) => guest.key) : []),
  ].slice(0, 8);
  const pick = (key: PersonKey) => {
    haptic();
    const next = value.includes(key) ? value.filter((k) => k !== key) : many ? [...value, key] : [key];
    onChange(next);
    setTyped("");
    if (!many) onClose();
  };
  // A typed name can't look like a host's or a guest's key.
  const name = typed.trim().replace(/^(host|guest):/i, "");
  const known = shown.some((key) => nameOf(key).toLowerCase() === name.toLowerCase());
  const row = (key: string, text: string, on: boolean, onPress: () => void, leading: ReactNode) => (
    <Pressable
      key={key}
      accessibilityRole={many ? "checkbox" : "button"}
      accessibilityState={many ? { checked: on } : { selected: on }}
      onPress={onPress}
      style={({ pressed }) => [styles.personRow, { opacity: pressed ? 0.6 : 1 }]}
    >
      {leading}
      <Text variant="body" style={{ flex: 1 }} numberOfLines={1}>
        {text}
      </Text>
      {on ? <Icon name="check" size={18} color={theme.tint} weight="semibold" /> : null}
    </Pressable>
  );
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <SheetBody>
        {hostsOnly ? null : (
          <View style={[styles.search, { borderColor: theme.border, backgroundColor: theme.surface }]}>
            <Icon name="search" size={16} color={theme.textTertiary} />
            <TextInput
              accessibilityLabel="Find a guest or type a name"
              placeholder="A guest or anyone else"
              placeholderTextColor={theme.placeholder}
              selectionColor={theme.tint}
              value={typed}
              onChangeText={setTyped}
              maxLength={80}
              returnKeyType="done"
              onSubmitEditing={() => name && pick(shown[0] ?? name)}
              style={{ flex: 1, color: theme.text, fontSize: 17, paddingVertical: 0 }}
            />
          </View>
        )}
        {shown.map((key) => row(key, label(key), value.includes(key), () => pick(key), <Face who={key} />))}
        {name && !known
          ? row(`typed:${name}`, `Add "${name}"`, false, () => pick(name), <Icon name="personAdd" size={20} color={theme.tint} />)
          : null}
        {many && value.length > 0 ? (
          <>
            <Divider />
            {row("done", "Done", false, onClose, <Icon name="check" size={20} color={theme.textTertiary} />)}
          </>
        ) : null}
        {!many && value.length > 0
          ? row(
              "nobody",
              "Nobody",
              false,
              () => {
                onChange([]);
                onClose();
              },
              <Icon name="close" size={20} color={theme.textTertiary} />,
            )
          : null}
      </SheetBody>
    </Sheet>
  );
}

// ── Whose things ─────────────────────────────────────────────

/** Whose things a list shows, one tap each. With one person on the whole plan, there's nothing to pick from. */
export function WhoseFilter({ children }: { children?: ReactNode }) {
  const { label, filter, setFilter } = usePlan();
  const people = useFilterPeople();
  const alone = people.length < 2 && filter === "all";
  if (alone && !children) return null;
  const chip = (value: ListFilter, text: string, who?: PersonKey) => (
    <FilterChip key={value} on={filter === value} label={text} who={who} onPress={() => setFilter(value)} />
  );
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingVertical: 4 }} accessibilityLabel="Show">
      {alone ? null : (
        <>
          {chip("all", "Everyone")}
          {people.map((key) => chip(`who:${key}`, shortName(key, label(key)), key))}
          {chip("open", "No one yet")}
        </>
      )}
      {children}
    </ScrollView>
  );
}

export function FilterChip({ on, label, who, onPress }: { on: boolean; label: string; who?: PersonKey; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [
        styles.filter,
        who && { paddingLeft: 4 },
        { borderColor: on ? theme.tint : theme.border, backgroundColor: on ? theme.tintSoft : theme.surface, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      {who ? <Face who={who} size={26} /> : null}
      <Text variant="subhead" style={{ color: on ? theme.tint : theme.text, fontWeight: on ? "600" : "400" }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** The person a new row is for: the one the filter shows, or nobody. */
export function useFilterWho(): PersonKey | null {
  return filterPerson(usePlan().filter);
}

// ── Adding ───────────────────────────────────────────────────

/** Part of what was typed, shown under the add line before it's added. */
export interface TypedPart {
  key: string;
  text: string;
}

/**
 * The line that adds to a list. Return adds and leaves the keyboard up for
 * the next one. A pasted list adds each of its lines. `read` says what it
 * found in the words, such as a date, which shows under the line before it's
 * added. The X there keeps the words as they were typed.
 */
export function QuickAdd({
  label,
  hint,
  read,
  onAdd,
}: {
  label: string;
  /** An example in the empty field. */
  hint?: string;
  read?: (text: string) => TypedPart[];
  onAdd: (text: string, plain: boolean) => void;
}) {
  const theme = useTheme();
  const { canEdit } = usePlan();
  const [text, setText] = useState("");
  const [plain, setPlain] = useState(false);
  if (!canEdit) return null;
  const lines = listLines(text);
  const parts = !plain && read && lines.length === 1 ? read(text) : [];
  const add = () => {
    if (lines.length === 0) return;
    haptic();
    for (const line of lines) onAdd(line, plain);
    setText("");
    setPlain(false);
  };
  return (
    <View style={[styles.addBox, { borderColor: theme.border, backgroundColor: theme.surface }]}>
      <View style={styles.addLine}>
        <Icon name="add" size={18} color={theme.tint} />
        <TextInput
          accessibilityLabel={label}
          placeholder={hint ? `${label}: ${hint}` : label}
          placeholderTextColor={theme.placeholder}
          selectionColor={theme.tint}
          value={text}
          onChangeText={(next) => {
            setText(next);
            if (!next) setPlain(false);
          }}
          onSubmitEditing={add}
          submitBehavior="submit"
          returnKeyType="done"
          maxLength={2000}
          style={{ flex: 1, color: theme.text, fontSize: 17, paddingVertical: 0, minHeight: 44 }}
        />
        {lines.length > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Add" hitSlop={hitSlopFor(28)} onPress={add}>
            <Text variant="callout" tone="tint" style={{ fontWeight: "600" }}>
              {lines.length > 1 ? `Add ${lines.length}` : "Add"}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {parts.length > 0 ? (
        <View style={[styles.parts, { borderColor: theme.border }]}>
          {parts.map((part) => (
            <View key={part.key} style={[styles.part, { backgroundColor: theme.surfaceAlt }]}>
              <Text variant="footnote" tone="secondary">
                {part.text}
              </Text>
            </View>
          ))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Keep the words as typed"
            hitSlop={hitSlopFor(24)}
            onPress={() => {
              haptic();
              setPlain(true);
            }}
          >
            <Icon name="close" size={14} color={theme.textTertiary} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/** A few things most parties have, each added with one tap. */
export function Suggestions({ items, kind, onAdd }: { items: string[]; kind: PlanRowKind; onAdd: (item: string) => void }) {
  const theme = useTheme();
  const { canEdit } = usePlan();
  if (!canEdit || items.length === 0) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, justifyContent: "center" }}>
      {items.map((item) => (
        <Pressable
          key={item}
          accessibilityRole="button"
          accessibilityLabel={`Add ${item}`}
          onPress={() => {
            haptic();
            onAdd(item);
          }}
          style={({ pressed }) => [styles.suggestion, { borderColor: theme.border, backgroundColor: theme.surface, opacity: pressed ? 0.7 : 1 }]}
        >
          <IconTile icon={planIcon(kind, item)} size={24} />
          <Text variant="subhead">{item}</Text>
          <Icon name="add" size={14} color={theme.tint} />
        </Pressable>
      ))}
    </View>
  );
}

/** An empty list: what it's for, and a way to start. */
export function EmptyList({ text, children }: { text: string; children?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.empty, { borderColor: theme.border }]}>
      <Text variant="subhead" tone="tertiary" style={{ textAlign: "center" }}>
        {text}
      </Text>
      {children}
    </View>
  );
}

// ── Lists and rows ───────────────────────────────────────────

/** The rows of one list, in a card with lines between them. */
export function RowList({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return <View style={[styles.list, { borderColor: theme.border, backgroundColor: theme.surface }]}>{children}</View>;
}

/** A line between two rows of a RowList. */
export function RowLine() {
  const theme = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.border }} />;
}

/**
 * A row opened where it is: its fields, and Close and a "…" menu at the
 * bottom. "Close", not "Done", which reads as finishing a to-do. A row a link
 * opened (`id` is the link's) scrolls into view with a ring around it, and a
 * link back to the row it came from.
 */
export function OpenRow({
  id,
  label,
  onClose,
  actions,
  children,
}: {
  id?: string;
  label: string;
  onClose: () => void;
  actions: HeaderMenuChoice[];
  children: ReactNode;
}) {
  const theme = useTheme();
  const { canEdit, arrival, clearArrival, go, reveal } = usePlan();
  const [arrived] = useState(() => (id !== undefined && arrival?.id === id ? arrival : null));
  useEffect(() => {
    if (arrived) clearArrival();
  }, [arrived, clearArrival]);
  const box = useRef<HostInstance>(null);
  const revealed = useRef(false);
  const from = arrived?.from;
  return (
    <View
      ref={box}
      onLayout={() => {
        if (!arrived || revealed.current || !box.current) return;
        revealed.current = true;
        reveal(box.current);
      }}
      style={[
        { padding: spacing.md, gap: spacing.md, backgroundColor: theme.surface },
        arrived ? { borderWidth: 2, borderColor: theme.tint, borderRadius: radius.lg } : null,
      ]}
    >
      {from ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Back to ${from.label}`}
          hitSlop={hitSlopFor(160, 32)}
          onPress={() => {
            haptic();
            go(from.section, from.id);
          }}
          style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", maxWidth: "100%" }}
        >
          <Icon name="chevronLeft" size={12} color={theme.tint} />
          <Text variant="subhead" tone="tint" numberOfLines={1} style={{ fontWeight: "600", flexShrink: 1 }}>
            {from.label}
          </Text>
        </Pressable>
      ) : null}
      {children}
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        {canEdit && actions.length > 0 ? (
          <HeaderMenu accessibilityLabel={`More actions for ${label}`} title={label} choices={actions} size="small" color={theme.textSecondary} />
        ) : (
          <View />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Close ${label}`}
          hitSlop={hitSlopFor(60, 32)}
          onPress={() => {
            haptic();
            onClose();
          }}
        >
          <Text variant="callout" tone="tint" style={{ fontWeight: "600" }}>
            Close
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

/** A round box to tick, like a to-do that's done or a supply that's got. */
export function Tick({ on, label, onChange, disabled = false }: { on: boolean; label: string; onChange: (on: boolean) => void; disabled?: boolean }) {
  const theme = useTheme();
  const { canEdit } = usePlan();
  const off = disabled || !canEdit;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: on, disabled: off }}
      disabled={off}
      hitSlop={hitSlopFor(26)}
      onPress={() => {
        haptic(on ? "tap" : "success");
        onChange(!on);
      }}
      style={[
        styles.tick,
        { borderColor: on ? theme.success : theme.textTertiary, backgroundColor: on ? theme.success : "transparent", opacity: disabled ? 0.6 : 1 },
      ]}
    >
      {on ? <Icon name="check" size={14} color={theme.surface} weight="bold" /> : null}
    </Pressable>
  );
}

/** A heading over a group of rows, with what goes beside it. */
export function ListHeading({ title, aside, tone = "secondary" }: { title: string; aside?: ReactNode; tone?: "secondary" | "danger" }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: spacing.sm }}>
      <Text variant="subhead" tone={tone} style={{ fontWeight: "600" }}>
        {title}
      </Text>
      {aside}
    </View>
  );
}

/** What guests took of a row on the sign-up sheet. */
export function GuestsBadge({ names, needed }: { names: string[]; needed: number }) {
  const theme = useTheme();
  return (
    <View style={{ alignSelf: "flex-start", borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3, backgroundColor: theme.accentSoft }}>
      <Text variant="footnote" style={{ color: theme.onAccentSoft }}>
        {names.length > 0 ? `${names.join(", ")} · ` : "Guests · "}
        {names.length} of {needed}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    borderWidth: 1,
    maxWidth: "100%",
  },
  numberBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: 40,
    paddingHorizontal: 10,
    borderRadius: radius.sm,
    borderWidth: 1,
    minWidth: 90,
  },
  emptyFace: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderStyle: "dashed", alignItems: "center", justifyContent: "center" },
  personRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 48 },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    marginBottom: spacing.xs,
  },
  filter: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1 },
  addBox: { borderRadius: radius.md, borderWidth: 1 },
  addLine: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md },
  parts: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  part: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  suggestion: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingLeft: 6, paddingRight: 10, borderRadius: radius.pill, borderWidth: 1 },
  empty: { alignItems: "center", gap: spacing.md, borderRadius: radius.md, borderWidth: 1, borderStyle: "dashed", paddingHorizontal: spacing.lg, paddingVertical: spacing.xl },
  list: { borderRadius: radius.md, borderWidth: 1, overflow: "hidden" },
  tick: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: "center", justifyContent: "center" },
});

/** A date or time field, with nothing to tap for a host who can't edit. */
export function PlanDateField(props: ComponentProps<typeof DateField>) {
  const { canEdit } = usePlan();
  return (
    <View pointerEvents={canEdit ? "auto" : "none"}>
      <DateField {...props} />
    </View>
  );
}

/**
 * The things a closed row uses, as small icons, with their names for a screen
 * reader. A closed row keeps to its name, its time, its icons and its person.
 */
export function Things({ things, label, most = 5 }: { things: { id: string; label: string; icon: PlanIcon }[]; label: string; most?: number }) {
  if (things.length === 0) return null;
  return (
    <View accessible accessibilityLabel={`${label}: ${things.map((thing) => thing.label).join(", ")}`} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      {things.slice(0, most).map((thing) => (
        <IconTile key={thing.id} icon={thing.icon} size={22} />
      ))}
      {things.length > most ? (
        <Text variant="footnote" tone="tertiary">
          +{things.length - most}
        </Text>
      ) : null}
    </View>
  );
}
