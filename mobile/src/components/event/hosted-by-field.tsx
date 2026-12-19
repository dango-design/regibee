// Who the invitation's "Hosted by" line names, in order: any of the event's
// hosts on Regibee, and anyone else by name. Each name can be anything, and
// can link to a host's profile or to someone the person editing follows. The website's HostedByField (src/components/hosted-by-field.tsx),
// with the same rules (@shared/shown-hosts) and words.

import { useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View, type TextInputInstance } from "react-native";

import type { EventFormHost } from "@shared/events-page-types";
import {
  MAX_HOST_NAME,
  MAX_SHOWN_HOSTS,
  linkChoices,
  linkKey,
  shownHostsProblem,
  withLink,
  type LinkablePerson,
  type LinkChoice,
  type ShownHost,
} from "@shared/shown-hosts";

import { Icon, type IconName } from "@/components/icon";
import { ProfileAvatar } from "@/components/profile-avatar";
import { Sheet } from "@/components/sheet";
import { Divider, Field, FieldLabel, haptic, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

/** A round icon button in a row, dimmed when it can't be used. */
function RowButton({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: IconName;
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [styles.button, { opacity: disabled ? 0.3 : pressed ? 0.5 : 1 }]}
    >
      <Icon name={icon} size={18} color={theme.textSecondary} />
    </Pressable>
  );
}

