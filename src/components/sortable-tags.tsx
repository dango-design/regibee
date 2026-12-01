"use client";

import { createContext, useContext, useId, useRef, useState, type ReactNode } from "react";
import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, X } from "lucide-react";
import { cx } from "@/lib/utils/cx";

// Tags someone puts in order by dragging them, like the likes and the things
// to skip on a gift profile. A tag can also be dragged from one list to
// another, such as from Likes to Please skip.
//
// - With a mouse: press a tag and move it. A click on its X still removes it.
// - On a touch screen: hold a tag for a moment, then drag.
// - With a keyboard: Tab to a tag, press Space, move it with the arrow keys,
//   and press Space again.
//
// The lists live in the parent's state. Nothing is saved until the parent's
// form is.

/** Each list's tags, by the list's id. */
export type TagLists = Record<string, string[]>;

/** Hold this long on a touch screen before a drag starts. */
const TOUCH_HOLD_MS = 250;

interface TagEntry {
  list: string;
  tag: string;
}

/**
 * A drag id for each tag. The id stays the same when a tag moves to another
 * list, so the drag follows it. A tag that's in two lists at once gets the
 * list in its id too, and can't move to the other list.
 */
function entriesOf(lists: TagLists) {
  const count = new Map<string, number>();
  for (const tags of Object.values(lists)) {
    for (const tag of tags) count.set(tag.toLowerCase(), (count.get(tag.toLowerCase()) ?? 0) + 1);
  }
  const byId = new Map<string, TagEntry>();
  const ids: Record<string, string[]> = {};
  for (const [list, tags] of Object.entries(lists)) {
    ids[list] = tags.map((tag) => {
      const key = tag.toLowerCase();
      const id = (count.get(key) ?? 0) > 1 ? `${list}\u0000${key}` : key;
      byId.set(id, { list, tag });
      return id;
    });
  }
  return { ids, byId };
}

const TagDragContext = createContext<{
  ids: Record<string, string[]>;
  byId: Map<string, TagEntry>;
  dragging: boolean;
} | null>(null);

