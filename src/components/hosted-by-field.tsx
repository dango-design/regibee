"use client";

import { useId, useRef } from "react";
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
  MAX_HOST_NAME,
  MAX_SHOWN_HOSTS,
  linkChoices,
  linkKey,
  shownHostsProblem,
  withLink,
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
/** The list's first choice once a name is linked. */
const NO_LINK = "none";

/** The profile a name links to, or "Link a profile". Opens a list of the people it can link to. */
function ProfileLinkSelect({
  name,
  value,
  choices,
  onChange,
}: {
  /** The name on the line, for screen readers. */
  name: string;
  value: string | null;
  choices: LinkChoice[];
  onChange: (choice: LinkChoice | null) => void;
}) {
  const { contains } = useFilter({ sensitivity: "base" });
  const chosen = choices.find((choice) => choice.key === value);
  const list = (
    <ListBox className="outline-hidden" renderEmptyState={() => <p className="px-3 py-2 text-sm text-tertiary">Nobody matches.</p>}>
      {chosen && <SelectItem id={NO_LINK} label="Don't link" />}
      {choices.map((choice) => (
        <SelectItem
          key={choice.key}
          id={choice.key}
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
    <Select
      aria-label={`Profile for ${name}`}
      value={chosen?.key ?? null}
      onChange={(key) => key != null && onChange(choices.find((choice) => choice.key === key) ?? null)}
      className="min-w-0"
    >
      <AriaButton className="flex min-h-9 max-w-full cursor-pointer items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-tertiary outline-hidden transition hover:bg-secondary hover:text-secondary data-focus-visible:ring-2 data-focus-visible:ring-focus-ring max-sm:min-h-11">
        <Link2 aria-hidden="true" className="size-4 shrink-0" />
        <SelectValue className="truncate">{() => chosen?.name ?? "Link a profile"}</SelectValue>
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
  const move = (index: number, by: -1 | 1) => {
    const next = [...value];
    const [entry] = next.splice(index, 1);
    next.splice(index + by, 0, entry);
    onChange(next);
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
      {value.length > 0 && (
        <ul ref={listRef} className="flex flex-col gap-2">
          {value.map((entry, index) => {
            const host = entry.user_id ? byId.get(entry.user_id) : undefined;
            const label = entry.name.trim() || "this name";
            const choices = linkChoices(value, index, hosts, linkable);
            return (
              <li
                // A typed name has no id; its place is its key, so its box keeps its focus while typing.
                key={entry.user_id ?? `name-${index}`}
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
                        value={linkKey(entry)}
                        choices={choices}
                        onChange={(choice) => onChange(withLink(value, index, choice))}
                      />
                    )}
                  </div>
                  <div className="ml-auto flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Move ${label} up`}
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                      className={ICON_BUTTON}
                    >
                      <ArrowUp aria-hidden="true" className="size-4.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${label} down`}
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
