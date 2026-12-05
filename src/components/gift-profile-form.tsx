"use client";

import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { AudienceButton } from "@/components/audience-button";
import { BirthdayField } from "@/components/birthday-field";
import { SortableTags, TagDragArea } from "@/components/sortable-tags";
import {
  giftProfileAudienceButtonLabel,
  giftProfileAudienceNote,
  giftProfileAudienceOptions,
  giftProfileAudienceTitle,
} from "@/lib/audience-icons";
import {
  MAX_SIZE_LENGTH,
  MAX_TAG_LENGTH,
  MAX_TAGS,
  MAX_TEXT_LENGTH,
  SIZE_LABELS,
  giftProfileAudiences,
  parseGiftProfile,
  type GiftProfile,
  type GiftProfileAudience,
  type GiftProfileAudiences,
  type GiftProfileSection,
  type GiftProfileSizes,
  type MonthDay,
} from "@/lib/gift-profile";

export type SaveGiftProfile = (profile: GiftProfile) => Promise<{ success?: boolean; error?: string | null }>;

export interface GiftProfileFormProps {
  initial: GiftProfile;
  /** Saves the profile. Pages pass a server action, stories a stand-in. */
  onSave: SaveGiftProfile;
  /**
   * Set for a list kept for a child: whose profile this is, like "Toto".
   * Without a name, the labels say "your child".
   */
  child?: { name?: string | null };
  /**
   * Hears whether the text has changes that aren't saved. The page uses it to
   * ask before someone leaves (useUnsavedChangesWarning).
   */
  onUnsavedChange?: (unsaved: boolean) => void;
}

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
  for (const entry of entries) {
    const tag = entry.trim().replace(/\s+/g, " ").slice(0, MAX_TAG_LENGTH);
    if (!tag || seen.has(tag.toLowerCase())) continue;
    if (next.length >= MAX_TAGS) break;
    seen.add(tag.toLowerCase());
    next.push(tag);
  }
  return next;
}

