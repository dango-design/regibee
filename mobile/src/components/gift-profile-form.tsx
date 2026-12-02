// Birthday, sizes, colors, likes, things to skip and notes, for gift givers.
// The website's GiftProfileForm (src/components/gift-profile-form.tsx), with
// the same rules (src/lib/gift-profile.ts). It's on the Account screen for your
// own profile, and in a child's list's settings for theirs.
//
// Each part is a card with a heading. On your own profile, the heading's top
// right has the button for who sees the part (AudienceButton). The birthday
// and who sees each part save as soon as they change. The text (sizes,
// colors, likes, things to skip and notes) has one Save, and leaving the
// screen with unsaved text asks first.
//
// The website drags tags into order. Here, a tap on a tag opens a sheet that
// moves it earlier or later, to the other list, or removes it.

import { usePreventRemove } from "expo-router";
import { useState, type ReactNode } from "react";
import { Alert, View } from "react-native";

import {
  giftProfileAudienceButtonLabel,
  giftProfileAudienceNote,
  giftProfileAudienceOptions,
  giftProfileAudienceTitle,
} from "@shared/audience-icons";
import {
  giftProfileAudiences,
  MAX_SIZE_LENGTH,
  MAX_TAG_LENGTH,
  MAX_TAGS,
  MAX_TEXT_LENGTH,
  parseGiftProfile,
  SIZE_LABELS,
  type GiftProfile,
  type GiftProfileAudience,
  type GiftProfileAudiences,
  type GiftProfileSection,
  type GiftProfileSizes,
  type MonthDay,
} from "@shared/gift-profile";

