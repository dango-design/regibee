"use client";

// The composer: the email a host sends to the guests they picked, with a
// preview of it as each guest gets it (src/lib/event-sends.ts). The guest
// list opens it with the guests chosen there, and the Messages tab opens it
// for a draft. Sending now waits a few seconds so the host can undo it
// (startUndoableSend); sending later saves it for the hourly job.

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, ChevronDown, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { SelectField } from "@/components/base/select/select-field";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { EmailPane } from "@/components/email-pane";
import { SegmentedControl } from "@/components/segmented-control";
import { eventInvitationHtml } from "@/lib/email-templates";
import { familyEmails } from "@/lib/event-updates";
import {
  MAX_SEND_FROM_LENGTH,
  MAX_SEND_MESSAGE_LENGTH,
  MAX_SEND_SUBJECT_LENGTH,
  SEND_KINDS,
  cleanSendContent,
  defaultSendContent,
  defaultSendSubject,
  greetingName,
  sendAudience,
  sendFromName,
  sendKindLabel,
  sendTimeProblem,
  sendWordFields,
  setSendLine,
  showsSendLine,
  skippedLines,
  switchSendKind,
  type SendContent,
  type SendKind,
  type SendLine,
  type SendWordField,
} from "@/lib/event-sends";
import { SEND_UNDO_SECONDS } from "@/lib/send-undo";
import type { EventGuest } from "@/lib/events";
import type { SendSetup } from "@/lib/events-page-types";
import {
  cancelEventSend,
  deliverEventSend,
  saveSendDraft,
  sendEventEmail,
  sendTestEmail,
} from "@/lib/actions/event-sends";
import { cx } from "@/lib/utils/cx";

type ActionResult = { error: string | null };

export interface SendActions {
  send: (
    eventId: string,
    input: { kind: SendKind; content: SendContent; guestIds: string[]; sendAt?: string | null; draftId?: string | null },
  ) => Promise<ActionResult & { sendId?: string; sendAt?: string; guests?: number; emails?: number }>;
  deliver: (
    eventId: string,
    sendId: string,
  ) => Promise<ActionResult & { sent?: number; emails?: number; waiting?: boolean; problem?: string | null }>;
  cancel: (eventId: string, sendId: string, opts?: { undo?: boolean }) => Promise<ActionResult>;
  saveDraft: (
    eventId: string,
    input: { draftId?: string | null; kind: SendKind; content: SendContent; guestIds: string[] },
  ) => Promise<ActionResult & { sendId?: string }>;
  sendTest: (
    eventId: string,
    input: { kind: SendKind; content: SendContent; to: string },
  ) => Promise<ActionResult & { to?: string }>;
}

const DEFAULT_ACTIONS: SendActions = {
  send: sendEventEmail,
  deliver: deliverEventSend,
  cancel: cancelEventSend,
  saveDraft: saveSendDraft,
  sendTest: sendTestEmail,
};

/** What the composer opens with. */
export interface ComposerStart {
  kind: SendKind;
  /** Empty to write the email first: the composer then offers every guest, with nobody picked. */
  guestIds: string[];
  /** A draft's content, or the content to start from. */
  content?: SendContent | null;
  /** The draft being opened, which the send replaces. */
  draftId?: string | null;
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many.replace("#", String(n)));

/** "3 invitations", "3 save the dates" or "3 reminders", for the toasts. */
function kindCount(kind: SendKind, n: number): string {
  if (kind === "save_the_date") return plural(n, "1 save the date", "# save the dates");
  if (kind === "reminder") return plural(n, "1 reminder", "# reminders");
  return plural(n, "1 invitation", "# invitations");
}

/**
 * Sends after the undo wait: a toast with Undo, then the delivery. It runs
 * outside the composer, so closing the dialog doesn't stop it. If the page
 * closes during the wait, the hourly job sends it later.
 */
