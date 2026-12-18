"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cx } from "@/lib/utils/cx";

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
  /** The email as guests got it, or null when only its words were kept. */
  html: string | null;
  /** Its words, when there's no email to show. */
  body?: string | null;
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

/**
 * An email that went to guests, or will: the email itself, big enough to
 * read, with who it's from, who got it and how it went for each of them.
 */
export function SentEmailDialog({
  email,
  onClose,
  children,
}: {
  /** The email to show, or null while closed. */
  email: SentEmail | null;
  onClose: () => void;
  /** Buttons under the details. */
  children?: ReactNode;
}) {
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
              {email.html ? (
                <iframe
                  title="The email"
                  srcDoc={`${email.html}<style>a{pointer-events:none}</style>`}
                  sandbox=""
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
