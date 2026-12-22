"use client";

import { useState } from "react";
import { ChevronDown, Link2, Search } from "lucide-react";
import {
  Autocomplete,
  Button as AriaButton,
  Input as AriaInput,
  ListBox,
  SearchField,
  Select,
  SelectValue,
  useFilter,
} from "react-aria-components";
import { Popover } from "@/components/base/select/popover";
import { SelectItem } from "@/components/base/select/select-item";
import { ProfileAvatar } from "@/components/profile-avatar";
import { answerFrom } from "@/lib/action-answer";
import type { linkGiftIdeaPerson } from "@/lib/actions/gift-ideas";
import { likeliestFirst, type IdeaPerson } from "@/lib/gift-ideas";

/** Past this many people, the list has a search box. */
const SEARCH_FROM = 8;
/** The option that unlinks the name. No profile has this id: they're 10 characters. */
const NOBODY = "nobody";

/**
 * Which profile a name in Gift ideas is, among the people the viewer follows:
 * "Mom" is Linda Chen. Picking one saves it. The viewer is then reminded of
 * the ideas on Linda's birthday, profile and invitations. The phone app's
 * version is mobile/src/components/idea-person.tsx.
 */
export function IdeaPersonSelect({
  recipient,
  people,
  linked,
  linkAction,
  onSaved,
}: {
  /** The name on the ideas: "Mom". */
  recipient: string;
  people: IdeaPerson[];
  /** The linked person's public id, or null. */
  linked: string | null;
  linkAction: typeof linkGiftIdeaPerson;
  /** Called with who was linked, or null for nobody. */
  onSaved: (person: IdeaPerson | null) => void;
}) {
  const { contains } = useFilter({ sensitivity: "base" });
  // What was just picked, shown while it saves and until the page has it.
  const [picked, setPicked] = useState<{ was: string | null; now: string | null } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  if (picked && !saving && linked !== picked.was) setPicked(null);

  const current = picked ? picked.now : linked;
  const person = people.find((p) => p.publicId === current) ?? null;

  const pick = async (key: string) => {
    const next = key === NOBODY ? null : key;
    if (next === current || saving) return;
    setError("");
    setPicked({ was: linked, now: next });
    setSaving(true);
    const result = await answerFrom(linkAction(recipient, next));
    setSaving(false);
    if ("error" in result && result.error) {
      setPicked(null);
      setError(result.error);
      return;
    }
    onSaved(people.find((p) => p.publicId === next) ?? null);
  };

  const list = (
    <ListBox className="outline-hidden" renderEmptyState={() => <p className="px-3 py-2 text-sm text-tertiary">Nobody matches.</p>}>
      {current && <SelectItem id={NOBODY} label="Not linked" />}
      {likeliestFirst(people, recipient).map((choice) => (
        <SelectItem
          key={choice.publicId}
          id={choice.publicId}
          label={choice.name}
          icon={
            <span aria-hidden="true" className="flex shrink-0">
              <ProfileAvatar size="sm" name={choice.name} photoUrl={choice.photoUrl} />
            </span>
          }
        />
      ))}
    </ListBox>
  );

  return (
    <div className="min-w-0">
      <Select
        aria-label={`Profile for ${recipient}`}
        value={person?.publicId ?? null}
        onChange={(key) => key !== null && void pick(String(key))}
        // The limit makes up for the negative margin, which otherwise cuts the text off.
        className="-ml-2 w-fit max-w-[calc(100%+--spacing(2))]"
      >
        <AriaButton className="flex min-h-9 max-w-full cursor-pointer items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-tertiary outline-hidden transition hover:bg-secondary hover:text-secondary data-focus-visible:ring-2 data-focus-visible:ring-focus-ring max-sm:min-h-11">
          {person ? (
            <span aria-hidden="true" className="flex shrink-0">
              <ProfileAvatar size="sm" name={person.name} photoUrl={person.photoUrl} />
            </span>
          ) : (
            <Link2 aria-hidden="true" className="size-4 shrink-0" />
          )}
          <SelectValue className="truncate">{() => person?.name ?? "Link a profile for reminders"}</SelectValue>
          <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
        </AriaButton>
        {/* ph-no-capture: it opens outside the page's own ph-no-capture. */}
        <Popover size="md" placement="bottom start" className="ph-no-capture w-72 transition-none">
          <p className="px-3 pt-1 pb-2 text-sm text-tertiary">They won&apos;t be told.</p>
          {people.length >= SEARCH_FROM ? (
            <Autocomplete filter={contains}>
              <SearchField aria-label="Search people" autoFocus className="relative px-1.5 pb-1">
                <Search aria-hidden="true" className="pointer-events-none absolute top-2.5 left-4 size-4 text-fg-quaternary" />
                <AriaInput
                  placeholder="Search by name"
                  className="w-full rounded-md border border-primary bg-primary py-1.5 pr-3 pl-8.5 text-md text-primary outline-hidden placeholder:text-placeholder focus:border-brand sm:text-sm"
                />
              </SearchField>
              {list}
            </Autocomplete>
          ) : (
            list
          )}
        </Popover>
      </Select>
      {error && (
        <p role="alert" className="text-sm text-error-primary">
          {error}
        </p>
      )}
    </div>
  );
}
