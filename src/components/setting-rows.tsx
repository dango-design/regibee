"use client";

// Settings as rows: a label on the left and its value on the right, with the
// choices that depend on it set in under it. A switch or a dropdown saves as
// soon as it changes. Anything typed shows as text, and its fields open where
// the value was, with their own Save. A click anywhere on a row opens it. The
// Settings tab of an event's host page is made of these (EventSettingsPanel),
// and the Overview and Gifts tabs use the same provider and form for the
// event's details and its note about gifts.
//
// Each save sends only the fields that changed (updateEventSettings,
// src/lib/event-setting-fields.ts). The gift exchange's rows save the same way
// with a provider of their own (ExchangeSettingsProvider), since it's its own
// table (updateExchangeSettings, src/lib/exchange-settings.ts).

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronRight, Loader2, Pencil } from "lucide-react";
import { Button as AriaButton, ListBox, Select, SelectValue, Switch } from "react-aria-components";
import { Popover } from "@/components/base/select/popover";
import { SelectItem } from "@/components/base/select/select-item";
import { ChangeNoticeDialog } from "@/components/change-notice-dialog";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { ON_HOVER } from "@/components/detail-row";
import { pageLinkFor } from "@/components/navigation-progress";
import { Button } from "@/components/ui/button";
import { UnsavedChangesDialog } from "@/components/unsaved-changes-warning";
import { answerFrom } from "@/lib/action-answer";
import { updateEventSettings, updateExchangeSettings } from "@/lib/actions/events";
import { guardBack } from "@/lib/back-guard";
import { readEventSettings } from "@/lib/event-form-data";
import type { EventSettings } from "@/lib/event-setting-fields";
import type { PendingChange } from "@/lib/event-updates";
import type { EventDetails } from "@/lib/events";
import { readExchangeSettings, type ExchangeSettings, type SavedExchange } from "@/lib/exchange-settings";
import { addSavedEdits, pendingEdits, withSavedEdits, type SavedEdits } from "@/lib/saved-edits";
import { cx } from "@/lib/utils/cx";

export type SaveSettingsAction = (
  eventId: string,
  formData: FormData,
) => Promise<{ error: string | null; change?: PendingChange | null }>;

export type SaveExchangeAction = (eventId: string, formData: FormData) => Promise<{ error: string | null }>;

/** What a row saves: the event's own settings, or its gift exchange's. */
type RowSettings = EventSettings & ExchangeSettings;

interface Settings {
  /** Without it, every row shows its value with nothing to change. */
  canEdit: boolean;
  /** Saves the fields given. Returns the error to show, or null. */
  save: (settings: RowSettings) => Promise<string | null>;
  /** The event with what was just saved, until the refreshed page brings it. */
  shown: <T extends object>(event: T) => T;
  /** An open editor says whether it has changes, so the page can ask before they're lost. */
  setUnsaved: (id: string, unsaved: boolean) => void;
  /**
   * Whether anything is on the Planning tab right now, with changes that
   * aren't saved yet. Null while the tab isn't on the page or wasn't opened.
   */
  plannedOnTab: { current: boolean | null };
}

const SettingsContext = createContext<Settings>({
  canEdit: false,
  save: async () => "This can't be changed here.",
  shown: (event) => event,
  setUnsaved: () => {},
  plannedOnTab: { current: null },
});

export function useEventSettings() {
  return useContext(SettingsContext);
}

/**
 * Saves the settings of one event for every row inside it. After a new date,
 * time or place, it asks whether to tell guests (ChangeNoticeDialog).
 */
