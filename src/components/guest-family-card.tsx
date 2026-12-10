"use client";

import { useId, useState, type ReactNode } from "react";
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, MoreHorizontal, Plus, UserMinus, UsersRound } from "lucide-react";
import { Dropdown } from "@/components/base/dropdown/dropdown";
import { Input } from "@/components/base/input/input";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/segmented-control";
import { HouseholdMembersEditor, memberDraft, type MemberDraft } from "@/components/household-members-editor";
import { RSVP_LABELS, type RsvpStatus } from "@/lib/events";
import { RSVP_STATUS_STYLES } from "@/lib/rsvp-status-styles";
import { MAX_FAMILY, MAX_FAMILY_NAME_LENGTH, firstName } from "@/lib/households";
import { initialsFor } from "@/lib/initials";
import { cx } from "@/lib/utils/cx";

// The family a guest is in, as one thing, in the host's guest dialog: the
// same card for every person in it (src/lib/households.ts). It shows the
// family's name, every person in the family's order (drag to change it),
// and a row to add someone. The rare changes, taking someone out and setting
// everyone's RSVP at once, sit in menus and ask first.

/** A person in the family, as the card needs them. */
export interface FamilyPerson {
  id: string;
  name: string;
  unnamed?: boolean | null;
  is_kid?: boolean | null;
  rsvp_status: RsvpStatus;
}

/** The answers a host can give everyone in a family at once. */
const EVERYONE_CHOICES: RsvpStatus[] = ["yes", "maybe", "no", "pending"];

