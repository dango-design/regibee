"use client";

import { useEffect, useState } from "react";
import { Lock, Trash2 } from "lucide-react";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { DIALOG_FOOTER_MENU, RowActionsMenu } from "@/components/row-actions-menu";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { noAnswer } from "@/lib/action-answer";
import { deleteInspiration, saveInspiration, updateInspiration } from "@/lib/actions/inspirations";
import { INSPIRATION_NOTE_MAX, INSPIRATION_TITLE_MAX, inspirationName, type Inspiration } from "@/lib/inspiration";
import { cx } from "@/lib/utils/cx";

// Saves something to come back to, or changes a save's name and note. A link
// or a note is enough. The page behind the link is never read.

export interface InspirationDialogProps {
  /** The button that opens the dialog. */
  trigger: React.ReactNode;
  /** The save to change. Leave unset for a new one. */
  save?: Inspiration;
  /** Open on load with this link filled in. For links shared from a phone (/share). */
  openWithLink?: { url: string; title?: string };
  // Stories pass stand-ins. The page uses the real server actions.
  saveAction?: typeof saveInspiration;
  updateAction?: typeof updateInspiration;
  deleteAction?: typeof deleteInspiration;
  /** Hears what happened, to say it on the page. */
  onDone: (notice: string) => void;
}

const NOT_SAVED = "It wasn't saved. Try again in a moment.";

export function InspirationDialog({
  trigger,
  save,
  openWithLink,
  saveAction = saveInspiration,
  updateAction = updateInspiration,
  deleteAction = deleteInspiration,
  onDone,
}: InspirationDialogProps) {
  const [open, setOpen] = useState(Boolean(openWithLink));
  const [url, setUrl] = useState(openWithLink?.url ?? "");
  const [title, setTitle] = useState(save?.title ?? openWithLink?.title ?? "");
  const [note, setNote] = useState(save?.note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  // Take the share off the address, so a reload doesn't open the dialog again.
  useEffect(() => {
    if (openWithLink) window.history.replaceState(null, "", window.location.pathname);
    // Runs once, for the link the page opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The form starts from the save as it is now, so it's reset on opening as
  // well as closing.
  const changeOpen = (next: boolean) => {
    setUrl("");
    setTitle(save?.title ?? "");
    setNote(save?.note ?? "");
    setSaving(false);
    setError("");
    setConfirmingDelete(false);
    setOpen(next);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      if (save) {
        const result = await updateAction(save.id, { title, note });
        if ("error" in result) throw new SaveError(result.error);
        changeOpen(false);
        onDone("Saved your changes.");
      } else {
        const result = await saveAction({ url, title, note });
        if ("error" in result) throw new SaveError(result.error);
        changeOpen(false);
        onDone(result.already ? "You saved that one before." : `Saved “${inspirationName(result.save)}”.`);
      }
    } catch (thrown) {
      setError(thrown instanceof SaveError ? thrown.message : noAnswer(thrown, NOT_SAVED));
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!save) return;
    setError("");
    setSaving(true);
    try {
      const result = await deleteAction(save.id);
      if ("error" in result) throw new SaveError(result.error);
      changeOpen(false);
      onDone(`Deleted “${inspirationName(save)}”.`);
    } catch (thrown) {
      setError(thrown instanceof SaveError ? thrown.message : noAnswer(thrown, "It wasn't deleted. Try again in a moment."));
      setSaving(false);
      setConfirmingDelete(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      {/* ph-no-capture keeps the dialog out of PostHog's session recordings. */}
      <DialogContent className="ph-no-capture max-h-[90vh] overflow-y-auto sm:max-w-lg" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{save ? "Edit inspiration" : "Save inspiration"}</DialogTitle>
          <DialogDescription>
            <Lock aria-hidden="true" className="mr-1 inline size-3.5 align-[-2px]" />
            Only you can see this.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="min-w-0 space-y-5">
          {!save && (
            <Input
              label="Link"
              placeholder="https://www.example.com/..."
              value={url}
              onChange={setUrl}
              inputMode="url"
              autoComplete="off"
              autoCorrect="off"
              spellCheck="false"
              enterKeyHint="next"
            />
          )}
          <TextArea
            label="Note (optional)"
            placeholder="Cozy reading corner, the lamp at the end…"
            value={note}
            onChange={setNote}
            maxLength={INSPIRATION_NOTE_MAX}
            rows={3}
          />
          <Input
            label="Name (optional)"
            placeholder={save ? inspirationName({ ...save, title: null }) : undefined}
            value={title}
            onChange={setTitle}
            maxLength={INSPIRATION_TITLE_MAX}
            autoComplete="off"
            enterKeyHint="done"
          />

          {error && (
            <p role="alert" className="text-sm text-error-primary">
              {error}
            </p>
          )}

          {confirmingDelete && save && (
            <div className="rounded-lg bg-error-primary p-3">
              <p role="alert" className="text-sm text-primary">
                Delete &ldquo;{inspirationName(save)}&rdquo;? You can&apos;t undo this.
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
            <Button type="button" variant="outline" onClick={() => changeOpen(false)}>
              Cancel
            </Button>
            {save && !confirmingDelete && (
              <RowActionsMenu
                label="More actions"
                placement="top start"
                className={cx(DIALOG_FOOTER_MENU, "order-first")}
                disabled={saving}
                actions={[{ id: "delete", label: "Delete", icon: Trash2, destructive: true }]}
                onAction={() => setConfirmingDelete(true)}
              />
            )}
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** What the server said went wrong, ready to show. */
class SaveError extends Error {}
