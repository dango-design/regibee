"use client";

import { useId, useState, type ReactNode } from "react";
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, MoreHorizontal, Plus, UserMinus, Users } from "lucide-react";
import { Dropdown } from "@/components/base/dropdown/dropdown";
import { Input } from "@/components/base/input/input";
import { Button } from "@/components/ui/button";
import { HouseholdMembersEditor, memberDraft, type MemberDraft } from "@/components/household-members-editor";
import { RSVP_LABELS, type RsvpStatus } from "@/lib/events";
import { RSVP_STATUS_STYLES } from "@/lib/rsvp-status-styles";
import { MAX_FAMILY, MAX_FAMILY_NAME_LENGTH, firstName } from "@/lib/households";
import { initialsFor } from "@/lib/initials";
import { cx } from "@/lib/utils/cx";

// The family a guest is in, as one thing, in the host's edit forms for a
// guest and a family (src/components/guest-details-dialog.tsx): the family's
// name, every person in the family's order (drag to change it), and a row to
// add someone. Taking someone out sits in their "…" menu and asks first.

/** A person in the family, as the card needs them. */
export interface FamilyPerson {
  id: string;
  name: string;
  unnamed?: boolean | null;
  is_kid?: boolean | null;
  rsvp_status: RsvpStatus;
}

export function GuestFamilyCard({
  current,
  people,
  onReorder,
  name,
  onNameChange,
  defaultName,
  drafts,
  onDraftsChange,
  onTakeOut,
  busy,
  footer,
}: {
  /** The guest being edited, shown apart, or null when editing the whole family. */
  current: string | null;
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
  /** Takes someone out of the family, after the host confirms. */
  onTakeOut: (id: string) => Promise<void>;
  busy: boolean;
  /** Drawn at the bottom of the card, such as how many more the family can add. */
  footer?: ReactNode;
}) {
  const isFamily = people.length >= 2;
  const [takingOut, setTakingOut] = useState<string | null>(null);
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
          <Users className="size-4 text-fg-quaternary" aria-hidden />
          Family
          {isFamily && <span className="font-normal text-tertiary">· {people.length} people</span>}
        </h3>
      </header>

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
  onTakeOut,
  busy,
}: {
  person: FamilyPerson;
  isCurrent: boolean;
  sortable: boolean;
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
      <div className={cx("flex min-w-0 flex-1 items-center gap-3 py-2 pr-2 text-sm", !sortable && "pl-2")}>{label}</div>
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