export function EventSettingsProvider({
  event,
  canEdit,
  saveAction = updateEventSettings,
  children,
}: {
  event: EventDetails;
  canEdit: boolean;
  /** The demo and the stories pass their own. */
  saveAction?: SaveSettingsAction;
  children: ReactNode;
}) {
  const [change, setChange] = useState<PendingChange | null>(null);
  const [edits, setEdits] = useState<SavedEdits>({});
  const [unsaved, setUnsavedIds] = useState<ReadonlySet<string>>(new Set());

  const save = useCallback(
    async (settings: EventSettings) => {
      const data = new FormData();
      for (const [name, value] of Object.entries(settings)) data.set(name, value);
      // Read here the way the server does, to show it as soon as it's saved.
      const read = readEventSettings(data, event);
      if ("error" in read) return read.error;
      const result = await answerFrom(saveAction(event.id, data));
      if (result.error) return result.error;
      const changes = read.hostsShown ? { ...read.changes, hosts_shown: read.hostsShown } : read.changes;
      setEdits((current) => addSavedEdits(current, event, changes));
      if (result.change) setChange(result.change);
      return null;
    },
    [event, saveAction],
  );
  const setUnsaved = useCallback((id: string, next: boolean) => {
    setUnsavedIds((ids) => {
      if (ids.has(id) === next) return ids;
      const copy = new Set(ids);
      if (next) copy.add(id);
      else copy.delete(id);
      return copy;
    });
  }, []);
  useEffect(() => setEdits((current) => pendingEdits(event, current)), [event]);
  const plannedOnTab = useRef<boolean | null>(null);
  const settings = useMemo(
    () => ({ canEdit, save, shown: <T extends object>(row: T) => withSavedEdits(row, edits), setUnsaved, plannedOnTab }),
    [canEdit, save, edits, setUnsaved],
  );

  return (
    <SettingsContext.Provider value={settings}>
      {children}
      <AskBeforeLeaving when={unsaved.size > 0} />
      {canEdit && <ChangeNoticeDialog eventId={event.id} change={change} onDone={() => setChange(null)} />}
    </SettingsContext.Provider>
  );
}

/** Saves the gift exchange's settings for the rows inside it. The rest comes from EventSettingsProvider, around it. */
export function ExchangeSettingsProvider({
  eventId,
  exchange,
  saveAction = updateExchangeSettings,
  children,
}: {
  eventId: string;
  exchange: SavedExchange | null;
  /** The demo and the stories pass their own. */
  saveAction?: SaveExchangeAction;
  children: ReactNode;
}) {
  const outer = useEventSettings();
  const page = useMemo(() => ({ exchange }), [exchange]);
  const [edits, setEdits] = useState<SavedEdits>({});
  useEffect(() => setEdits((current) => pendingEdits(page, current)), [page]);
  const save = useCallback(
    async (settings: RowSettings) => {
      const data = new FormData();
      for (const [name, value] of Object.entries(settings)) data.set(name, value);
      const read = readExchangeSettings(data, withSavedEdits(page, edits).exchange);
      if (read && "error" in read) return read.error;
      const result = await answerFrom(saveAction(eventId, data));
      if (result.error) return result.error;
      if (!read) return null;
      // The rest of a new one is filled in by the refreshed page.
      const next = read.enabled ? { drawn_at: null, ...exchange, ...read } : null;
      setEdits((current) => addSavedEdits(current, page, { exchange: next }));
      return null;
    },
    [eventId, exchange, page, edits, saveAction],
  );
  const settings = useMemo(
    () => ({ ...outer, save, shown: <T extends object>(row: T) => withSavedEdits(row, edits) }),
    [outer, save, edits],
  );
  return <SettingsContext.Provider value={settings}>{children}</SettingsContext.Provider>;
}

/** The part of the browser's Navigation API used below. TypeScript 5 has no types for it. */
interface BrowserHistory extends EventTarget {
  currentEntry: { index: number } | null;
}

/** Where the browser is in the tab's history, or null in a browser too old to say. */
function historyPosition(): number | null {
  const { navigation } = window as Window & { navigation?: BrowserHistory };
  return navigation?.currentEntry?.index ?? null;
}

/**
 * Asks before a link, the browser's Back or Forward button, a reload or
 * closing the tab throws away an open editor. Switching between the event's own
 * tabs doesn't ask, by a click or by Back, since they keep what was typed.
 *
 * That's why this isn't useUnsavedChangesWarning. It asks on any link, and it
 * catches Back with an extra history entry, which the tabs' own entries would
 * mix with. This adds no entry. A page can't cancel Back, but it can hear about
 * it before Next.js does (src/lib/back-guard.ts). If Back went to another page,
 * this doesn't pass it on, so the event stays on screen. Then it returns to the
 * entry the host was on, and asks.
 *
 * Returning takes the Navigation API, to know how many steps Back or Forward
 * went. Older browsers don't have it, and there Back isn't caught.
 */
