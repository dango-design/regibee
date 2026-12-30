"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { answerFrom } from "@/lib/action-answer";
import { cx } from "@/lib/utils/cx";

/** The copy Regibee kept of a sent email, as one guest got it. */
export interface SavedEmail {
  subject: string;
  /** "Maya via Regibee" */
  from: string;
  html: string;
}

/** One person an email went to, and how it went for them. */
export interface EmailRecipient {
  id: string;
  name: string;
  /** "May have opened", "Delivered", "Bounced". Nothing when Regibee doesn't track it. */
  result?: string | null;
  /** Shown in red. */
  bad?: boolean;
}

export interface SentEmail {
  subject: string;
  /** The line under the subject: "Invitation". */
  kind: string;
  /** The name it came from: "Maya via Regibee". */
  from: string;
  /** "Sent Dec 6, 3:14 PM" */
  when: string;
  recipients: EmailRecipient[];
  /** For recipients with no names to show: "Everyone going · 12 guests". */
  recipientsNote?: string | null;
  /** Anything else about it, like where it shows on the invitation. */
  notes?: string[];
  /**
   * The email drawn from the event as it is now, or null when only its words
   * were kept. With `openSaved`, it shows only when there's no copy.
   */
  html: string | null;
  /** Its words, when there's no email to show. */
  body?: string | null;
  /** Loads the copy Regibee kept. `email` is null for one from before copies were kept. */
  openSaved?: () => Promise<{ error: null; email: SavedEmail | null } | { error: string }>;
}

/**
 * Links open in a new tab, as they'd leave a mail app. One with nowhere to go
 * can't be clicked: a guest's own link in a copy from before copies had the
 * plain one, or any in the demo.
 */
const NO_LINK = 'href="#"';
const OPEN_LINKS = `<base target="_blank"><style>a[${NO_LINK}]{pointer-events:none}</style>`;
const PLAIN_LINKS = "Links to the invitation open it as anyone with the link sees it, not as the guest.";
const LINKS_NOT_KEPT = "Some links weren't kept with this email, so they don't open.";

const REDRAWN = "Sent before Regibee kept copies of emails, so it shows the event's details as they are now.";
const NOT_LOADED = "The email as it was sent didn't load. This one shows the event's details as they are now.";

/** The email to show: the copy once it's here, or the drawn one with a note that says so. "loading" until then. */
function useSavedCopy(email: SentEmail | null): SentEmail | "loading" | null {
  const [answer, setAnswer] = useState<{ to: SentEmail; saved: SavedEmail | null; failed: boolean } | null>(null);
  useEffect(() => {
    if (!email?.openSaved) return;
    let stale = false;
    void answerFrom(email.openSaved()).then((result) => {
      if (!stale) setAnswer({ to: email, saved: result.error === null ? (result.email ?? null) : null, failed: result.error !== null });
    });
    return () => {
      stale = true;
    };
  }, [email]);
  if (!email?.openSaved) return email;
  if (answer?.to !== email) return "loading";
  if (answer.saved) {
    const links = answer.saved.html.includes(NO_LINK) ? LINKS_NOT_KEPT : PLAIN_LINKS;
    return { ...email, ...answer.saved, notes: [...(email.notes ?? []), links] };
  }
  // Words alone don't change with the event, so they need no note.
  return email.html ? { ...email, notes: [...(email.notes ?? []), PLAIN_LINKS, answer.failed ? NOT_LOADED : REDRAWN] } : email;
}

/**
 * Who got the email, and how it went for each. The list is as tall as the
 * room its column has, and scrolls past that. The bottom fades while there are
 * more names below, since some browsers hide the scrollbar.
 */
