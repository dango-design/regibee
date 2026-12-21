"use client";

import { Fragment, useId, useRef } from "react";
import type { Key } from "react-aria-components";
import { ArrowDown, ArrowUp, ChevronDown, Link2, Plus, Search, X } from "lucide-react";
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
import { Input } from "@/components/base/input/input";
import { Popover } from "@/components/base/select/popover";
import { SelectItem } from "@/components/base/select/select-item";
import { ProfileAvatar } from "@/components/profile-avatar";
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
} from "@/lib/shown-hosts";
import type { EventFormHost } from "@/lib/events-page-types";

const ICON_BUTTON =
  "flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-tertiary transition hover:bg-secondary hover:text-secondary disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring max-sm:size-11";

const ADD_BUTTON =
  "inline-flex cursor-pointer items-center gap-1 rounded-full border border-primary bg-primary px-3 py-1.5 text-sm font-semibold text-secondary shadow-xs transition hover:bg-primary_hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring max-sm:min-h-11";

/** Past this many people, the list of profiles has a search box. */
const SEARCH_FROM = 8;

/** "Linda Chen", "Linda Chen & Tom Chen", "Linda Chen & 2 others". */
function chosenNames(chosen: LinkChoice[]): string {
  if (chosen.length <= 2) return hostedByText(chosen);
  return `${chosen[0].name} & ${chosen.length - 1} others`;
}

/**
 * The profiles a name links to, or "Link a profile". Opens a list of the
 * people it can link to, where any number up to MAX_PEOPLE_PER_NAME can be
 * ticked: "the grandparents" can link to both. They stay in the order they
 * were ticked.
 */
