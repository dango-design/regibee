"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import { MarkGiftedDialog, type RecordGiftAction } from "@/components/mark-gifted-dialog";
import { answerFrom } from "@/lib/action-answer";
import { dismissGiftCheckIn, showHiddenGifts } from "@/lib/actions/gift-check-in";
import { deleteRegistryItem, recordGift, toggleParentPurchased } from "@/lib/actions/registry";
import { CHECK_IN_TEXT, isOpenToTidy, TIDY_UP_TEXT, tidyUpRevealedText } from "@/lib/gift-checkin";
import { leftToMarkGifted } from "@/lib/gifts";
import { cn } from "@/lib/utils";

/** An item as the tidy-up needs it, from the list's page. */
export interface TidyItem {
  id: string;
  title: string;
  quantity_needed: number;
  quantity_fulfilled: number;
  is_parent_purchased?: boolean | null;
  marked_gifted?: boolean | null;
  /** The owner's other lists it's on. Removing it here leaves it there. */
  otherLists?: string[];
}

/** What an action answers: anything with an `error` failed. */
type Result = unknown;

export interface GiftCheckInActions {
  show: (registryId: string) => Promise<Result>;
  dismiss: (registryId: string) => Promise<Result>;
  bought: (itemId: string, registryId: string) => Promise<Result>;
  remove: (itemId: string, registryId: string) => Promise<Result>;
  recordGift: RecordGiftAction;
}

const DEFAULT_ACTIONS: GiftCheckInActions = {
  show: showHiddenGifts,
  dismiss: dismissGiftCheckIn,
  bought: (itemId, registryId) => toggleParentPurchased(itemId, registryId, true, { addTax: true }),
  remove: deleteRegistryItem,
  recordGift,
};

function errorOf(result: Result): string | null {
  if (!result || typeof result !== "object" || !("error" in result)) return null;
  const { error } = result as { error?: unknown };
  return typeof error === "string" && error ? error : null;
}

/**
 * The gift check-in (src/lib/gift-checkin.ts), above the items on a list's
 * page while its owner hides what's been reserved from themselves. It asks
 * whether to see what's been reserved so far. After "Show gifts", the page
 * reloads with those gifts, and the card asks what the owner got, bought
 * themselves or doesn't want anymore, one item at a time. It stays until
 * Done, even though the page's data no longer says it's due. The phone app's
 * list screen has the same card.
 */
