"use client";

// The window an email to guests is edited in: the form on the left, the email
// on the right, each scrolling by itself, and the buttons always in view. The
// composer (event-send-composer.tsx) and the day-before reminder
// (day-before-dialog.tsx) share it. It always opens as a modal over the page,
// so the host still sees where they were, and a button makes it fill the
// screen. On a phone it always fills it. Under `lg`, Edit and Preview take turns.

import { useState, type ReactNode } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { Loader2, Maximize2, Minimize2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog as SmallDialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Segmented } from "@/components/invitation-studio";
import { cx } from "@/lib/utils/cx";

export type EditorView = "edit" | "preview";

export function EmailEditor({
  open,
  title,
  badge,
  onClose,
  onEscape = onClose,
  busy = false,
  view,
  onViewChange,
  form,
  list,
  preview,
  footer,
  footerClassName,
  children,
}: {
  open: boolean;
  title: string;
  /** A word beside the title, like "Automatic". */
  badge?: string;
  /** The X. It can ask first, so it doesn't have to close anything. */
  onClose: () => void;
  /** Escape, or a click outside. The X's, unless something inside closes first. */
  onEscape?: () => void;
  /** Something is being saved or sent, so nothing closes. */
  busy?: boolean;
  view: EditorView;
  onViewChange: (view: EditorView) => void;
  form: ReactNode;
  /** A list of guests to show in the form's place. The form keeps what was typed. */
  list?: ReactNode;
  preview: ReactNode;
  footer: ReactNode;
  footerClassName?: string;
  /** Dialogs that open on top. */
  children?: ReactNode;
}) {
  const [full, setFull] = useState(false);
  const Resize = full ? Minimize2 : Maximize2;
  return (
    <ModalOverlay
      isOpen={open}
      isDismissable
      // A toast isn't part of the page behind: its Undo must not close the email.
      shouldCloseOnInteractOutside={(element) => !element.closest("[data-sonner-toaster]")}
      onOpenChange={(next) => !next && !busy && onEscape()}
      className={cx(
        "fixed inset-0 z-50 flex items-center justify-center",
        full ? "bg-primary" : "max-sm:bg-primary sm:bg-overlay/70 sm:p-4 sm:backdrop-blur-[6px] lg:p-6",
      )}
    >
      <Modal
        className={(state) =>
          cx(
            "h-full w-full bg-primary outline-hidden",
            !full && "sm:max-h-[60rem] sm:max-w-[80rem] sm:overflow-hidden sm:rounded-2xl sm:border sm:border-secondary sm:shadow-lg",
            state.isEntering && "duration-200 ease-out animate-in fade-in sm:zoom-in-95",
          )
        }
      >
        <Dialog className="flex h-full flex-col outline-hidden">
          <header className="flex shrink-0 items-center gap-2 border-b border-secondary px-4 py-3 sm:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Heading slot="title" className="min-w-0 truncate text-lg font-semibold text-primary">
                {title}
              </Heading>
              {badge && (
                <span className="shrink-0 rounded-full bg-brand-primary px-2 py-0.5 text-xs font-medium text-brand-secondary">{badge}</span>
              )}
            </div>
            <Segmented
              label="Show"
              className="lg:hidden"
              value={view}
              onChange={onViewChange}
              options={[
                { value: "edit", label: "Edit" },
                { value: "preview", label: "Preview" },
              ]}
            />
            <Button
              variant="ghost"
              size="icon"
              className="max-sm:hidden"
              aria-label={full ? "Exit full screen" : "Full screen"}
              title={full ? "Exit full screen" : "Full screen"}
              onClick={() => setFull(!full)}
            >
              <Resize aria-hidden="true" className="size-4" />
            </Button>
            {/* Not disabled while busy: focus comes back here after "Save this as a draft?", and the browser takes it off a disabled button. */}
            <Button variant="ghost" size="icon" className="-mr-2" aria-label="Close" onClick={() => !busy && onClose()}>
              <X aria-hidden="true" className="size-5" />
            </Button>
          </header>

          <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(24rem,34rem)_minmax(0,1fr)]">
            {/* The choices, or the list of guests in their place */}
            <div className={cx("h-full min-h-0 lg:border-r lg:border-secondary", view === "preview" && "max-lg:hidden")}>
              {list}
              <div className={cx("h-full overflow-y-auto overscroll-contain px-4 py-5 sm:px-6", list && "hidden")}>
                <div className="mx-auto flex max-w-xl flex-col gap-5">{form}</div>
              </div>
            </div>
            {/* The email as a guest gets it */}
            <div className={cx("flex h-full min-h-0 flex-col bg-secondary px-4 py-5 sm:px-8", view === "edit" && "max-lg:hidden")}>
              <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col">{preview}</div>
            </div>
          </div>

          <footer
            className={cx(
              "flex shrink-0 flex-col gap-3 border-t border-secondary px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6",
              footerClassName,
            )}
          >
            {footer}
          </footer>
        </Dialog>
      </Modal>
      {children}
    </ModalOverlay>
  );
}

/**
 * What closing an email with changes asks. A new email or a draft can be kept
 * as a draft. One that goes by itself, like a scheduled email or Regibee's own
 * reminders, saves over what it was.
 */
export function SaveEmailDialog({
  open,
  draft,
  saveLabel = draft ? "Save draft" : "Save changes",
  working = false,
  onSave,
  onDiscard,
  onKeepEditing,
}: {
  open: boolean;
  draft: boolean;
  saveLabel?: string;
  working?: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onKeepEditing: () => void;
}) {
  return (
    <SmallDialog open={open} onOpenChange={(next) => !next && !working && onKeepEditing()}>
      <DialogContent className="sm:max-w-md" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{draft ? "Save this as a draft?" : "Save your changes?"}</DialogTitle>
          <DialogDescription>
            {draft ? "You can finish it later from Messages. Nothing is sent." : "Without saving, it goes out as it was before."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={onKeepEditing} disabled={working} className="sm:mr-auto sm:-ml-3">
            Keep editing
          </Button>
          <Button variant="outline" onClick={onDiscard} disabled={working}>
            Don&apos;t save
          </Button>
          <Button onClick={onSave} disabled={working} autoFocus>
            <span className="inline-flex items-center gap-1.5">
              {working && <Loader2 className="size-4 animate-spin" />}
              {saveLabel}
            </span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </SmallDialog>
  );
}
