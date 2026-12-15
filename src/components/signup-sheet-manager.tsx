"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, ClipboardList, Loader2, Pencil, Plus, Trash2, UserMinus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { Input } from "@/components/base/input/input";
import { QuantityField } from "@/components/base/input/quantity-field";
import { TextArea } from "@/components/base/textarea/textarea";
import { MAY_HAVE_SAVED, answerFrom } from "@/lib/action-answer";
import {
  addSignupRows,
  deleteSignupSheet,
  removeSignupClaim,
  removeSignupRow,
  startSignupSheet,
  updateSignupRow,
  updateSignupSheet,
} from "@/lib/actions/signups";
import {
  MAX_SIGNUP_DAYS,
  MAX_SIGNUP_LABEL_LENGTH,
  MAX_SIGNUP_NEEDED,
  MAX_SIGNUP_NOTE_LENGTH,
  MAX_SIGNUP_TITLE_LENGTH,
  SIGNUP_PRESETS,
  formatSlotDate,
  missedEmailsNotice,
  removalNotice,
  rowsForDays,
  type HostSignupRow,
  type NewSignupRow,
  type SignupPreset,
} from "@/lib/signups";
import { cx } from "@/lib/utils/cx";

/** `missed` is how many emails about a removal didn't go out. */
type ActionResult = { error: string | null; missed?: number };

/** A removal waiting for the host to confirm it. */
type Asking =
  | { kind: "sheet" }
  | { kind: "row"; row: HostSignupRow }
  | { kind: "claim"; row: HostSignupRow; guestId: string; name: string };

export interface SignupActions {
  start: (eventId: string, preset: SignupPreset) => Promise<ActionResult>;
  updateSheet: (eventId: string, changes: { title: string; note: string }) => Promise<ActionResult>;
  deleteSheet: (eventId: string) => Promise<ActionResult>;
  addRows: (eventId: string, rows: NewSignupRow[]) => Promise<ActionResult & { added?: number }>;
  updateRow: (
    eventId: string,
    itemId: string,
    changes: { label: string; needed: number; slot_date: string | null },
  ) => Promise<ActionResult>;
  removeRow: (eventId: string, itemId: string) => Promise<ActionResult>;
  removeClaim: (eventId: string, itemId: string, guestId: string) => Promise<ActionResult>;
}

const DEFAULT_ACTIONS: SignupActions = {
  start: startSignupSheet,
  updateSheet: updateSignupSheet,
  deleteSheet: deleteSignupSheet,
  addRows: addSignupRows,
  updateRow: updateSignupRow,
  removeRow: removeSignupRow,
  removeClaim: removeSignupClaim,
};

function rowName(row: Pick<HostSignupRow, "label" | "slotDate">) {
  return row.slotDate ? `${formatSlotDate(row.slotDate)}: ${row.label}` : row.label;
}

// ── Turning it on ────────────────────────────────────────────