export function GiftCheckInCard({
  registryId,
  due,
  items,
  revealedCount,
  giftsHref,
  actions = DEFAULT_ACTIONS,
  startTidying = false,
  className,
}: {
  registryId: string;
  /** The page's data says to ask (giftCheckInDue). */
  due: boolean;
  /** The list's items, as the page has them. */
  items: TidyItem[];
  /** Gifts the owner sees now (revealInfo.revealedCount). */
  revealedCount: number;
  /** Gift activity, where the owner sees who gave what. */
  giftsHref: string;
  /** Stories pass stand-ins so nothing is saved. */
  actions?: GiftCheckInActions;
  /** Opens on the tidy-up, for stories. */
  startTidying?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [stage, setStage] = useState<"ask" | "tidy" | "closed">(startTidying ? "tidy" : "ask");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [marking, setMarking] = useState<TidyItem | null>(null);
  const [removing, setRemoving] = useState<TidyItem | null>(null);

  if (stage === "closed" || (stage === "ask" && !due)) return null;

  async function run(key: string, action: () => Promise<Result>, after?: () => void) {
    setBusy(key);
    setError("");
    const result = await answerFrom(action());
    setBusy(null);
    const message = errorOf(result);
    if (message) {
      setError(message);
      return false;
    }
    after?.();
    router.refresh();
    return true;
  }

  if (stage === "ask") {
    return (
      <section
        aria-labelledby="gift-check-in-title"
        className={cn("flex items-start gap-3 rounded-2xl border border-secondary bg-primary p-4", className)}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-mint-50 dark:bg-mint-400/10">
          <EyeOff aria-hidden="true" className="size-4.5 text-mint-700 dark:text-mint-300" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 id="gift-check-in-title" className="text-md font-semibold text-primary">
            {CHECK_IN_TEXT.title}
          </h3>
          <p className="mt-0.5 text-sm text-secondary">{CHECK_IN_TEXT.body}</p>
          {error && (
            <p role="alert" className="mt-2 text-sm text-error-primary">
              {error}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={busy !== null}
              onClick={() => run("show", () => actions.show(registryId), () => setStage("tidy"))}
            >
              {busy === "show" ? "Showing..." : CHECK_IN_TEXT.show}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy !== null}
              onClick={() => run("later", () => actions.dismiss(registryId), () => setStage("closed"))}
            >
              {CHECK_IN_TEXT.later}
            </Button>
          </div>
        </div>
      </section>
    );
  }

  const open = items.filter(isOpenToTidy);
  const revealed = tidyUpRevealedText(revealedCount);

  return (
    <section
      aria-labelledby="tidy-up-title"
      className={cn("rounded-2xl border border-secondary bg-primary px-5 pt-4 pb-3", className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="tidy-up-title" className="text-md font-semibold text-primary">
          {TIDY_UP_TEXT.title}
        </h3>
        <Button type="button" size="sm" variant="outline" onClick={() => setStage("closed")}>
          {TIDY_UP_TEXT.done}
        </Button>
      </div>
      {revealed && (
        <p className="mt-1 text-sm text-secondary">
          {revealed}{" "}
          <Link href={giftsHref} className="font-medium text-brand-tertiary hover:underline">
            See who gave what
          </Link>
        </p>
      )}
      <p className="mt-1 text-sm text-secondary">{open.length > 0 ? TIDY_UP_TEXT.body : TIDY_UP_TEXT.empty}</p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-error-primary">
          {error}
        </p>
      )}
      {open.length > 0 && (
        <ul className="mt-2 divide-y divide-secondary">
          {open.map((item) => (
            <li key={item.id} className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
              <span className="min-w-0 flex-1 basis-40 text-sm text-primary">{item.title}</span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy !== null}
                  aria-label={`${TIDY_UP_TEXT.gifted}: ${item.title}`}
                  onClick={() => setMarking(item)}
                >
                  {TIDY_UP_TEXT.gifted}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy !== null}
                  aria-label={`${TIDY_UP_TEXT.bought}: ${item.title}`}
                  onClick={() => run(`bought:${item.id}`, () => actions.bought(item.id, registryId))}
                >
                  {busy === `bought:${item.id}` ? "Saving..." : TIDY_UP_TEXT.bought}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy !== null}
                  aria-label={`${TIDY_UP_TEXT.remove}: ${item.title}`}
                  onClick={() => setRemoving(item)}
                >
                  {TIDY_UP_TEXT.remove}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {marking && (
        <MarkGiftedDialog
          open
          onOpenChange={(next) => {
            if (!next) {
              setMarking(null);
              router.refresh();
            }
          }}
          item={marking}
          registryId={registryId}
          left={leftToMarkGifted(marking, [])}
          action={actions.recordGift}
        />
      )}
      <ConfirmDeleteDialog
        open={removing !== null}
        onOpenChange={(next) => {
          if (!next) setRemoving(null);
        }}
        title={
          removing?.otherLists?.length ? `Remove "${removing.title}" from this list?` : `Delete "${removing?.title ?? ""}"?`
        }
        description={
          removing?.otherLists?.length
            ? "It stays on your other lists."
            : removing && removing.quantity_fulfilled > 0
              ? "Its gifts go with it, and each giver gets an email. This cannot be undone."
              : "This cannot be undone."
        }
        phrase={null}
        confirmLabel={removing?.otherLists?.length ? "Remove from list" : "Delete item"}
        working={busy === "remove"}
        error={busy === null && removing ? error : undefined}
        onConfirm={() => {
          if (!removing) return;
          const item = removing;
          void run("remove", () => actions.remove(item.id, registryId), () => setRemoving(null));
        }}
      />
    </section>
  );
}
