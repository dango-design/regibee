"use client";

import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, Lock, Trash2 } from "lucide-react";
import { Input } from "@/components/base/input/input";
import { SelectField } from "@/components/base/select/select-field";
import { TextArea } from "@/components/base/textarea/textarea";
import { GiftFaces, faceOf } from "@/components/gift-history/gift-faces";
import { PeoplePicker } from "@/components/gift-history/people-picker";
import { ItemImage } from "@/components/item-image";
import { DIALOG_FOOTER_MENU, RowActionsMenu } from "@/components/row-actions-menu";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MAY_HAVE_SAVED, answerFrom } from "@/lib/action-answer";
import { deleteHistoryGift, saveHistoryGift, setGiftPartner } from "@/lib/actions/gift-history";
import {
  GIFT_NOTE_MAX,
  GIFT_OCCASIONS,
  GIFT_TITLE_MAX,
  MONTH_NAMES,
  OCCASION_MAX,
  asPicked,
  entryName,
  hasOwnMonth,
  historyEntries,
  knownPeople,
  matchName,
  occasionLine,
  oursLabel,
  readGiftSentence,
  samePick,
  startingDate,
  wayLabels,
  whenRead,
  type GiftHistory,
  type GiftOurs,
  type GiftWay,
  type GiftWhen,
  type HistoryGift,
  type PickedPerson,
} from "@/lib/gift-history";
import { cx } from "@/lib/utils/cx";

/** Server actions can't run in Storybook, so stories pass their own. */
export interface GiftActions {
  save: typeof saveHistoryGift;
  remove: typeof deleteHistoryGift;
  setPartner: typeof setGiftPartner;
}

export const GIFT_ACTIONS: GiftActions = { save: saveHistoryGift, remove: deleteHistoryGift, setPartner: setGiftPartner };

/** What a new gift starts with, such as the person whose page it's added from. */
export interface GiftStart {
  way?: GiftWay;
  people?: PickedPerson[];
  when?: GiftWhen;
}

/** How many recent people have a chip. */
const CHIPS = 6;

const CHIP =
  "min-h-9 cursor-pointer rounded-full px-3 text-sm font-medium outline-focus-ring transition-colors focus-visible:outline-2 focus-visible:outline-offset-2";
const chipLook = (chosen: boolean) =>
  chosen ? "bg-brand-solid text-primary_on-brand" : "bg-secondary text-secondary ring-1 ring-secondary ring-inset hover:bg-tertiary";

/** "They gave us | We gave them". */
export function WaySwitch({
  value,
  onChange,
  labels,
  label = "Who gave it",
}: {
  value: GiftWay;
  onChange: (way: GiftWay) => void;
  labels: Record<GiftWay, ReactNode>;
  label?: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-lg bg-secondary_alt p-0.5 ring-1 ring-secondary ring-inset">
      {(["in", "out"] as const).map((way) => (
        <button
          key={way}
          type="button"
          aria-pressed={value === way}
          onClick={() => onChange(way)}
          className={cx(
            "min-h-9 flex-1 cursor-pointer rounded-md px-3 text-sm font-semibold outline-focus-ring transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 max-sm:min-h-10",
            value === way ? "bg-primary_alt text-secondary shadow-xs ring-1 ring-primary ring-inset" : "text-tertiary hover:text-secondary",
          )}
        >
          {labels[way]}
        </button>
      ))}
    </div>
  );
}

/** One fact about the gift. Tapping it opens its fields under it. */
function FactRow({ label, value, empty, open, onToggle, children }: {
  label: string;
  value: ReactNode;
  /** Nothing filled in yet, so `value` is only a hint. */
  empty?: boolean;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="border-b border-secondary last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
        className="flex min-h-12 w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left outline-focus-ring focus-visible:outline-2 focus-visible:-outline-offset-2"
      >
        <span className="w-11 shrink-0 text-sm text-tertiary">{label}</span>
        <span className={cx("flex min-w-0 flex-1 items-center gap-2 break-words", empty ? "text-placeholder" : "font-medium text-primary")}>
          {value}
        </span>
        <ChevronDown aria-hidden="true" className={cx("size-4 shrink-0 text-fg-quaternary transition-transform", open && "rotate-180")} />
      </button>
      <div id={id} hidden={!open} className="space-y-3 px-4 pt-1 pb-4">
        {open && children}
      </div>
    </div>
  );
}