export function GuestFamilyCard({
  current,
  people,
  onReorder,
  name,
  onNameChange,
  defaultName,
  drafts,
  onDraftsChange,
  onOpenPerson,
  onTakeOut,
  onSetEveryone,
  busy,
  footer,
}: {
  /** The guest the dialog is for. */
  current: string;
  /** Everyone in the family, the current guest included, in order. A guest on their own is the only one. */
  people: FamilyPerson[];
  onReorder: (ids: string[]) => void;
  /** The family's name as typed, or "" for the name made from its people. */
  name: string;
  onNameChange: (name: string) => void;
  /** The name made from its people, shown until the host types one. */
  defaultName: string;
  /** People being added, not saved yet. */
  drafts: MemberDraft[];
  onDraftsChange: (drafts: MemberDraft[]) => void;
  onOpenPerson: (id: string) => void;
  /** Takes someone out of the family, after the host confirms. */
  onTakeOut: (id: string) => Promise<void>;
  /** Gives everyone in the family one answer, after the host confirms. */
  onSetEveryone: (status: RsvpStatus) => Promise<void>;
  busy: boolean;
  /** Drawn at the bottom of the card, such as how many more the family can add. */
  footer?: ReactNode;
}) {
  const isFamily = people.length >= 2;
  const [takingOut, setTakingOut] = useState<string | null>(null);
  const [everyone, setEveryone] = useState<RsvpStatus | null>(null);
  const contextId = useId();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = people.map((p) => p.id);
  const byId = new Map(people.map((p) => [p.id, p]));
  const full = people.length + drafts.length >= MAX_FAMILY;

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    onReorder(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
  };

  const leaving = takingOut ? byId.get(takingOut) : undefined;

  return (
    <section aria-label="Family" className="flex flex-col rounded-xl border border-secondary">
      <header className="flex items-center justify-between gap-2 px-3 pt-3">
        <h3 className="flex items-center gap-1.5 text-sm font-medium text-secondary">
          <UsersRound className="size-4 text-fg-quaternary" aria-hidden />
          Family
          {isFamily && <span className="font-normal text-tertiary">· {people.length} people</span>}
        </h3>
        {isFamily && (
          <Dropdown.Root>
            <Button variant="ghost" size="icon" aria-label="Family actions" className="size-8" disabled={busy}>
              <MoreHorizontal className="size-4" />
            </Button>
            <Dropdown.Popover placement="bottom end" className="w-60">
              <Dropdown.Menu aria-label="Family actions" selectionMode="none" onAction={() => setEveryone("yes")}>
                <Dropdown.Item id="everyone" label={`Set RSVP for all ${people.length}…`} />
              </Dropdown.Menu>
            </Dropdown.Popover>
          </Dropdown.Root>
        )}
      </header>

      {everyone && (
        <div role="group" aria-label="Set everyone's RSVP" className="mx-3 mt-2 flex flex-col gap-3 rounded-lg border border-warning-300 bg-warning-primary dark:border-warning-800 p-3">
          <SegmentedControl
            label={`RSVP for all ${people.length} people`}
            value={everyone}
            onChange={setEveryone}
            options={EVERYONE_CHOICES.map((value) => ({ value, label: RSVP_LABELS[value] }))}
          />
          <p className="text-sm text-secondary">This replaces each person&apos;s own answer.</p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={busy}
              onClick={async () => {
                await onSetEveryone(everyone);
                setEveryone(null);
              }}
            >
              Set all {people.length} to {RSVP_LABELS[everyone]}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEveryone(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {(isFamily || drafts.length > 0) && (
        <div className="px-3 pt-2">
          <Input
            aria-label="Family name"
            value={name}
            onChange={onNameChange}
            placeholder={defaultName || "Family name"}
            maxLength={MAX_FAMILY_NAME_LENGTH}
          />
        </div>
      )}

      <DndContext
        id={contextId}
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={onDragEnd}
        accessibility={{
          screenReaderInstructions: {
            draggable: "To move this person, press Space. Move them with the arrow keys, then press Space again, or Escape to cancel.",
          },
          announcements: {
            onDragStart: ({ active }) => `Picked up ${byId.get(String(active.id))?.name ?? "person"}.`,
            onDragOver: ({ active, over }) =>
              over ? `${byId.get(String(active.id))?.name ?? "Person"} is now where ${byId.get(String(over.id))?.name ?? "someone"} was.` : undefined,
            onDragEnd: ({ active }) => `Dropped ${byId.get(String(active.id))?.name ?? "person"}.`,
            onDragCancel: ({ active }) => `Put ${byId.get(String(active.id))?.name ?? "person"} back.`,
          },
        }}
      >
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ul className="flex flex-col p-1.5">
            {people.map((person) => (
              <PersonRow
                key={person.id}
                person={person}
                isCurrent={person.id === current}
                sortable={isFamily}
                onOpen={() => onOpenPerson(person.id)}
                onTakeOut={() => setTakingOut(person.id)}
                busy={busy}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>

      {leaving && (
        <div role="group" aria-label={`Take ${leaving.name} out of the family?`} className="mx-3 mb-2 flex flex-col gap-2 rounded-lg border border-secondary bg-secondary p-3">
          <p className="text-sm text-primary">
            Take {leaving.name} out of the family? They keep their own link and answer, but can&apos;t answer for the others.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="destructive"
              disabled={busy}
              onClick={async () => {
                await onTakeOut(leaving.id);
                setTakingOut(null);
              }}
            >
              Take out
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setTakingOut(null)}>
              Keep
            </Button>
          </div>
        </div>
      )}

      {drafts.length > 0 && (
        <div className="px-3 pb-2">
          <HouseholdMembersEditor members={drafts} onChange={onDraftsChange} label="New in the family" focusFirst />
        </div>
      )}

      {drafts.length === 0 && (
        <button
          type="button"
          onClick={() => onDraftsChange([memberDraft()])}
          disabled={full || busy}
          className="mx-1.5 mb-1.5 flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-left text-sm font-medium text-tertiary outline-none hover:bg-primary_hover hover:text-secondary focus-visible:ring-2 focus-visible:ring-brand-solid disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-dashed border-primary">
            <Plus className="size-3.5" aria-hidden />
          </span>
          Add person
        </button>
      )}

      {footer && <div className="border-t border-secondary px-3 py-3">{footer}</div>}
      {isFamily && (
        <p className="px-3 pb-3 text-xs text-tertiary">
          Any of them can RSVP for everyone.
        </p>
      )}
    </section>
  );
}

function PersonRow({
  person,
  isCurrent,
  sortable,
  onOpen,
  onTakeOut,
  busy,
}: {
  person: FamilyPerson;
  isCurrent: boolean;
  sortable: boolean;
  onOpen: () => void;
  onTakeOut: () => void;
  busy: boolean;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: person.id,
    disabled: !sortable,
  });
  const label = (
    <>
      <span
        aria-hidden
        className={cx(
          "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-medium",
          isCurrent ? "bg-brand-solid text-primary_on-brand" : "bg-tertiary text-secondary",
        )}
      >
        {person.unnamed ? "?" : initialsFor(person.name)}
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        <span className={cx("truncate", person.unnamed ? "text-tertiary italic" : "text-primary", isCurrent && "font-medium")}>
          {person.name}
        </span>
        {person.is_kid && <span className="shrink-0 rounded-full bg-tertiary px-1.5 py-0.5 text-xs text-secondary">Child</span>}
      </span>
      <span className={cx("shrink-0 rounded-full px-2 py-0.5 text-xs font-medium", RSVP_STATUS_STYLES[person.rsvp_status])}>
        {RSVP_LABELS[person.rsvp_status]}
      </span>
    </>
  );

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cx(
        "flex items-center gap-1 rounded-lg",
        isCurrent && "bg-secondary",
        isDragging && "relative z-10 bg-primary shadow-lg ring-1 ring-secondary",
      )}
    >
      {sortable && (
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Move ${person.name}`}
          className="flex size-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-fg-quaternary outline-none hover:text-fg-quaternary_hover focus-visible:ring-2 focus-visible:ring-brand-solid active:cursor-grabbing"
        >
          <GripVertical className="size-4" />
        </button>
      )}
      {isCurrent ? (
        <div className={cx("flex min-w-0 flex-1 items-center gap-3 py-2 pr-2 text-sm", !sortable && "pl-2")}>{label}</div>
      ) : (
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Open ${person.name}`}
          className={cx(
            "flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-md py-2 pr-2 text-left text-sm outline-none hover:bg-primary_hover focus-visible:ring-2 focus-visible:ring-brand-solid",
            !sortable && "pl-2",
          )}
        >
          {label}
        </button>
      )}
      {sortable && (
        <Dropdown.Root>
          <Button variant="ghost" size="icon" aria-label={`More for ${firstName(person.name)}`} className="size-8 shrink-0" disabled={busy}>
            <MoreHorizontal className="size-4" />
          </Button>
          <Dropdown.Popover placement="bottom end" className="w-56">
            <Dropdown.Menu aria-label={`More for ${person.name}`} selectionMode="none" onAction={onTakeOut}>
              <Dropdown.Item id="take-out" icon={UserMinus} label="Take out of family" destructive />
            </Dropdown.Menu>
          </Dropdown.Popover>
        </Dropdown.Root>
      )}
    </li>
  );
}