/** Wraps the tag lists that tags can be dragged between. */
export function TagDragArea({
  lists,
  onChange,
  max,
  children,
}: {
  lists: TagLists;
  onChange: (lists: TagLists) => void;
  /** The most tags a list may hold. A full list takes no more. */
  max?: number;
  children: ReactNode;
}) {
  // dnd-kit numbers its screen reader notes. A fixed id keeps the server's
  // and the browser's the same.
  const contextId = useId();
  const [activeId, setActiveId] = useState<string | null>(null);
  const startRef = useRef<TagLists | null>(null);
  const { ids, byId } = entriesOf(lists);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: TOUCH_HOLD_MS, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const isList = (id: UniqueIdentifier) => String(id) in lists;
  const listOf = (id: UniqueIdentifier) => (isList(id) ? String(id) : byId.get(String(id))?.list);

  // A pointer over a tag lands on it. Over a list but between tags, it lands
  // on the nearest tag in that list, or the list itself when it's empty.
  const collisionDetection: CollisionDetection = (args) => {
    const within = pointerWithin(args);
    const overTag = within.find((hit) => !isList(hit.id));
    if (overTag) return [overTag];
    const overList = within.find((hit) => isList(hit.id));
    if (overList) {
      const inList = ids[String(overList.id)] ?? [];
      if (inList.length === 0) return [overList];
      return closestCenter({
        ...args,
        droppableContainers: args.droppableContainers.filter((c) => inList.includes(String(c.id))),
      });
    }
    // The keyboard has no pointer: go by the nearest tag, or an empty list.
    return closestCenter({
      ...args,
      droppableContainers: args.droppableContainers.filter(
        (c) => !isList(c.id) || (ids[String(c.id)] ?? []).length === 0,
      ),
    });
  };

  // A tag dragged over another list moves there straight away, so the tags
  // there make room for it.
  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const entry = byId.get(String(active.id));
    const to = listOf(over.id);
    if (!entry || !to || entry.list === to) return;
    const target = lists[to];
    if (target.some((tag) => tag.toLowerCase() === entry.tag.toLowerCase())) return;
    if (max !== undefined && target.length >= max) return;
    const overEntry = byId.get(String(over.id));
    const overIndex = overEntry && overEntry.list === to ? target.indexOf(overEntry.tag) : -1;
    const index = overIndex < 0 ? target.length : overIndex;
    onChange({
      ...lists,
      [entry.list]: lists[entry.list].filter((tag) => tag !== entry.tag),
      [to]: [...target.slice(0, index), entry.tag, ...target.slice(index)],
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    startRef.current = null;
    const entry = byId.get(String(active.id));
    const overEntry = over ? byId.get(String(over.id)) : undefined;
    if (!entry || !overEntry || overEntry.list !== entry.list || overEntry.tag === entry.tag) return;
    const tags = lists[entry.list];
    onChange({
      ...lists,
      [entry.list]: arrayMove(tags, tags.indexOf(entry.tag), tags.indexOf(overEntry.tag)),
    });
  };

  const onDragCancel = () => {
    if (startRef.current) onChange(startRef.current);
    setActiveId(null);
    startRef.current = null;
  };

  const tagName = (id: UniqueIdentifier) => byId.get(String(id))?.tag ?? "tag";
  const active = activeId ? byId.get(activeId) : undefined;

  return (
    <TagDragContext.Provider value={{ ids, byId, dragging: Boolean(activeId) }}>
      <DndContext
        id={contextId}
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={({ active, activatorEvent }) => {
          startRef.current = lists;
          setActiveId(String(active.id));
          // A tap on Android says the hold worked. iPhones don't vibrate for the web.
          if (typeof TouchEvent !== "undefined" && activatorEvent instanceof TouchEvent) navigator.vibrate?.(8);
        }}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
        accessibility={{
          screenReaderInstructions: {
            draggable:
              "To move this, press Space or Enter. Move it with the arrow keys, then press Space or Enter again to drop it, or Escape to cancel.",
          },
          announcements: {
            onDragStart: ({ active }) => `Picked up ${tagName(active.id)}.`,
            onDragOver: ({ active, over }) =>
              over
                ? `${tagName(active.id)} is over ${isList(over.id) ? "an empty list" : tagName(over.id)}.`
                : undefined,
            onDragEnd: ({ active }) => `Dropped ${tagName(active.id)}.`,
            onDragCancel: ({ active }) => `Put ${tagName(active.id)} back where it was.`,
          },
        }}
      >
        {children}
        <DragOverlay
          dropAnimation={{
            duration: 150,
            easing: "cubic-bezier(0.2, 0, 0, 1)",
          }}
        >
          {active ? <TagChip tag={active.tag} className="cursor-grabbing shadow-lg ring-1 ring-secondary" /> : null}
        </DragOverlay>
      </DndContext>
    </TagDragContext.Provider>
  );
}

function TagChip({
  tag,
  className,
  handle,
  remove,
}: {
  tag: string;
  className?: string;
  handle?: ReactNode;
  remove?: ReactNode;
}) {
  return (
    <span
      className={cx(
        "inline-flex max-w-full items-center gap-0.5 rounded-full bg-secondary py-0.5 pr-1 pl-1.5 text-sm font-medium text-secondary",
        className,
      )}
    >
      {handle ?? (
        <span className="inline-flex min-w-0 items-center gap-0.5">
          <GripVertical className="size-3 shrink-0 text-fg-quaternary" aria-hidden />
          <span className="truncate">{tag}</span>
        </span>
      )}
      {remove ?? <span className="size-6 shrink-0" aria-hidden />}
    </span>
  );
}

/** One list's tags, inside a TagDragArea. Each can be dragged or removed. */
export function SortableTags({
  list,
  label,
  onRemove,
}: {
  /** The list's id in the TagDragArea's lists. */
  list: string;
  /** Names the list for screen readers. */
  label: string;
  onRemove: (tag: string) => void;
}) {
  const context = useContext(TagDragContext);
  if (!context) throw new Error("SortableTags must be inside a TagDragArea");
  const ids = context.ids[list] ?? [];
  const { setNodeRef, isOver } = useDroppable({ id: list });

  // An empty list only shows while a tag is dragged, so it can be dropped in.
  if (ids.length === 0 && !context.dragging) return null;

  return (
    <SortableContext id={list} items={ids} strategy={rectSortingStrategy}>
      <ul
        ref={setNodeRef}
        aria-label={label}
        className={cx(
          "flex flex-wrap gap-1.5",
          ids.length === 0 && "min-h-9 rounded-full border-2 border-dashed border-secondary",
          ids.length === 0 && isOver && "border-brand bg-brand-primary",
        )}
      >
        {ids.map((id) => {
          const entry = context.byId.get(id);
          return entry ? <SortableTag key={id} id={id} tag={entry.tag} onRemove={() => onRemove(entry.tag)} /> : null;
        })}
      </ul>
    </SortableContext>
  );
}

function SortableTag({ id, tag, onRemove }: { id: string; tag: string; onRemove: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id,
  });
  // The mouse and touch start a drag from anywhere on the tag. The keyboard
  // starts one only from the tag's name, so Enter on its X still removes it.
  const { onKeyDown, ...pointerListeners } = listeners ?? {};

  return (
    <li
      ref={setNodeRef}
      {...pointerListeners}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cx(
        "max-w-full cursor-grab touch-manipulation pointer-coarse:select-none [-webkit-touch-callout:none]",
        isDragging && "opacity-40",
      )}
    >
      <TagChip
        tag={tag}
        handle={
          <span
            ref={setActivatorNodeRef}
            {...attributes}
            onKeyDown={onKeyDown as React.KeyboardEventHandler<HTMLSpanElement> | undefined}
            aria-label={`Move ${tag}`}
            className="inline-flex min-w-0 items-center gap-0.5 rounded-full focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-ring"
          >
            <GripVertical className="size-3 shrink-0 text-fg-quaternary" aria-hidden />
            <span className="truncate">{tag}</span>
          </span>
        }
        remove={
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ${tag}`}
            className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-fg-quaternary hover:bg-primary_hover hover:text-fg-quaternary_hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-ring"
          >
            <X className="size-3" aria-hidden />
          </button>
        }
      />
    </li>
  );
}