function AskBeforeLeaving({ when }: { when: boolean }) {
  const router = useRouter();
  // The link to follow, or the history position to go to, if they leave.
  const [to, setTo] = useState<string | number | null>(null);
  // They chose to leave by Back or Forward, so let that one through.
  const leaving = useRef(false);

  useEffect(() => {
    if (!when) return;
    const page = window.location.pathname;
    let position = historyPosition();
    leaving.current = false;
    const beforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    const onClick = (event: MouseEvent) => {
      const link = pageLinkFor(event);
      if (!link || link.pathname === page) return;
      // Before the link's own handler, which leaves a cancelled click alone.
      event.preventDefault();
      setTo(link.pathname + link.search + link.hash);
    };
    // A new tab of the event is a new entry, and so is the one Back returns to.
    const onEntryChange = () => {
      if (window.location.pathname === page) position = historyPosition();
    };
    const onPopState = (event: PopStateEvent) => {
      if (window.location.pathname === page) {
        leaving.current = false;
        return;
      }
      const target = historyPosition();
      if (leaving.current || position === null || target === null) return;
      event.stopImmediatePropagation();
      window.history.go(position - target);
      setTo(target);
    };
    const { navigation } = window as Window & { navigation?: BrowserHistory };
    navigation?.addEventListener("currententrychange", onEntryChange);
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("click", onClick, true);
    const stopGuarding = guardBack(onPopState);
    return () => {
      navigation?.removeEventListener("currententrychange", onEntryChange);
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("click", onClick, true);
      stopGuarding();
    };
  }, [when]);

  return (
    <UnsavedChangesDialog
      open={to !== null}
      onKeepEditing={() => setTo(null)}
      onLeave={() => {
        setTo(null);
        if (typeof to === "string") router.push(to);
        const position = historyPosition();
        if (typeof to !== "number" || position === null) return;
        leaving.current = true;
        window.history.go(to - position);
      }}
    />
  );
}

/** "Saved", for a moment after a save. */
export function useSavedNote(): [ReactNode, () => void] {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setShown(0), 2000);
    return () => clearTimeout(timer);
  }, [shown]);
  const note = (
    // Always there, so screen readers hear it when the word goes in.
    <span role="status" className="shrink-0 text-sm text-success-primary empty:hidden">
      {shown ? "Saved" : null}
    </span>
  );
  return [note, () => setShown((count) => count + 1)];
}

/**
 * A value that shows its change at once, while the save runs, and goes back
 * if the save fails. Once saved, the provider shows it (`shown`).
 */
function useSavedValue(value: string, save: (next: string) => Promise<string | null>) {
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, showSaved] = useSavedNote();
  const change = async (to: string) => {
    setPending(to);
    setError(null);
    const problem = await save(to);
    setPending(null);
    if (problem) setError(problem);
    else showSaved();
  };
  return { shown: pending ?? value, change, error, note };
}

/** Rows that belong together, under a heading. */
export function SettingGroup({
  title,
  part,
  children,
}: {
  title: string;
  /** The id a link on another tab scrolls to (EventTabLink's `part`). */
  part?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section id={part} aria-labelledby={id} className="scroll-mt-6">
      <h2 id={id} className="pb-2 text-md font-semibold text-primary">
        {title}
      </h2>
      <ul className="rounded-xl border border-secondary bg-primary px-4 sm:px-5">{children}</ul>
    </section>
  );
}

interface RowProps {
  label: string;
  hint?: string;
  /** Depends on the row above, so it's set in under it. */
  sub?: boolean;
}

function Row({
  sub,
  error,
  below,
  children,
}: Pick<RowProps, "sub"> & { error?: string | null; below?: ReactNode; children: ReactNode }) {
  return (
    <li
      data-sub={sub || undefined}
      className={cx(
        !sub && "border-t border-secondary first:border-t-0",
        // The line down the side goes on to the next set-in row.
        sub && "relative [&:has(+[data-sub])>[data-rail]]:block",
      )}
    >
      {sub && (
        <>
          <span
            aria-hidden="true"
            className="absolute -top-2 left-1 h-8.5 w-3.5 rounded-bl-lg border-b border-l border-primary"
          />
          <span data-rail aria-hidden="true" className="absolute top-0 bottom-0 left-1 hidden border-l border-primary" />
        </>
      )}
      <div className={cx(sub && "pl-8")}>
        {children}
        {error && (
          <p role="alert" className="pb-3 text-sm text-error-primary">
            {error}
          </p>
        )}
        {below}
      </div>
    </li>
  );
}

const ROW = "flex min-h-13 items-center gap-4 py-2";

// A row that opens something. Its button covers the whole row (card-link in
// src/app/globals.css), so a click on the label works too.
const OPENING_ROW = cx(
  ROW,
  "group/row relative -mx-2 rounded-lg px-2 hover:bg-primary_hover",
  "has-[.card-link:focus-visible]:outline-2 has-[.card-link:focus-visible]:-outline-offset-2 has-[.card-link:focus-visible]:outline-focus-ring",
);

function RowLabel({ id, label, hint, hintId }: Omit<RowProps, "sub"> & { id?: string; hintId?: string }) {
  return (
    <span className="min-w-0 flex-1">
      <span id={id} className="block font-medium text-primary">
        {label}
      </span>
      {hint && (
        <span id={hintId} className="block text-sm text-tertiary">
          {hint}
        </span>
      )}
    </span>
  );
}