function ProfileLinkSelect({
  name,
  value,
  choices,
  onChange,
}: {
  /** The name on the line, for screen readers. */
  name: string;
  value: string[];
  choices: LinkChoice[];
  onChange: (chosen: LinkChoice[]) => void;
}) {
  const { contains } = useFilter({ sensitivity: "base" });
  const byKey = new Map(choices.map((choice) => [choice.key, choice]));
  const chosen = value.flatMap((key) => byKey.get(key) ?? []);
  const full = chosen.length >= MAX_PEOPLE_PER_NAME;
  const pick = (keys: Key[]) => {
    const next = new Set(keys.map(String));
    // Ticked ones keep their place, and a new one goes last.
    const order = [...value.filter((key) => next.has(key)), ...[...next].filter((key) => !value.includes(key))];
    onChange(order.flatMap((key) => byKey.get(key) ?? []));
  };
  const list = (
    <ListBox className="outline-hidden" renderEmptyState={() => <p className="px-3 py-2 text-sm text-tertiary">Nobody matches.</p>}>
      {choices.map((choice) => (
        <SelectItem
          key={choice.key}
          id={choice.key}
          label={choice.name}
          isDisabled={full && !value.includes(choice.key)}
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
    <Select
      aria-label={`Profiles for ${name}`}
      selectionMode="multiple"
      value={chosen.map((choice) => choice.key)}
      onChange={pick}
      className="min-w-0"
    >
      <AriaButton className="flex min-h-9 max-w-full cursor-pointer items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-tertiary outline-hidden transition hover:bg-secondary hover:text-secondary data-focus-visible:ring-2 data-focus-visible:ring-focus-ring max-sm:min-h-11">
        <Link2 aria-hidden="true" className="size-4 shrink-0" />
        <SelectValue className="truncate">{() => (chosen.length > 0 ? chosenNames(chosen) : "Link a profile")}</SelectValue>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
      </AriaButton>
      <Popover size="md" placement="bottom start" className="w-72 transition-none">
        {choices.length >= SEARCH_FROM ? (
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
  );
}

/** The line as guests will read it, with the linked names underlined. */
function LinePreview({ value }: { value: ShownHost[] }) {
  const named = value.filter((entry) => entry.name.trim());
  if (named.length === 0) return null;
  return (
    <p className="rounded-lg bg-secondary px-3 py-2 text-sm text-secondary">
      Hosted by{" "}
      {joinedParts(named).map((part, i) =>
        typeof part === "string" ? (
          <Fragment key={i}>{part}</Fragment>
        ) : linkKeys(part).length > 0 ? (
          <span key={i} className="underline decoration-1 underline-offset-[3px]">
            {part.name.trim()}
          </span>
        ) : (
          <Fragment key={i}>{part.name.trim()}</Fragment>
        ),
      )}
    </p>
  );
}

/**
 * Who the invitation's "Hosted by" line names, in order: any of the event's
 * hosts on Regibee, and anyone else by name. Each name can be anything, and
 * can link to a host's profile or to someone the person editing follows
 * (src/lib/shown-hosts.ts). The phone app's version is
 * mobile/src/components/event/hosted-by-field.tsx.
 */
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
  hosts: Omit<EventFormHost, "path">[];
  /** Who else a name can link to. */
  linkable?: LinkablePerson[];
  hint?: string;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const labelId = useId();
  const byId = new Map(hosts.map((h) => [h.userId, h]));
  const notShown = hosts.filter((h) => !value.some((v) => v.user_id === h.userId));
  const full = value.length >= MAX_SHOWN_HOSTS;
  const problem = shownHostsProblem(value);

  const update = (index: number, patch: Partial<ShownHost>) =>
    onChange(value.map((entry, i) => (i === index ? { ...entry, ...patch } : entry)));
  // Rows are keyed by their place, so the focus moves with the row by hand:
  // to the same button, or the other one when the row reached an end.
  const move = (index: number, by: -1 | 1) => {
    const next = [...value];
    const [entry] = next.splice(index, 1);
    next.splice(index + by, 0, entry);
    onChange(next);
    requestAnimationFrame(() => {
      const buttons = listRef.current?.children[index + by]?.querySelectorAll<HTMLButtonElement>("button[data-move]");
      const same = buttons?.[by < 0 ? 0 : 1];
      (same && !same.disabled ? same : buttons?.[by < 0 ? 1 : 0])?.focus();
    });
  };
  // A new name starts empty, so its box takes the focus.
  const addSomeone = () => {
    onChange([...value, { name: "" }]);
    requestAnimationFrame(() => listRef.current?.querySelector<HTMLInputElement>("li:last-child input")?.focus());
  };

  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-2">
      <p id={labelId} className="text-sm font-medium text-secondary">
        Hosted by (optional)
      </p>
      <LinePreview value={value} />
      {value.length > 0 && (
        <ul ref={listRef} className="flex flex-col gap-2">
          {value.map((entry, index) => {
            const host = entry.user_id ? byId.get(entry.user_id) : undefined;
            const label = entry.name.trim() || "this name";
            const choices = linkChoices(value, index, hosts, linkable);
            return (
              <li
                // Its place is its key. A typed name has no id, and linking a name
                // gives it one, which would remount the row and close the open list.
                key={index}
                className="flex flex-col gap-1 rounded-xl border border-secondary bg-primary p-2"
              >
                <Input
                  aria-label={host ? `Name shown for ${host.name}` : "Name"}
                  value={entry.name}
                  onChange={(name) => update(index, { name })}
                  maxLength={MAX_HOST_NAME}
                  placeholder={host?.name ?? "Name"}
                />
                {/* On a narrow phone the buttons wrap under the profile's name instead of cutting it off. */}
                <div className="flex flex-wrap items-center">
                  <div className="mr-auto max-w-full min-w-0">
                    {choices.length > 0 && (
                      <ProfileLinkSelect
                        name={label}
                        value={linkKeys(entry)}
                        choices={choices}
                        onChange={(chosen) => onChange(withLinks(value, index, chosen))}
                      />
                    )}
                  </div>
                  <div className="ml-auto flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Move ${label} up`}
                      data-move
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                      className={ICON_BUTTON}
                    >
                      <ArrowUp aria-hidden="true" className="size-4.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${label} down`}
                      data-move
                      disabled={index === value.length - 1}
                      onClick={() => move(index, 1)}
                      className={ICON_BUTTON}
                    >
                      <ArrowDown aria-hidden="true" className="size-4.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Take ${label} off`}
                      onClick={() => onChange(value.filter((_, i) => i !== index))}
                      className={ICON_BUTTON}
                    >
                      <X aria-hidden="true" className="size-4.5" />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {!full && (
        <div className="flex flex-wrap gap-2">
          {notShown.map((host) => (
            <button
              key={host.userId}
              type="button"
              onClick={() => onChange([...value, { user_id: host.userId, name: host.name, link: true }])}
              className={ADD_BUTTON}
            >
              <Plus aria-hidden="true" className="size-4" />
              {host.isYou ? `${host.name} (you)` : host.name}
            </button>
          ))}
          <button type="button" onClick={addSomeone} className={ADD_BUTTON}>
            <Plus aria-hidden="true" className="size-4" />
            {value.length === 0 && notShown.length === 0 ? "Add a name" : "Someone else"}
          </button>
        </div>
      )}
      {problem ? (
        <p role="alert" className="text-sm text-error-primary">
          {problem}
        </p>
      ) : hint ? (
        <p className="text-sm text-tertiary">{hint}</p>
      ) : null}
    </div>
  );
}

/**
 * The name the hosts' emails to guests come from, before "via Regibee"
 * (events.email_name). Empty uses the "Hosted by" line, or its first name
 * when it's long (emailName in src/lib/shown-hosts.ts), which is the
 * placeholder. Then the hint says what guests see.
 */
export function EmailNameInput({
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
    <Input
      label="Emails come from"
      value={value}
      onChange={onChange}
      maxLength={MAX_EMAIL_NAME}
      placeholder={fallback ?? "Your name"}
      hint={shown ? `Guests see "${shown} via Regibee".` : "Your name, until there's a Hosted by line."}
    />
  );
}
