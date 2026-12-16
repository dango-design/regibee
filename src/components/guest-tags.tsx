"use client";

import { useContext, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Loader2, Pencil, Plus, Tag, Trash2, X } from "lucide-react";
import type { Key } from "react-aria-components";
import {
  ComboBox as AriaComboBox,
  ComboBoxStateContext,
  Input as AriaInput,
  ListBox as AriaListBox,
} from "react-aria-components";
import { Popover } from "@/components/base/select/popover";
import { SelectContext } from "@/components/base/select/select-context";
import { SelectItem } from "@/components/base/select/select-item";
import { Input } from "@/components/base/input/input";
import { Button } from "@/components/ui/button";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { answerFrom } from "@/lib/action-answer";
import {
  MAX_TAG_LENGTH,
  cleanTagName,
  findTag,
  isNewTag,
  sortTags,
  tagCounts,
  tagSuggestions,
  type GuestTag,
} from "@/lib/guest-tags";
import { cx } from "@/lib/utils/cx";

// Guest tags on the host's guest list (src/lib/guest-tags.ts). Only hosts
// see them.

type ActionResult = { error: string | null };

/** A tag as it shows on a guest's row. */
export function GuestTagChip({ name, onRemove, removing }: { name: string; onRemove?: () => void; removing?: boolean }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-md bg-secondary px-1.5 py-0.5 text-xs font-medium text-secondary ring-1 ring-secondary ring-inset">
      <Tag aria-hidden="true" className="size-3 shrink-0 text-tertiary" />
      <span className="truncate">{name}</span>
      {onRemove && (
        <button
          type="button"
          aria-label={`Remove ${name}`}
          onClick={onRemove}
          disabled={removing}
          className="-mr-0.5 flex cursor-pointer rounded-[3px] p-0.5 text-fg-quaternary outline-none hover:bg-primary_hover hover:text-fg-quaternary_hover focus-visible:ring-2 focus-visible:ring-brand-solid disabled:cursor-not-allowed max-sm:p-1.5"
        >
          {removing ? <Loader2 className="size-3 animate-spin" /> : <X className="size-3" strokeWidth={3} />}
        </button>
      )}
    </span>
  );
}

const ADD_KEY = "__add__";

/**
 * A field to type a tag in. It offers the event's tags that match, and
 * "Add “…”" for a new one. Choosing either calls onPick with the name, and
 * the field empties for the next one.
 */
export function GuestTagPicker({
  tags,
  excludeIds = [],
  onPick,
  label = "Add a tag",
  disabled = false,
  autoFocus = false,
  className,
}: {
  tags: GuestTag[];
  /** Tags not to offer, such as the ones the guest already has. */
  excludeIds?: string[];
  onPick: (name: string) => void;
  label?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
}) {
  const [text, setText] = useState("");
  const typed = cleanTagName(text);
  const matches = tagSuggestions(tags, text, excludeIds);
  // A name the guest already has isn't offered again, as new or otherwise.
  const taken = typed ? findTag(tags, typed) : undefined;
  const canAdd = typed !== null && isNewTag(tags, typed);
  const items = [
    ...matches.map((tag) => ({ id: tag.id, label: tag.name })),
    ...(canAdd ? [{ id: ADD_KEY, label: `Add “${typed}”` }] : []),
  ];

  const pick = (name: string) => {
    setText("");
    onPick(name);
  };

  const choose = (key: Key | null) => {
    if (key === null) return;
    if (key === ADD_KEY) {
      if (typed) pick(typed);
      return;
    }
    const tag = tags.find((t) => t.id === key);
    if (tag) pick(tag.name);
  };

  // Enter with no row highlighted takes what was typed: the tag with that
  // name, or a new one.
  const enterTyped = () => {
    if (!typed) return;
    if (taken && excludeIds.includes(taken.id)) {
      setText("");
      return;
    }
    pick(taken?.name ?? typed);
  };

  const fieldRef = useRef<HTMLDivElement>(null);
  // The menu is as wide as the field. React Aria's own width comes from the
  // input's on-screen size, measured once when it first appears. In a dialog
  // that is zooming in, that's smaller than the field and never corrected.
  // offsetWidth ignores the zoom.
  const [fieldWidth, setFieldWidth] = useState<number>();
  useEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    const observer = new ResizeObserver(() => setFieldWidth(field.offsetWidth));
    observer.observe(field);
    return () => observer.disconnect();
  }, []);

  return (
    <SelectContext.Provider value={{ size: "sm" }}>
      <AriaComboBox
        aria-label={label}
        items={items}
        selectedKey={null}
        onSelectionChange={choose}
        inputValue={text}
        onInputChange={setText}
        allowsCustomValue
        allowsEmptyCollection
        menuTrigger="focus"
        isDisabled={disabled}
        className={cx("flex min-w-0 flex-col", className)}
      >
        <PickerBox fieldRef={fieldRef} label={label} enterTyped={enterTyped} autoFocus={autoFocus} />
        <Popover size="sm" triggerRef={fieldRef} style={fieldWidth ? { width: fieldWidth } : undefined}>
          <AriaListBox
            className="size-full outline-hidden"
            renderEmptyState={() => (
              <p className="px-3 py-2 text-sm text-tertiary">{tags.length === 0 ? "Type a tag, like Family" : "Type to add a new one"}</p>
            )}
          >
            {(item: (typeof items)[number]) => (
              <SelectItem id={item.id} label={item.label} icon={item.id === ADD_KEY ? Plus : undefined} />
            )}
          </AriaListBox>
        </Popover>
      </AriaComboBox>
    </SelectContext.Provider>
  );
}