export function startUndoableSend(opts: {
  eventId: string;
  sendId: string;
  kind: SendKind;
  guests: number;
  actions: Pick<SendActions, "deliver" | "cancel">;
  onDone: () => void;
}) {
  const { eventId, sendId, kind, guests, actions, onDone } = opts;
  let undone = false;
  const toastId = toast(`Sending ${kindCount(kind, guests)}…`, {
    duration: SEND_UNDO_SECONDS * 1000,
    action: {
      label: "Undo",
      onClick: async () => {
        undone = true;
        clearTimeout(timer);
        const result = await actions.cancel(eventId, sendId, { undo: true });
        if (result.error) toast.error(result.error);
        else toast.success("Undone. Nothing was sent.");
        onDone();
      },
    },
  });
  const timer = setTimeout(async () => {
    if (undone) return;
    toast.dismiss(toastId);
    const result = await actions.deliver(eventId, sendId);
    if (result.error) toast.error(result.error);
    else if (result.waiting) toast.success("It'll go out within the hour.");
    else if (result.problem) toast.error(result.problem);
    else toast.success(`Sent ${kindCount(kind, result.sent ?? 0)}`);
    onDone();
  }, SEND_UNDO_SECONDS * 1000 + 300);
}

/** Tomorrow's date where the host is, as YYYY-MM-DD, for the "Later" field. */
function tomorrow(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const HOURS = Array.from({ length: 18 }, (_, i) => i + 6).map((h) => ({
  value: String(h),
  label: `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`,
}));

/** The time the host picked, in their own time zone, as an ISO time. */
function laterTime(date: string, hour: string): string {
  const at = new Date(`${date}T${hour.padStart(2, "0")}:00:00`);
  return Number.isFinite(at.getTime()) ? at.toISOString() : "";
}

export function formatSendTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function EventSendComposer({
  open,
  onOpenChange,
  eventId,
  guests,
  setup,
  start,
  latest = {},
  replyToEmail,
  actions: overrides,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  /** The event's guests, as the host's page has them. */
  guests: EventGuest[];
  setup: SendSetup;
  start: ComposerStart;
  /** The latest content of each kind the host sent, to start the next one from. */
  latest?: Partial<Record<SendKind, SendContent>>;
  replyToEmail: string | null;
  actions?: Partial<SendActions>;
}) {
  const router = useRouter();
  const actions = { ...DEFAULT_ACTIONS, ...overrides };
  const { context } = setup;
  const startContent = (kind: SendKind, content?: SendContent | null) =>
    cleanSendContent(content ?? latest[kind] ?? defaultSendContent(kind, context), kind, context);

  const [kind, setKind] = useState<SendKind>(start.kind);
  const [content, setContent] = useState<SendContent>(() => startContent(start.kind, start.content));
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(start.guestIds));
  const [showGuests, setShowGuests] = useState(start.guestIds.length === 0);
  const [showWords, setShowWords] = useState(false);
  const [when, setWhen] = useState<"now" | "later">("now");
  const [date, setDate] = useState(tomorrow);
  const [hour, setHour] = useState("9");
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [busy, setBusy] = useState<"send" | "draft" | "test" | null>(null);
  const [error, setError] = useState("");
  const [testing, setTesting] = useState(false);
  const [testTo, setTestTo] = useState(replyToEmail ?? "");

  const set = <K extends keyof SendContent>(key: K, value: SendContent[K]) => setContent((c) => ({ ...c, [key]: value }));

  const setWord = (id: SendWordField["id"], value: string) =>
    setContent((c) => (id === "button" ? { ...c, button: value } : { ...c, words: { ...c.words, [id]: value } }));

  const setLine = (line: SendLine, on: boolean) => setContent((c) => setSendLine(c, line, on));

  const picked = start.guestIds.length > 0 ? guests.filter((g) => start.guestIds.includes(g.id)) : guests;
  const included = picked.filter((g) => chosen.has(g.id));
  const audience = sendAudience(kind, included, undefined, guests);
  // One email per address. A guest with none, like a kid, is reached through
  // their family (familyEmails). An address the host isn't shown still counts.
  const countable = (list: EventGuest[]) => list.map((g) => (g.email_hidden && !g.email ? { ...g, email: "private" } : g));
  const emails = familyEmails(countable(audience.send), countable(guests)).length;
  const already =
    kind === "invitation"
      ? audience.send.filter((g) => g.invited_at).length
      : kind === "save_the_date"
        ? audience.send.filter((g) => g.save_the_date_at).length
        : 0;
  const skipped = skippedLines(audience.skipped);
  const saveTheDate = kind === "save_the_date";

  // The email as the first guest it goes to gets it.
  const sample = audience.send[0] ?? included[0] ?? null;
  const html = useMemo(
    () =>
      eventInvitationHtml({
        guestName: sample?.name ?? "Guest",
        hostName: setup.hostName,
        event: setup.details,
        rsvpUrl: "#",
        send: {
          kind,
          // Cleaned the way the server does it, so this is the email that goes out.
          content: cleanSendContent(content, kind, setup.context),
          greeting: sample ? greetingName(sample.name) : "Alex",
          designUrl: setup.designUrl,
          gifts: setup.gifts,
          colors: setup.colors,
        },
      }),
    [kind, content, sample, setup],
  );
  const subject = content.subject.trim() || defaultSendSubject(kind, setup.details.title);
  const fromName = sendFromName(content, setup.hostName);
  const wordFields = sendWordFields(kind, content, {
    hostName: setup.hostName,
    event: setup.details,
    gifts: setup.gifts,
    context,
  });

  const pickKind = (next: SendKind) => {
    setKind(next);
    // The look carries over; the words start again for the new kind.
    const fresh = startContent(next);
    setContent((current) => cleanSendContent(switchSendKind(current, fresh), next, context));
  };

  const sendAt = when === "later" ? laterTime(date, hour) : null;
  const timeProblem = sendAt !== null ? sendTimeProblem(sendAt) : null;

  const send = async () => {
    if (timeProblem) {
      setError(timeProblem);
      return;
    }
    setBusy("send");
    setError("");
    const result = await actions.send(eventId, {
      kind,
      content,
      guestIds: included.map((g) => g.id),
      sendAt,
      draftId: start.draftId ?? null,
    });
    setBusy(null);
    if (result.error || !result.sendId) {
      setError(result.error ?? "Something went wrong. Try again.");
      return;
    }
    onOpenChange(false);
    if (sendAt) {
      toast.success(`Scheduled for ${formatSendTime(sendAt)}`);
      router.refresh();
      return;
    }
    startUndoableSend({
      eventId,
      sendId: result.sendId,
      kind,
      guests: result.guests ?? audience.send.length,
      actions,
      onDone: () => router.refresh(),
    });
  };

  const saveDraft = async () => {
    setBusy("draft");
    setError("");
    const result = await actions.saveDraft(eventId, {
      draftId: start.draftId ?? null,
      kind,
      content,
      guestIds: included.map((g) => g.id),
    });
    setBusy(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    onOpenChange(false);
    toast.success("Saved as a draft, in Messages");
    router.refresh();
  };

  const sendTest = async () => {
    setBusy("test");
    setError("");
    const result = await actions.sendTest(eventId, { kind, content, to: testTo.trim() });
    setBusy(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    setTesting(false);
    toast.success(`Sent a test to ${result.to}`);
  };

  const count = audience.send.length;
  const sendLabel =
    when === "later"
      ? "Schedule"
      : `Send ${sendKindLabel(kind).toLowerCase()}${count > 0 ? ` to ${plural(count, "1 guest", "# guests")}` : ""}`;

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent size="wide" className="lg:grid-cols-1">
        <DialogHeader>
          <DialogTitle>Email guests</DialogTitle>
          <DialogDescription>
            {count === 0 ? "No one gets" : plural(count, "1 guest gets", "# guests get")} this
            {count === 0 ? " yet" : ""}
            {emails !== count ? ` (${plural(emails, "1 email", "# emails")})` : ""}.
            {replyToEmail ? ` Replies go to ${replyToEmail}.` : ""}
          </DialogDescription>
        </DialogHeader>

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

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          {/* The choices */}
          <div className={cx("flex min-w-0 flex-col gap-4", view === "preview" && "max-lg:hidden")}>
            <SegmentedControl
              label="What to send"
              value={kind}
              onChange={pickKind}
              options={SEND_KINDS.map((k) => ({ value: k.id, label: k.label }))}
            />

            {picked.length > 0 && (
              <div className="rounded-xl border border-secondary p-3 text-sm">
                <button
                  type="button"
                  onClick={() => setShowGuests(!showGuests)}
                  aria-expanded={showGuests}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 text-left font-medium text-primary max-sm:min-h-11"
                >
                  <span>
                    To {plural(count, "1 guest", "# guests")}
                    {already > 0 && (
                      <span className="font-normal text-tertiary">
                        {" "}
                        · {plural(already, "1 already got one", "# already got one")}
                      </span>
                    )}
                  </span>
                  <ChevronDown aria-hidden="true" className={cx("size-4 shrink-0 transition", showGuests && "rotate-180")} />
                </button>
                {showGuests && (
                  <ul className="mt-2 flex max-h-48 flex-col gap-1 overflow-y-auto">
                    {picked.map((g) => (
                      <li key={g.id}>
                        <Checkbox
                          size="sm"
                          label={g.name}
                          isSelected={chosen.has(g.id)}
                          onChange={(on) =>
                            setChosen((current) => {
                              const next = new Set(current);
                              if (on) next.add(g.id);
                              else next.delete(g.id);
                              return next;
                            })
                          }
                        />
                      </li>
                    ))}
                  </ul>
                )}
                {skipped.length > 0 && (
                  <ul className="mt-2 flex flex-col gap-0.5 text-tertiary">
                    {skipped.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <SegmentedControl
              label="Top of the email"
              value={content.hero}
              onChange={(hero) => set("hero", hero)}
              options={[
                { value: "design", label: "Your design" },
                ...(context.hasPicture ? [{ value: "picture" as const, label: "Your picture" }] : []),
                { value: "none", label: "None" },
              ]}
            />

            <Input
              label="From"
              value={content.from}
              onChange={(value) => set("from", value)}
              placeholder={setup.hostName}
              hint={`Guests see "${fromName} via Regibee".`}
              maxLength={MAX_SEND_FROM_LENGTH}
            />
            <Input
              label="Subject"
              value={content.subject}
              onChange={(value) => set("subject", value)}
              placeholder={defaultSendSubject(kind, setup.details.title)}
              maxLength={MAX_SEND_SUBJECT_LENGTH}
            />
            <TextArea
              label="Message"
              value={content.message}
              onChange={(value) => set("message", value)}
              rows={4}
              maxLength={MAX_SEND_MESSAGE_LENGTH}
            />

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-medium text-secondary">Show in the email</legend>
              <Checkbox size="sm" label="Their first name" isSelected={content.greeting} onChange={(on) => set("greeting", on)} />
              <Checkbox size="sm" label="Date, time and place" isSelected={content.details} onChange={(on) => set("details", on)} />
              {context.hasReplyBy && !saveTheDate && (
                <Checkbox
                  size="sm"
                  label={`"Please reply by ${setup.details.rsvpBy ?? ""}"`}
                  isSelected={content.replyBy}
                  onChange={(on) => set("replyBy", on)}
                />
              )}
              {context.hasGifts && !saveTheDate && (
                <Checkbox size="sm" label="Gift lists" isSelected={content.gifts} onChange={(on) => set("gifts", on)} />
              )}
              {setup.details.signup && !saveTheDate && (
                <Checkbox
                  size="sm"
                  label="Sign-ups"
                  isSelected={showsSendLine(content, "signup")}
                  onChange={(on) => setLine("signup", on)}
                />
              )}
              {setup.details.exchange && !saveTheDate && (
                <Checkbox
                  size="sm"
                  label="Gift exchange"
                  isSelected={showsSendLine(content, "exchange")}
                  onChange={(on) => setLine("exchange", on)}
                />
              )}
            </fieldset>

            <div className="rounded-xl border border-secondary p-3 text-sm">
              <button
                type="button"
                onClick={() => setShowWords(!showWords)}
                aria-expanded={showWords}
                className="flex w-full cursor-pointer items-center justify-between gap-2 text-left font-medium text-primary max-sm:min-h-11"
              >
                Change other words
                <ChevronDown aria-hidden="true" className={cx("size-4 shrink-0 transition", showWords && "rotate-180")} />
              </button>
              {showWords && (
                <div className="mt-3 flex flex-col gap-4">
                  {wordFields.map((field) => {
                    const Field = field.id === "closing" ? TextArea : Input;
                    const { line } = field;
                    return (
                      <div key={field.id} className="relative">
                        {field.shown ? (
                          <Field
                            label={field.label}
                            value={field.id === "button" ? content.button : content.words[field.id]}
                            onChange={(value: string) => setWord(field.id, value)}
                            placeholder={field.placeholder}
                            maxLength={field.maxLength}
                            hint={field.hint}
                          />
                        ) : (
                          <p className="pr-20 text-tertiary">
                            <span className="font-medium text-secondary">{field.label}</span> · Not in the email
                          </p>
                        )}
                        {/* The same button both ways, so it keeps the focus. */}
                        {line && (
                          <button
                            type="button"
                            onClick={() => setLine(line, !field.shown)}
                            aria-label={`${field.shown ? "Leave out" : "Add"}: ${field.label}`}
                            className="absolute -top-1 right-0 cursor-pointer rounded py-1 font-semibold text-brand-secondary underline-offset-2 outline-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                          >
                            {field.shown ? "Leave out" : "Add"}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-3">
              <SegmentedControl
                label="When"
                value={when}
                onChange={setWhen}
                options={[
                  { value: "now", label: "Now" },
                  { value: "later", label: "Later" },
                ]}
              />
              {when === "later" && (
                <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,8rem)] gap-3">
                  <Input label="Day" type="date" value={date} onChange={setDate} min={tomorrow()} />
                  <SelectField label="Time" value={hour} onChange={setHour} options={HOURS} />
                </div>
              )}
              {when === "later" && <p className="text-sm text-tertiary">It goes out within the hour after.</p>}
            </div>
          </div>

          {/* The email as a guest gets it */}
          <div className={cx("min-w-0 lg:sticky lg:top-0 lg:self-start", view === "edit" && "max-lg:hidden")}>
            <EmailPane
              email={{ subject, html, from: `${fromName} via Regibee`, to: sample?.name }}
              className="h-[34rem]"
            />
          </div>
        </div>

        {testing && (
          <form
            noValidate
            className="flex flex-col gap-2 rounded-xl border border-secondary p-3 sm:flex-row sm:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              if (busy === null && testTo.trim()) void sendTest();
            }}
          >
            <Input
              label="Send a test to"
              type="email"
              autoComplete="email"
              autoFocus
              // Selected, so typing another address replaces the host's own.
              onFocus={(e) => {
                const field = e.target as HTMLInputElement;
                field.select();
                field.form?.scrollIntoView({ block: "nearest" });
              }}
              value={testTo}
              onChange={setTestTo}
              maxLength={254}
              className="flex-1"
            />
            <Button type="submit" variant="outline" disabled={busy !== null || !testTo.trim()}>
              {busy === "test" ? "Sending…" : "Send test"}
            </Button>
          </form>
        )}
        {error && (
          <p role="alert" className="text-sm text-error-primary">
            {error}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => setTesting(!testing)} aria-expanded={testing} disabled={busy !== null}>
            Send a test
          </Button>
          <Button variant="outline" onClick={saveDraft} disabled={busy !== null}>
            {busy === "draft" ? "Saving…" : "Save draft"}
          </Button>
          <Button onClick={send} disabled={busy !== null || count === 0}>
            <span className="inline-flex items-center gap-1.5">
              {busy === "send" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : when === "later" ? (
                <CalendarClock className="size-4" />
              ) : (
                <Send className="size-4" />
              )}
              {sendLabel}
            </span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