/** A value on the right of a row nobody can change here. */
function PlainValue({ children }: { children: ReactNode }) {
  return <span className="line-clamp-2 min-w-0 max-w-[55%] text-right text-tertiary">{children}</span>;
}

/** On or off. It saves when it's switched. */
export function SwitchRow({
  label,
  hint,
  sub,
  value,
  locked = false,
  askBeforeOff,
  onChange,
  onSave,
}: RowProps & {
  value: boolean;
  /** It can't be switched now. The hint says why. */
  locked?: boolean;
  /** Switching it off loses something, so it asks first. */
  askBeforeOff?: { title: string; description: string; confirmLabel: string };
} & (
    | { onChange: (on: boolean) => RowSettings; onSave?: never }
    /** Saves something that isn't one of the event's settings. Returns the error to show, or null. */
    | { onSave: (on: boolean) => Promise<string | null>; onChange?: never }
  )) {
  const { canEdit, save } = useEventSettings();
  const hintId = useId();
  const { shown, change, error, note } = useSavedValue(String(value), (next) =>
    onSave ? onSave(next === "true") : save(onChange(next === "true")),
  );
  const [asking, setAsking] = useState(false);
  const on = shown === "true";
  return (
    <Row sub={sub} error={error}>
      {canEdit ? (
        <Switch
          aria-label={label}
          aria-describedby={hint ? hintId : undefined}
          isSelected={on}
          isDisabled={locked}
          onChange={(next) => (!next && askBeforeOff ? setAsking(true) : void change(String(next)))}
          className={cx(ROW, "group/switch", !locked && "cursor-pointer")}
        >
          <RowLabel label={label} hint={hint} hintId={hintId} />
          {note}
          <span
            aria-hidden="true"
            className={cx(
              "flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 outline-focus-ring transition-colors duration-150 group-data-focus-visible/switch:outline-2 group-data-focus-visible/switch:outline-offset-2",
              on ? "bg-mint-700 dark:bg-mint-500" : "bg-gray-400 dark:bg-gray-600",
              locked && "opacity-50",
            )}
          >
            <span
              className={cx(
                "size-5 rounded-full bg-white shadow-sm transition-transform duration-150 motion-reduce:transition-none",
                on && "translate-x-4",
              )}
            />
          </span>
        </Switch>
      ) : (
        <div className={ROW}>
          <RowLabel label={label} hint={hint} />
          <PlainValue>{on ? "On" : "Off"}</PlainValue>
        </div>
      )}
      {askBeforeOff && (
        <ConfirmActionDialog
          open={asking}
          onOpenChange={setAsking}
          {...askBeforeOff}
          onConfirm={() => {
            setAsking(false);
            void change("false");
          }}
        />
      )}
    </Row>
  );
}

// A value that opens something: plain text until the pointer or the keyboard is on its row.
const VALUE_BUTTON =
  "card-link flex min-w-0 max-w-[55%] shrink-0 cursor-pointer items-center gap-2 text-right text-tertiary group-hover/row:text-primary";

/** One of a few choices. It saves when one is picked. */
export function ChoiceRow({
  label,
  hint,
  sub,
  value,
  options,
  locked = false,
  onChange,
}: RowProps & {
  value: string;
  options: { value: string; label: string }[];
  /** It can't be changed now. A hint near it says why. */
  locked?: boolean;
  onChange: (value: string) => RowSettings;
}) {
  const { canEdit, save } = useEventSettings();
  const { shown, change, error, note } = useSavedValue(value, (next) => save(onChange(next)));
  const chosen = options.find((option) => option.value === shown)?.label ?? "";
  const opens = canEdit && !locked;
  return (
    <Row sub={sub} error={error}>
      <div className={opens ? OPENING_ROW : ROW}>
        <RowLabel label={label} hint={hint} />
        {note}
        {opens ? (
          <Select
            aria-label={label}
            value={shown}
            onChange={(key) => key != null && String(key) !== shown && void change(String(key))}
            className="contents"
          >
            <AriaButton className={VALUE_BUTTON}>
              <SelectValue className="line-clamp-2 min-w-0">{() => chosen}</SelectValue>
              <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-fg-quaternary" />
            </AriaButton>
            <Popover size="md" placement="bottom end" className="w-auto min-w-48 transition-none">
              <ListBox className="outline-hidden">
                {options.map((option) => (
                  <SelectItem key={option.value} id={option.value} label={option.label} />
                ))}
              </ListBox>
            </Popover>
          </Select>
        ) : (
          <PlainValue>{chosen}</PlainValue>
        )}
      </div>
    </Row>
  );
}