function PickerBox({
  fieldRef,
  label,
  enterTyped,
  autoFocus,
}: {
  fieldRef: React.RefObject<HTMLDivElement | null>;
  label: string;
  enterTyped: () => void;
  autoFocus: boolean;
}) {
  const state = useContext(ComboBoxStateContext);
  // Caught before the combo box sees it, so Enter adds what was typed
  // instead of doing nothing.
  const onKeyDownCapture = (event: KeyboardEvent) => {
    if (event.key !== "Enter" || state?.selectionManager.focusedKey != null) return;
    event.preventDefault();
    event.stopPropagation();
    state?.close();
    enterTyped();
  };
  return (
    <div
      ref={fieldRef}
      onKeyDownCapture={onKeyDownCapture}
      className="relative flex w-full items-center rounded-lg bg-primary shadow-xs ring-1 ring-primary transition duration-100 ease-linear ring-inset focus-within:ring-2 focus-within:ring-brand"
    >
      <Tag aria-hidden="true" className="pointer-events-none ml-3 size-4 shrink-0 text-fg-quaternary" />
      <AriaInput
        placeholder={label}
        autoComplete="off"
        maxLength={MAX_TAG_LENGTH + 10}
        autoFocus={autoFocus}
        className="w-full min-w-0 appearance-none truncate bg-transparent py-2 pr-3 pl-2 text-sm text-primary placeholder:text-placeholder focus:outline-hidden max-sm:py-2.5"
      />
    </div>
  );
}

/**
 * One guest's tags in their Edit dialog: the tags with an X each, and a field
 * to add more. Each change saves at once.
 */
