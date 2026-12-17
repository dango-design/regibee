"use client";

import { useEffect, useState } from "react";
import { Heart, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TextArea } from "@/components/base/textarea/textarea";
import { WithEmailPreview, type PreviewedEmail } from "@/components/email-pane";
import { SITE_UPDATED_COPY, answerFrom } from "@/lib/action-answer";
import { previewGiftThanks } from "@/lib/actions/email-previews";
import { sendGiftThanks } from "@/lib/actions/gift-thanks";
import { giftThanksHtml } from "@/lib/email-templates";
import { MAX_THANKS_LENGTH, canThankGift, cleanThanks, thanksLine, type GiftThanks, type ThankableGift } from "@/lib/gift-thanks";
import { formatGiftDate } from "@/lib/gifts";
import { cx } from "@/lib/utils/cx";

// Thanking someone for a gift (src/lib/gift-thanks.ts), for the people who
// manage its list: the button on a gift, the dialog it opens, and the
// thank-you once it's sent. The app's are in mobile/src/components/gift-thanks.tsx.

/** A gift with what the dialog and the line need. */
export interface GiftWithThanks extends ThankableGift {
  id: string;
  buyer_name: string;
  message: string | null;
  thanks?: GiftThanks | null;
}

/** Server actions can't run in Storybook, so stories pass their own. */
export interface ThanksActions {
  send: typeof sendGiftThanks;
  preview: typeof previewGiftThanks;
}

const THANKS_ACTIONS: ThanksActions = { send: sendGiftThanks, preview: previewGiftThanks };

/** The thank-you, once it's sent. For its giver too, on Saved → Given. */
export function GiftThanksLine({ thanks, className }: { thanks: GiftThanks; className?: string }) {
  return (
    <div className={cx("flex items-start gap-2 text-sm", className)}>
      <span aria-hidden="true">❤️</span>
      <div className="min-w-0 flex-1">
        <p className="text-tertiary">
          <span className="font-medium text-secondary">{thanksLine(thanks)}</span> ·{" "}
          {/* The server draws the day in UTC, which can be a day off from the browser's. */}
          <span suppressHydrationWarning className="whitespace-nowrap">{formatGiftDate(thanks.created_at)}</span>
        </p>
        {thanks.body && <p className="break-words whitespace-pre-line text-secondary">{thanks.body}</p>}
      </div>
    </div>
  );
}

/** The button on a gift that can be thanked and hasn't been. */
export function SayThanksButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <Button type="button" variant="outline" size="sm" onClick={onClick} aria-label={`Say thanks to ${name}`}>
      <span className="inline-flex items-center gap-1.5">
        <Heart aria-hidden="true" className="size-4" />
        Say thanks
      </span>
    </Button>
  );
}

/** A gift's thank-you, or the button to send one, with its dialog. Nothing for a gift that can't be thanked. */
export function GiftThanksRow({
  gift,
  registryId,
  readOnly = false,
  actions,
}: {
  gift: GiftWithThanks;
  registryId: string;
  readOnly?: boolean;
  actions?: ThanksActions;
}) {
  const [open, setOpen] = useState(false);
  if (gift.thanks) return <GiftThanksLine thanks={gift.thanks} />;
  if (readOnly || !canThankGift(gift)) return null;
  return (
    <div>
      <SayThanksButton name={gift.buyer_name} onClick={() => setOpen(true)} />
      <SayThanksDialog open={open} onClose={() => setOpen(false)} gift={gift} registryId={registryId} actions={actions} />
    </div>
  );
}

type Preview = Awaited<ReturnType<typeof previewGiftThanks>>;

/** Writes a thank-you, with the email beside it. Put this outside any form. */
export function SayThanksDialog({
  open,
  onClose,
  gift,
  registryId,
  actions = THANKS_ACTIONS,
}: {
  open: boolean;
  onClose: () => void;
  gift: Pick<GiftWithThanks, "id" | "buyer_name" | "message">;
  registryId: string;
  actions?: ThanksActions;
}) {
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  // The server knows who the email is from and the list it names. After
  // that, the page draws the email again as the words change.
  const [preview, setPreview] = useState<Preview | null>(null);
  const load = actions.preview;
  useEffect(() => {
    if (!open) return;
    let stale = false;
    load(gift.id, registryId, {})
      .then((result) => !stale && setPreview(result))
      // Sending still works without the preview.
      .catch(() => !stale && setPreview({ error: "The preview didn't load." }));
    return () => {
      stale = true;
    };
  }, [open, gift.id, registryId, load]);

  const cleaned = cleanThanks(body);
  const email: PreviewedEmail | "loading" | "failed" =
    preview === null
      ? "loading"
      : preview.error !== null
        ? "failed"
        : {
            from: preview.from,
            to: preview.to,
            subject: preview.subject,
            html: giftThanksHtml({ ...preview.parts, body: "body" in cleaned ? cleaned.body : body }),
          };

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setError("");
    const result = await answerFrom(
      actions.send(gift.id, registryId, { body }),
      "Your thanks may have been sent. Reload the page to check before you try again.",
      SITE_UPDATED_COPY,
    );
    setSending(false);
    if (result.error !== null) {
      setError(result.error);
      return;
    }
    setBody("");
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !sending && onClose()}>
      <DialogContent size="wide" showCloseButton={false}>
        <form onSubmit={send} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Thank {gift.buyer_name}</DialogTitle>
          </DialogHeader>
          <WithEmailPreview email={email}>
            {gift.message && (
              <p className="rounded-lg bg-secondary p-3 text-sm break-words whitespace-pre-line text-secondary">
                &ldquo;{gift.message}&rdquo;
              </p>
            )}
            <TextArea
              label="Message (optional)"
              value={body}
              onChange={(value) => {
                setBody(value);
                setError("");
              }}
              rows={5}
              maxLength={MAX_THANKS_LENGTH}
              placeholder="Thank you so much! We love it."
              hint="Leave it empty to send just a ❤️."
            />
          </WithEmailPreview>
          {error && (
            <p role="alert" className="text-sm text-error-primary">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={sending} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={sending}>
              <span className="inline-flex items-center gap-1.5">
                {sending && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
                {sending ? "Sending…" : "Send"}
              </span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
