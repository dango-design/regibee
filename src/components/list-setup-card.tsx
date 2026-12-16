"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { answerFrom } from "@/lib/action-answer";
import { setListSetup } from "@/lib/actions/registry";
import { trackClick } from "@/lib/analytics-client";
import { setupCount, type SetupStep } from "@/lib/list-setup";
import { showItem } from "@/lib/show-item-event";
import { cn } from "@/lib/utils";

interface ListSetupCardProps {
  registryId: string;
  /** The steps, from the list's loader (src/lib/list-setup.ts). */
  steps: SetupStep[];
  /** The item "Show me" opens: the first one nobody has bought or given. */
  boughtItemId: string | null;
  /** The settings page's payment methods section. */
  paymentsHref: string;
  /** The list's own link, "/r/<slug>". */
  sharePath: string;
  /** Stories pass a stand-in so nothing is saved. */
  saveAction?: typeof setListSetup;
  className?: string;
}

/**
 * "Finish setting up", above the items on a list's page: a few things most
 * lists need that are easy to miss, each with a button that does it or goes
 * to it. A step ticks itself once the list shows it's done, and the X hides
 * the card for every manager. The phone app's list screen has the same card.
 */
export function ListSetupCard({
  registryId,
  steps,
  boughtItemId,
  paymentsHref,
  sharePath,
  saveAction = setListSetup,
  className,
}: ListSetupCardProps) {
  // Hide the card as soon as it's dismissed. The page then reloads its data.
  const [hidden, setHidden] = useState(false);
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
  }, []);

  if (hidden) return null;

  const done = steps.filter((step) => step.done).length;

  const dismiss = async () => {
    setHidden(true);
    const result = await answerFrom(saveAction(registryId, { dismissed: true }));
    // Bring it back if saving failed, so it doesn't vanish now and reappear
    // on the next visit.
    if (result.error) setHidden(false);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${sharePath}`);
    } catch {
      return;
    }
    setCopied(true);
    trackClick("link_copied", { page: "list" });
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(false), 2000);
    await saveAction(registryId, { shared: true });
  };

  const actionFor = (step: SetupStep): ReactNode => {
    if (step.done) return null;
    switch (step.id) {
      // The page's own Add item button is right above the card.
      case "item":
        return null;
      case "bought":
        return boughtItemId ? (
          <Button type="button" variant="outline" size="sm" onClick={() => showItem(boughtItemId)}>
            Show me
          </Button>
        ) : null;
      case "payments":
        return (
          <Button asChild variant="outline" size="sm">
            <Link href={paymentsHref}>Add Venmo, PayPal or Zelle</Link>
          </Button>
        );
      case "share":
        return (
          <Button type="button" variant="outline" size="sm" onClick={copyLink}>
            {copied ? "Copied" : "Copy link"}
          </Button>
        );
    }
  };

  return (
    <section
      aria-labelledby="list-setup-title"
      className={cn("rounded-2xl border border-secondary bg-primary px-5 pt-4 pb-2", className)}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 id="list-setup-title" className="text-md font-semibold text-primary">
          Finish setting up
          <span className="ml-2 text-sm font-normal text-tertiary tabular-nums">{setupCount(steps)}</span>
        </h3>
        <button
          type="button"
          // Not "Dismiss": the page's "Planning a party?" prompt has that one.
          aria-label="Hide setup steps"
          title="Hide"
          onClick={dismiss}
          className="-mr-2 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-tertiary transition outline-none hover:bg-secondary hover:text-secondary focus-visible:ring-2 focus-visible:ring-brand-solid max-sm:size-11"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
      <Progress aria-labelledby="list-setup-title" value={(done / steps.length) * 100} className="mt-2 h-1.5" />
      <ul className="mt-2 divide-y divide-secondary">
        {steps.map((step) => (
          <li key={step.id} className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
            <span
              aria-hidden="true"
              className={cn(
                "flex size-5 shrink-0 items-center justify-center rounded-full border",
                step.done ? "border-transparent bg-mint-500 text-gray-900" : "border-primary",
              )}
            >
              {step.done && <Check className="size-3.5" strokeWidth={3} />}
            </span>
            <span className={cn("min-w-0 flex-1 basis-40 text-sm", step.done ? "text-tertiary line-through" : "text-primary")}>
              {step.label}
              {step.done && <span className="sr-only"> (done)</span>}
            </span>
            {actionFor(step)}
          </li>
        ))}
      </ul>
    </section>
  );
}