/** For an event with no sign-up sheet: pick what it's for, and it starts with those rows. */
export function SignupSheetStarter({
  eventId,
  actions: overrides,
}: {
  eventId: string;
  actions?: Partial<Pick<SignupActions, "start">>;
}) {
  const router = useRouter();
  const start = overrides?.start ?? DEFAULT_ACTIONS.start;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<SignupPreset | null>(null);

  const choose = async (preset: SignupPreset) => {
    setBusy(preset);
    const result = await answerFrom(start(eventId, preset), MAY_HAVE_SAVED);
    setBusy(null);
    if (result.error) {
      toast.error(result.error);
      return;
    }
    router.refresh();
  };

  // A small link, like the gift link next to it: most events never need a
  // sheet, so it shouldn't take a card's worth of space.
  return (
    <div className="flex flex-col items-start gap-2 self-stretch">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
        className="inline-flex cursor-pointer items-center gap-1.5 self-start text-sm font-medium text-tertiary hover:text-primary max-sm:min-h-11"
      >
        <ClipboardList aria-hidden="true" className="size-4" />
        Add a sign-up sheet
      </button>
      {open && (
        <div className="flex flex-col gap-2 self-stretch">
          {(Object.keys(SIGNUP_PRESETS) as SignupPreset[]).map((preset) => (
            <button
              key={preset}
              type="button"
              disabled={busy !== null}
              onClick={() => choose(preset)}
              className="flex cursor-pointer flex-col items-start rounded-xl border border-secondary bg-primary px-3 py-2 text-left hover:border-primary disabled:cursor-wait disabled:opacity-60"
            >
              <span className="flex items-center gap-1.5 text-sm font-medium text-primary">
                {busy === preset && <Loader2 className="size-3.5 animate-spin" />}
                {SIGNUP_PRESETS[preset].label}
              </span>
              <span className="text-xs text-tertiary">{SIGNUP_PRESETS[preset].hint}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Managing it ──────────────────────────────────────────────

export interface SignupSheetManagerProps {
  eventId: string;
  sheet: { title: string; note: string | null };
  rows: HostSignupRow[];
  /** A meal train: rows are days, and the address shows only to people who sign up. */
  mealTrain?: boolean;
  actions?: Partial<SignupActions>;
}

/**
 * The host's side of a sign-up sheet: the rows, who took each spot and what
 * they're bringing, and adding, changing or removing rows. Guests sign up
 * from their RSVP.
 */
export function SignupSheetManager({ eventId, sheet, rows, mealTrain = false, actions: overrides }: SignupSheetManagerProps) {
  const router = useRouter();
  const actions = { ...DEFAULT_ACTIONS, ...overrides };
  const [editingSheet, setEditingSheet] = useState(false);
  const [title, setTitle] = useState(sheet.title);
  const [note, setNote] = useState(sheet.note ?? "");
  const [editingRow, setEditingRow] = useState<string | null>(null);
  const [adding, setAdding] = useState<"row" | "days" | null>(rows.length === 0 ? (mealTrain ? "days" : "row") : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // A removal waiting for the host to confirm it in a dialog.
  const [asking, setAsking] = useState<Asking | null>(null);
  const ask = (next: Asking) => {
    setError("");
    setAsking(next);
  };

  const spots = rows.reduce((sum, row) => sum + row.needed, 0);
  const taken = rows.reduce((sum, row) => sum + Math.min(row.claims.length, row.needed), 0);

  const run = async (work: () => Promise<ActionResult>, success?: string) => {
    setBusy(true);
    setError("");
    const result = await answerFrom(work());
    setBusy(false);
    if (result.error) {
      setError(result.error);
      return false;
    }
    if (success) toast.success(success);
    const missed = missedEmailsNotice(result.missed);
    if (missed) toast.warning(missed);
    router.refresh();
    return true;
  };

  const saveSheet = async () => {
    if (await run(() => actions.updateSheet(eventId, { title, note }))) setEditingSheet(false);
  };

  // Removing a row always asks first. The dialog says who signed up for it.
  const removeRow = (row: HostSignupRow) => ask({ kind: "row", row });

  const claimed = rows.reduce((sum, row) => sum + row.claims.length, 0);
  const dialog = !asking
    ? null
    : asking.kind === "sheet"
      ? {
          title: "Remove the sign-up sheet?",
          description: claimed
            ? `${claimed === 1 ? "1 person has" : `${claimed} people have`} signed up. ${removalNotice(rows.flatMap((row) => row.claims))}`
            : "The rows on it go too.",
          confirmLabel: "Remove sheet",
          work: () => actions.deleteSheet(eventId),
          success: "Sign-up sheet removed",
        }
      : asking.kind === "row"
        ? {
            title: `Remove "${rowName(asking.row)}"?`,
            description: asking.row.claims.length
              ? `${asking.row.claims.map((c) => c.name).join(", ")} signed up for it. ${removalNotice(asking.row.claims)}`
              : "It comes off the sign-up sheet.",
            confirmLabel: "Remove row",
            work: () => actions.removeRow(eventId, asking.row.id),
            success: undefined,
          }
        : {
            title: `Take ${asking.name} off "${rowName(asking.row)}"?`,
            description: removalNotice(asking.row.claims.filter((c) => c.guestId === asking.guestId)),
            confirmLabel: "Take them off",
            work: () => actions.removeClaim(eventId, asking.row.id, asking.guestId),
            success: undefined,
          };

  const confirmAsked = async () => {
    if (!dialog) return;
    if (await run(dialog.work, dialog.success)) setAsking(null);
  };

  return (
    <section aria-labelledby="signup-manager-heading" className="flex flex-col gap-4 rounded-2xl bg-sunshine-50 dark:bg-sunshine-400/10 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary">
            <ClipboardList aria-hidden="true" className="size-4.5 text-sunshine-900 dark:text-sunshine-200" />
          </span>
          <div className="min-w-0">
            <h2 id="signup-manager-heading" className="text-lg font-semibold text-primary">
              {sheet.title}
            </h2>
            <p className="text-sm text-tertiary">
              {rows.length === 0
                ? mealTrain
                  ? "Add the days you need meals."
                  : "Add what you'd like people to bring or do."
                : `${taken} of ${spots} ${spots === 1 ? "spot" : "spots"} taken`}
              {mealTrain && " · The address shows only to people who sign up."}
            </p>
          </div>
        </div>
        {/* Editing and removing the sheet are rare, so they wait in one "…"
            menu, as each row's do. Remove still asks first. */}
        {!editingSheet && (
          <RowActionsMenu
            label="More actions for the sign-up sheet"
            disabled={busy}
            actions={[
              { id: "edit", label: "Edit sheet", icon: Pencil },
              { id: "remove", label: "Remove sheet", icon: Trash2, destructive: true },
            ]}
            onAction={(id) => (id === "edit" ? setEditingSheet(true) : ask({ kind: "sheet" }))}
          />
        )}
      </div>

      {editingSheet ? (
        <div className="flex flex-col gap-3 rounded-xl bg-primary p-4">
          <Input label="Name" value={title} onChange={setTitle} maxLength={MAX_SIGNUP_TITLE_LENGTH} isRequired />
          <TextArea
            label="Note to guests (optional)"
            value={note}
            onChange={setNote}
            rows={2}
            maxLength={MAX_SIGNUP_NOTE_LENGTH}
            placeholder="Label your dish so people know what's in it."
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={saveSheet} disabled={busy}>
              Save
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setTitle(sheet.title);
                setNote(sheet.note ?? "");
                setEditingSheet(false);
              }}
              disabled={busy}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        sheet.note && <p className="text-sm whitespace-pre-line text-secondary">{sheet.note}</p>
      )}

      {rows.length > 0 && (
        <ul className="flex flex-col divide-y divide-secondary rounded-xl bg-primary">
          {rows.map((row) =>
            editingRow === row.id ? (
              <li key={row.id} className="p-3">
                <RowForm
                  initial={row}
                  submitLabel="Save"
                  busy={busy}
                  onCancel={() => setEditingRow(null)}
                  onSubmit={async (changes) => {
                    if (await run(() => actions.updateRow(eventId, row.id, changes))) setEditingRow(null);
                  }}
                />
              </li>
            ) : (
              <li key={row.id} className="flex flex-col gap-1.5 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-primary">{rowName(row)}</p>
                    <p className={cx("text-sm", row.claims.length >= row.needed ? "text-mint-800 dark:text-mint-300" : "text-tertiary")}>
                      {row.claims.length >= row.needed
                        ? "Full"
                        : `${row.claims.length} of ${row.needed} taken`}
                    </p>
                  </div>
                  {/* Edit and Remove are in one "…" menu, so a row isn't
                      crowded with buttons and Remove isn't one stray click away. */}
                  <RowActionsMenu
                    label={`More actions for ${rowName(row)}`}
                    disabled={busy}
                    actions={[
                      { id: "edit", label: "Edit row", icon: Pencil },
                      { id: "remove", label: "Remove row", icon: Trash2, destructive: true },
                    ]}
                    onAction={(id) => (id === "edit" ? setEditingRow(row.id) : removeRow(row))}
                  />
                </div>
                {row.claims.length > 0 && (
                  <ul className="flex flex-col gap-1">
                    {row.claims.map((claim) => (
                      <li key={claim.guestId} className="flex items-center justify-between gap-2 text-sm">
                        <span className="min-w-0 text-secondary">
                          <span className="font-medium text-primary">{claim.name}</span>
                          {claim.note && <span> · {claim.note}</span>}
                        </span>
                        {/* Taking someone off is rare, so it waits in a "…" menu
                            instead of an X on every name. */}
                        <RowActionsMenu
                          label={`More actions for ${claim.name}`}
                          disabled={busy}
                          actions={[{ id: "take-off", label: `Take ${claim.name} off`, icon: UserMinus, destructive: true }]}
                          onAction={() => ask({ kind: "claim", row, guestId: claim.guestId, name: claim.name })}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ),
          )}
        </ul>
      )}

      {adding === "row" && (
        <div className="rounded-xl bg-primary p-4">
          <RowForm
            submitLabel="Add"
            busy={busy}
            mealTrain={mealTrain}
            onCancel={rows.length > 0 ? () => setAdding(null) : undefined}
            onSubmit={async (row) => {
              await run(() => answerFrom(actions.addRows(eventId, [row]), MAY_HAVE_SAVED));
            }}
          />
        </div>
      )}
      {adding === "days" && (
        <div className="rounded-xl bg-primary p-4">
          <DaysForm
            busy={busy}
            mealTrain={mealTrain}
            onCancel={rows.length > 0 ? () => setAdding(null) : undefined}
            onSubmit={async (newRows) => {
              if (await run(() => answerFrom(actions.addRows(eventId, newRows), MAY_HAVE_SAVED))) setAdding(null);
            }}
          />
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-error-primary">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {adding !== "row" && (
          <Button variant="outline" size="sm" onClick={() => setAdding("row")}>
            <span className="inline-flex items-center gap-1.5">
              <Plus className="size-4" />
              Add a row
            </span>
          </Button>
        )}
        {adding !== "days" && (
          <Button variant="outline" size="sm" onClick={() => setAdding("days")}>
            <span className="inline-flex items-center gap-1.5">
              <CalendarPlus className="size-4" />
              Add a row for each day
            </span>
          </Button>
        )}
      </div>

      {dialog && (
        <ConfirmActionDialog
          open
          onOpenChange={(open) => !open && setAsking(null)}
          title={dialog.title}
          description={dialog.description}
          confirmLabel={dialog.confirmLabel}
          working={busy}
          error={error}
          onConfirm={confirmAsked}
        />
      )}
    </section>
  );
}

function RowForm({
  initial,
  submitLabel,
  busy,
  mealTrain = false,
  onSubmit,
  onCancel,
}: {
  initial?: Pick<HostSignupRow, "label" | "needed" | "slotDate">;
  submitLabel: string;
  busy: boolean;
  mealTrain?: boolean;
  onSubmit: (row: { label: string; needed: number; slot_date: string | null }) => Promise<void>;
  onCancel?: () => void;
}) {
  const [label, setLabel] = useState(initial?.label ?? "");
  const [needed, setNeeded] = useState(initial?.needed ?? 1);
  const [date, setDate] = useState(initial?.slotDate ?? "");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    await onSubmit({ label, needed, slot_date: date || null });
    if (!initial) {
      setLabel("");
      setNeeded(1);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_10rem]">
        <Input
          label="What"
          value={label}
          onChange={setLabel}
          maxLength={MAX_SIGNUP_LABEL_LENGTH}
          placeholder={mealTrain ? "Dinner" : "Sides"}
          isRequired
        />
        <QuantityField label="How many" value={needed} onChange={setNeeded} max={MAX_SIGNUP_NEEDED} />
        <Input label="Day (optional)" type="date" value={date} onChange={setDate} />
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

function DaysForm({
  busy,
  mealTrain,
  onSubmit,
  onCancel,
}: {
  busy: boolean;
  mealTrain: boolean;
  onSubmit: (rows: NewSignupRow[]) => Promise<void>;
  onCancel?: () => void;
}) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [label, setLabel] = useState(mealTrain ? "Dinner" : "");
  const [needed, setNeeded] = useState(1);
  const [error, setError] = useState("");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!label.trim()) {
      setError("Say what each day needs, like \"Dinner\".");
      return;
    }
    const rows = rowsForDays(from, to || from, label.trim(), needed);
    if (!rows) {
      setError(`Pick a first and last day, up to ${MAX_SIGNUP_DAYS} days apart.`);
      return;
    }
    setError("");
    await onSubmit(rows);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="First day" type="date" value={from} onChange={setFrom} isRequired />
        <Input label="Last day" type="date" value={to} onChange={setTo} hint="Leave empty for one day." />
        <Input
          label="Each day needs"
          value={label}
          onChange={setLabel}
          maxLength={MAX_SIGNUP_LABEL_LENGTH}
          placeholder="Dinner"
          isRequired
        />
        <QuantityField label="People each day" value={needed} onChange={setNeeded} max={MAX_SIGNUP_NEEDED} />
      </div>
      {error && (
        <p role="alert" className="text-sm text-error-primary">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy}>
          Add days
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
