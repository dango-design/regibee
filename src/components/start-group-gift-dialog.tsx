"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DollarSign } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ItemPhotoPanel } from "@/components/item-image";
import { answerFrom } from "@/lib/action-answer";
import { startGroupGift } from "@/lib/actions/group-gifts";
import { formatPrice } from "@/lib/money";
import { PAYBACK_NOTE_MAX, groupGiftPath, parseGroupGiftAmount } from "@/lib/group-gifts";

export interface StartGroupGiftDialogProps {
  /** The list it's started from. */
  registryId: string;
  item: { id: string; title: string; price: number | null; image_url?: string | null };
  /** Whose list it is, like "Dorothy". */
  recipientName: string;
  /** Starting one needs an account. Signed-out visitors are asked to sign in. */
  signedIn: boolean;
  /** Where signing in comes back to: the list's page. */
  returnTo: string;
  /** The event the viewer came from. Its guests see the group gift on their invitation. */
  eventTitle?: string | null;
  /** Stories and the demo pass their own. */
  action?: typeof startGroupGift;
  /** Where the new group gift's page lives. The demo passes "/demo". */
  basePath?: string;
  /** The gift dialog's "Start a group gift" opens it. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * A group gift on an item: reserve it in your name and collect money from
 * friends from a link you share. The money comes to whoever starts it, and
 * they buy it.
 */
export function StartGroupGiftDialog({
  registryId,
  item,
  recipientName,
  signedIn,
  returnTo,
  eventTitle,
  action = startGroupGift,
  basePath = "",
  open,
  onOpenChange,
}: StartGroupGiftDialogProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [goal, setGoal] = useState(item.price ? String(item.price) : "");
  const [payback, setPayback] = useState("");

  async function submit() {
    if (goal.trim() && parseGroupGiftAmount(goal) === null) {
      setError("Enter the total to collect, like 120.");
      return;
    }
    setPending(true);
    setError("");
    const result = await answerFrom(
      action({
        registryId,
        itemId: item.id,
        goalAmount: goal.trim() || null,
        paybackNote: payback,
      }),
      "The group gift may have been started. Reload the page to check before you try again.",
    );
    if (result.error !== undefined) {
      setError(result.error);
      setPending(false);
      return;
    }
    router.push(groupGiftPath(result.token, basePath));
  }

  const loginHref = `/login?redirect=${encodeURIComponent(returnTo)}`;
  const signupHref = `/signup?redirect=${encodeURIComponent(returnTo)}`;

  return (
      <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
        <DialogContent>
          <DialogHeader className="pr-8">
            <DialogTitle>Go in on it together</DialogTitle>
            <DialogDescription>
              You reserve the {item.title}
              {item.price ? ` (${formatPrice(item.price)})` : ""}, friends chip in and pay you back, and you buy it.{" "}
              {recipientName} won&apos;t see who chipped in.
            </DialogDescription>
          </DialogHeader>
          <ItemPhotoPanel imageUrl={item.image_url} title={item.title} />

          {signedIn ? (
            <form
              noValidate
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              <Input
                label="Total to collect"
                icon={DollarSign}
                inputMode="decimal"
                placeholder="120"
                value={goal}
                onChange={setGoal}
                isInvalid={Boolean(error) && goal.trim() !== "" && parseGroupGiftAmount(goal) === null}
                hint="Usually the price. Optional."
              />
              <Input
                label="How should people pay you back?"
                placeholder="Venmo @your-name"
                maxLength={PAYBACK_NOTE_MAX}
                value={payback}
                onChange={setPayback}
                hint="Regibee doesn't handle the money."
              />
              {eventTitle && (
                <p className="text-sm text-tertiary">
                  Guests of {eventTitle} see it on their invitation and can chip in.
                </p>
              )}
              {error && (
                <p role="alert" className="text-sm text-error-primary">
                  {error}
                </p>
              )}
              <DialogFooter sticky>
                <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={pending}>
                  {pending ? "Starting..." : "Start group gift"}
                </Button>
              </DialogFooter>
            </form>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-secondary">
                Sign in to start one. Friends who chip in don&apos;t need an account.
              </p>
              <DialogFooter sticky>
                <Link href={signupHref} className={buttonVariants({ variant: "outline" })}>
                  Create an account
                </Link>
                <Link href={loginHref} className={buttonVariants()}>
                  Sign in
                </Link>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
  );
}
