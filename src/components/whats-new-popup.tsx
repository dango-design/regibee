"use client";

import { useEffect, useState } from "react";
import { CalendarHeart, ClipboardCheck, Eye, Gift, Lightbulb, Moon, Palette, Puzzle, Smartphone, Tag, Users, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  UPDATES,
  newestUpdateDate,
  popupUpdates,
  unseenUpdates,
  type Update,
  type UpdateIcon,
} from "@/lib/whats-new";

// The What's new box. The signed-in layout shows it once, after a new update
// lands in src/lib/whats-new.ts. Closing it, any way, saves the newest update's
// date in the browser, so it stays closed until the next one.

/** The browser's localStorage key for the newest update someone closed the box on. */
const SEEN_KEY = "regibee_updates_seen";

const ICONS: Record<UpdateIcon, LucideIcon> = {
  extension: Puzzle,
  event: CalendarHeart,
  phone: Smartphone,
  exchange: Gift,
  palette: Palette,
  moon: Moon,
  price: Tag,
  checklist: ClipboardCheck,
  friends: Users,
  idea: Lightbulb,
  eye: Eye,
};

function readSeen(): string | null {
  try {
    return window.localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
}

function saveSeen(date: string) {
  try {
    window.localStorage.setItem(SEEN_KEY, date);
  } catch {
    // Storage is off (some private windows). The box may show again.
  }
}

/** Shows the box once to an account that hasn't seen the newest updates. */
export function WhatsNewPopup({ joinedAt }: { joinedAt: string | null }) {
  const [updates, setUpdates] = useState<Update[]>([]);
  const [open, setOpen] = useState(false);

  // localStorage only exists in the browser, so this waits for the page to load.
  useEffect(() => {
    const unseen = unseenUpdates(UPDATES, readSeen(), joinedAt);
    const newest = newestUpdateDate(UPDATES);
    if (unseen.length === 0) {
      // A new account starts with nothing to catch up on.
      if (newest && readSeen() !== newest) saveSeen(newest);
      return;
    }
    setUpdates(unseen);
    setOpen(true);
  }, [joinedAt]);

  const close = () => {
    const newest = newestUpdateDate(UPDATES);
    if (newest) saveSeen(newest);
    setOpen(false);
  };

  return <WhatsNewDialog updates={updates} open={open} onClose={close} />;
}

/** The box itself, with the newest few updates. */
export function WhatsNewDialog({ updates, open, onClose }: { updates: Update[]; open: boolean; onClose: () => void }) {
  const { big, small } = popupUpdates(updates);
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-h-[calc(100dvh-4rem)] sm:overflow-y-auto sm:overscroll-contain">
        <DialogHeader>
          <DialogTitle>What&apos;s new</DialogTitle>
        </DialogHeader>

        {big.length > 0 && (
          <ul className="flex flex-col gap-4">
            {big.map((u) => {
              const Icon = ICONS[u.icon ?? "extension"];
              return (
                <li key={`${u.date}-${u.title}`} className="flex gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-secondary text-fg-brand-secondary">
                    <Icon aria-hidden="true" className="h-[18px] w-[18px]" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-primary">{u.title}</p>
                    {u.body && <p className="mt-0.5 text-sm text-secondary">{u.body}</p>}
                    {u.link && (
                      <a
                        href={u.link.href}
                        className="mt-1 inline-block rounded-sm text-sm font-semibold text-brand-tertiary underline-offset-4 outline-focus-ring hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                      >
                        {u.link.label}
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {small.length > 0 && (
          <div className="border-t border-secondary pt-4">
            <p className="text-sm font-semibold text-primary">Also new</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-secondary marker:text-quaternary">
              {small.map((u) => (
                <li key={`${u.date}-${u.title}`}>{u.title}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Sticky, so "Got it" stays in view while the updates scroll, on a
            phone and on a short laptop screen. DialogFooter's own sticky only
            covers phones; the sm: classes match DialogContent's p-6. */}
        <DialogFooter
          sticky
          className="sm:sticky sm:-bottom-6 sm:z-10 sm:-mx-6 sm:-mb-6 sm:border-t sm:border-secondary sm:bg-primary sm:px-6 sm:py-4"
        >
          <Button onClick={onClose}>Got it</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
