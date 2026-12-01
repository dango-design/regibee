"use client";

import { useId, useRef, useState, type ReactNode } from "react";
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
  type DragStartEvent,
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
import { GripVertical } from "lucide-react";
import { cx } from "@/lib/utils/cx";

// Cards someone puts in order by dragging them, like issues in Linear.
//
// - With a mouse: press a card and move it. A click without moving still
//   opens the card.
// - On a touch screen: hold a card for a moment, then drag. A quick swipe
//   still scrolls the page.
// - With a keyboard: Tab to a card's drag button (it shows when focused),
//   press Space, move with the arrow keys, and press Space again.
//
// The cards can sit in sections, like a list's categories. Dropping a card in
// another section moves it there. The parent saves each move, and the cards
// go back if it doesn't save.

export interface DragSortItem {
  id: string;
  /** Names it for the keyboard drag button and screen readers. */
  label: string;
  node: ReactNode;
}

export interface DragSortSection {
  /** Unique among the sections. */
  id: string;
  items: DragSortItem[];
}

/** Each section's ids, in their order. */
export type DragSortLayout = Record<string, string[]>;

export interface DragSortMove {
  id: string;
  /** The section it came from. */
  from: string;
  /** The section it landed in. */
  to: string;
  /** Every section, after the move. */
  layout: DragSortLayout;
}

/** Hold this long on a touch screen before a drag starts. */
const TOUCH_HOLD_MS = 250;

function layoutOf(sections: DragSortSection[]): DragSortLayout {
  return Object.fromEntries(sections.map((section) => [section.id, section.items.map((item) => item.id)]));
}

function sectionOf(layout: DragSortLayout, id: UniqueIdentifier): string | undefined {
  if (typeof id === "string" && id in layout) return id;
  return Object.keys(layout).find((section) => layout[section].includes(String(id)));
}

/**
 * The sections and their cards, with drag and drop. `renderSection` draws one
 * section around its cards, which come as `cards`. Sections are drawn in the
 * order given, empty ones too while a card is being dragged, so a card can go
 * back where it came from.
 */
