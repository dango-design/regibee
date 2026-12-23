"use client";

import { useState } from "react";
import { Plus, UserMinus } from "lucide-react";
import { Input } from "@/components/base/input/input";
import { SelectField } from "@/components/base/select/select-field";
import { PartnerFields } from "@/components/gift-history/gift-dialog";
import { PeoplePicker } from "@/components/gift-history/people-picker";
import { ProfileAvatar } from "@/components/profile-avatar";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { answerFrom } from "@/lib/action-answer";
import { mergeHistoryPeople, saveHistoryPeople, setGiftPartner } from "@/lib/actions/gift-history";
import { knownPeople, matchName, nameKey, type GiftHistory, type HistoryEntry, type PickedPerson } from "@/lib/gift-history";
import { MAX_PERSON_NAME_LENGTH } from "@/lib/households";

// The dialogs behind the "…" menus: who's on a page and which profile each
// one is, one person known by two names, and the viewer's partner.
// ph-no-capture keeps them out of PostHog's session recordings.

/** The most people on one page. */
const MAX_PEOPLE = 10;

interface PersonRow {
  rowKey: string;
  id?: string;
  was?: string;
  name: string;
  publicId: string;
}

let nextRow = 0;
const newRow = (): PersonRow => ({ rowKey: `new-${++nextRow}`, name: "", publicId: "" });

