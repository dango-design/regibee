// The "Finish setting up" card on a list's page, for its managers: a few
// things most lists need that are easy to miss. Each step is worked out from
// the list itself, so it's done as soon as the thing is, wherever it was done.
// The website's card is src/components/list-setup-card.tsx, and the phone app
// shares this file (mobile/src/app/registry/[id]/index.tsx). No imports.

export type SetupStepId = "item" | "bought" | "payments" | "share";

export interface SetupStep {
  id: SetupStepId;
  label: string;
  done: boolean;
}

/** What the steps are worked out from. */
export interface SetupFacts {
  /** Items and gift funds on the list. */
  itemCount: number;
  /** Items a manager marked as bought. */
  boughtCount: number;
  /** The list has a Venmo, PayPal or Zelle. */
  hasPaymentMethods: boolean;
  /** Only managers can open the list, so there's no link to share. */
  isPrivate: boolean;
  /**
   * The link has gone out: a manager copied it, or the list has a gift or is
   * on an event.
   */
  shared: boolean;
  /** The list's word for an item a manager bought: selfPurchasedToggle (src/lib/registry-copy.ts). */
  boughtLabel: string;
}

/** The card's steps, in order. A private list has no link to share. */
export function setupSteps(facts: SetupFacts): SetupStep[] {
  const steps: SetupStep[] = [
    { id: "item", label: "Add an item", done: facts.itemCount > 0 },
    {
      id: "bought",
      label: `Have something already? Mark it ${facts.boughtLabel.toLowerCase()}`,
      done: facts.boughtCount > 0,
    },
    { id: "payments", label: "Add how guests pay you", done: facts.hasPaymentMethods },
  ];
  if (!facts.isPrivate) steps.push({ id: "share", label: "Share the link", done: facts.shared });
  return steps;
}

/** The card shows until a manager dismisses it or every step is done. */
export function showSetup(steps: SetupStep[], dismissed: boolean): boolean {
  return !dismissed && steps.some((step) => !step.done);
}

/** "1 of 4", next to the card's title. */
export function setupCount(steps: SetupStep[]): string {
  return `${steps.filter((step) => step.done).length} of ${steps.length}`;
}

/** A US zip code as typed into the sales tax prompt: five digits, or null. */
export function fiveDigitZip(text: string): string | null {
  const zip = text.trim();
  return /^\d{5}$/.test(zip) ? zip : null;
}
