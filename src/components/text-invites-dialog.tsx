"use client";

import { useState } from "react";
import { Check, Copy, MessageSquareText } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatPhone, smsLink, smsPlatform, textInviteMessage } from "@/lib/text-invites";

export interface TextableGuest {
  id: string;
  name: string;
  phone: string;
}

type ActionResult = { error: string | null };

/**
 * "Text invitations": steps through the guests who have a number and haven't
 * been invited, one at a time. Each step opens the host's messaging app with
 * the guest's own RSVP link (src/lib/text-invites.ts). Regibee sends nothing,
 * and can't tell whether the text went, so the host says so before the guest
 * counts as invited.
 */
export function TextInvitesDialog({
  open,
  onClose,
  guests,
  eventTitle,
  hostedBy,
  linkFor,
  markTexted,
  initialStep = "open",
}: {
  open: boolean;
  /** Called when the dialog closes, with how many guests were marked invited. */
  onClose: (texted: number) => void;
  /** The guests to text, taken when the dialog opened, so the list doesn't shift under the host. */
  guests: TextableGuest[];
  eventTitle: string;
  hostedBy: string | null;
  linkFor: (guestId: string) => string;
  markTexted: (guestId: string) => Promise<ActionResult>;
  /** Stories start on the question asked after Messages opened. */
  initialStep?: "open" | "confirm";
}) {
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState<"open" | "confirm">(initialStep);
  const [texted, setTexted] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const guest = guests[index] ?? null;
  const body = guest ? textInviteMessage({ eventTitle, hostName: hostedBy, url: linkFor(guest.id) }) : "";
  const href = guest
    ? smsLink(guest.phone, body, smsPlatform(typeof navigator !== "undefined" ? navigator.userAgent : ""))
    : "";

  const next = () => {
    setIndex((i) => i + 1);
    setStep("open");
    setError("");
    setCopied(false);
  };

  const sent = async () => {
    if (!guest) return;
    setSaving(true);
    const result = await markTexted(guest.id);
    setSaving(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setTexted((n) => n + 1);
    next();
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(body);
      setCopied(true);
    } catch {
      setError("Couldn't copy. Select the text above instead.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose(texted)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Text invitations</DialogTitle>
          <DialogDescription>
            {guest
              ? `${index + 1} of ${guests.length}. Each text goes from your own phone.`
              : `Done. ${texted === 1 ? "1 guest" : `${texted} guests`} marked as invited.`}
          </DialogDescription>
        </DialogHeader>

        {guest && (
          <div className="flex flex-col gap-4">
            <div>
              <p className="font-semibold text-primary">{guest.name}</p>
              <p className="text-sm text-tertiary">{formatPhone(guest.phone)}</p>
            </div>
            <p className="rounded-lg bg-secondary p-3 text-sm break-words text-secondary select-all">{body}</p>
            {step === "confirm" && (
              <p className="font-medium text-primary" role="status">
                Did you send it to {guest.name}?
              </p>
            )}
            {error && <p className="text-sm text-error-primary">{error}</p>}
          </div>
        )}

        <DialogFooter>
          {!guest ? (
            <Button onClick={() => onClose(texted)}>Done</Button>
          ) : step === "open" ? (
            <>
              <Button variant="ghost" onClick={next}>
                Skip
              </Button>
              <Button variant="outline" onClick={copy}>
                <span className="inline-flex items-center gap-1.5">
                  {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                  {copied ? "Copied" : "Copy text"}
                </span>
              </Button>
              {/* A plain link styled as a button: Button's asChild drops onClick
                  from links, and this click is how the dialog knows to ask
                  whether the text went. */}
              <a href={href} onClick={() => setStep("confirm")} className={buttonVariants()}>
                <span className="inline-flex items-center gap-1.5">
                  <MessageSquareText className="size-4" />
                  Open Messages
                </span>
              </a>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => setStep("open")} disabled={saving}>
                Not yet
              </Button>
              <Button onClick={sent} disabled={saving}>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="size-4" />
                  {saving ? "Saving…" : "Sent"}
                </span>
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
