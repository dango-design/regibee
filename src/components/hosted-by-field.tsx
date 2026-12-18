"use client";

import { useId, useRef } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { Input } from "@/components/base/input/input";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { MAX_HOST_NAME, MAX_SHOWN_HOSTS, shownHostsProblem, type ShownHost } from "@/lib/shown-hosts";
import type { EventFormHost } from "@/lib/events-page-types";
import { cx } from "@/lib/utils/cx";

const ICON_BUTTON =
  "flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-tertiary transition hover:bg-secondary hover:text-secondary disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring max-sm:size-11";

const ADD_BUTTON =
  "inline-flex cursor-pointer items-center gap-1 rounded-full border border-primary bg-primary px-3 py-1.5 text-sm font-semibold text-secondary shadow-xs transition hover:bg-primary_hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring max-sm:min-h-11";

/**
 * Who the invitation's "Hosted by" line names, in order: any of the event's
 * hosts on Regibee, each with a link to their profile or not, and anyone
 * else by name (src/lib/shown-hosts.ts). The phone app's version is
 * mobile/src/components/event/hosted-by-field.tsx.
 */
export function HostedByField({
  value,
  onChange,
  hosts,
  hint,
}: {
  value: ShownHost[];
  onChange: (next: ShownHost[]) => void;
  /** The event's owner and co-hosts, who can be on the line as accounts. */
  hosts: Omit<EventFormHost, "path">[];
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
            const who = host ? (host.isYou ? "You" : host.isOwner ? "Owner" : "Co-host") : null;
            const label = entry.name.trim() || "this name";
            return (
              <li
                // A typed name has no id; its place is its key, so its box keeps its focus while typing.
                key={entry.user_id ?? `name-${index}`}
                className="flex flex-col gap-1.5 rounded-xl border border-secondary bg-primary p-2 sm:flex-row sm:items-center"
              >
                <Input
                  aria-label={host ? `Name shown for ${host.name}` : "Name"}
                  value={entry.name}
                  onChange={(name) => update(index, { name })}
                  maxLength={MAX_HOST_NAME}
                  placeholder={host?.name ?? "Name"}
                  className="min-w-0 flex-1"
                />
                <div className="flex items-center gap-1 sm:shrink-0">
                  {host && (
                    <div className="mr-auto flex items-center gap-2 pl-1 sm:mr-1">
                      <span className="text-xs font-medium text-tertiary">{who}</span>
                      <Checkbox
                        label="Link profile"
                        isSelected={entry.link !== false}
                        onChange={(link) => update(index, { link })}
                      />
                    </div>
                  )}
                  <button
                    type="button"
                    aria-label={`Move ${label} up`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                    className={cx(ICON_BUTTON, !host && "max-sm:ml-auto")}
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
