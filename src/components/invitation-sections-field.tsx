"use client";

import { useEffect, useId, useState } from "react";
import { Button as AriaButton } from "react-aria-components";
import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
  type Modifier,
} from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, ChevronDown, Eye, EyeOff, GripVertical } from "lucide-react";
import { Tooltip } from "@/components/base/tooltip/tooltip";
import {
  listedSections,
  moveSection,
  reorderListed,
  sectionLabel,
  type InvitationSectionId,
  type SectionContext,
} from "@/lib/event-design";
import { cx } from "@/lib/utils/cx";

const ICON_BUTTON =
  "flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-tertiary transition hover:bg-secondary hover:text-secondary disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

const ROW = "flex items-center gap-2 rounded-xl border py-1.5 pr-1.5 pl-1";

/** The rows are one column, so a dragged one only goes up and down. */
const upAndDown: Modifier = ({ transform }) => ({ ...transform, x: 0 });

/**
 * Escape puts a dragged row back. The designer closes on Escape too, and
 * hears it first, so while a row is dragged the key goes straight to
 * dnd-kit, which listens on the document.
 */
function useEscapeForDrag(dragging: boolean) {
  useEffect(() => {
    if (!dragging) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.target === document) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape" }));
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [dragging]);
}

/** A round icon button, with a tooltip saying what it does. */
function RowButton({
  icon: Icon,
  label,
  tooltip,
  isDisabled,
  onPress,
}: {
  icon: typeof Eye;
  /** For screen readers, with the section's name. */
  label: string;
  tooltip: string;
  isDisabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Tooltip title={tooltip} isDisabled={isDisabled}>
      <AriaButton aria-label={label} isDisabled={isDisabled} onPress={onPress} className={ICON_BUTTON}>
        <Icon aria-hidden="true" className="size-4.5" />
      </AriaButton>
    </Tooltip>
  );
}

/** A section's name, struck through when guests don't see it. */
function RowLabel({ label, hidden }: { label: string; hidden: boolean }) {
  return (
    <span className={cx("min-w-0 flex-1 truncate font-medium", hidden ? "text-tertiary line-through" : "text-primary")}>{label}</span>
  );
}

/**
 * One section. While it's dragged, its place in the list is an empty dashed
 * box, which moves to where the row would land as the others slide out of
 * the way. The row under the pointer is drawn by DragOverlay.
 */
