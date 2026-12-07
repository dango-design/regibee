"use client";

import { useState } from "react";
import { Button as AriaButton, GridList, GridListItem, useDragAndDrop } from "react-aria-components";
import { ArrowDown, ArrowUp, ChevronDown, Eye, EyeOff, GripVertical } from "lucide-react";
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

/**
 * The order of the sections under the invitation's band, in the event form:
 * drag a row by its handle, or move it with its arrows. Who's coming and the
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
  const shown = listed.map((id) => ({ id, label: sectionLabel(id) }));

  const { dragAndDropHooks } = useDragAndDrop({
    getItems: (keys) => [...keys].map((key) => ({ "text/plain": sectionLabel(key as InvitationSectionId) })),
    onReorder(event) {
      const moving = [...event.keys].map((key) => key as InvitationSectionId);
      const rest = listed.filter((id) => !moving.includes(id));
      let index = rest.indexOf(event.target.key as InvitationSectionId);
      if (index < 0) return;
      if (event.target.dropPosition === "after") index += 1;
      rest.splice(index, 0, ...moving);
      onOrderChange(reorderListed(order, rest));
    },
  });

  // Who's coming and the comments are the host's choice. The rest show
  // whenever they have something.
  const visibility = (id: InvitationSectionId) =>
    id === "guests"
      ? { on: showGuestList, set: onShowGuestListChange }
      : id === "comments"
        ? { on: allowComments, set: onAllowCommentsChange }
        : null;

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
          <GridList
            aria-label="Order of the invitation's sections"
            items={shown}
            // Each row's arrows depend on its place, so draw them again when the order changes.
            dependencies={[order.join(","), showGuestList, allowComments]}
            dragAndDropHooks={dragAndDropHooks}
            className="flex flex-col gap-2"
          >
            {(section) => {
              const index = listed.indexOf(section.id);
              const toggle = visibility(section.id);
              const hidden = toggle !== null && !toggle.on;
              return (
                <GridListItem
                  id={section.id}
                  textValue={section.label}
                  className={({ isDragging, isFocusVisible }) =>
                    cx(
                      "flex items-center gap-2 rounded-xl border border-secondary bg-primary py-1.5 pr-1.5 pl-1 outline-none",
                      isDragging && "opacity-50",
                      isFocusVisible && "ring-2 ring-focus-ring",
                    )
                  }
                >
                  <AriaButton slot="drag" aria-label={`Drag ${section.label}`} className={cx(ICON_BUTTON, "cursor-grab")}>
                    <GripVertical aria-hidden="true" className="size-4.5" />
                  </AriaButton>
                  <span className={cx("min-w-0 flex-1 truncate font-medium", hidden ? "text-tertiary line-through" : "text-primary")}>
                    {section.label}
                  </span>
                  {toggle && (
                    <AriaButton
                      aria-label={toggle.on ? `Hide ${section.label}` : `Show ${section.label}`}
                      onPress={() => toggle.set(!toggle.on)}
                      className={ICON_BUTTON}
                    >
                      {toggle.on ? (
                        <Eye aria-hidden="true" className="size-4.5" />
                      ) : (
                        <EyeOff aria-hidden="true" className="size-4.5" />
                      )}
                    </AriaButton>
                  )}
                  <AriaButton
                    aria-label={`Move ${section.label} up`}
                    isDisabled={index <= 0}
                    onPress={() => onOrderChange(moveSection(order, section.id, -1, listed))}
                    className={ICON_BUTTON}
                  >
                    <ArrowUp aria-hidden="true" className="size-4.5" />
                  </AriaButton>
                  <AriaButton
                    aria-label={`Move ${section.label} down`}
                    isDisabled={index >= listed.length - 1}
                    onPress={() => onOrderChange(moveSection(order, section.id, 1, listed))}
                    className={ICON_BUTTON}
                  >
                    <ArrowDown aria-hidden="true" className="size-4.5" />
                  </AriaButton>
                </GridListItem>
              );
            }}
          </GridList>
        </div>
      )}
    </div>
  );
}
