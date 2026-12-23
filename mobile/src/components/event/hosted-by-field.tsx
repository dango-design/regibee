// Who the invitation's "Hosted by" line names, in order: any of the event's
// hosts on Regibee, and anyone else by name. Each name can be anything, and
// can link to hosts' profiles or to people the person editing follows, several
// for one name. The website's HostedByField (src/components/hosted-by-field.tsx),
// with the same rules (@shared/shown-hosts) and words.

import { useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, type TextInputInstance } from "react-native";

import type { EventFormHost } from "@shared/events-page-types";
import {
  MAX_EMAIL_NAME,
  MAX_HOST_NAME,
  MAX_PEOPLE_PER_NAME,
  emailName,
  MAX_SHOWN_HOSTS,
  hostedByText,
  joinedParts,
  linkChoices,
  linkKeys,
  shownHostsProblem,
  withLinks,
  type LinkablePerson,
  type LinkChoice,
  type ShownHost,
} from "@shared/shown-hosts";

import { Icon, type IconName } from "@/components/icon";
import { ProfileAvatar } from "@/components/profile-avatar";
import { Sheet } from "@/components/sheet";
import { Button, Field, FieldLabel, haptic, Text, TextInput } from "@/components/ui";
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

/** "Linda Chen", "Linda Chen & Tom Chen", "Linda Chen & 2 others", as on the website. */
function chosenNames(chosen: LinkChoice[]): string {
  if (chosen.length <= 2) return hostedByText(chosen);
  return `${chosen[0].name} & ${chosen.length - 1} others`;
}

/**
 * The people a name can link to, in a sheet. Any number up to
 * MAX_PEOPLE_PER_NAME can be ticked, so "the grandparents" can link to both.
 * Each tap saves; Done closes it.
 */
function ProfileSheet({
  visible,
  onClose,
  value,
  choices,
  onPick,
}: {
  visible: boolean;
  onClose: () => void;
  value: string[];
  choices: LinkChoice[];
  onPick: (chosen: LinkChoice[]) => void;
}) {
  const theme = useTheme();
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const words = query.trim().toLowerCase();
    return words ? choices.filter((choice) => choice.name.toLowerCase().includes(words)) : choices;
  }, [choices, query]);
  const byKey = new Map(choices.map((choice) => [choice.key, choice]));
  const full = value.length >= MAX_PEOPLE_PER_NAME;
  const close = () => {
    setQuery("");
    onClose();
  };
  // A new one goes last, so the people keep the order they were picked in.
  const toggle = (choice: LinkChoice) => {
    const keys = value.includes(choice.key) ? value.filter((key) => key !== choice.key) : [...value, choice.key];
    onPick(keys.flatMap((key) => byKey.get(key) ?? []));
  };
  return (
    <Sheet
      visible={visible}
      onClose={close}
      title="Link profiles"
      footer={<Button title="Done" onPress={close} />}
    >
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
        {shown.map((choice) => {
          const on = value.includes(choice.key);
          const off = full && !on;
          return (
            <Pressable
              key={choice.key}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on, disabled: off }}
              disabled={off}
              onPress={() => {
                haptic();
                toggle(choice);
              }}
              style={({ pressed }) => [
                styles.person,
                { backgroundColor: pressed ? theme.surfaceAlt : "transparent", opacity: off ? 0.4 : 1 },
              ]}
            >
              <ProfileAvatar name={choice.name} photoUrl={choice.photoUrl} size={36} />
              <Text variant="callout" numberOfLines={1} style={{ flex: 1 }}>
                {choice.name}
              </Text>
              {on ? <Icon name="check" size={18} color={theme.tint} weight="semibold" /> : null}
            </Pressable>
          );
        })}
        {shown.length === 0 ? (
          <Text variant="footnote" tone="tertiary" style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
            Nobody matches.
          </Text>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}

/** The line as guests will read it, with the linked names underlined, as on the website. */
function LinePreview({ value }: { value: ShownHost[] }) {
  const theme = useTheme();
  const named = value.filter((entry) => entry.name.trim());
  if (named.length === 0) return null;
  return (
    <Text variant="footnote" tone="secondary" style={[styles.preview, { backgroundColor: theme.surfaceAlt }]}>
      Hosted by{" "}
      {joinedParts(named).map((part, i) =>
        typeof part === "string" ? (
          part
        ) : (
          <Text
            key={i}
            variant="footnote"
            tone="secondary"
            style={linkKeys(part).length > 0 ? { textDecorationLine: "underline" } : undefined}
          >
            {part.name.trim()}
          </Text>
        ),
      )}
    </Text>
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
      <LinePreview value={value} />
      {value.map((entry, index) => {
        const host = entry.user_id ? byId.get(entry.user_id) : undefined;
        const label = entry.name.trim() || "this name";
        const choices = linkChoices(value, index, hosts, linkable);
        const byKey = new Map(choices.map((choice) => [choice.key, choice]));
        const linked = linkKeys(entry).flatMap((key) => byKey.get(key) ?? []);
        const linkLabel = linked.length > 0 ? chosenNames(linked) : "Link a profile";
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
                accessibilityLabel={`Profiles for ${label}: ${linkLabel}`}
                onPress={() => {
                  haptic();
                  setLinking(index);
                  setSheetOpen(true);
                }}
                style={({ pressed }) => [styles.linkRow, { opacity: pressed ? 0.5 : 1 }]}
              >
                <Icon name="link" size={16} color={linked.length > 0 ? theme.tint : theme.textTertiary} />
                <Text variant="footnote" tone="secondary" numberOfLines={1} style={{ flexShrink: 1 }}>
                  {linkLabel}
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
        value={value[linking] ? linkKeys(value[linking]) : []}
        choices={linkChoices(value, linking, hosts, linkable)}
        onPick={(chosen) => onChange(withLinks(value, linking, chosen))}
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

/**
 * The name the hosts' emails to guests come from, before "via Regibee"
 * (events.email_name): the website's EmailNameInput, in its words. Empty
 * uses the "Hosted by" line, or its first name when it's long, which is the
 * placeholder.
 */
export function EmailNameField({
  value,
  onChange,
  hostedBy,
  hostsShown,
}: {
  value: string;
  onChange: (next: string) => void;
  /** The "Hosted by" line as it is in the form now. */
  hostedBy: string;
  hostsShown: ShownHost[] | null;
}) {
  const fallback = emailName({ hosted_by: hostedBy, hosts_shown: hostsShown });
  const shown = value.trim() || fallback;
  return (
    <Field
      label="Emails come from"
      value={value}
      onChangeText={onChange}
      maxLength={MAX_EMAIL_NAME}
      placeholder={fallback ?? "Your name"}
      hint={shown ? `Guests see "${shown} via Regibee".` : "Your name, until there's a Hosted by line."}
      autoCapitalize="words"
    />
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
  preview: { borderRadius: radius.sm, overflow: "hidden", paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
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