function RecipientList({ recipients }: { recipients: EmailRecipient[] }) {
  const list = useRef<HTMLUListElement>(null);
  const [scrolls, setScrolls] = useState(false);
  const [moreBelow, setMoreBelow] = useState(false);

  const measure = () => {
    const el = list.current;
    if (!el) return;
    setScrolls(el.scrollHeight > el.clientHeight + 1);
    setMoreBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 1);
  };
  useEffect(() => {
    measure();
    const watcher = new ResizeObserver(measure);
    if (list.current) watcher.observe(list.current);
    return () => watcher.disconnect();
  }, [recipients.length]);

  return (
    <ul
      ref={list}
      onScroll={measure}
      aria-label="Recipients"
      // Lets the arrow keys scroll it.
      tabIndex={scrolls ? 0 : undefined}
      className={cx(
        "min-h-0 divide-y divide-secondary overflow-y-auto rounded-sm outline-focus-ring focus-visible:outline-2 max-lg:max-h-40",
        moreBelow && "mask-b-from-[calc(100%-3rem)]",
      )}
    >
      {recipients.map((person) => (
        <li key={person.id} className="flex items-baseline justify-between gap-3 py-1.5">
          <span className="min-w-0 font-medium break-words text-primary">{person.name}</span>
          {person.result && (
            <span className={cx("shrink-0", person.bad ? "text-error-primary" : "text-tertiary")}>{person.result}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** A click on a link leaves the keyboard in the email, where the dialog can't hear Escape. */
function closeOnEscape(frame: HTMLIFrameElement, onClose: () => void) {
  frame.contentDocument?.addEventListener("keydown", (event) => event.key === "Escape" && onClose());
}

/**
 * An email that went to guests, or will: the email itself, big enough to
 * read, with who it's from, who got it and how it went for each of them.
 */
export function SentEmailDialog({
  email: opened,
  onClose,
  children,
}: {
  /** The email to show, or null while closed. */
  email: SentEmail | null;
  onClose: () => void;
  /** Buttons under the details. */
  children?: ReactNode;
}) {
  const ready = useSavedCopy(opened);
  const email = ready === "loading" ? opened : ready;
  return (
    <Dialog open={email !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="wider" className="ph-no-capture">
        {email && (
          <>
            <DialogHeader>
              <DialogTitle>{email.subject}</DialogTitle>
              <DialogDescription>{`${email.kind} · ${email.when}`}</DialogDescription>
            </DialogHeader>
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
              {ready === "loading" ? (
                // As tall as the email, so the details beside it don't move.
                <div className="flex h-[70dvh] items-center justify-center rounded-xl border border-secondary text-sm text-tertiary max-lg:order-2">
                  <p role="status" className="inline-flex items-center gap-2">
                    <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                    Loading the email…
                  </p>
                </div>
              ) : email.html ? (
                <iframe
                  title="The email"
                  srcDoc={email.html + OPEN_LINKS}
                  // allow-same-origin lets closeOnEscape listen. Scripts stay off, since
                  // allow-scripts isn't there. Don't add it (see EmailFrame).
                  sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                  onLoad={(event) => closeOnEscape(event.currentTarget, onClose)}
                  className="h-[70dvh] w-full rounded-xl border border-secondary bg-white max-lg:order-2"
                />
              ) : (
                <p className="rounded-xl bg-secondary p-4 whitespace-pre-line text-primary max-lg:order-2">{email.body}</p>
              )}
              {/* No taller than the email beside it, so a long guest list scrolls in here. */}
              <dl className="flex flex-col gap-4 text-sm lg:max-h-[70dvh]">
                <div>
                  <dt className="text-tertiary">From</dt>
                  <dd className="mt-0.5 font-medium text-primary">{email.from}</dd>
                </div>
                <div className="flex min-h-0 flex-col">
                  <dt className="text-tertiary">To</dt>
                  {email.recipientsNote && <dd className="mt-0.5 font-medium text-primary">{email.recipientsNote}</dd>}
                  {email.recipients.length > 0 && (
                    <dd className="mt-1 flex min-h-0 flex-col">
                      <RecipientList recipients={email.recipients} />
                    </dd>
                  )}
                </div>
                {email.notes?.map((note) => (
                  <div key={note} className="text-tertiary">
                    {note}
                  </div>
                ))}
                {children}
              </dl>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
