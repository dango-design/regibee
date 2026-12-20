"use client";

// Activity and game ideas for an event with a ready-made plan, opened from the
// Schedule and Supplies parts of the Planning tab. Adding one puts what it takes
// on the plan.

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ReadyActivity } from "@/lib/ready-plan";

export const ACTIVITY_KINDS: { kind: ReadyActivity["kind"]; label: string }[] = [
  { kind: "easy", label: "Easygoing" },
  { kind: "game", label: "Games" },
];

export const activityLength = (activity: ReadyActivity) => (activity.minutes > 0 ? `${activity.minutes} min` : "all party");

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
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Activity ideas</DialogTitle>
          <DialogDescription>
            Adding one puts what it takes on your supplies, counted for {people} {people === 1 ? "person" : "people"}.
          </DialogDescription>
        </DialogHeader>
        {ACTIVITY_KINDS.map(({ kind, label }) => (
          <section key={kind} aria-label={label}>
            <h3 className="text-sm font-semibold text-secondary">{label}</h3>
            <ul className="flex flex-col divide-y divide-secondary">
              {activities.filter((activity) => activity.kind === kind).map((activity) => {
                const isAdded = added.includes(activity.id);
                return (
                  <li key={activity.id} className="flex items-start gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-primary">
                        {activity.name}
                        <span className="font-normal text-tertiary"> · {activityLength(activity)}</span>
                      </p>
                      <p className="text-sm text-secondary">{activity.about}</p>
                      <p className="text-sm text-tertiary">
                        {activity
                          .needs(people)
                          .map((need) => `${need.quantity === null ? "" : `${need.quantity} `}${need.label.toLowerCase()}`)
                          .join(", ")}
                      </p>
                    </div>
                    <Button
                      variant={isAdded ? "ghost" : "outline"}
                      disabled={isAdded}
                      aria-label={isAdded ? `${activity.name} is added` : `Add ${activity.name}`}
                      onClick={() => onAdd(activity.id)}
                    >
                      {isAdded ? "Added" : "Add"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </DialogContent>
    </Dialog>
  );
}