import { AudienceButton, SavedNote, useSavedFlash } from "@/components/audience-button";
import { BirthdayRow } from "@/components/birthday-sheet";
import { ChoiceSheet, type SheetChoice } from "@/components/choice-sheet";
import { Button, Card, Chip, Field, haptic, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { spacing } from "@/lib/theme";

const SIZE_FIELDS: { key: keyof GiftProfileSizes; placeholder: string }[] = [
  { key: "tops", placeholder: "M" },
  { key: "bottoms", placeholder: "32 x 30" },
  { key: "shoes", placeholder: "9" },
  { key: "other", placeholder: "Ring 7, hat L" },
];

/** Adds tags to a list, skipping blanks and repeats, up to the limit. */
function addTags(tags: string[], entries: string[]): string[] {
  const next = [...tags];
  const seen = new Set(next.map((tag) => tag.toLowerCase()));
  for (const entry of entries.flatMap((e) => e.split(","))) {
    const tag = entry.trim().replace(/\s+/g, " ").slice(0, MAX_TAG_LENGTH);
    if (!tag || seen.has(tag.toLowerCase())) continue;
    if (next.length >= MAX_TAGS) break;
    seen.add(tag.toLowerCase());
    next.push(tag);
  }
  return next;
}

function TagField({
  label,
  hint,
  placeholder,
  tags,
  onTagsChange,
  onTagPress,
  draft,
  onDraftChange,
}: {
  label: string;
  hint?: string;
  placeholder: string;
  tags: string[];
  onTagsChange: (tags: string[]) => void;
  /** Opens the sheet to move or remove a tag. */
  onTagPress: (tag: string) => void;
  draft: string;
  onDraftChange: (draft: string) => void;
}) {
  const full = tags.length >= MAX_TAGS;
  return (
    <View style={{ gap: spacing.sm }}>
      <Field
        label={label}
        value={draft}
        onChangeText={(text) => {
          if (text.includes(",")) {
            onTagsChange(addTags(tags, [text]));
            onDraftChange("");
          } else {
            onDraftChange(text);
          }
        }}
        onSubmitEditing={() => {
          onTagsChange(addTags(tags, [draft]));
          onDraftChange("");
        }}
        submitBehavior="submit"
        returnKeyType="done"
        placeholder={full ? undefined : placeholder}
        maxLength={MAX_TAG_LENGTH}
        editable={!full}
        hint={full ? `That's the most you can add (${MAX_TAGS}).` : hint}
      />
      {tags.length > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {tags.map((tag) => (
            <Chip key={tag} label={tag} selected={false} onPress={() => onTagPress(tag)} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

type TagList = "likes" | "skip";

const TAG_LIST_LABELS: Record<TagList, string> = { likes: "Likes", skip: "Please skip" };

/** What a tap on a tag offers: move it earlier or later, to the other list, or remove it. */
function tagChoices(
  lists: Record<TagList, string[]>,
  list: TagList,
  tag: string,
  onChange: (lists: Record<TagList, string[]>) => void,
): SheetChoice[] {
  const tags = lists[list];
  const index = tags.indexOf(tag);
  const other: TagList = list === "likes" ? "skip" : "likes";
  const moveTo = (to: number) => {
    const next = tags.filter((t) => t !== tag);
    next.splice(to, 0, tag);
    onChange({ ...lists, [list]: next });
  };
  const choices: SheetChoice[] = [];
  if (index > 0) choices.push({ label: "Move earlier", onPress: () => moveTo(index - 1) });
  if (index >= 0 && index < tags.length - 1) choices.push({ label: "Move later", onPress: () => moveTo(index + 1) });
  const otherTags = lists[other];
  if (otherTags.length < MAX_TAGS && !otherTags.some((t) => t.toLowerCase() === tag.toLowerCase())) {
    choices.push({
      label: `Move to ${TAG_LIST_LABELS[other]}`,
      onPress: () => onChange({ ...lists, [list]: tags.filter((t) => t !== tag), [other]: [...otherTags, tag] }),
    });
  }
  choices.push({
    label: "Remove",
    destructive: true,
    onPress: () => onChange({ ...lists, [list]: tags.filter((t) => t !== tag) }),
  });
  return choices;
}

/** The text parts of a profile: everything that Save saves. */
function textParts(profile: GiftProfile) {
  return {
    sizes: profile.sizes ?? {},
    colors: profile.colors ?? "",
    likes: profile.likes ?? [],
    skip: profile.skip ?? [],
    notes: profile.notes ?? "",
  };
}

type TextParts = ReturnType<typeof textParts>;

/** Whether two sets of text parts would save the same profile. */
function sameText(a: TextParts, b: TextParts): boolean {
  return JSON.stringify(parseGiftProfile(a)) === JSON.stringify(parseGiftProfile(b));
}

/**
 * One part, with its heading and maybe the button for who sees it. On your
 * own profile each is a card. A child's list's settings already sit in a
 * card, so there the parts are plain.
 */
function Part({ title, plain, audience, children }: { title: string; plain: boolean; audience?: ReactNode; children: ReactNode }) {
  const heading = (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md, minHeight: 36 }}>
      <Text variant="headline" accessibilityRole="header" style={{ flexShrink: 1 }}>
        {title}
      </Text>
      {audience}
    </View>
  );
  if (plain) {
    return (
      <View style={{ gap: spacing.md }}>
        {heading}
        {children}
      </View>
    );
  }
  return (
    <Card>
      {heading}
      {children}
    </Card>
  );
}

export function GiftProfileForm({
  initial,
  onSave,
  child,
}: {
  initial: GiftProfile;
  onSave: (profile: GiftProfile) => Promise<unknown>;
  /** Set for a list kept for a child: whose profile this is. */
  child?: { name?: string | null };
}) {
  // What's saved now. Each save starts from it, so saving the birthday keeps
  // the saved text and leaves the text being typed alone.
  const [saved, setSaved] = useState<GiftProfile>(initial);
  const [birthday, setBirthday] = useState<MonthDay | null>(initial.birthday ?? null);
  const [audiences, setAudiences] = useState<GiftProfileAudiences>(giftProfileAudiences(initial));
  const [birthdaySaved, flashBirthdaySaved] = useSavedFlash();
  const [birthdayError, setBirthdayError] = useState("");

  const [sizes, setSizes] = useState<GiftProfileSizes>(initial.sizes ?? {});
  const [colors, setColors] = useState(initial.colors ?? "");
  const [likes, setLikes] = useState<string[]>(initial.likes ?? []);
  const [likeDraft, setLikeDraft] = useState("");
  const [skip, setSkip] = useState<string[]>(initial.skip ?? []);
  const [skipDraft, setSkipDraft] = useState("");
  // The tag whose sheet is open. It stays set while the sheet slides away, so
  // the sheet doesn't go blank.
  const [picked, setPicked] = useState<{ list: TagList; tag: string; open: boolean } | null>(null);
  const [notes, setNotes] = useState(initial.notes ?? "");
  const [savedText, setSavedText] = useState(() => textParts(initial));
  const [saving, setSaving] = useState(false);
  const [textSaved, flashTextSaved] = useSavedFlash();
  const [error, setError] = useState("");

  const childName = child?.name?.trim() || null;
  // "Toto's birthday" for a child's list, "Birthday" for your own.
  const title = (label: string) =>
    child ? `${childName ? `${childName}'s` : "Your child's"} ${label.toLowerCase()}` : label;
  const whose = childName ? `${childName}'s` : "your child's";

  const text: TextParts = {
    sizes,
    colors,
    likes: addTags(likes, [likeDraft]),
    skip: addTags(skip, [skipDraft]),
    notes,
  };
  const dirty = !sameText(text, savedText);

  // Leaving the screen with unsaved text asks first.
  usePreventRemove(dirty, ({ repeat }) => {
    Alert.alert("Leave without saving?", "Your changes to the gift profile aren't saved.", [
      { text: "Keep editing", style: "cancel" },
      { text: "Leave", style: "destructive", onPress: repeat },
    ]);
  });

  /**
   * Saves the saved profile with these changes. It counts as saved straight
   * away, so a change made before this save ends keeps it too, and goes back
   * if the save fails. Throws if it didn't save.
   */
  async function saveChange(change: GiftProfile) {
    const before = saved;
    const next = parseGiftProfile({
      ...before,
      ...change,
      // A child's list has no audience choices.
      ...(child ? { audience: undefined } : {}),
    });
    setSaved(next);
    try {
      await onSave(next);
    } catch (e) {
      setSaved(before);
      throw e;
    }
  }

  async function changeBirthday(next: MonthDay | null) {
    const before = birthday;
    setBirthday(next);
    setBirthdayError("");
    try {
      await saveChange({ birthday: next });
      haptic("success");
      flashBirthdaySaved();
    } catch (e) {
      setBirthday(before);
      setBirthdayError(errorMessage(e));
    }
  }

  // The button for who sees a part, on your own profile only.
  const audienceButton = (section: GiftProfileSection) =>
    child ? undefined : (
      <AudienceButton<GiftProfileAudience>
        value={audiences[section]}
        options={giftProfileAudienceOptions()}
        title={giftProfileAudienceTitle(section)}
        accessibilityLabel={giftProfileAudienceButtonLabel(section, audiences[section])}
        note={giftProfileAudienceNote(section)}
        onChange={async (value) => {
          const before = audiences;
          const next = { ...audiences, [section]: value };
          setAudiences(next);
          try {
            await saveChange({ audience: next });
          } catch (e) {
            setAudiences(before);
            throw e;
          }
        }}
      />
    );

  async function save() {
    setError("");
    // Keep anything typed in a tag box that wasn't added yet.
    setLikes(text.likes);
    setSkip(text.skip);
    setLikeDraft("");
    setSkipDraft("");
    setSaving(true);
    try {
      await saveChange(text);
      setSavedText(text);
      flashTextSaved();
      haptic("success");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  const plain = Boolean(child);

  return (
    <View style={{ gap: plain ? spacing.xl : spacing.lg }}>
      <Part title={title("Birthday")} plain={plain} audience={audienceButton("birthday")}>
        <View style={{ marginHorizontal: -spacing.lg }}>
          <BirthdayRow label={title("Birthday")} value={birthday} onChange={changeBirthday} trailing={<SavedNote show={birthdaySaved} />} />
        </View>
        {birthdayError ? (
          <Text variant="footnote" tone="danger">
            {birthdayError}
          </Text>
        ) : null}
        {child ? (
          <Text variant="footnote" tone="tertiary">
            {`Only you and followers you approve see ${whose} birthday, while this list is on your profile.`}
          </Text>
        ) : null}
      </Part>

      <Part title={title("Sizes")} plain={plain} audience={audienceButton("sizes")}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
          {SIZE_FIELDS.map(({ key, placeholder }) => (
            <View key={key} style={{ width: "47%", flexGrow: 1 }}>
              <Field
                label={SIZE_LABELS[key]}
                value={sizes[key] ?? ""}
                onChangeText={(value) => setSizes((current) => ({ ...current, [key]: value }))}
                placeholder={placeholder}
                maxLength={MAX_SIZE_LENGTH}
              />
            </View>
          ))}
        </View>
      </Part>

      <Part title={title("Likes and dislikes")} plain={plain} audience={audienceButton("likes")}>
        <Field label="Favorite colors" value={colors} onChangeText={setColors} placeholder="Green, gold, anything sparkly" maxLength={MAX_TEXT_LENGTH} />
        <TagField
          label="Likes"
          hint="Press return after each one."
          placeholder="Tea, puzzles, hiking"
          tags={likes}
          onTagsChange={setLikes}
          onTagPress={(tag) => setPicked({ list: "likes", tag, open: true })}
          draft={likeDraft}
          onDraftChange={setLikeDraft}
        />
        <TagField
          label="Please skip"
          placeholder="Candles, mugs"
          tags={skip}
          onTagsChange={setSkip}
          onTagPress={(tag) => setPicked({ list: "skip", tag, open: true })}
          draft={skipDraft}
          onDraftChange={setSkipDraft}
        />
        <Field label="Notes" value={notes} onChangeText={setNotes} placeholder="Anything else givers should know" maxLength={MAX_TEXT_LENGTH} multiline />
      </Part>

      <ChoiceSheet
        visible={picked?.open ?? false}
        onClose={() => setPicked((current) => current && { ...current, open: false })}
        title={picked?.tag ?? ""}
        choices={
          picked
            ? tagChoices({ likes, skip }, picked.list, picked.tag, (lists) => {
                setLikes(lists.likes);
                setSkip(lists.skip);
              })
            : []
        }
      />

      {error ? (
        <Text variant="footnote" tone="danger">
          {error}
        </Text>
      ) : null}
      <View style={{ gap: spacing.sm }}>
        <Button title="Save" onPress={save} loading={saving} disabled={!dirty} />
        <View style={{ alignItems: "center" }}>
          <SavedNote show={textSaved} />
        </View>
      </View>
    </View>
  );
}