export function GuestTagsField({
  tags,
  guestName,
  tagIds,
  onAdd,
  onRemove,
}: {
  tags: GuestTag[];
  guestName: string;
  tagIds: string[];
  onAdd: (name: string) => Promise<ActionResult>;
  onRemove: (tagId: string) => Promise<ActionResult>;
}) {
  // Shown at once, before the server answers. A failed change goes back.
  const [ids, setIds] = useState(tagIds);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  // A tag made here isn't in `tags` until the page reloads.
  const [made, setMade] = useState<GuestTag[]>([]);
  const allTags = [...tags, ...made.filter((m) => !tags.some((t) => t.id === m.id))];
  const shown = sortTags(allTags.filter((tag) => ids.includes(tag.id)));

  const add = async (name: string) => {
    setError("");
    const existing = findTag(allTags, name);
    if (existing && ids.includes(existing.id)) return;
    setPending(name);
    if (existing) setIds((current) => [...current, existing.id]);
    const result = (await onAdd(name)) as ActionResult & { tag?: GuestTag };
    setPending(null);
    if (result.error) {
      setError(result.error);
      if (existing) setIds((current) => current.filter((id) => id !== existing.id));
      return;
    }
    if (!existing && result.tag) {
      const tag = result.tag;
      setMade((current) => [...current, tag]);
      setIds((current) => [...current, tag.id]);
    }
  };

  const remove = async (tagId: string) => {
    setError("");
    setPending(tagId);
    setIds((current) => current.filter((id) => id !== tagId));
    const result = await onRemove(tagId);
    setPending(null);
    if (result.error) {
      setError(result.error);
      setIds((current) => [...current, tagId]);
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-sm font-medium text-secondary">Tags</p>
      {shown.length > 0 && (
        <ul aria-label={`${guestName}'s tags`} className="flex flex-wrap gap-1.5">
          {shown.map((tag) => (
            <li key={tag.id}>
              <GuestTagChip name={tag.name} onRemove={() => remove(tag.id)} removing={pending === tag.id} />
            </li>
          ))}
        </ul>
      )}
      <GuestTagPicker tags={allTags} excludeIds={ids} onPick={add} disabled={pending !== null} />
      {error ? (
        <p role="alert" className="text-xs text-error-primary">
          {error}
        </p>
      ) : (
        <p className="text-xs text-tertiary">Only hosts see tags.</p>
      )}
    </div>
  );
}

/**
 * "Edit tags": the event's tags, with how many guests have each, to rename
 * or delete for the whole event.
 */
export function ManageTagsDialog({
  tags,
  guests,
  onRename,
  onDelete,
  onClose,
  onChanged,
}: {
  tags: GuestTag[];
  guests: { tag_ids?: string[] | null }[];
  onRename: (tagId: string, name: string) => Promise<ActionResult>;
  onDelete: (tagId: string) => Promise<ActionResult>;
  onClose: () => void;
  onChanged: () => void;
}) {
  const counts = tagCounts(guests);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const startRename = (tag: GuestTag) => {
    setEditingId(tag.id);
    setDraft(tag.name);
    setDeletingId(null);
    setError("");
  };

  const rename = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingId) return;
    setBusy(true);
    setError("");
    const result = await answerFrom(onRename(editingId, draft));
    setBusy(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setEditingId(null);
    onChanged();
  };

  const remove = async (tagId: string) => {
    setBusy(true);
    setError("");
    const result = await answerFrom(onDelete(tagId));
    setBusy(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setDeletingId(null);
    onChanged();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit tags</DialogTitle>
          <DialogDescription>Changes apply to every guest with the tag.</DialogDescription>
        </DialogHeader>
        {tags.length === 0 ? (
          <p className="text-sm text-tertiary">No tags yet.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-secondary rounded-xl border border-secondary">
            {sortTags(tags).map((tag) => {
              const count = counts[tag.id] ?? 0;
              return (
                <li key={tag.id} className="flex flex-col gap-2 p-3">
                  {editingId === tag.id ? (
                    <form onSubmit={rename} className="flex items-end gap-2">
                      <Input
                        label="Tag name"
                        value={draft}
                        onChange={setDraft}
                        maxLength={MAX_TAG_LENGTH}
                        autoFocus
                        className="flex-1"
                      />
                      <Button type="submit" size="sm" disabled={busy}>
                        {busy ? "Saving…" : "Save"}
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => setEditingId(null)} disabled={busy}>
                        Cancel
                      </Button>
                    </form>
                  ) : (
                    <div className="flex items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <GuestTagChip name={tag.name} />
                        <span className="ml-2 text-sm text-tertiary">{count === 1 ? "1 guest" : `${count} guests`}</span>
                      </div>
                      {/* Rename and Delete are in one "…" menu, so Delete isn't
                          one stray click away. Delete still asks first. */}
                      <RowActionsMenu
                        label={`More actions for ${tag.name}`}
                        disabled={busy}
                        actions={[
                          { id: "rename", label: "Rename", icon: Pencil },
                          { id: "delete", label: "Delete tag", icon: Trash2, destructive: true },
                        ]}
                        onAction={(id) => {
                          if (id === "rename") {
                            startRename(tag);
                            return;
                          }
                          setDeletingId(tag.id);
                          setEditingId(null);
                          setError("");
                        }}
                      />
                    </div>
                  )}
                  {deletingId === tag.id && (
                    <div className="flex flex-wrap items-center gap-2" role="status">
                      <span className="text-sm text-secondary">
                        Delete “{tag.name}”{count > 0 ? ` from ${count === 1 ? "1 guest" : `${count} guests`}` : ""}?
                      </span>
                      <Button variant="destructive" size="sm" onClick={() => remove(tag.id)} disabled={busy}>
                        {busy ? "Deleting…" : "Delete"}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setDeletingId(null)} disabled={busy}>
                        Keep
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {error && (
          <p role="alert" className="text-sm text-error-primary">
            {error}
          </p>
        )}
        <div className="flex justify-end">
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
