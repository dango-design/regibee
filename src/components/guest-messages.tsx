"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Mail, Pencil, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { SelectField } from "@/components/base/select/select-field";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { deleteEventUpdate, editEventUpdate, sendEventMessage } from "@/lib/actions/event-messages";
import {
  MAX_MESSAGE_BODY_LENGTH,
  MAX_MESSAGE_SUBJECT_LENGTH,
  MESSAGE_AUDIENCES,
  showsOnInvitation,
  type EventMessage,
  type MessageAudience,
} from "@/lib/event-updates";
import { sortTags, type GuestTag } from "@/lib/guest-tags";

type SendAction = (
  eventId: string,
  input: { audience: MessageAudience; subject: string; body: string; tagId?: string | null },
) => Promise<{ error: string | null; sent?: number; posted?: boolean }>;

type EditAction = (
  eventId: string,
  messageId: string,
  input: { subject?: string; body: string },
) => Promise<{ error: string | null }>;

type DeleteAction = (eventId: string, messageId: string) => Promise<{ error: string | null }>;

const KIND_LABELS: Record<EventMessage["kind"], string> = {
  message: "Message",
  change: "New details",
  reminder: "Day-before reminder",
};

function formatSent(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export interface GuestMessagesProps {
  eventId: string;
  eventTitle: string;
  /** How many guests with an email each audience reaches now. */
  counts: Record<MessageAudience, number>;
  /** What was emailed to guests after the invitation, newest first. */
  messages: EventMessage[];
  /** Whether the day-before reminder is on. */
  remindDayBefore: boolean;
  /** Where Edit goes, to turn the reminder on or off. */
  editHref: string;
  /** The event's guest tags, to send to the guests with one (src/lib/guest-tags.ts). */
  tags?: GuestTag[];
  /** For each tag's id, how many guests with an email each audience reaches among those with the tag. */
  tagCounts?: Record<string, Record<MessageAudience, number>>;
  sendAction?: SendAction;
  editAction?: EditAction;
  deleteAction?: DeleteAction;
}

/**
 * Telling guests things after the invitation: "Message everyone going", and a
 * list of what went out, including the automatic emails about a new date, time
 * or place and the day-before reminder. Messages and changes also show on the
 * invitation, so a message can go out with nobody to email. The host can edit
 * or delete the ones on the invitation. The emails stay as they were sent.
 */
export function GuestMessages({
  eventId,
  eventTitle,
  counts,
  messages,
  remindDayBefore,
  editHref,
  tags = [],
  tagCounts = {},
  sendAction = sendEventMessage,
  editAction = editEventUpdate,
  deleteAction = deleteEventUpdate,
}: GuestMessagesProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [audience, setAudience] = useState<MessageAudience>("going");
  // A tag narrows the audience to the guests who have it. "" is everyone.
  const [chosenTagId, setTagId] = useState("");
  const tag = tags.find((t) => t.id === chosenTagId) ?? null;
  const shownCounts = tag ? (tagCounts[tag.id] ?? ({} as Record<MessageAudience, number>)) : counts;
  const reach = shownCounts[audience] ?? 0;
  const [subject, setSubject] = useState(`About ${eventTitle}`.slice(0, MAX_MESSAGE_SUBJECT_LENGTH));
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  // The update being edited or deleted, kept while its dialog closes.
  const [editing, setEditing] = useState<EventMessage | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editSubject, setEditSubject] = useState("");
  const [editBody, setEditBody] = useState("");
  const [deleting, setDeleting] = useState<EventMessage | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [working, setWorking] = useState(false);
  const [changeError, setChangeError] = useState("");

  const startEdit = (message: EventMessage) => {
    setEditing(message);
    setEditSubject(message.subject);
    setEditBody(message.body ?? "");
    setChangeError("");
    setEditOpen(true);
  };

  const saveEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    setWorking(true);
    setChangeError("");
    const result = await editAction(
      eventId,
      editing.id,
      editing.kind === "message" ? { subject: editSubject, body: editBody } : { body: editBody },
    );
    setWorking(false);
    if (result.error) {
      setChangeError(result.error);
      return;
    }
    toast.success("Update saved");
    setEditOpen(false);
    router.refresh();
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setWorking(true);
    setChangeError("");
    const result = await deleteAction(eventId, deleting.id);
    setWorking(false);
    if (result.error) {
      setChangeError(result.error);
      return;
    }
    toast.success("Update deleted");
    setDeleteOpen(false);
    router.refresh();
  };

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!body.trim()) {
      setError("Write your message.");
      return;
    }
    setSending(true);
    setError("");
    const result = await sendAction(eventId, { audience, subject, body, tagId: tag?.id ?? null });
    setSending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    const sentTo = `Sent to ${result.sent === 1 ? "1 guest" : `${result.sent} guests`}`;
    toast.success(
      result.posted === false ? sentTo : result.sent ? `${sentTo}, and posted on the invitation` : "Posted on the invitation",
    );
    setOpen(false);
    setBody("");
    router.refresh();
  };

  return (
    <Card className="py-0">
      <CardContent className="flex flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-primary">
            <Mail aria-hidden="true" className="size-4.5 text-brand-tertiary" />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <p className="font-medium text-primary">Messages to guests</p>
            <p className="text-sm text-tertiary">
              {remindDayBefore
                ? "Everyone going gets a reminder the day before. "
                : "The day-before reminder is off. "}
              <a href={editHref} className="font-medium text-brand-tertiary hover:underline">
                Change
              </a>
            </p>
          </div>
        </div>
        <Button variant="outline" onClick={() => setOpen(true)}>
          <span className="inline-flex items-center gap-1.5">
            <Send className="size-4" />
            Message everyone going
          </span>
        </Button>
        {messages.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-secondary pt-3">
            <p className="text-sm font-medium text-secondary">Sent</p>
            <ul className="flex flex-col gap-2">
              {messages.map((message) => (
                <li key={message.id} className="rounded-lg bg-secondary p-3">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium break-words text-primary">{message.subject}</p>
                      <p className="mt-0.5 text-sm text-tertiary">
                        {KIND_LABELS[message.kind]} · {formatSent(message.created_at)} ·{" "}
                        {message.tag_name ? `${message.tag_name} · ` : ""}
                        {message.recipients === 0 && message.kind !== "reminder"
                          ? "Invitation only"
                          : message.recipients === 1
                            ? "1 guest"
                            : `${message.recipients} guests`}
                      </p>
                    </div>
                    {showsOnInvitation(message) && (
                      <RowActionsMenu
                        label={`More actions for "${message.subject}"`}
                        className="-mt-1 -mr-1 max-sm:size-11"
                        actions={[
                          { id: "edit", label: "Edit", icon: Pencil },
                          { id: "delete", label: "Delete", icon: Trash2, destructive: true },
                        ]}
                        onAction={(id) => {
                          if (id === "edit") {
                            startEdit(message);
                          } else {
                            setDeleting(message);
                            setChangeError("");
                            setDeleteOpen(true);
                          }
                        }}
                      />
                    )}
                  </div>
                  {message.body?.trim() && (
                    <p className="mt-2 line-clamp-4 text-sm whitespace-pre-line text-secondary">{message.body}</p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Message guests</DialogTitle>
            <DialogDescription>
              {tag
                ? `It's emailed only to guests tagged ${tag.name}. It isn't posted on the invitation.`
                : "It's emailed to guests, and anyone with the invitation's link can see it there."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={send} className="flex flex-col gap-4">
            <SelectField
              label="Send to"
              value={audience}
              onChange={(value) => setAudience(value as MessageAudience)}
              options={(Object.keys(MESSAGE_AUDIENCES) as MessageAudience[]).map((value) => ({
                value,
                label: `${MESSAGE_AUDIENCES[value].label} (${shownCounts[value] ?? 0})`,
              }))}
            />
            {tags.length > 0 && (
              <SelectField
                label="Tagged"
                value={chosenTagId || "any"}
                onChange={(value) => setTagId(value === "any" ? "" : value)}
                options={[
                  { value: "any", label: "Any tag" },
                  ...sortTags(tags).map((t) => ({ value: t.id, label: t.name })),
                ]}
              />
            )}
            <Input
              label="Subject"
              value={subject}
              onChange={setSubject}
              maxLength={MAX_MESSAGE_SUBJECT_LENGTH}
              isRequired
            />
            <TextArea
              label="Message"
              value={body}
              onChange={setBody}
              rows={5}
              maxLength={MAX_MESSAGE_BODY_LENGTH}
              placeholder="Parking is behind the building. See you Saturday!"
              isRequired
            />
            {error && (
              <p role="alert" className="text-sm text-error-primary">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              {/* A message to a tag isn't posted, so it needs someone to email. */}
              <Button type="submit" disabled={sending || (tag !== null && reach === 0)}>
                <span className="inline-flex items-center gap-1.5">
                  {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                  {sending
                    ? "Sending…"
                    : reach === 0
                      ? tag
                        ? "Nobody to email"
                        : "Post on the invitation"
                      : `Send to ${reach === 1 ? "1 guest" : `${reach} guests`}`}
                </span>
              </Button>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={sending}>
                Cancel
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={editOpen} onOpenChange={(next) => !working && setEditOpen(next)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit update</DialogTitle>
            <DialogDescription>
              {editing && editing.recipients > 0
                ? "This changes the invitation. The email guests got stays the same."
                : "This changes the invitation."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveEdit} className="flex flex-col gap-4">
            {editing?.kind === "message" && (
              <Input
                label="Subject"
                value={editSubject}
                onChange={setEditSubject}
                maxLength={MAX_MESSAGE_SUBJECT_LENGTH}
                isRequired
              />
            )}
            <TextArea
              label={editing?.kind === "message" ? "Message" : "What changed"}
              value={editBody}
              onChange={setEditBody}
              rows={editing?.kind === "message" ? 5 : 3}
              maxLength={MAX_MESSAGE_BODY_LENGTH}
              isRequired
            />
            {changeError && (
              <p role="alert" className="text-sm text-error-primary">
                {changeError}
              </p>
            )}
            <div className="flex gap-2">
              <Button type="submit" disabled={working}>
                <span className="inline-flex items-center gap-1.5">
                  {working && <Loader2 className="size-4 animate-spin" />}
                  {working ? "Saving…" : "Save"}
                </span>
              </Button>
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)} disabled={working}>
                Cancel
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this update?"
        description={
          deleting && deleting.recipients > 0
            ? "It comes off the invitation. Guests keep the email they got."
            : "It comes off the invitation."
        }
        phrase={null}
        confirmLabel="Delete update"
        working={working}
        error={changeError || undefined}
        onConfirm={confirmDelete}
      />
    </Card>
  );
}