export function DragSort({
  sections,
  onMove,
  renderSection,
  gridClassName,
  disabled = false,
}: {
  sections: DragSortSection[];
  /** Saves a move. Returns an error to put the cards back. */
  onMove: (move: DragSortMove) => Promise<{ error?: string | null } | void>;
  renderSection: (section: DragSortSection, cards: ReactNode, state: { empty: boolean; dragging: boolean }) => ReactNode;
  /** The grid each section's cards sit in. */
  gridClassName: string;
  /** Turns dragging off, as while a sort or filter shows another order. */
  disabled?: boolean;
}) {
  // The cards' order from the server. A new one, after a save or another
  // change, replaces the order on screen.
  const serverLayout = layoutOf(sections);
  const serverKey = JSON.stringify(serverLayout);
  const [shown, setShown] = useState({ key: serverKey, layout: serverLayout });
  const layout = shown.key === serverKey ? shown.layout : serverLayout;
  if (shown.key !== serverKey) setShown({ key: serverKey, layout: serverLayout });

  // dnd-kit numbers its screen reader notes. A fixed id keeps the server's
  // and the browser's the same.
  const contextId = useId();
  const [activeId, setActiveId] = useState<string | null>(null);
  const startRef = useRef<{ layout: DragSortLayout; section: string } | null>(null);
  // A mouse drag ends with a click on the card it dropped. That click
  // mustn't open the card.
  const justDragged = useRef(false);

  const byId = new Map(sections.flatMap((section) => section.items.map((item) => [item.id, item])));

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: TOUCH_HOLD_MS, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // A pointer over a section but between cards lands on the nearest card in
  // that section, or on the section itself when it's empty.
  const collisionDetection: CollisionDetection = (args) => {
    const within = pointerWithin(args);
    const overSection = within.find((hit) => String(hit.id) in layout);
    const overCard = within.find((hit) => !(String(hit.id) in layout));
    if (overCard) return [overCard];
    if (overSection) {
      const ids = layout[String(overSection.id)];
      if (ids.length === 0) return [overSection];
      return closestCenter({
        ...args,
        droppableContainers: args.droppableContainers.filter((container) => ids.includes(String(container.id))),
      });
    }
    return closestCenter({
      ...args,
      droppableContainers: args.droppableContainers.filter((container) => !(String(container.id) in layout)),
    });
  };

  const onDragStart = ({ active, activatorEvent }: DragStartEvent) => {
    const section = sectionOf(layout, active.id);
    if (!section) return;
    startRef.current = { layout, section };
    setActiveId(String(active.id));
    // A tap on Android says the hold worked. iPhones don't vibrate for the web.
    if (typeof TouchEvent !== "undefined" && activatorEvent instanceof TouchEvent) navigator.vibrate?.(8);
  };

  // A card dragged into another section moves there straight away, so the
  // cards there make room for it.
  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const from = sectionOf(layout, active.id);
    const to = sectionOf(layout, over.id);
    if (!from || !to || from === to) return;
    const id = String(active.id);
    const target = layout[to];
    const overIndex = target.indexOf(String(over.id));
    const index = overIndex < 0 ? target.length : overIndex;
    setShown({
      key: serverKey,
      layout: {
        ...layout,
        [from]: layout[from].filter((other) => other !== id),
        [to]: [...target.slice(0, index), id, ...target.slice(index)],
      },
    });
  };

  const finish = () => {
    setActiveId(null);
    startRef.current = null;
    justDragged.current = true;
    setTimeout(() => {
      justDragged.current = false;
    }, 0);
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const start = startRef.current;
    finish();
    if (!start) return;
    const id = String(active.id);
    const to = sectionOf(layout, active.id);
    if (!to) return;
    let next = layout;
    if (over) {
      const ids = layout[to];
      const from = ids.indexOf(id);
      const overIndex = ids.indexOf(String(over.id));
      if (overIndex >= 0 && from !== overIndex) next = { ...layout, [to]: arrayMove(ids, from, overIndex) };
    }
    if (JSON.stringify(next) === JSON.stringify(start.layout)) {
      setShown({ key: serverKey, layout: start.layout });
      return;
    }
    setShown({ key: serverKey, layout: next });
    void onMove({ id, from: start.section, to, layout: next }).then((result) => {
      if (result && result.error) setShown({ key: serverKey, layout: start.layout });
    });
  };

  const onDragCancel = () => {
    const start = startRef.current;
    finish();
    if (start) setShown({ key: serverKey, layout: start.layout });
  };

  const active = activeId ? byId.get(activeId) : undefined;

  return (
    <DndContext
      id={contextId}
      sensors={sensors}
      collisionDetection={collisionDetection}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
      accessibility={{
        screenReaderInstructions: {
          draggable:
            "To move this, press Space or Enter. Move it with the arrow keys, then press Space or Enter again to drop it, or Escape to cancel.",
        },
        announcements: {
          onDragStart: ({ active }) => `Picked up ${byId.get(String(active.id))?.label ?? "item"}.`,
          onDragOver: ({ active, over }) =>
            over ? `${byId.get(String(active.id))?.label ?? "Item"} is over ${byId.get(String(over.id))?.label ?? "an empty section"}.` : undefined,
          onDragEnd: ({ active }) => `Dropped ${byId.get(String(active.id))?.label ?? "item"}.`,
          onDragCancel: ({ active }) => `Put ${byId.get(String(active.id))?.label ?? "item"} back where it was.`,
        },
      }}
    >
      {sections.map((section) => {
        const ids = layout[section.id] ?? [];
        if (ids.length === 0 && !activeId) return null;
        const cards = (
          <DropSection id={section.id} ids={ids} className={gridClassName} disabled={disabled}>
            {ids.map((id) => {
              const item = byId.get(id);
              if (!item) return null;
              return (
                <SortableCard key={id} item={item} disabled={disabled} justDragged={justDragged}>
                  {item.node}
                </SortableCard>
              );
            })}
          </DropSection>
        );
        return (
          <div key={section.id}>{renderSection({ ...section, items: ids.map((id) => byId.get(id)!).filter(Boolean) }, cards, { empty: ids.length === 0, dragging: Boolean(activeId) })}</div>
        );
      })}
      <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)" }}>
        {active ? (
          <div className="flex h-full cursor-grabbing flex-col rounded-2xl shadow-xl ring-1 ring-secondary motion-safe:scale-[1.02] [&>[data-slot=card]]:flex-1">
            {active.node}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function DropSection({
  id,
  ids,
  className,
  disabled,
  children,
}: {
  id: string;
  ids: string[];
  className: string;
  disabled: boolean;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled });
  return (
    <SortableContext id={id} items={ids} strategy={rectSortingStrategy} disabled={disabled}>
      <div
        ref={setNodeRef}
        className={cx(
          className,
          ids.length === 0 && "min-h-24 rounded-2xl border-2 border-dashed border-secondary",
          ids.length === 0 && isOver && "border-brand bg-brand-primary",
        )}
      >
        {children}
      </div>
    </SortableContext>
  );
}

function SortableCard({
  item,
  disabled,
  justDragged,
  children,
}: {
  item: DragSortItem;
  disabled: boolean;
  justDragged: React.RefObject<boolean>;
  children: ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    disabled,
  });
  // The mouse and touch start a drag from anywhere on the card. The keyboard
  // starts one only from the drag button, so Enter on the card's own buttons
  // still presses them.
  const { onKeyDown, ...pointerListeners } = listeners ?? {};

  return (
    <div
      ref={setNodeRef}
      {...(disabled ? {} : pointerListeners)}
      onClickCapture={(event) => {
        if (justDragged.current) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      // The browser's own drag of the card's link or photo would take over.
      onDragStart={(event) => {
        if (!disabled) event.preventDefault();
      }}
      // A long press on a phone would otherwise open the link menu or select text.
      onContextMenu={(event) => {
        if (!disabled && window.matchMedia("(pointer: coarse)").matches) event.preventDefault();
      }}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cx(
        "relative flex flex-col [&>[data-slot=card]]:flex-1",
        !disabled && "touch-manipulation pointer-coarse:select-none [-webkit-touch-callout:none]",
        isDragging && "opacity-40",
      )}
    >
      {!disabled && (
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          onKeyDown={onKeyDown as React.KeyboardEventHandler<HTMLButtonElement> | undefined}
          aria-label={`Move ${item.label}`}
          className="sr-only z-10 rounded-full bg-primary p-1.5 text-tertiary shadow-sm focus-visible:not-sr-only focus-visible:absolute focus-visible:top-2 focus-visible:left-2 focus-visible:outline-2 focus-visible:outline-focus-ring"
        >
          <GripVertical aria-hidden="true" className="size-4" />
        </button>
      )}
      {children}
    </div>
  );
}