function SectionRow({
  id,
  label,
  hidden,
  children,
}: {
  id: InvitationSectionId;
  label: string;
  hidden: boolean;
  /** Its buttons. */
  children: React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cx(ROW, isDragging ? "border-dashed border-brand-solid bg-brand-primary" : "border-secondary bg-primary")}
    >
      <div className={cx("flex min-w-0 flex-1 items-center gap-2", isDragging && "opacity-0")}>
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Drag ${label}`}
          className={cx(ICON_BUTTON, "cursor-grab touch-none")}
        >
          <GripVertical aria-hidden="true" className="size-4.5" />
        </button>
        <RowLabel label={label} hidden={hidden} />
        {children}
      </div>
    </li>
  );
}

/**
 * The order of the sections under the invitation's band, in the event form:
 * drag a row by its handle, or move it with its arrows. As a row is dragged,
 * the others slide to show where it will land. Who's coming and the
 * comments can be hidden here too. They're the same settings as the ones
 * under RSVPs, so both places always agree. Opens from "Arrange sections".
 * The phone app's version is mobile/src/components/event/invitation-sections-field.tsx.
 */
export function InvitationSectionsField({
  order,
  onOrderChange,
  context,
  showGuestList,
  onShowGuestListChange,
  allowComments,
  onAllowCommentsChange,
  alwaysOpen = false,
}: {
  /** Every section id, in the order saved (sectionOrder in src/lib/event-design.ts). */
  order: InvitationSectionId[];
  onOrderChange: (order: InvitationSectionId[]) => void;
  /** What decides which sections this event can show. */
  context: SectionContext;
  showGuestList: boolean;
  onShowGuestListChange: (on: boolean) => void;
  allowComments: boolean;
  onAllowCommentsChange: (on: boolean) => void;
  /** Show the list with an "Order" label, without the "Arrange sections" button that opens it. */
  alwaysOpen?: boolean;
}) {
  const [opened, setOpen] = useState(false);
  const open = alwaysOpen || opened;
  const listed = listedSections(order, context);
  // dnd-kit numbers its screen reader notes. A fixed id keeps the server's and the browser's the same.
  const contextId = useId();
  const [dragged, setDragged] = useState<InvitationSectionId | null>(null);
  useEscapeForDrag(dragged !== null);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 3 } }),
    useSensor(TouchSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragged(null);
    const from = listed.indexOf(active.id as InvitationSectionId);
    const to = over ? listed.indexOf(over.id as InvitationSectionId) : -1;
    if (from < 0 || to < 0 || from === to) return;
    onOrderChange(reorderListed(order, arrayMove(listed, from, to)));
  };
  const nameOf = (id: string | number) => sectionLabel(id as InvitationSectionId);
  const place = (id: string | number) => `${listed.indexOf(id as InvitationSectionId) + 1} of ${listed.length}`;

  // Who's coming and the comments are the host's choice. The rest show
  // whenever they have something.
  const visibility = (id: InvitationSectionId) =>
    id === "guests"
      ? { on: showGuestList, set: onShowGuestListChange }
      : id === "comments"
        ? { on: allowComments, set: onAllowCommentsChange }
        : null;
  const isHidden = (id: InvitationSectionId) => visibility(id)?.on === false;

  return (
    <div className="flex flex-col gap-3">
      {alwaysOpen ? (
        <p className="text-sm font-medium text-secondary">Order</p>
      ) : (
        <button
          type="button"
          aria-expanded={open}
          aria-controls="invitation-sections"
          onClick={() => setOpen((was) => !was)}
          className="inline-flex cursor-pointer items-center gap-1 self-start rounded-md text-sm font-semibold text-brand-tertiary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand-solid max-sm:min-h-11"
        >
          Arrange sections
          <ChevronDown aria-hidden="true" className={cx("size-4 transition-transform", open && "rotate-180")} />
        </button>
      )}

      {open && (
        <div id="invitation-sections">
          <DndContext
            id={contextId}
            sensors={sensors}
            collisionDetection={closestCenter}
            modifiers={[upAndDown]}
            onDragStart={({ active }: DragStartEvent) => setDragged(active.id as InvitationSectionId)}
            onDragEnd={onDragEnd}
            onDragCancel={() => setDragged(null)}
            accessibility={{
              screenReaderInstructions: {
                draggable:
                  "To move this, press Space or Enter. Move it with the arrow keys, then press Space or Enter again to drop it, or Escape to cancel.",
              },
              announcements: {
                onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}.`,
                onDragOver: ({ active, over }) => (over ? `${nameOf(active.id)} is now ${place(over.id)}.` : undefined),
                onDragEnd: ({ active, over }) => `Dropped ${nameOf(active.id)}${over ? ` at ${place(over.id)}` : ""}.`,
                onDragCancel: ({ active }) => `Put ${nameOf(active.id)} back where it was.`,
              },
            }}
          >
            <SortableContext items={listed} strategy={verticalListSortingStrategy}>
              <ul aria-label="Order of the invitation's sections" className="flex flex-col gap-2">
                {listed.map((id, index) => {
                  const label = sectionLabel(id);
                  const toggle = visibility(id);
                  return (
                    <SectionRow key={id} id={id} label={label} hidden={isHidden(id)}>
                      {toggle && (
                        <RowButton
                          icon={toggle.on ? Eye : EyeOff}
                          label={toggle.on ? `Hide ${label}` : `Show ${label}`}
                          tooltip={toggle.on ? "Hide from guests" : "Show to guests"}
                          onPress={() => toggle.set(!toggle.on)}
                        />
                      )}
                      <RowButton
                        icon={ArrowUp}
                        label={`Move ${label} up`}
                        tooltip="Move up"
                        isDisabled={index === 0}
                        onPress={() => onOrderChange(moveSection(order, id, -1, listed))}
                      />
                      <RowButton
                        icon={ArrowDown}
                        label={`Move ${label} down`}
                        tooltip="Move down"
                        isDisabled={index === listed.length - 1}
                        onPress={() => onOrderChange(moveSection(order, id, 1, listed))}
                      />
                    </SectionRow>
                  );
                })}
              </ul>
            </SortableContext>
            <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)" }}>
              {dragged ? (
                <div className={cx(ROW, "cursor-grabbing border-secondary bg-primary shadow-xl")}>
                  <span className={cx(ICON_BUTTON, "cursor-grabbing")}>
                    <GripVertical aria-hidden="true" className="size-4.5" />
                  </span>
                  <RowLabel label={sectionLabel(dragged)} hidden={isHidden(dragged)} />
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        </div>
      )}
    </div>
  );
}
