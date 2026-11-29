"use client";

import { ExternalLink, Link2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { storeNameForLink } from "@/components/add-item-dialog";
import type { ChecklistItem } from "@/lib/checklist-data";
import { pickTitle, type ChecklistPick, type ChecklistPicks } from "@/lib/checklist-picks";

// What "Add to registry" opens for a checklist entry with picks
// (src/lib/checklist-picks.ts), in place of "Have a specific crib in mind?".
// A pick opens the add item dialog with its link, so the page is read as if
// the owner had pasted it. The phone app's version is
// mobile/src/app/registry/[id]/checklist-picks.tsx.

export interface ChecklistPicksDialogProps {
  entry: ChecklistItem;
  picks: ChecklistPicks;
  onOpenChange: (open: boolean) => void;
  onPick: (pick: ChecklistPick) => void;
  /** Opens the add item dialog with no link, for a product that isn't a pick. */
  onOther: () => void;
  /** Adds the entry with no product, so guests choose one. */
  onGuestsChoose: () => void;
}

export function ChecklistPicksDialog({ entry, picks, onOpenChange, onPick, onOther, onGuestsChoose }: ChecklistPicksDialogProps) {
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{entry.name}</DialogTitle>
        </DialogHeader>

        <section aria-labelledby="picks-think-about">
          <h3 id="picks-think-about" className="text-sm font-semibold text-primary">
            Think about
          </h3>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-secondary">
            {picks.thinkAbout.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="picks-popular">
          <h3 id="picks-popular" className="text-sm font-semibold text-primary">
            Popular picks
          </h3>
          <ul className="mt-2 space-y-2">
            {picks.picks.map((pick) => {
              const title = pickTitle(pick);
              const store = storeNameForLink(pick.url);
              return (
                <li key={pick.url} className="flex items-center gap-3 rounded-lg p-3 ring-1 ring-secondary ring-inset">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium break-words text-primary">{title}</p>
                    <p className="mt-0.5 text-xs text-tertiary">{pick.goodFor}</p>
                    <a
                      href={pick.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${title}, ${pick.price} at ${store} (opens in a new tab)`}
                      className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-secondary outline-focus-ring hover:text-primary focus-visible:outline-2 max-sm:min-h-8"
                    >
                      {pick.price} at {store}
                      <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                    </a>
                  </div>
                  <Button size="sm" variant="secondary" className="shrink-0" aria-label={`Add ${title}`} onClick={() => onPick(pick)}>
                    <span className="inline-flex items-center gap-1">
                      <Plus className="h-3 w-3 shrink-0" />
                      Add
                    </span>
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>

        <DialogFooter className="flex-col-reverse gap-2 sm:flex-row">
          <Button type="button" variant="outline" onClick={onGuestsChoose}>
            Let guests choose
          </Button>
          <Button type="button" variant="outline" onClick={onOther}>
            <span className="inline-flex items-center gap-1.5">
              <Link2 className="h-4 w-4 shrink-0" />
              Add a different one
            </span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