const ALL_YEAR = "";
const OTHER = "other";

/** What it was for, and when. */
function WhenFields({ value, onChange, today }: { value: GiftWhen; onChange: (when: GiftWhen) => void; today: string }) {
  const known = value.occasion === null || GIFT_OCCASIONS.some((option) => option.label === value.occasion);
  const [other, setOther] = useState(!known);
  const thisYear = Number(today.slice(0, 4));
  const years = Array.from({ length: 60 }, (_, i) => thisYear - i);
  if (!years.includes(value.year)) years.push(value.year);
  return (
    <>
      <SelectField
        label="Occasion"
        value={other ? OTHER : (value.occasion ?? "")}
        onChange={(next) => {
          setOther(next === OTHER);
          if (next === OTHER) return onChange({ ...value, occasion: null });
          const occasion = next || null;
          // Another occasion is closest at another time. A year they picked for a birthday isn't touched.
          const start = startingDate(occasion, today);
          onChange({
            occasion,
            year: hasOwnMonth(occasion) && value.year === thisYear ? start.year : value.year,
            month: hasOwnMonth(occasion) ? null : value.month,
          });
        }}
        options={[
          { value: "", label: "No occasion" },
          ...GIFT_OCCASIONS.map((option) => ({ value: option.label, label: option.label })),
          { value: OTHER, label: "Something else" },
        ]}
      />
      {other && (
        <Input
          label="What was it for?"
          placeholder="New job"
          value={value.occasion ?? ""}
          onChange={(occasion) => onChange({ ...value, occasion: occasion || null })}
          maxLength={OCCASION_MAX}
          autoComplete="off"
        />
      )}
      <div className="grid grid-cols-2 gap-3">
        <SelectField
          label="Year"
          value={String(value.year)}
          onChange={(year) => onChange({ ...value, year: Number(year) || value.year })}
          options={years.map((year) => ({ value: String(year), label: String(year) }))}
        />
        {!hasOwnMonth(value.occasion) && (
          <SelectField
            label="Month"
            value={value.month ? String(value.month) : ALL_YEAR}
            onChange={(month) => onChange({ ...value, month: Number(month) || null })}
            options={[{ value: ALL_YEAR, label: "Not sure" }, ...MONTH_NAMES.map((name, i) => ({ value: String(i + 1), label: name }))]}
          />
        )}
      </div>
    </>
  );
}

type OpenRow = "gift" | "people" | "ours" | "when" | null;

/**
 * Writes down a gift, or changes one. Someone types it in one line, "Dutch
 * oven from Glinda & Fiyero for Christmas", and the rows under it fill
 * themselves in. Each row can also be set by itself, and then the line
 * doesn't change it.
 */
