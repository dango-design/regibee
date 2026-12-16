// Guest tags on a host's guest list: the website's GuestTagPicker,
// GuestTagsField and ManageTagsDialog (src/components/guest-tags.tsx), with
// the rules in src/lib/guest-tags.ts. Only hosts see tags.

import { useState } from "react";
import { Alert, View } from "react-native";

import {
  MAX_TAG_LENGTH,
  cleanTagName,
  findTag,
  isNewTag,
  sortTags,
  tagCounts,
  tagSuggestions,
  type GuestTag,
} from "@shared/guest-tags";

import { HeaderMenu } from "@/components/header-menu";
import { Icon } from "@/components/icon";
import { Button, Chip, Field, haptic, IconButton, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { radius, spacing, useTheme } from "@/lib/theme";

/** A tag as it shows on a guest's row. With onRemove, it has an X. */
export function TagChip({ name, onRemove, removing }: { name: string; onRemove?: () => void; removing?: boolean }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingLeft: 7,
        paddingRight: onRemove ? 2 : 7,
        paddingVertical: onRemove ? 0 : 2,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: theme.border,
        backgroundColor: theme.surfaceAlt,
        opacity: removing ? 0.5 : 1,
      }}
    >
      <Icon name="tag" size={11} color={theme.textTertiary} />
      <Text variant="caption" tone="secondary" style={{ fontWeight: "600" }}>
        {name}
      </Text>
      {onRemove ? (
        <IconButton icon="close" size={13} accessibilityLabel={`Remove ${name}`} color={theme.textTertiary} onPress={onRemove} />
      ) : null}
    </View>
  );
}

/**
 * A field to type a tag in, with the event's matching tags under it as
 * chips, and "Add “…”" for a new one. Choosing one calls onPick with its name.
 */
