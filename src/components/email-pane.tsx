"use client";

// What an email looks like before it goes out. Every dialog or form that
// sends an email someone chose to send shows one of these (see "Emails" in
// .claude/rules/emails.md): WithEmailPreview puts the email beside a form
// whose words go in it, and PreviewEmailButton opens it from a form whose
// email has set words. Both draw it with the template the server sends.

import { useState, type ReactNode } from "react";
import { Eye, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmailFrame } from "@/components/email-frame";
import { SegmentedControl } from "@/components/segmented-control";
import { cx } from "@/lib/utils/cx";

export interface PreviewedEmail {
  subject: string;
  /** From a template in src/lib/email-templates.ts or event-email-templates.ts. */
  html: string;
  /** The name it comes from: "Maya via Regibee". */
  from: string;
  /** Who gets it: a name, an address or "12 guests". */
  to?: string | null;
}

/**
 * The email: who it's from and to, its subject, then the email itself. With
 * `fill`, the email is as tall as the room there is, in a flex column.
 */
export function EmailPane({ email, className, fill = false }: { email: PreviewedEmail; className?: string; fill?: boolean }) {
  return (
    <div className={cx("flex min-w-0 flex-col gap-2", fill && "min-h-0 flex-1")}>
      <div className="rounded-xl bg-secondary px-3 py-2 text-sm">
        <p className="truncate text-tertiary">
          From <span className="font-medium text-secondary">{email.from}</span>
          {email.to && (
            <>
              {" "}
              to <span className="font-medium text-secondary">{email.to}</span>
            </>
          )}
        </p>
        <p className="truncate font-medium text-primary">{email.subject}</p>
      </div>
      <EmailFrame html={email.html} className={fill ? "min-h-0 flex-1" : (className ?? "h-[26rem]")} />
    </div>
  );
}

/** Takes the same room as EmailPane, while the email loads or when it couldn't. */
function EmailPanePlaceholder({ state }: { state: "loading" | "failed" }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {/* Two lines of text high, like the sender and subject. */}
      <div aria-hidden="true" className="rounded-xl bg-secondary px-3 py-2 text-sm">
        <p>&nbsp;</p>
        <p>&nbsp;</p>
      </div>
      <div className="flex h-[26rem] items-center justify-center rounded-xl border border-secondary p-4 text-sm text-tertiary">
        <p role="status" className="inline-flex items-center gap-2">
          {state === "loading" && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
          {state === "loading" ? "Loading preview…" : "The preview didn't load."}
        </p>
      </div>
    </div>
  );
}

/**
 * A form with its email beside it, for a "wide" dialog. On a smaller screen,
 * Edit and Preview switch between the two. With no email to show, it's only
 * the form. Put the send button after this, so it shows with either one.
 *
 * When the email comes from the server, pass "loading" until it arrives and
 * "failed" if it doesn't. Both keep the email's room. With null instead, the
 * dialog grows when the email arrives and moves the buttons, and a click at
 * that moment is lost.
 */
export function WithEmailPreview({
  email,
  children,
  className,
}: {
  email: PreviewedEmail | "loading" | "failed" | null;
  children: ReactNode;
  /** For the column with the form. */
  className?: string;
}) {
  const [view, setView] = useState<"edit" | "preview">("edit");
  const preview = email !== null && view === "preview";
  return (
    <>
      {email && (
        <SegmentedControl
          label="Show"
          hideLabel
          className="lg:hidden"
          value={view}
          onChange={setView}
          options={[
            { value: "edit", label: "Edit" },
            { value: "preview", label: "Preview" },
          ]}
        />
      )}
      <div className={cx("grid gap-6", email && "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]")}>
        <div className={cx("flex min-w-0 flex-col gap-4", preview && "max-lg:hidden", className)}>{children}</div>
        {email && (
          <div className={cx("min-w-0", !preview && "max-lg:hidden")}>
            {typeof email === "string" ? <EmailPanePlaceholder state={email} /> : <EmailPane email={email} />}
          </div>
        )}
      </div>
    </>
  );
}

/** What an action in src/lib/actions/email-previews.ts hands back. */
export type LoadEmail = () => Promise<{ error: string } | ({ error: null } & PreviewedEmail)>;

/** What the event's host page knows about who its emails come from and what they're about. */
export interface EventEmailAbout {
  hostName: string;
  eventTitle: string;
  /** "Saturday, March 14, 2026", when the event has a date. */
  eventDate: string | null;
}

/**
 * Opens the email a form is about to send, for emails with set words, like
 * an invitation to co-host. `email` is the email, or a function that asks the
 * server for it when the page doesn't have what it says.
 */
export function PreviewEmailButton({
  email,
  to,
  className,
}: {
  email: PreviewedEmail | LoadEmail;
  /** Who gets it, when `email` doesn't say. */
  to?: string | null;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState<PreviewedEmail | null>(null);
  const [error, setError] = useState("");
  const shown = typeof email === "function" ? loaded : email;

  const show = async () => {
    setError("");
    if (typeof email === "function") {
      setLoading(true);
      const result = await email().catch(() => ({ error: "The preview didn't load. Try again." }) as const);
      setLoading(false);
      if (result.error !== null) {
        setError(result.error);
        return;
      }
      setLoaded(result);
    }
    setOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={show}
        disabled={loading}
        className={cx(
          "inline-flex cursor-pointer items-center gap-1.5 self-start text-sm font-medium text-brand-tertiary hover:underline max-sm:min-h-11",
          className,
        )}
      >
        {loading ? (
          <Loader2 aria-hidden="true" className="size-4 animate-spin" />
        ) : (
          <Eye aria-hidden="true" className="size-4" />
        )}
        Preview email
      </button>
      {error && (
        <p role="alert" className="text-sm text-error-primary">
          {error}
        </p>
      )}
      <Dialog open={open && shown !== null} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Email preview</DialogTitle>
          </DialogHeader>
          {shown && <EmailPane email={{ ...shown, to: shown.to ?? to }} className="h-[32rem] max-sm:h-[60dvh]" />}
        </DialogContent>
      </Dialog>
    </>
  );
}