export function EditPeopleDialog({
  open,
  onOpenChange,
  entry,
  history,
  onSaved,
  saveAction = saveHistoryPeople,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entry: HistoryEntry;
  history: GiftHistory;
  onSaved: (entryKey: string) => void;
  saveAction?: typeof saveHistoryPeople;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="ph-no-capture max-h-[90vh] overflow-y-auto sm:max-w-lg" showCloseButton={false}>
        <EditPeopleForm entry={entry} history={history} saveAction={saveAction} onSaved={onSaved} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function EditPeopleForm({
  entry,
  history,
  saveAction,
  onSaved,
  onClose,
}: {
  entry: HistoryEntry;
  history: GiftHistory;
  saveAction: typeof saveHistoryPeople;
  onSaved: (entryKey: string) => void;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<PersonRow[]>(() =>
    entry.people.map((person) => ({
      rowKey: person.key,
      ...(person.id ? { id: person.id } : { was: person.name }),
      name: person.name,
      publicId: person.publicId ?? "",
    })),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const change = (rowKey: string, fields: Partial<PersonRow>) => {
    setRows((current) => current.map((row) => (row.rowKey === rowKey ? { ...row, ...fields } : row)));
    setError("");
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const known = knownPeople(history);
    const edits = rows
      .filter((row) => row.name.trim())
      .map((row) => {
        // A name typed here can be someone who already has a page.
        const isNew = !row.id && row.was === undefined;
        const same = isNew ? known.find((person) => nameKey(person.name) === nameKey(row.name)) : undefined;
        return {
          id: row.id ?? same?.id,
          ...(row.was ? { was: row.was } : {}),
          name: row.name,
          publicId: row.publicId || same?.publicId || null,
        };
      });
    if (edits.length === 0) return setError("Add a name.");
    setSaving(true);
    const result = await answerFrom(saveAction(edits, entry.people.flatMap((person) => person.id ?? [])));
    setSaving(false);
    if (!("success" in result)) return setError(result.error);
    onSaved(result.entryKey!);
    onClose();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Edit people</DialogTitle>
        <DialogDescription>People here share one page, like a couple. They aren&apos;t told.</DialogDescription>
      </DialogHeader>
      <form onSubmit={save} className="min-w-0 space-y-4">
        <ul className="space-y-4">
          {rows.map((row, i) => (
            <li key={row.rowKey} className="space-y-3 rounded-xl border border-secondary p-4">
              <div className="flex items-end gap-2">
                <Input
                  label="Name"
                  value={row.name}
                  onChange={(name) => change(row.rowKey, { name })}
                  maxLength={MAX_PERSON_NAME_LENGTH}
                  autoComplete="off"
                  autoFocus={i === rows.length - 1 && !row.name}
                  className="flex-1"
                />
                {rows.length > 1 && (
                  <RowActionsMenu
                    label={`More actions for ${row.name || "this person"}`}
                    className="size-10"
                    actions={[{ id: "off", label: row.id ? "Give them their own page" : "Take off this page", icon: UserMinus }]}
                    onAction={() => setRows((current) => current.filter((other) => other.rowKey !== row.rowKey))}
                  />
                )}
              </div>
              {history.followed.length > 0 && (
                <SelectField
                  label="Regibee profile"
                  value={row.publicId}
                  onChange={(publicId) => change(row.rowKey, { publicId })}
                  options={[
                    { value: "", label: "None" },
                    ...history.followed.map((person) => ({
                      value: person.publicId,
                      label: person.name,
                      icon: (
                        <span aria-hidden="true" className="flex shrink-0">
                          <ProfileAvatar size="sm" name={person.name} photoUrl={person.photoUrl} />
                        </span>
                      ),
                    })),
                  ]}
                />
              )}
            </li>
          ))}
        </ul>
        {rows.length < MAX_PEOPLE && (
          <Button type="button" variant="outline" size="sm" onClick={() => setRows((current) => [...current, newRow()])}>
            <span className="inline-flex items-center gap-1.5">
              <Plus aria-hidden="true" className="size-4" />
              Add someone
            </span>
          </Button>
        )}
        {error && (
          <p role="alert" className="text-sm text-error-primary">
            {error}
          </p>
        )}
        <DialogFooter sticky>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Save
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

/** "Rose Chen is the same person as Aunt Rose": puts two people's gifts on one page. */
export function SamePersonDialog({
  open,
  onOpenChange,
  person,
  history,
  onSaved,
  mergeAction = mergeHistoryPeople,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  person: PickedPerson;
  history: GiftHistory;
  onSaved: (entryKey: string) => void;
  mergeAction?: typeof mergeHistoryPeople;
}) {
  const [picked, setPicked] = useState<PickedPerson[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const others = knownPeople(history).filter(
    (other) => (person.id ? other.id !== person.id : nameKey(other.name) !== nameKey(person.name)),
  );
  const change = (next: boolean) => {
    setPicked([]);
    setError("");
    onOpenChange(next);
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const [into] = picked;
    if (!into) return setError("Pick who it is.");
    setSaving(true);
    setError("");
    const pick = ({ id, publicId, name }: PickedPerson) => ({ id, publicId, name });
    const result = await answerFrom(mergeAction(pick(person), pick(matchName(into.name, others).id ? matchName(into.name, others) : into)));
    setSaving(false);
    if (!("success" in result)) return setError(result.error);
    change(false);
    onSaved(result.entryKey!);
  };
  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className="ph-no-capture max-h-[90vh] overflow-y-auto sm:max-w-md" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Who is {person.name}?</DialogTitle>
          <DialogDescription>Their gifts move to that person&apos;s page. You can&apos;t undo this.</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="min-w-0 space-y-4">
          <PeoplePicker value={picked} onChange={setPicked} known={others} label="The same person as" max={1} />
          {error && (
            <p role="alert" className="text-sm text-error-primary">
              {error}
            </p>
          )}
          <DialogFooter sticky>
            <Button type="button" variant="outline" onClick={() => change(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving} disabled={picked.length === 0}>
              Put together
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Who the viewer gives and gets gifts with. */
export function PartnerDialog({
  open,
  onOpenChange,
  history,
  setPartner = setGiftPartner,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  history: GiftHistory;
  setPartner?: typeof setGiftPartner;
}) {
  const partner = history.people.find((person) => person.isPartner);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const clear = async () => {
    setSaving(true);
    setError("");
    const result = await answerFrom(setPartner(null));
    setSaving(false);
    if ("error" in result && result.error) return setError(result.error);
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="ph-no-capture max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Your partner</DialogTitle>
          {partner && <DialogDescription>Gifts can be from you and {partner.name}, and to you both.</DialogDescription>}
        </DialogHeader>
        {partner ? (
          <div className="space-y-3">
            {error && (
              <p role="alert" className="text-sm text-error-primary">
                {error}
              </p>
            )}
            <Button type="button" variant="outline" loading={saving} onClick={clear}>
              Stop giving gifts together
            </Button>
          </div>
        ) : (
          <PartnerFields known={knownPeople(history)} setPartner={setPartner} onSaved={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}