export function GiftDialog({
  open,
  onOpenChange,
  ...form
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
} & Omit<GiftFormProps, "onClose">) {
  // The form starts again each time the dialog opens.
  const [session, setSession] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setSession(session + 1);
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* ph-no-capture keeps the dialog out of PostHog's session recordings. */}
      <DialogContent className="ph-no-capture max-h-[90vh] overflow-y-auto sm:max-w-lg" showCloseButton={false}>
        <GiftForm key={session} {...form} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

interface GiftFormProps {
  history: GiftHistory;
  /** YYYY-MM-DD. */
  today: string;
  /** The gift to change. Leave unset to add one. */
  gift?: HistoryGift;
  start?: GiftStart;
  /** Close after one gift. Without it, the form empties for the next one. */
  single?: boolean;
  /** Called after each save, with the page the gift is on. */
  onSaved?: (saved: { entryKey: string }) => void;
  onDeleted?: () => void;
  onClose: () => void;
  actions?: GiftActions;
}

function GiftForm({ history, today, gift, start = {}, single = false, onSaved, onDeleted, onClose, actions = GIFT_ACTIONS }: GiftFormProps) {
  const editing = Boolean(gift);
  const known = useMemo(() => knownPeople(history), [history]);
  // Set here until the page has it.
  const [newPartner, setNewPartner] = useState<PickedPerson | null>(null);
  const partnerInHistory = history.people.find((person) => person.isPartner);
  const partner: PickedPerson | null = partnerInHistory ? asPicked(partnerInHistory) : newPartner;

  const [baseWay, setBaseWay] = useState<GiftWay>(gift?.way ?? start.way ?? "in");
  const [text, setText] = useState("");
  // The line's words can say the other way, "socks to Oz". Tapping the switch
  // after typing wins, until the line changes.
  const [switchedFor, setSwitchedFor] = useState<string | null>(null);
  const read = readGiftSentence(text, baseWay, today);
  const way = switchedFor === text ? baseWay : read.way;

  // What was set in the rows. Null takes it from the line.
  const [title, setTitle] = useState<string | null>(gift?.title ?? null);
  const [people, setPeople] = useState<PickedPerson[] | null>(() =>
    gift ? history.people.filter((person) => gift.people.includes(person.key)).map(asPicked) : null,
  );
  const [when, setWhen] = useState<GiftWhen | null>(gift ? { occasion: gift.occasion, year: gift.year, month: gift.month } : null);
  // The last saved gift's, for the next one when its line doesn't say.
  const [lastWhen, setLastWhen] = useState<GiftWhen | null>(null);
  const [ours, setOurs] = useState<GiftOurs | null>(gift?.ours ?? null);
  const [note, setNote] = useState(gift?.note ?? "");
  const [openRow, setOpenRow] = useState<OpenRow>(null);

  const theTitle = title ?? read.title;
  const thePeople = people ?? (read.names.length > 0 ? read.names.map((name) => matchName(name, known)) : (start.people ?? []));
  const theWhen = when ?? whenRead(read, lastWhen ?? start.when ?? { occasion: null, ...startingDate(null, today) }, today);
  const withPartner = Boolean(partner && thePeople.some((person) => samePick(person, partner)));
  const theOurs: GiftOurs = !partner || withPartner ? "me" : (ours ?? "both");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [added, setAdded] = useState<{ id: string; title: string; line: string }[]>([]);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const lineRef = useRef<HTMLInputElement>(null);

  const toggle = (row: Exclude<OpenRow, null>) => setOpenRow((current) => (current === row ? null : row));
  const chips = useMemo(
    () => [
      ...historyEntries(history)
        .filter((entry) => entry.gifts.length > 0 && !entry.people.some((person) => person.isPartner && entry.people.length === 1))
        .map((entry) => ({ key: entry.key, name: entry.name, people: entry.people.map(asPicked) as PickedPerson[] })),
      ...known
        .filter((person) => !person.id)
        .map(({ alsoNames: _alsoNames, ...person }) => ({ key: `f-${person.publicId ?? person.name}`, name: person.name, people: [person] })),
    ]
      .filter((chip, i, all) => all.findIndex((other) => other.people.some((a) => chip.people.some((b) => samePick(a, b)))) === i)
      .slice(0, CHIPS),
    [history, known],
  );
  const isChosen = (chip: { people: PickedPerson[] }) =>
    chip.people.length === thePeople.length && chip.people.every((person) => thePeople.some((picked) => samePick(picked, person)));

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError("");
    if (!theTitle.trim()) {
      setError("Say what the gift was.");
      if (editing) setOpenRow("gift");
      return;
    }
    if (thePeople.length === 0) {
      setError(way === "in" ? "Say who it was from." : "Say who it was for.");
      setOpenRow("people");
      return;
    }
    setSaving(true);
    const result = await answerFrom(
      actions.save(
        {
          way,
          title: theTitle,
          note,
          ...theWhen,
          ours: theOurs,
          people: thePeople.map(({ id, publicId, name }) => ({ id, publicId, name })),
        },
        gift?.id,
      ),
      editing ? undefined : MAY_HAVE_SAVED,
    );
    setSaving(false);
    if ("error" in result && result.error) return setError(result.error);
    if (!("success" in result)) return;
    onSaved?.({ entryKey: result.entryKey! });
    if (editing || single) return onClose();
    const who = entryName(thePeople);
    setAdded((before) => [
      { id: result.id!, title: theTitle.trim(), line: `${way === "in" ? "From" : "To"} ${who}, ${occasionLine(theWhen)}` },
      ...before,
    ]);
    // The next one is likely for the same occasion, given the same way.
    setBaseWay(way);
    setSwitchedFor(null);
    setLastWhen(theWhen);
    setWhen(null);
    setText("");
    setTitle(null);
    setPeople(null);
    setNote("");
    setOpenRow(null);
    lineRef.current?.focus();
  };

  const remove = async () => {
    if (!gift) return;
    setSaving(true);
    setError("");
    const result = await answerFrom(actions.remove(gift.id));
    setSaving(false);
    if ("error" in result && result.error) {
      setConfirmingDelete(false);
      return setError(result.error);
    }
    onDeleted?.();
    onClose();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{editing ? "Edit gift" : "Add a gift"}</DialogTitle>
        <DialogDescription>
          <Lock aria-hidden="true" className="mr-1 inline size-3.5 align-[-2px]" />
          Only you see this.
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={save} className="min-w-0 space-y-4">
        <WaySwitch
          value={way}
          onChange={(next) => {
            setBaseWay(next);
            setSwitchedFor(text);
          }}
          labels={wayLabels(Boolean(partner) && !withPartner)}
        />

        {!editing && (
          <>
            <Input
              ref={lineRef}
              aria-label="The gift, in one line"
              placeholder={way === "in" ? "Dutch oven from Aunt Rose for Christmas" : "Candles to Aunt Rose for Christmas"}
              value={text}
              onChange={(next) => {
                setText(next);
                setError("");
              }}
              size="md"
              maxLength={GIFT_TITLE_MAX + 100}
              autoComplete="off"
              autoFocus
              enterKeyHint="done"
            />
            {chips.length > 0 && (
              <ul aria-label={way === "in" ? "Who it's from" : "Who it's for"} className="flex flex-wrap gap-1.5">
                {chips.map((chip) => {
                  const chosen = isChosen(chip);
                  return (
                    <li key={chip.key}>
                      <button
                        type="button"
                        aria-pressed={chosen}
                        // Tapping the chosen one again takes it off.
                        onClick={() => {
                          setPeople(chosen ? [] : chip.people);
                          setError("");
                        }}
                        className={cx(CHIP, chipLook(chosen))}
                      >
                        {chip.name}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}

        <div className="rounded-xl border border-secondary bg-primary shadow-xs">
          <FactRow
            label="Gift"
            value={theTitle || "What was it?"}
            empty={!theTitle}
            open={openRow === "gift"}
            onToggle={() => toggle("gift")}
          >
            <Input
              label="Gift"
              value={theTitle}
              onChange={setTitle}
              maxLength={GIFT_TITLE_MAX}
              autoComplete="off"
            />
            <TextArea label="Note (optional)" placeholder="The green one" value={note} onChange={setNote} maxLength={GIFT_NOTE_MAX} rows={2} />
          </FactRow>
          <FactRow
            label={way === "in" ? "From" : "To"}
            value={
              thePeople.length > 0 ? (
                <>
                  <GiftFaces people={thePeople.map(faceOf)} size="sm" className="-my-1" />
                  <span className="min-w-0 break-words">{entryName(thePeople)}</span>
                </>
              ) : (
                "Who?"
              )
            }
            empty={thePeople.length === 0}
            open={openRow === "people"}
            onToggle={() => toggle("people")}
          >
            <PeoplePicker
              value={thePeople}
              onChange={(next) => {
                setPeople(next);
                setError("");
              }}
              known={known}
              label={way === "in" ? "Who it's from" : "Who it's for"}
            />
          </FactRow>
          {!withPartner && (
            <FactRow
              label={way === "in" ? "To" : "From"}
              value={partner ? oursLabel(theOurs, partner.name) : "You"}
              open={openRow === "ours"}
              onToggle={() => toggle("ours")}
            >
              {partner ? (
                <div className="flex flex-wrap gap-1.5">
                  {(["both", "me", "partner"] as const).map((choice) => (
                    <button
                      key={choice}
                      type="button"
                      aria-pressed={theOurs === choice}
                      onClick={() => {
                        setOurs(choice);
                        setOpenRow(null);
                      }}
                      className={cx(CHIP, chipLook(theOurs === choice))}
                    >
                      {oursLabel(choice, partner.name)}
                    </button>
                  ))}
                </div>
              ) : (
                <PartnerFields
                  known={known}
                  setPartner={actions.setPartner}
                  onSaved={(person) => {
                    setNewPartner(person);
                    setOurs("both");
                    setOpenRow(null);
                  }}
                />
              )}
            </FactRow>
          )}
          <FactRow label="For" value={occasionLine(theWhen)} open={openRow === "when"} onToggle={() => toggle("when")}>
            <WhenFields value={theWhen} onChange={setWhen} today={today} />
          </FactRow>
        </div>

        {error && (
          <p role="alert" className="text-sm text-error-primary">
            {error}
          </p>
        )}

        {added.length > 0 && (
          <section aria-label="Just added" className="space-y-2">
            <h3 className="font-semibold text-primary">Just added</h3>
            <ul role="status" className="space-y-2">
              {added.map((one) => (
                <li key={one.id} className="flex items-center gap-3 rounded-xl border border-secondary bg-primary p-2.5 shadow-xs">
                  <ItemImage title={one.title} className="size-11!" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium break-words text-primary">{one.title}</p>
                    <p className="text-sm break-words text-tertiary">{one.line}</p>
                  </div>
                  <Check aria-hidden="true" className="mr-1 size-5 shrink-0 text-mint-700 dark:text-mint-300" />
                </li>
              ))}
            </ul>
          </section>
        )}

        {confirmingDelete && gift && (
          <div className="rounded-lg bg-error-primary p-3">
            <p role="alert" className="text-sm text-primary">
              Delete &ldquo;{gift.title}&rdquo;? You can&apos;t undo this.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button type="button" variant="destructive" size="sm" disabled={saving} onClick={remove}>
                Delete it
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setConfirmingDelete(false)}>
                Keep it
              </Button>
            </div>
          </div>
        )}

        <DialogFooter sticky>
          <Button type="button" variant="outline" onClick={onClose}>
            {added.length > 0 ? "Done" : "Cancel"}
          </Button>
          {editing && !confirmingDelete && (
            <RowActionsMenu
              label="More actions"
              placement="top start"
              className={cx(DIALOG_FOOTER_MENU, "order-first")}
              disabled={saving}
              actions={[{ id: "delete", label: "Delete gift", icon: Trash2, destructive: true }]}
              onAction={() => setConfirmingDelete(true)}
            />
          )}
          <Button type="submit" loading={saving}>
            {editing || single ? "Save" : "Save and add another"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

/** Says who the viewer gives and gets gifts with. It saves by itself, since it's about every gift. */
export function PartnerFields({
  known,
  start = [],
  setPartner,
  onSaved,
}: {
  known: ReturnType<typeof knownPeople>;
  start?: PickedPerson[];
  setPartner: typeof setGiftPartner;
  onSaved: (person: PickedPerson) => void;
}) {
  const [picked, setPicked] = useState<PickedPerson[]>(start);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const save = async () => {
    const [person] = picked;
    if (!person) return setError("Add their name.");
    setSaving(true);
    setError("");
    const result = await answerFrom(setPartner({ id: person.id, publicId: person.publicId, name: person.name }));
    setSaving(false);
    if ("error" in result && result.error) return setError(result.error);
    onSaved(person);
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-tertiary">Do you give gifts with a partner? Add them, and gifts can be from you both. They aren&apos;t told.</p>
      <PeoplePicker value={picked} onChange={setPicked} known={known} label="Your partner" max={1} />
      {error && (
        <p role="alert" className="text-sm text-error-primary">
          {error}
        </p>
      )}
      <Button type="button" size="sm" loading={saving} disabled={picked.length === 0} onClick={save}>
        Save
      </Button>
    </div>
  );
}