/** A button that adds someone to the line. */
function AddButton({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [
        styles.add,
        { borderColor: theme.border, backgroundColor: theme.surface, opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <Icon name="add" size={15} color={theme.tint} />
      <Text variant="subhead" style={{ fontWeight: "600" }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Past this many people, the sheet has a search box, like the website. */
const SEARCH_FROM = 8;

/** The people a name can link to, in a sheet, with "Don't link" first once it's linked. */
function ProfileSheet({
  visible,
  onClose,
  value,
  choices,
  onPick,
}: {
  visible: boolean;
  onClose: () => void;
  value: string | null;
  choices: LinkChoice[];
  onPick: (choice: LinkChoice | null) => void;
}) {
  const theme = useTheme();
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const words = query.trim().toLowerCase();
    return words ? choices.filter((choice) => choice.name.toLowerCase().includes(words)) : choices;
  }, [choices, query]);
  const close = () => {
    setQuery("");
    onClose();
  };
  const row = (key: string, label: string, choice: LinkChoice | null) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      accessibilityState={choice ? { selected: choice.key === value } : undefined}
      onPress={() => {
        haptic();
        onPick(choice);
        close();
      }}
      style={({ pressed }) => [styles.person, { backgroundColor: pressed ? theme.surfaceAlt : "transparent" }]}
    >
      {choice ? <ProfileAvatar name={choice.name} photoUrl={choice.photoUrl} size={36} /> : null}
      <Text variant="callout" numberOfLines={1} style={{ flex: 1 }}>
        {label}
      </Text>
      {choice && choice.key === value ? <Icon name="check" size={18} color={theme.tint} weight="semibold" /> : null}
    </Pressable>
  );
  return (
    <Sheet visible={visible} onClose={close} title="Link a profile">
      {choices.length >= SEARCH_FROM ? (
        <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
          <Field
            value={query}
            onChangeText={setQuery}
            placeholder="Search by name"
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Search people"
          />
        </View>
      ) : null}
      <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} keyboardShouldPersistTaps="handled">
        {value && !query ? (
          <>
            {row("none", "Don't link", null)}
            <Divider inset={spacing.lg} />
          </>
        ) : null}
        {shown.map((choice) => row(choice.key, choice.name, choice))}
        {shown.length === 0 ? (
          <Text variant="footnote" tone="tertiary" style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
            Nobody matches.
          </Text>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}

export function HostedByField({
  value,
  onChange,
  hosts,
  linkable = [],
  hint,
}: {
  value: ShownHost[];
  onChange: (next: ShownHost[]) => void;
  /** The event's owner and co-hosts, who can be on the line as accounts. */
  hosts: EventFormHost[];
  /** Who else a name can link to. */
  linkable?: LinkablePerson[];
  hint?: string;
}) {
  const theme = useTheme();
  const lastInput = useRef<TextInputInstance>(null);
  // The name whose sheet of profiles is open. It stays while the sheet slides away.
  const [linking, setLinking] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const byId = new Map(hosts.map((h) => [h.userId, h]));
  const notShown = hosts.filter((h) => !value.some((v) => v.user_id === h.userId));
  const full = value.length >= MAX_SHOWN_HOSTS;
  const problem = shownHostsProblem(value);

  const update = (index: number, patch: Partial<ShownHost>) =>
    onChange(value.map((entry, i) => (i === index ? { ...entry, ...patch } : entry)));
  const move = (index: number, by: -1 | 1) => {
    const next = [...value];
    const [entry] = next.splice(index, 1);
    next.splice(index + by, 0, entry);
    onChange(next);
  };
  // A new name starts empty, so its box takes the focus.
  const addSomeone = () => {
    onChange([...value, { name: "" }]);
    requestAnimationFrame(() => lastInput.current?.focus());
  };

  return (
    <View style={{ gap: 6 }}>
      <FieldLabel>Hosted by (optional)</FieldLabel>
      {value.map((entry, index) => {
        const host = entry.user_id ? byId.get(entry.user_id) : undefined;
        const label = entry.name.trim() || "this name";
        const choices = linkChoices(value, index, hosts, linkable);
        const linked = choices.find((choice) => choice.key === linkKey(entry));
        return (
          <View
            // A typed name has no id; its place is its key.
            key={entry.user_id ?? `name-${index}`}
            style={[styles.row, { borderColor: theme.border, backgroundColor: theme.surface }]}
          >
            <View style={styles.top}>
              <TextInput
                ref={index === value.length - 1 ? lastInput : undefined}
                accessibilityLabel={host ? `Name shown for ${host.name}` : "Name"}
                value={entry.name}
                onChangeText={(name) => update(index, { name })}
                maxLength={MAX_HOST_NAME}
                placeholder={host?.name ?? "Name"}
                placeholderTextColor={theme.placeholder}
                selectionColor={theme.tint}
                autoCapitalize="words"
                style={[styles.input, { color: theme.text }]}
              />
              <RowButton icon="arrowUp" label={`Move ${label} up`} disabled={index === 0} onPress={() => move(index, -1)} />
              <RowButton
                icon="arrowDown"
                label={`Move ${label} down`}
                disabled={index === value.length - 1}
                onPress={() => move(index, 1)}
              />
              <RowButton icon="close" label={`Take ${label} off`} onPress={() => onChange(value.filter((_, i) => i !== index))} />
            </View>
            {choices.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Profile for ${label}: ${linked?.name ?? "Link a profile"}`}
                onPress={() => {
                  haptic();
                  setLinking(index);
                  setSheetOpen(true);
                }}
                style={({ pressed }) => [styles.linkRow, { opacity: pressed ? 0.5 : 1 }]}
              >
                <Icon name="link" size={16} color={linked ? theme.tint : theme.textTertiary} />
                <Text variant="footnote" tone="secondary" numberOfLines={1} style={{ flexShrink: 1 }}>
                  {linked?.name ?? "Link a profile"}
                </Text>
                <Icon name="chevronDown" size={12} color={theme.textTertiary} />
              </Pressable>
            ) : null}
          </View>
        );
      })}
      {!full ? (
        <View style={styles.adds}>
          {notShown.map((host) => (
            <AddButton
              key={host.userId}
              label={host.isYou ? `${host.name} (you)` : host.name}
              onPress={() => onChange([...value, { user_id: host.userId, name: host.name, link: true }])}
            />
          ))}
          <AddButton label={value.length === 0 && notShown.length === 0 ? "Add a name" : "Someone else"} onPress={addSomeone} />
        </View>
      ) : null}
      <ProfileSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        value={value[linking] ? linkKey(value[linking]) : null}
        choices={linkChoices(value, linking, hosts, linkable)}
        onPick={(choice) => onChange(withLink(value, linking, choice))}
      />
      {problem ? (
        <Text variant="footnote" tone="danger">
          {problem}
        </Text>
      ) : hint ? (
        <Text variant="footnote" tone="tertiary">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: spacing.md,
    paddingRight: 2,
  },
  top: { flexDirection: "row", alignItems: "center", gap: 2 },
  input: { flex: 1, fontSize: 17, paddingVertical: 10 },
  linkRow: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingBottom: 6 },
  person: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  adds: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, paddingTop: 2 },
  add: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  button: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
