"use client";

import { Bell, MessageSquareText, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { EventGuest } from "@/lib/events";
import type { GuestTodos as Todos } from "@/lib/guest-table";
import { cx } from "@/lib/utils/cx";

function people(count: number, one: string, many: string) {
  return count === 1 ? one : `${count} ${many}`;
}

/** Names as buttons that open each guest's details, at most `max`, then "and 3 more". */
function Names({ guests, onOpen, max = 4 }: { guests: EventGuest[]; onOpen?: (id: string) => void; max?: number }) {
  const shown = guests.slice(0, max);
  const rest = guests.length - shown.length;
  return (
    <p className="text-sm text-secondary">
      {shown.map((guest, i) => (
        <span key={guest.id}>
          {i > 0 && (i === shown.length - 1 && rest === 0 ? " and " : ", ")}
          {onOpen ? (
            <button
              type="button"
              onClick={() => onOpen(guest.id)}
              className="cursor-pointer font-medium text-primary underline decoration-border-primary underline-offset-2 hover:decoration-current"
            >
              {guest.name}
            </button>
          ) : (
            <span className="font-medium text-primary">{guest.name}</span>
          )}
        </span>
      ))}
      {rest > 0 && ` and ${rest} more`}
    </p>
  );
}

function Todo({
  title,
  tone = "plain",
  children,
  actions,
}: {
  title: string;
  tone?: "plain" | "error";
  children: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <li
      className={cx(
        "flex flex-col gap-2 rounded-xl border p-4",
        tone === "error" ? "border-error_subtle bg-error-primary" : "border-secondary bg-primary",
      )}
    >
      <h3 className={cx("font-semibold", tone === "error" ? "text-error-primary" : "text-primary")}>{title}</h3>
      {children}
      {actions && <div className="mt-auto flex flex-wrap gap-2 pt-1">{actions}</div>}
    </li>
  );
}

/**
 * "Needs you" above the guest list: who hasn't been invited, emails that
 * bounced, who hasn't replied and who was invited in person or by mail, each
 * with what fixes it (guestTodos in src/lib/guest-table.ts). Nothing shows
 * when nothing needs the host.
 */
export function GuestTodos({
  todos,
  textCount,
  onSendInvitations,
  onText,
  onRemind,
  onOpen,
}: {
  todos: Todos<EventGuest>;
  /** Guests "Text N" walks through (textQueue): anyone with a number not invited yet. */
  textCount: number;
  onSendInvitations: () => void;
  onText: () => void;
  onRemind: () => void;
  onOpen: (guestId: string) => void;
}) {
  const notSent = [...todos.toEmail, ...todos.toText, ...todos.noWay];
  const any = notSent.length + todos.bounced.length + todos.remind.length + todos.offline.length > 0;
  if (!any) return null;
  return (
    <section aria-labelledby="guest-todos-heading" className="flex flex-col gap-3">
      <h2 id="guest-todos-heading" className="text-lg font-semibold">
        Needs you
      </h2>
      <ul className="grid gap-3 md:grid-cols-2">
        {notSent.length > 0 && (
          <Todo
            title={people(notSent.length, "1 guest hasn't been invited", "guests haven't been invited")}
            actions={
              <>
                {todos.toEmail.length > 0 && (
                  <Button onClick={onSendInvitations}>
                    <span className="inline-flex items-center gap-1.5">
                      <Send className="size-4" />
                      Send invitations
                    </span>
                  </Button>
                )}
                {textCount > 0 && (
                  <Button variant={todos.toEmail.length > 0 ? "outline" : "default"} onClick={onText}>
                    <span className="inline-flex items-center gap-1.5">
                      <MessageSquareText className="size-4" />
                      Text {textCount}
                    </span>
                  </Button>
                )}
              </>
            }
          >
            <Names guests={notSent} onOpen={onOpen} />
            {todos.noWay.length > 0 && (
              <p className="text-sm text-tertiary">
                {todos.noWay.length === 1 ? "1 has" : `${todos.noWay.length} have`} no email or phone. Copy their link from
                their details.
              </p>
            )}
          </Todo>
        )}
        {todos.bounced.length > 0 && (
          <Todo tone="error" title={people(todos.bounced.length, "1 email bounced", "emails bounced")}>
            <Names guests={todos.bounced} onOpen={onOpen} />
            <p className="text-sm text-tertiary">Fix the address in their details, then send it again.</p>
          </Todo>
        )}
        {todos.remind.length > 0 && (
          <Todo
            title={people(todos.remind.length, "1 guest hasn't replied", "guests haven't replied")}
            actions={
              <Button variant="outline" onClick={onRemind}>
                <span className="inline-flex items-center gap-1.5">
                  <Bell className="size-4" />
                  Remind {todos.remind.length}
                </span>
              </Button>
            }
          >
            <Names guests={todos.remind} onOpen={onOpen} />
          </Todo>
        )}
        {todos.offline.length > 0 && (
          <Todo title={people(todos.offline.length, "1 invited in person or by mail", "invited in person or by mail")}>
            <Names guests={todos.offline} onOpen={onOpen} />
            <p className="text-sm text-tertiary">Set their answer when they tell you.</p>
          </Todo>
        )}
      </ul>
    </section>
  );
}
