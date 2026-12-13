"use client";

// The heading and buttons above a list's items on its manage page, and on the
// demo's copy of it.
//
// On a wide screen the heading and every button share one row. On a phone four
// buttons squeezed the heading onto two lines, so there the heading takes its
// own line, "Add item" stays a button, and the other actions go in a "…" menu.

import { useState, type FC, type ReactNode } from "react";
import { DollarSign, MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RouterProvider } from "react-aria-components";
import { AddCashFundDialog } from "@/components/add-cash-fund-dialog";
import { Dropdown } from "@/components/base/dropdown/dropdown";
import { Button } from "@/components/ui/button";
import type { addCashFund } from "@/lib/actions/registry";
import type { PaymentMethods } from "@/lib/types";

export interface ListItemsAction {
  id: string;
  label: string;
  icon: FC<{ className?: string }>;
  /** A page to open. */
  href?: string;
  /** Or something to do, such as opening a dialog. */
  onAction?: () => void;
  /** The button on a wide screen, in place of a plain one with the icon and label. */
  button?: ReactNode;
}

export function ListItemsToolbar({
  heading,
  addItem,
  actions = [],
  fund,
}: {
  /** The section title, "Items". */
  heading: string;
  /** The "Add item" button and its dialog. */
  addItem: ReactNode;
  /** The other actions, before "Add gift fund". */
  actions?: ListItemsAction[];
  /** Adds "Add gift fund", which opens its dialog. */
  fund?: { registryId: string; paymentMethods?: PaymentMethods | null; action?: typeof addCashFund };
}) {
  const router = useRouter();
  const [fundOpen, setFundOpen] = useState(false);
  const all: ListItemsAction[] = [
    ...actions,
    ...(fund ? [{ id: "fund", label: "Add gift fund", icon: DollarSign, onAction: () => setFundOpen(true) }] : []),
  ];

  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 max-sm:flex-col max-sm:items-stretch">
      <h2 className="text-xl font-semibold">{heading}</h2>
      <div className="flex flex-wrap items-center gap-2">
        {/* Wide screens: every action as a button. */}
        {all.map((action) => (
          <span key={action.id} className="contents max-sm:hidden">
            {action.button ?? <ActionButton action={action} />}
          </span>
        ))}
        {/* Phones: Add item fills the row, with the rest in a menu beside it. */}
        <div className="contents max-sm:flex max-sm:flex-1 max-sm:[&>*]:flex-1">{addItem}</div>
        {all.length > 0 && (
          <div className="sm:hidden">
            {/* Without it, the menu's links load the whole site again. */}
            <RouterProvider navigate={router.push}>
              <Dropdown.Root>
                <Button variant="outline" size="icon" aria-label="More actions" className="size-10">
                  <MoreHorizontal className="size-4" />
                </Button>
                <Dropdown.Popover placement="bottom end" className="w-auto min-w-52 max-w-80">
                  <Dropdown.Menu
                    aria-label="More actions"
                    selectionMode="none"
                    onAction={(key) => all.find((a) => a.id === String(key))?.onAction?.()}
                  >
                    {all.map((action) => (
                      <Dropdown.Item key={action.id} id={action.id} href={action.href} icon={action.icon} label={action.label} />
                    ))}
                  </Dropdown.Menu>
                </Dropdown.Popover>
              </Dropdown.Root>
            </RouterProvider>
          </div>
        )}
      </div>
      {fund && (
        <AddCashFundDialog
          registryId={fund.registryId}
          paymentMethods={fund.paymentMethods}
          action={fund.action}
          open={fundOpen}
          onOpenChange={setFundOpen}
        />
      )}
    </div>
  );
}

function ActionButton({ action }: { action: ListItemsAction }) {
  const Icon = action.icon;
  const content = (
    <span className="inline-flex items-center gap-1.5">
      <Icon className="h-4 w-4 shrink-0" />
      {action.label}
    </span>
  );
  if (action.href) {
    return (
      <Button variant="outline" asChild>
        <Link href={action.href}>{content}</Link>
      </Button>
    );
  }
  return (
    <Button variant="outline" onClick={action.onAction}>
      {content}
    </Button>
  );
}