/**
 * A value someone types. Its editor, usually a SettingForm, opens where the
 * value was, so the fields are under the pointer that opened them. A `wide`
 * editor, with more than a field or two, takes the whole width under the row.
 * On a phone every editor does.
 */
export function EditRow({
  label,
  hint,
  sub,
  value,
  wide = false,
  editor,
}: RowProps & { value: string; wide?: boolean; editor: (onDone: (saved: boolean) => void) => ReactNode }) {
  const { canEdit } = useEventSettings();
  const { open, setOpen, button, onDone, note } = useEditor();
  if (open && !wide) {
    return (
      <Row sub={sub}>
        <div className="flex flex-col gap-3 py-3 sm:flex-row sm:gap-6">
          <RowLabel label={label} hint={hint} />
          <div className="w-full sm:w-80 sm:shrink-0">{editor(onDone)}</div>
        </div>
      </Row>
    );
  }
  return (
    <Row sub={sub} below={open && <div className="pt-1 pb-5">{editor(onDone)}</div>}>
      <div className={canEdit && !open ? OPENING_ROW : ROW}>
        <RowLabel label={label} hint={hint} />
        {note}
        {!canEdit ? (
          <PlainValue>{value}</PlainValue>
        ) : (
          !open && (
            <button
              ref={button}
              type="button"
              aria-label={`Edit ${label}: ${value}`}
              onClick={() => setOpen(true)}
              className={VALUE_BUTTON}
            >
              <span className="line-clamp-2 min-w-0">{value}</span>
              <Pencil aria-hidden="true" className={cx("size-4 shrink-0 text-fg-quaternary", ON_HOVER)} />
            </button>
          )
        )}
      </div>
    </Row>
  );
}

/** Something too big to change here: the row links to the page that does. */
export function LinkRow({ label, hint, action, href }: Omit<RowProps, "sub"> & { /** "Edit design" */ action: string; href: string }) {
  return (
    <Row>
      <div className={OPENING_ROW}>
        <RowLabel label={label} hint={hint} />
        <Link href={href} className={VALUE_BUTTON}>
          {action}
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-fg-quaternary" />
        </Link>
      </div>
    </Row>
  );
}

/** An editor that opens in place of its button, and gives the button the focus back when it closes. */
export function useEditor() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const [note, showSaved] = useSavedNote();
  // The button is only back on the page once the closed row has rendered.
  // After a save's await, React can render that after the next frame, so
  // focusing in a requestAnimationFrame sometimes found no button.
  const refocus = useRef(false);
  useEffect(() => {
    if (open || !refocus.current) return;
    refocus.current = false;
    button.current?.focus();
  }, [open]);
  const onDone = (saved: boolean) => {
    refocus.current = true;
    setOpen(false);
    if (saved) showSaved();
  };
  return { open, setOpen, button, onDone, note };
}

/**
 * The fields of an open editor, with Save and Cancel. `settings` is what Save
 * sends, as the fields are now. Save with nothing changed only closes it.
 */
export function SettingForm({
  settings,
  note,
  onDone,
  children,
}: {
  settings: RowSettings;
  /** Something to know before saving. */
  note?: string;
  onDone: (saved: boolean) => void;
  children: ReactNode;
}) {
  const { save, setUnsaved } = useEventSettings();
  const id = useId();
  const fields = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const now = JSON.stringify(settings);
  const [start] = useState(now);
  const changed = now !== start;

  useEffect(() => {
    fields.current?.querySelector<HTMLElement>("input, textarea, button")?.focus();
  }, []);
  useEffect(() => {
    setUnsaved(id, changed);
    return () => setUnsaved(id, false);
  }, [id, changed, setUnsaved]);

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={async (event) => {
        event.preventDefault();
        // A dialog opened from a field is drawn elsewhere, but React still passes its events up here.
        event.stopPropagation();
        if (!changed) return onDone(false);
        setSaving(true);
        setError(null);
        const problem = await save(settings);
        setSaving(false);
        if (problem) setError(problem);
        else onDone(true);
      }}
    >
      <div ref={fields} className="flex flex-col gap-4">
        {children}
      </div>
      {note && <p className="text-sm text-tertiary">{note}</p>}
      {error && (
        <p role="alert" className="text-sm text-error-primary">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={saving}>
          <span className="inline-flex items-center gap-1.5">
            {saving && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
            {saving ? "Saving…" : "Save"}
          </span>
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={saving} onClick={() => onDone(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
