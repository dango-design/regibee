"use client";

import type { FC } from "react";
import { MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dropdown } from "@/components/base/dropdown/dropdown";
import { cx } from "@/lib/utils/cx";

/**
 * Classes for a "…" menu at the left of an edit dialog's footer: pushed left,
 * and on a phone's sticky bar it keeps its size beside the other buttons.
 */
export const DIALOG_FOOTER_MENU = "mr-auto size-10 max-sm:size-11 max-sm:flex-none!";

export interface RowAction {
  id: string;
  label: string;
  icon?: FC<{ className?: string }>;
  /** Shown in red, for an action that removes or blocks someone or deletes something. */
  destructive?: boolean;
}

/**
 * A "…" button at the end of a row in a list, such as a follower or a guest,
 * or at the left of an edit dialog's footer (`placement="top start"`).
 * It holds the actions people rarely need, like Remove or Block, so they
 * don't show on every row and can't be clicked by accident. Keep the row's
 * main action as its own button beside it.
 *
 * A destructive choice should still ask before it runs. The menu only picks
 * the action; `onAction` gets its id.
 */
export function RowActionsMenu({
  label,
  actions,
  onAction,
  disabled = false,
  className,
  placement = "bottom end",
}: {
  /** Read by screen readers, such as "More actions for Alex Kim". */
  label: string;
  actions: RowAction[];
  onAction: (id: string) => void;
  disabled?: boolean;
  /** Such as `card-action`, so a click on a clickable card opens the menu, not the card. */
  className?: string;
  /** Where the menu opens. "top start" for a dialog's footer, as the edit item dialog does. */
  placement?: "bottom end" | "top start";
}) {
  if (actions.length === 0) return null;
  // Non-destructive actions first, then a line, then the destructive ones.
  const plain = actions.filter((a) => !a.destructive);
  const destructive = actions.filter((a) => a.destructive);
  return (
    <Dropdown.Root>
      <Button variant="ghost" size="icon" aria-label={label} disabled={disabled} className={cx("size-8 text-tertiary", className)}>
        <MoreHorizontal className="size-4" />
      </Button>
      <Dropdown.Popover placement={placement} className="w-auto min-w-52 max-w-80">
        <Dropdown.Menu aria-label={label} selectionMode="none" onAction={(key) => onAction(String(key))}>
          {plain.map((a) => (
            <Dropdown.Item key={a.id} id={a.id} icon={a.icon} label={a.label} />
          ))}
          {plain.length > 0 && destructive.length > 0 && <Dropdown.Separator />}
          {destructive.map((a) => (
            <Dropdown.Item key={a.id} id={a.id} icon={a.icon} label={a.label} destructive />
          ))}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown.Root>
  );
}
