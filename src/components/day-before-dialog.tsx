"use client";

// The reminder Regibee sends everyone going the day before, opened from the
// Messages tab's timeline. Its words are set, so each guest gets the event as
// it is that day and what they signed up for. The host can add a note.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TextArea } from "@/components/base/textarea/textarea";
import { WithEmailPreview } from "@/components/email-pane";
import { SITE_UPDATED_COPY, answerFrom } from "@/lib/action-answer";
import { dayBeforeReminderHtml } from "@/lib/email-templates";
import { MAX_DAY_BEFORE_NOTE_LENGTH, dayBeforeSubject } from "@/lib/event-updates";
import type { EventEmailDetails } from "@/lib/event-sends";
import { saveDayBeforeReminder } from "@/lib/actions/event-sends";

export function DayBeforeDialog({
  open,
  onOpenChange,
  eventId,
  note: saved,
  day,
  hostName,
  details,
  save = saveDayBeforeReminder,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  note: string | null;
  /** When it goes: "Fri, Mar 13". */
  day: string;
  hostName: string;
  details: EventEmailDetails;
  save?: (eventId: string, input: { note: string }) => Promise<{ error: string | null }>;
}) {
  const router = useRouter();
  const [note, setNote] = useState(saved ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    const result = await answerFrom(save(eventId, { note }), undefined, SITE_UPDATED_COPY);
    setSaving(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    toast.success("Reminder saved");
    onOpenChange(false);
    router.refresh();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent size="wide">
        <DialogHeader>
          <DialogTitle>Day-before reminder</DialogTitle>
          <DialogDescription>{`Everyone going gets it on ${day}.`}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <WithEmailPreview
            email={{
              subject: dayBeforeSubject(details.title),
              html: dayBeforeReminderHtml({ guestName: "Guest", hostName, event: details, rsvpUrl: "#", note }),
              from: `${hostName} via Regibee`,
              to: "everyone going",
            }}
          >
            <TextArea
              label="Your note"
              value={note}
              onChange={setNote}
              rows={5}
              maxLength={MAX_DAY_BEFORE_NOTE_LENGTH}
              placeholder="Parking is behind the building."
            />
          </WithEmailPreview>
          {error && (
            <p role="alert" className="text-sm text-error-primary">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit" disabled={saving}>
              <span className="inline-flex items-center gap-1.5">
                {saving && <Loader2 className="size-4 animate-spin" />}
                {saving ? "Saving…" : "Save"}
              </span>
            </Button>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