function TagField({
  list,
  label,
  hint,
  placeholder,
  tags,
  draft,
  onTagsChange,
  onDraftChange,
}: {
  /** The list's id in the TagDragArea around it. */
  list: string;
  label: string;
  hint?: string;
  placeholder: string;
  tags: string[];
  draft: string;
  onTagsChange: (tags: string[]) => void;
  onDraftChange: (draft: string) => void;
}) {
  const full = tags.length >= MAX_TAGS;

  const handleChange = (value: string) => {
    // A comma ends a tag, so pasting "tea, puzzles" adds both.
    if (value.includes(",")) {
      const parts = value.split(",");
      const rest = parts.pop() ?? "";
      onTagsChange(addTags(tags, parts));
      onDraftChange(rest.trimStart());
    } else {
      onDraftChange(value);
    }
  };

  const handleKeyDown = (e: { key: string; preventDefault: () => void }) => {
    if (e.key === "Enter") {
      // Add the tag instead of submitting the form.
      e.preventDefault();
      if (draft.trim()) {
        onTagsChange(addTags(tags, [draft]));
        onDraftChange("");
      }
    } else if (e.key === "Backspace" && !draft && tags.length) {
      onTagsChange(tags.slice(0, -1));
    }
  };

  return (
    <div className="space-y-2">
      <Input
        label={label}
        value={draft}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder={full ? undefined : placeholder}
        maxLength={MAX_TAG_LENGTH}
        isDisabled={full}
        hint={full ? `That's the most you can add (${MAX_TAGS}).` : hint}
      />
      <SortableTags list={list} label={label} onRemove={(tag) => onTagsChange(tags.filter((t) => t !== tag))} />
    </div>
  );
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

/** Whether two sets of text parts would save the same profile. */
function sameText(a: ReturnType<typeof textParts>, b: ReturnType<typeof textParts>): boolean {
  const clean = (parts: ReturnType<typeof textParts>) => JSON.stringify(parseGiftProfile(parts));
  return clean(a) === clean(b);
}

/**
 * One part of the form, as a box with a heading. On your own profile, the
 * heading's top right has the button for who sees the part.
 */
function Section({
  title,
  audienceButton,
  children,
}: {
  title: string;
  audienceButton?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="rounded-xl border border-secondary p-4">
      <div className="mb-3 flex min-h-9 items-center justify-between gap-3">
        <h3 id={id} className="text-md font-semibold text-primary">
          {title}
        </h3>
        {audienceButton}
      </div>
      {children}
    </section>
  );
}

/**
 * Birthday, sizes, colors, likes, things to skip and notes, for givers.
 *
 * The birthday and who sees each part save as soon as they change. The text
 * (sizes, colors, likes, things to skip and notes) has one Save. The page
 * asks before someone leaves with unsaved text (`onUnsavedChange`).
 */
export function GiftProfileForm({ initial, onSave, child, onUnsavedChange }: GiftProfileFormProps) {
  // What's saved now. Each save starts from it, so saving the birthday keeps
  // the saved text and leaves the text being typed alone.
  const [saved, setSaved] = useState<GiftProfile>(initial);
  const [birthday, setBirthday] = useState<MonthDay | null>(initial.birthday ?? null);
  const [audiences, setAudiences] = useState<GiftProfileAudiences>(giftProfileAudiences(initial));
  const [birthdaySaved, setBirthdaySaved] = useState(false);
  const [birthdayError, setBirthdayError] = useState("");

  const [sizes, setSizes] = useState<GiftProfileSizes>(initial.sizes ?? {});
  const [colors, setColors] = useState(initial.colors ?? "");
  const [likes, setLikes] = useState<string[]>(initial.likes ?? []);
  const [likeDraft, setLikeDraft] = useState("");
  const [skip, setSkip] = useState<string[]>(initial.skip ?? []);
  const [skipDraft, setSkipDraft] = useState("");
  const [notes, setNotes] = useState(initial.notes ?? "");
  const [savedText, setSavedText] = useState(() => textParts(initial));
  const [saving, setSaving] = useState(false);
  const [textSaved, setTextSaved] = useState(false);
  const [error, setError] = useState("");

  const childName = child?.name?.trim() || null;
  // "Toto's birthday" for a child's list, "Birthday" for your own.
  const title = (label: string) =>
    child ? `${childName ? `${childName}'s` : "Your child's"} ${label.toLowerCase()}` : label;
  const whose = childName ? `${childName}'s` : "your child's";

  const text = {
    sizes,
    colors,
    likes: addTags(likes, [likeDraft]),
    skip: addTags(skip, [skipDraft]),
    notes,
  };
  const dirty = !sameText(text, savedText);

  // Tells the page, which asks before someone leaves with unsaved text.
  useEffect(() => {
    onUnsavedChange?.(dirty);
  }, [dirty, onUnsavedChange]);

  useEffect(() => {
    if (!birthdaySaved) return;
    const timer = setTimeout(() => setBirthdaySaved(false), 2000);
    return () => clearTimeout(timer);
  }, [birthdaySaved]);

  /**
   * Saves the saved profile with these changes. It counts as saved straight
   * away, so a change made before this save ends keeps it too, and goes back
   * if the save fails. Gives the error, or "" when it saved.
   */
  const saveChange = async (change: GiftProfile): Promise<string> => {
    const before = saved;
    const next = parseGiftProfile({
      ...before,
      ...change,
      // A child's list has no audience choices.
      ...(child ? { audience: undefined } : {}),
    });
    setSaved(next);
    try {
      const result = await onSave(next);
      if (result?.error) {
        setSaved(before);
        return result.error;
      }
      return "";
    } catch {
      setSaved(before);
      return "We couldn't save that. Try again in a moment.";
    }
  };

  const changeBirthday = async (next: MonthDay | null) => {
    const before = birthday;
    setBirthday(next);
    setBirthdaySaved(false);
    setBirthdayError("");
    const failed = await saveChange({ birthday: next });
    if (failed) {
      setBirthday(before);
      setBirthdayError(failed);
    } else {
      setBirthdaySaved(true);
    }
  };

  // The button for who sees a part, on your own profile only.
  const audienceButton = (section: GiftProfileSection) =>
    child ? undefined : (
      <AudienceButton<GiftProfileAudience>
        value={audiences[section]}
        options={giftProfileAudienceOptions()}
        title={giftProfileAudienceTitle(section)}
        ariaLabel={giftProfileAudienceButtonLabel(section, audiences[section])}
        note={giftProfileAudienceNote(section)}
        onChange={async (value) => {
          const before = audiences;
          const next = { ...audiences, [section]: value };
          setAudiences(next);
          const failed = await saveChange({ audience: next });
          if (failed) setAudiences(before);
          return { error: failed || null };
        }}
      />
    );

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setTextSaved(false);

    // Keep anything typed in a tag box that wasn't added yet.
    setLikes(text.likes);
    setSkip(text.skip);
    setLikeDraft("");
    setSkipDraft("");

    setSaving(true);
    const failed = await saveChange(text);
    if (failed) {
      setError(failed);
    } else {
      setSavedText(text);
      setTextSaved(true);
      setTimeout(() => setTextSaved(false), 2000);
    }
    setSaving(false);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Section title={title("Birthday")} audienceButton={audienceButton("birthday")}>
        <BirthdayField label={title("Birthday")} value={birthday} onChange={changeBirthday} />
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
          {child && (
            <p className="text-tertiary">
              Only you and followers you approve see {whose} birthday, while this list is on your profile.
            </p>
          )}
          {birthdayError && (
            <p role="alert" className="text-error-primary">
              {birthdayError}
            </p>
          )}
          <span role="status" className="ml-auto inline-flex items-center gap-1 text-tertiary">
            {birthdaySaved && (
              <>
                <Check className="size-4" aria-hidden />
                Saved
              </>
            )}
          </span>
        </div>
      </Section>

      <Section title={title("Sizes")} audienceButton={audienceButton("sizes")}>
        <div className="grid grid-cols-2 gap-3">
          {SIZE_FIELDS.map(({ key, placeholder }) => (
            <Input
              key={key}
              label={SIZE_LABELS[key]}
              value={sizes[key] ?? ""}
              onChange={(value) => setSizes((current) => ({ ...current, [key]: value }))}
              placeholder={placeholder}
              maxLength={MAX_SIZE_LENGTH}
            />
          ))}
        </div>
      </Section>

      <Section title={title("Likes and dislikes")} audienceButton={audienceButton("likes")}>
        <div className="space-y-4">
          <Input
            label="Favorite colors"
            value={colors}
            onChange={setColors}
            placeholder="Green, gold, anything sparkly"
            maxLength={MAX_TEXT_LENGTH}
          />

          {/* A tag can be dragged into place, or from Likes to Please skip. */}
          <TagDragArea
            lists={{ likes, skip }}
            onChange={(lists) => {
              setLikes(lists.likes);
              setSkip(lists.skip);
            }}
            max={MAX_TAGS}
          >
            <div className="space-y-4">
              <TagField
                list="likes"
                label="Likes"
                hint="Press Enter after each one."
                placeholder="Tea, puzzles, hiking"
                tags={likes}
                draft={likeDraft}
                onTagsChange={setLikes}
                onDraftChange={setLikeDraft}
              />

              <TagField
                list="skip"
                label="Please skip"
                placeholder="Candles, mugs"
                tags={skip}
                draft={skipDraft}
                onTagsChange={setSkip}
                onDraftChange={setSkipDraft}
              />
            </div>
          </TagDragArea>

          <TextArea
            label="Notes"
            value={notes}
            onChange={setNotes}
            placeholder="Anything else givers should know"
            maxLength={MAX_TEXT_LENGTH}
            rows={3}
          />
        </div>
      </Section>

      {error && (
        <p role="alert" className="text-sm text-error-primary">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={saving || !dirty}>
          {saving ? "Saving..." : "Save"}
        </Button>
        <span role="status" className="inline-flex items-center gap-1 text-sm text-tertiary">
          {textSaved && (
            <>
              <Check className="h-4 w-4" aria-hidden />
              Saved
            </>
          )}
        </span>
      </div>
    </form>
  );
}
