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
import { SaveNote, useSaveStatus } from "@/components/setting-row";
import { SelectField } from "@/components/base/select/select-field";
import { updateReservationPrivacy } from "@/lib/actions/registry";
import { loadGiftVisibility, setGiftVisibility } from "@/lib/actions/gift-visibility";
import {
  eventHoldText,
  GIFT_VISIBILITIES,
  GIFT_VISIBILITY_TEXT,
  giftVisibility,
  showMoreWarning,
  showsMore,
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
 * reserved (GiftVisibility in src/lib/gifts.ts) and "I manage this list for
 * someone else" (`for_child`). Only the owner can change them, and each saves
 * as soon as it's picked. Co-managers see what the owner chose.
 *
 * Choosing to see more asks first, since gifts can't be unseen
 * (showMoreWarning). While an event that hides gifts holds the list
 * (src/lib/event-holds-server.ts), the card says which and until when, and
 * the question names the event instead: its hosts are emailed. The phone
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
  /** A personal list, not a baby registry. Only personal lists can be managed for someone else. */
  isPersonal: boolean;
  privacy: ReservationPrivacy;
  /** Events holding the list. Stories pass it; the page loads it. */
  hold?: GiftVisibilityState["hold"];
  /** Saves "for someone else". Stories pass a stand-in. */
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
  /**
   * The change waiting for an answer: a level, asked about by the event's
   * question or the plain one, or ticking "for someone else", which shows
   * everything.
   */
  const [asking, setAsking] = useState<{ level: GiftVisibility; event: boolean; forChild?: true } | null>(null);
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
      if (needsConfirm) setAsking({ level: next, event: true });
      return;
    }
    if (hold) setHold({ ...hold, overridden: next !== "hidden" });
    onSaved?.({ hide: next !== "full", forChild });
  }

  function choose(next: GiftVisibility) {
    if (next === level) return;
    // During an event, seeing gifts asks first, naming the event.
    if (hold && next !== "hidden" && !hold.overridden) {
      setAsking({ level: next, event: true });
      return;
    }
    // Otherwise seeing more asks too: gifts can't be unseen.
    if (showsMore(level, next)) {
      setAsking({ level: next, event: false });
      return;
    }
    void saveLevel(next, Boolean(hold?.overridden));
  }

  function chooseForChild(value: boolean) {
    // Ticking it shows everything, so it asks first like choosing Everything.
    if (value && level !== "full") {
      setAsking({ level: "full", event: false, forChild: true });
      return;
    }
    void changeForChild(value);
  }

  async function changeForChild(value: boolean) {
    const before = forChild;
    setForChild(value);
    // A list managed for someone else always shows what's been reserved.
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
  const warning = !asking
    ? null
    : asking.event && text
      ? { ...text.warning, confirm: asking.level === "full" ? "Show everything" : "Show what's been gifted" }
      : showMoreWarning(level, asking.level);

  return (
    // A section of the registry's settings page, which links to it as #reservations.
    <Card id="reservations" className={SECTION_SCROLL_MARGIN}>
      <CardHeader>
        <SectionTitle sectionId="reservations">What&apos;s been reserved</SectionTitle>
      </CardHeader>
      <CardContent>
        {isOwner ? (
          <div className="space-y-4">
            {text && (
              <p className="flex items-start gap-2 rounded-lg bg-secondary p-3 text-sm text-secondary">
                <CalendarClock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-tertiary" />
                <span>{hold?.overridden ? `You chose to see gifts during ${hold.events.map((e) => e.title).join(" and ")}.` : text.line}</span>
              </p>
            )}
            <SelectField
              label="What you see"
              hint="Guests and co-managers always see it all."
              options={GIFT_VISIBILITIES.map((value) => ({
                value,
                label: GIFT_VISIBILITY_TEXT[value].label,
                description: GIFT_VISIBILITY_TEXT[value].hint,
              }))}
              value={forChild ? "full" : level}
              onChange={(value) => choose(value as GiftVisibility)}
              disabled={forChild || save.saving}
              className="sm:max-w-xs"
            />
            {isPersonal && (
              <Checkbox
                isSelected={forChild}
                isDisabled={save.saving}
                onChange={chooseForChild}
                label="I manage this list for someone else"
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
          {asking && warning && (
            <>
              <DialogHeader>
                <DialogTitle>{warning.title}</DialogTitle>
                <DialogDescription>{warning.body[0]}</DialogDescription>
              </DialogHeader>
              {warning.body.slice(1).map((line) => (
                <p key={line} className="text-sm text-secondary">
                  {line}
                </p>
              ))}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setAsking(null)}>
                  {warning.keep}
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    const { level: next, event } = asking;
                    setAsking(null);
                    if (asking.forChild) {
                      void changeForChild(true);
                      return;
                    }
                    // Only the event's question confirms to the server, which then emails
                    // the hosts. If an event started holding the list since the page
                    // loaded, the server asks again, naming it.
                    void saveLevel(next, event || Boolean(hold?.overridden));
                  }}
                >
                  {warning.confirm}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
