// Who the invitation's "Hosted by" line names, in order: any of the event's
// hosts on Regibee, each with a link to their profile or not, and anyone
// else by name. The website's HostedByField (src/components/hosted-by-field.tsx),
// with the same rules (@shared/shown-hosts) and words.

import { useRef } from "react";
import { Pressable, StyleSheet, TextInput, View, type TextInputInstance } from "react-native";

import type { EventFormHost } from "@shared/events-page-types";
import { MAX_HOST_NAME, MAX_SHOWN_HOSTS, shownHostsProblem, type ShownHost } from "@shared/shown-hosts";

import { Icon, type IconName } from "@/components/icon";
import { FieldLabel, haptic, Text } from "@/components/ui";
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

export function HostedByField({
  value,
  onChange,
  hosts,
  hint,
}: {
  value: ShownHost[];
  onChange: (next: ShownHost[]) => void;
  /** The event's owner and co-hosts, who can be on the line as accounts. */
  hosts: EventFormHost[];
  hint?: string;
}) {
  const theme = useTheme();
  const lastInput = useRef<TextInputInstance>(null);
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
        const who = host ? (host.isYou ? "You" : host.isOwner ? "Owner" : "Co-host") : null;
        const label = entry.name.trim() || "this name";
        const linked = entry.link !== false;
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
            {host ? (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: linked }}
                accessibilityLabel="Link profile"
                onPress={() => {
                  haptic();
                  update(index, { link: !linked });
                }}
                style={styles.linkRow}
              >
                <Text variant="footnote" tone="tertiary" style={{ fontWeight: "600" }}>
                  {who}
                </Text>
                <Icon name={linked ? "checkbox" : "checkboxEmpty"} size={18} color={linked ? theme.tint : theme.textTertiary} />
                <Text variant="footnote" tone="secondary">
                  Link profile
                </Text>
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
  linkRow: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36, paddingBottom: 6 },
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
