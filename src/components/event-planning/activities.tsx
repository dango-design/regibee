"use client";

// Activity and game ideas for an event with a ready-made plan, opened from the
// Schedule and Supplies parts of the Planning tab. Each has a picture and says
// what it is, and opens to how it goes. Adding one puts what it takes on the plan.

import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ReadyActivity } from "@/lib/ready-plan";
import { PlanPicture } from "./pictures";
import { HowItGoes, activityLength } from "./ready-parts";
import { TEXT_BUTTON } from "./shared";

const ACTIVITY_KINDS: { kind: ReadyActivity["kind"]; label: string }[] = [
  { kind: "easy", label: "Easygoing" },
  { kind: "game", label: "Games" },
];

export function ActivitiesDialog({
  open,
  onOpenChange,
  activities,
  people,
  added,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activities: ReadyActivity[];
  people: number;
  added: string[];
  onAdd: (id: string) => void;
}) {
  const [how, setHow] = useState<ReadyActivity | null>(null);
  const addButton = (activity: ReadyActivity) => {
    const isAdded = added.includes(activity.id);
    return (
      <Button variant={isAdded ? "ghost" : "outline"} disabled={isAdded} aria-label={isAdded ? `${activity.name} is added` : `Add ${activity.name}`} onClick={() => onAdd(activity.id)}>
        {isAdded ? "Added" : "Add"}
      </Button>
    );
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setHow(null);
        onOpenChange(next);
      }}
    >
      <DialogContent size="wide" className="sm:max-h-[calc(100dvh-4rem)] sm:overflow-y-auto">
        {how ? (
          <div className="flex flex-col gap-4">
            <button type="button" onClick={() => setHow(null)} className={`${TEXT_BUTTON} inline-flex items-center gap-1.5 self-start`}>
              <ArrowLeft aria-hidden="true" className="size-4" />
              All ideas
            </button>
            <div className="grid gap-5 sm:grid-cols-2">
              <PlanPicture name={how.picture} className="rounded-xl" />
              <div className="flex flex-col gap-3">
                <DialogTitle>{how.name}</DialogTitle>
                <p className="text-secondary">{how.about}</p>
                <HowItGoes activity={how} people={people} />
                <div>{addButton(how)}</div>
              </div>
            </div>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Activity ideas</DialogTitle>
              <DialogDescription>
                Adding one puts what it takes on your supplies, counted for {people} {people === 1 ? "person" : "people"}.
              </DialogDescription>
            </DialogHeader>
            {ACTIVITY_KINDS.map(({ kind, label }) => (
              <section key={kind} aria-label={label} className="flex flex-col gap-3">
                <h3 className="font-semibold text-primary">{label}</h3>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {activities
                    .filter((activity) => activity.kind === kind)
                    .map((activity) => (
                      <li key={activity.id} className="flex gap-3 rounded-xl border border-secondary p-2.5">
                        <PlanPicture name={activity.picture} className="h-17 w-24! shrink-0 rounded-lg" />
                        <div className="min-w-0 flex-1">
                          <p className="leading-snug font-medium text-primary">
                            {activity.name}
                            <span className="font-normal text-tertiary"> · {activityLength(activity)}</span>
                          </p>
                          <p className="text-sm text-secondary">{activity.about}</p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-3">
                            {addButton(activity)}
                            <button type="button" aria-label={`How ${activity.name} works`} onClick={() => setHow(activity)} className={TEXT_BUTTON}>
                              How it works
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                </ul>
              </section>
            ))}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