export function TagPicker({
  tags,
  excludeIds = [],
  onPick,
  placeholder = "Add a tag",
  disabled = false,
}: {
  tags: GuestTag[];
  excludeIds?: string[];
  onPick: (name: string) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const typed = cleanTagName(text);
  const matches = tagSuggestions(tags, text, excludeIds, 6);
  const canAdd = typed !== null && isNewTag(tags, typed);

  function pick(name: string) {
    setText("");
    onPick(name);
  }

  function submit() {
    if (!typed) return;
    const existing = findTag(tags, typed);
    if (existing && excludeIds.includes(existing.id)) {
      setText("");
      return;
    }
    pick(existing?.name ?? typed);
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <Field
        value={text}
        onChangeText={setText}
        placeholder={placeholder}
        accessibilityLabel={placeholder}
        editable={!disabled}
        maxLength={MAX_TAG_LENGTH + 10}
        autoCapitalize="words"
        returnKeyType="done"
        onSubmitEditing={submit}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      {!disabled && (focused || text) && (matches.length > 0 || canAdd) ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {matches.map((tag) => (
            <Chip key={tag.id} label={tag.name} icon="tag" selected={false} onPress={() => pick(tag.name)} />
          ))}
          {canAdd && typed ? <Chip label={`Add “${typed}”`} icon="add" selected={false} onPress={() => pick(typed)} /> : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * One guest's tags in their details: each with an X, and a field to add
 * more. Each change saves at once.
 */
export function GuestTagsEditor({
  tags,
  tagIds,
  onAdd,
  onRemove,
}: {
  tags: GuestTag[];
  tagIds: string[];
  onAdd: (name: string) => Promise<GuestTag | null | undefined>;
  onRemove: (tagId: string) => Promise<unknown>;
}) {
  const [ids, setIds] = useState(tagIds);
  const [made, setMade] = useState<GuestTag[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const allTags = [...tags, ...made.filter((m) => !tags.some((t) => t.id === m.id))];
  const shown = sortTags(allTags.filter((tag) => ids.includes(tag.id)));

  async function add(name: string) {
    setError(null);
    const existing = findTag(allTags, name);
    if (existing && ids.includes(existing.id)) return;
    setPending(name);
    if (existing) setIds((current) => [...current, existing.id]);
    try {
      const tag = await onAdd(name);
      haptic("success");
      if (!existing && tag) {
        setMade((current) => [...current, tag]);
        setIds((current) => [...current, tag.id]);
      }
    } catch (e) {
      setError(errorMessage(e));
      if (existing) setIds((current) => current.filter((id) => id !== existing.id));
    } finally {
      setPending(null);
    }
  }

  async function remove(tagId: string) {
    setError(null);
    setPending(tagId);
    setIds((current) => current.filter((id) => id !== tagId));
    try {
      await onRemove(tagId);
    } catch (e) {
      setError(errorMessage(e));
      setIds((current) => [...current, tagId]);
    } finally {
      setPending(null);
    }
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
        Tags
      </Text>
      {shown.length > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {shown.map((tag) => (
            <TagChip key={tag.id} name={tag.name} removing={pending === tag.id} onRemove={() => remove(tag.id)} />
          ))}
        </View>
      ) : null}
      <TagPicker tags={allTags} excludeIds={ids} onPick={add} disabled={pending !== null} />
      <Text variant="caption" tone={error ? "danger" : "tertiary"} accessibilityLiveRegion="polite">
        {error ?? "Only hosts see tags."}
      </Text>
    </View>
  );
}

/** "Edit tags": rename or delete a tag for every guest who has it. */
export function ManageTags({
  tags,
  guests,
  onRename,
  onDelete,
  onClose,
}: {
  tags: GuestTag[];
  guests: { tag_ids?: string[] | null }[];
  onRename: (tagId: string, name: string) => Promise<unknown>;
  onDelete: (tagId: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const theme = useTheme();
  const counts = tagCounts(guests);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function rename() {
    if (!editingId) return;
    setBusy(true);
    setError(null);
    try {
      await onRename(editingId, draft);
      haptic("success");
      setEditingId(null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  function confirmDelete(tag: GuestTag) {
    const count = counts[tag.id] ?? 0;
    Alert.alert(
      `Delete “${tag.name}”?`,
      count > 0 ? `It comes off ${count === 1 ? "1 guest" : `${count} guests`}.` : undefined,
      [
        { text: "Keep", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setBusy(true);
            setError(null);
            try {
              await onDelete(tag.id);
              haptic("success");
            } catch (e) {
              setError(errorMessage(e));
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  }

  return (
    <View style={{ gap: spacing.sm, borderWidth: 1, borderColor: theme.border, borderRadius: radius.md, padding: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text variant="headline">Edit tags</Text>
        <Button title="Done" size="small" variant="ghost" onPress={onClose} />
      </View>
      <Text variant="footnote" tone="secondary">
        Changes apply to every guest with the tag.
      </Text>
      {sortTags(tags).map((tag) => {
        const count = counts[tag.id] ?? 0;
        return editingId === tag.id ? (
          <View key={tag.id} style={{ gap: spacing.sm }}>
            <Field label="Tag name" value={draft} onChangeText={setDraft} maxLength={MAX_TAG_LENGTH} autoFocus />
            <View style={{ flexDirection: "row", gap: spacing.sm, justifyContent: "flex-end" }}>
              <Button title="Cancel" size="small" variant="ghost" disabled={busy} onPress={() => setEditingId(null)} />
              <Button title="Save" size="small" loading={busy} onPress={rename} />
            </View>
          </View>
        ) : (
          <View key={tag.id} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44 }}>
            <TagChip name={tag.name} />
            <Text variant="footnote" tone="tertiary" style={{ flex: 1 }}>
              {count === 1 ? "1 guest" : `${count} guests`}
            </Text>
            {/* Rename and Delete are in one "…" menu, as on the website, so
                Delete isn't one stray tap away. Delete still asks first. */}
            <HeaderMenu
              size="small"
              accessibilityLabel={`More actions for ${tag.name}`}
              title={tag.name}
              choices={[
                {
                  label: "Rename",
                  icon: "edit",
                  onPress: () => {
                    setEditingId(tag.id);
                    setDraft(tag.name);
                    setError(null);
                  },
                },
                { label: "Delete tag", icon: "trash", destructive: true, onPress: () => confirmDelete(tag) },
              ]}
            />
          </View>
        );
      })}
      {error ? (
        <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/** A checkbox for choosing a guest while selecting. */
/** `centered` is for a row that centers it. Otherwise it's nudged down, beside the avatar. */
export function SelectBox({ selected, centered = false }: { selected: boolean; centered?: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ paddingTop: centered ? 0 : 8 }}>
      <Icon name={selected ? "checkbox" : "checkboxEmpty"} size={22} color={selected ? theme.tint : theme.textTertiary} />
    </View>
  );
}
