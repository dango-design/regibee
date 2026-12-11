"use client";

import { useEffect, useState } from "react";
import { CalendarClock } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { SECTION_SCROLL_MARGIN, SectionTitle } from "@/components/section-nav";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ChoiceList, SaveNote, useSaveStatus } from "@/components/setting-row";
import { updateReservationPrivacy } from "@/lib/actions/registry";
import { loadGiftVisibility, setGiftVisibility } from "@/lib/actions/gift-visibility";
import {
  eventHoldText,
  GIFT_VISIBILITIES,
  GIFT_VISIBILITY_TEXT,
  giftVisibility,
  type GiftVisibility,
  type GiftVisibilityState,
  type ReservationPrivacy,
} from "@/lib/gifts";

type SaveAction = (
  registryId: string,
  input: { hide: boolean; forChild: boolean },
) => Promise<{ error?: string; success?: true }>;

type LevelAction = typeof setGiftVisibility;
type LoadAction = typeof loadGiftVisibility;

/**
 * The registry settings card for how much the owner sees of what's been
 * reserved (GiftVisibility in src/lib/gifts.ts) and "I keep this list for my
 * child". Only the owner can change them, and each saves as soon as it's
 * picked. Co-managers see what the owner chose.
 *
 * While an event that hides gifts holds the list
 * (src/lib/event-holds-server.ts), the card says which and until when, and
 * choosing to see gifts asks first: the event's hosts are emailed. The phone
 * app's Settings screen does the same.
 */
export function ReservationPrivacyCard({
  registryId,
  isOwner,
  isPersonal,
  privacy,
  hold: givenHold,
  saveAction = updateReservationPrivacy,
  levelAction = setGiftVisibility,
  loadAction = loadGiftVisibility,
  onSaved,
}: {
  registryId: string;
  isOwner: boolean;
  /** A personal list, not a baby registry. Only personal lists can be kept for a child. */
  isPersonal: boolean;
  privacy: ReservationPrivacy;
  /** Events holding the list. Stories pass it; the page loads it. */
  hold?: GiftVisibilityState["hold"];
  /** Saves "for my child". Stories pass a stand-in. */
  saveAction?: SaveAction;
  /** Saves the level. Stories pass a stand-in. */
  levelAction?: LevelAction;
  /** Loads the events holding the list. Stories pass a stand-in. */
  loadAction?: LoadAction;
  /** Called after a save, so the page can show or hide what depends on it. */
  onSaved?: (input: { hide: boolean; forChild: boolean }) => void;
}) {
  const [level, setLevel] = useState<GiftVisibility>(giftVisibility(privacy));
  const [forChild, setForChild] = useState(Boolean(privacy.for_child));
  const [hold, setHold] = useState<GiftVisibilityState["hold"]>(givenHold ?? null);
  const [asking, setAsking] = useState<GiftVisibility | null>(null);
  const save = useSaveStatus();

  // The events holding the list come from the server, like the rest of the page.
  useEffect(() => {
    if (givenHold !== undefined) return;
    let live = true;
    void loadAction(registryId).then((result) => {
      if (live && "state" in result) setHold(result.state.hold);
    });
    return () => {
      live = false;
    };
  }, [givenHold, loadAction, registryId]);

  async function saveLevel(next: GiftVisibility, confirmed = false) {
    const before = level;
    setLevel(next);
    let needsConfirm = false;
    const ok = await save.run(async () => {
      const result = await levelAction(registryId, next, { confirmed });
      if ("needsConfirm" in result) {
        needsConfirm = true;
        return { success: true as const };
      }
      return "error" in result ? { error: result.error } : { success: true as const };
    });
    if (!ok || needsConfirm) {
      setLevel(before);
      if (needsConfirm) setAsking(next);
      return;
    }
    if (hold) setHold({ ...hold, overridden: next !== "hidden" });
    onSaved?.({ hide: next !== "full", forChild });
  }

  function choose(next: GiftVisibility) {
    if (next === level) return;
    // During an event, seeing gifts asks first.
    if (hold && next !== "hidden" && !hold.overridden) {
      setAsking(next);
      return;
    }
    void saveLevel(next, Boolean(hold?.overridden));
  }

  async function changeForChild(value: boolean) {
    const before = forChild;
    setForChild(value);
    // A list kept for a child always shows what's been reserved.
    const input = { hide: value ? false : level !== "full", forChild: value };
    const ok = await save.run(() => saveAction(registryId, input));
    if (!ok) {
      setForChild(before);
      return;
    }
    if (value) {
      setLevel("full");
      setHold(null);
    }
    onSaved?.(input);
  }

  const text = hold ? eventHoldText(hold.events, hold.before) : null;
  const ownerLevel = giftVisibility(privacy);

  return (
    // A section of the registry's settings page, which links to it as #reservations.
    <Card id="reservations" className={SECTION_SCROLL_MARGIN}>
      <CardHeader>
        <SectionTitle sectionId="reservations">What&apos;s been reserved</SectionTitle>
      </CardHeader>
      <CardContent>
        {isOwner ? (
          <div className="space-y-4">
            <p className="text-sm text-secondary">What you see. Guests and co-managers always see it all.</p>
            {text && (
              <p className="flex items-start gap-2 rounded-lg bg-secondary p-3 text-sm text-secondary">
                <CalendarClock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-tertiary" />
                <span>{hold?.overridden ? `You chose to see gifts during ${hold.events.map((e) => e.title).join(" and ")}.` : text.line}</span>
              </p>
            )}
            <ChoiceList
              label="What you see of what's been reserved"
              choices={GIFT_VISIBILITIES.map((value) => ({
                value,
                label: GIFT_VISIBILITY_TEXT[value].label,
                description: GIFT_VISIBILITY_TEXT[value].hint,
              }))}
              value={forChild ? "full" : level}
              onChoose={choose}
              disabled={forChild || save.saving}
            />
            {isPersonal && (
              <Checkbox
                isSelected={forChild}
                isDisabled={save.saving}
                onChange={(value) => void changeForChild(value)}
                label="I keep this list for my child"
                hint="You always see what's reserved, even during an event."
              />
            )}
            <SaveNote status={save.status} error={save.error} />
          </div>
        ) : (
          <p className="text-sm text-secondary">
            {ownerLevel === "full"
              ? "Everyone who manages this list sees what's been reserved."
              : ownerLevel === "gifted"
                ? "The owner sees what's taken, but not who gave it. You see it all."
                : "The owner hides what's reserved from themselves. You still see it and get gift emails."}
          </p>
        )}
      </CardContent>

      <Dialog open={asking !== null} onOpenChange={(next) => !next && setAsking(null)}>
        <DialogContent className="sm:max-w-lg">
          {asking && text && (
            <>
              <DialogHeader>
                <DialogTitle>{text.warning.title}</DialogTitle>
                <DialogDescription>{text.warning.body[0]}</DialogDescription>
              </DialogHeader>
              {text.warning.body.slice(1).map((line) => (
                <p key={line} className="text-sm text-secondary">
                  {line}
                </p>
              ))}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setAsking(null)}>
                  {text.warning.keep}
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    const next = asking;
                    setAsking(null);
                    void saveLevel(next, true);
                  }}
                >
                  {asking === "full" ? "Show everything" : "Show what's been gifted"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
