"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Input } from "@/components/base/input/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { answerFrom } from "@/lib/action-answer";
import { planEventAgain } from "@/lib/actions/events";
import { planChoices, yearLater, type PlanAgainEvent, type PlanAgainOptions, type PlanPart } from "@/lib/plan-again";

export type PlanAction = (
  eventId: string,
  options: PlanAgainOptions,
) => Promise<{ error: string } | { error: null; id: string }>;

function localToday(): string {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
}

/**
 * "Plan it again": the new event's date, and what comes along from this one
 * (src/lib/plan-again.ts). It starts a year later with everything ticked. The
 * new event opens in its edit page.
 */
export function PlanAgainDialog({
  open,
  onOpenChange,
  eventId,
  event,
  planAction = planEventAgain,
  today,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  event: PlanAgainEvent;
  planAction?: PlanAction;
  /** Stories pass a fixed date. */
  today?: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {/* Mounted with the dialog, so each opening starts fresh. */}
        <PlanAgainForm eventId={eventId} event={event} planAction={planAction} today={today} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function PlanAgainForm({
  eventId,
  event,
  planAction,
  today,
  onClose,
}: {
  eventId: string;
  event: PlanAgainEvent;
  planAction: PlanAction;
  today?: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const choices = planChoices(event);
  const [date, setDate] = useState(() => yearLater(event.date, today ?? localToday()) ?? "");
  const [bring, setBring] = useState<Set<PlanPart>>(() => new Set(choices.map((c) => c.id)));
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWorking(true);
    setError("");
    const result = await answerFrom(
      planAction(eventId, {
        date: date || null,
        bring: choices.filter((c) => bring.has(c.id)).map((c) => c.id),
      }),
      "The event may have been made. Check your events before you try again.",
    );
    if (result.error !== null) {
      setError(result.error);
      setWorking(false);
      return;
    }
    router.push(`/dashboard/events/${result.id}/edit`);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle>Plan it again</DialogTitle>
        <DialogDescription>Makes a new event. No one is emailed.</DialogDescription>
      </DialogHeader>
      <Input label="New date (optional)" type="date" value={date} onChange={setDate} isDisabled={working} />
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-sm font-medium text-secondary">Bring along</legend>
        {choices.map((choice) => (
          <Checkbox
            key={choice.id}
            isSelected={bring.has(choice.id)}
            isDisabled={working}
            onChange={(on) =>
              setBring((was) => {
                const next = new Set(was);
                if (on) next.add(choice.id);
                else next.delete(choice.id);
                return next;
              })
            }
            label={choice.label}
            hint={choice.hint}
          />
        ))}
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-error-primary">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={working}>
          Cancel
        </Button>
        <Button type="submit" disabled={working}>
          <span className="inline-flex items-center gap-1.5">
            {working && <Loader2 className="size-4 animate-spin" />}
            Make the event
          </span>
        </Button>
      </DialogFooter>
    </form>
  );
}
