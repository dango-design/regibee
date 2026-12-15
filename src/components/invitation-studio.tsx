"use client";

import { useState, useSyncExternalStore } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { Monitor, Smartphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { UnsavedChangesDialog } from "@/components/unsaved-changes-warning";
import { cx } from "@/lib/utils/cx";

export type Device = "phone" | "computer";

// Tailwind's lg: a wide screen shows the controls and the preview side by side.
const WIDE = "(min-width: 64rem)";

/** Whether the window is lg or wider. Only one preview is drawn at a time, so its ids stay unique. */
function useWide() {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(WIDE);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}

/** Two or three buttons that act as one choice, like iOS's segmented control. */
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; icon?: typeof Monitor }[];
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cx("inline-flex rounded-lg bg-secondary p-0.5", className)}>
      {options.map((option) => {
        const Icon = option.icon;
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cx(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold transition outline-none focus-visible:ring-2 focus-visible:ring-brand-solid max-sm:min-h-10",
              selected ? "bg-primary text-primary shadow-xs" : "text-tertiary hover:text-secondary",
            )}
          >
            {Icon && <Icon aria-hidden="true" className="size-4" />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * The invitation designer: the whole screen, with the invitation's controls
 * on one side and the invitation as guests see it on the other, changing as
 * the host picks. On a phone there's room for one at a time, so Edit and
 * Preview switch between them. Done closes it and keeps the changes; the
 * event form saves. The X closes it and puts back the invitation as it was
 * when the designer opened, asking first if anything changed.
 *
 * A registry or a wishlist is designed here too (src/components/list-designer.tsx).
 * There Done saves, so it can be busy or fail.
 */
export function InvitationStudio({
  isOpen,
  onClose,
  onDiscard,
  hasChanges = false,
  controls,
  preview,
  readOnly = false,
  heading = "Invitation",
  previewNote = "What guests see. The guest and their names are examples.",
  previewTools,
  ownWindow = false,
  saving = false,
  error = null,
}: {
  isOpen: boolean;
  onClose: () => void;
  /** Closes the designer and puts back what was there when it opened. */
  onDiscard: () => void;
  /** Something changed since the designer opened, so the X asks first. */
  hasChanges?: boolean;
  /** The invitation's fields. */
  controls: React.ReactNode;
  /** The invitation as guests see it, at a phone's width or a computer's. */
  preview: (device: Device) => React.ReactNode;
  /** The support pages: everything shows, but only Done and the preview's switches work. */
  readOnly?: boolean;
  /** What's being designed. */
  heading?: string;
  /** The line above the preview. */
  previewNote?: string;
  /** More switches above the preview, such as which guest it shows. */
  previewTools?: React.ReactNode;
  /**
   * The preview draws in a window of its own (PreviewWindow), which scrolls by
   * itself. It can then show a computer's layout on a narrow screen too.
   */
  ownWindow?: boolean;
  /** Done is saving. */
  saving?: boolean;
  /** Why the last save didn't work. */
  error?: string | null;
}) {
  // A phone shows the controls or the preview; a wide screen shows both.
  const [view, setView] = useState<"edit" | "preview">("edit");
  const wide = useWide();
  // Most guests open their invitation on a phone, so the preview starts there.
  // One in its own window starts with the kind of screen it's designed on.
  const [picked, setDevice] = useState<Device | null>(null);
  const device = picked ?? (ownWindow && wide ? "computer" : "phone");
  const [asking, setAsking] = useState(false);

  const exit = () => {
    if (saving) return;
    if (hasChanges) setAsking(true);
    else onDiscard();
  };

  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={(open) => {
        // Escape keeps the changes, like Done. It's ignored while the dialog asks.
        if (!open && !asking && !saving) onClose();
      }}
      isDismissable={false}
      className="fixed inset-0 z-50 bg-primary"
    >
      <Modal className="h-dvh w-full outline-hidden">
        <Dialog aria-labelledby="invitation-studio-title" className="flex h-full flex-col outline-hidden">
          <header className="flex shrink-0 items-center gap-3 border-b border-secondary px-4 py-3 sm:px-6">
            {!readOnly && (
              <Button type="button" variant="ghost" size="icon" onClick={exit} aria-label="Close without saving" className="-ml-2">
                <X aria-hidden="true" className="size-5" />
              </Button>
            )}
            <Heading slot="title" id="invitation-studio-title" className="min-w-0 flex-1 truncate text-lg font-semibold text-primary">
              {/* A phone has no room for the word beside the X, Edit, Preview and Done. */}
              <span className="max-sm:sr-only">{heading}</span>
            </Heading>
            <Segmented
              label="Show"
              value={view}
              onChange={setView}
              options={[
                { value: "edit", label: "Edit" },
                { value: "preview", label: "Preview" },
              ]}
              className="lg:hidden"
            />
            <Button type="button" onClick={onClose} disabled={saving}>
              {saving ? "Saving…" : "Done"}
            </Button>
          </header>
          {error && (
            <p role="alert" className="shrink-0 border-b border-secondary bg-error-primary px-4 py-2 text-sm text-error-primary sm:px-6">
              {error}
            </p>
          )}

          <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(22rem,28rem)_1fr]">
            <div
              inert={readOnly}
              className={cx(
                "h-full overflow-y-auto overscroll-contain px-4 py-5 sm:px-6 lg:border-r lg:border-secondary",
                view === "preview" && "max-lg:hidden",
              )}
            >
              <div className="mx-auto flex max-w-xl flex-col gap-8">{controls}</div>
            </div>

            <div className={cx("flex h-full flex-col bg-secondary", view === "edit" && "max-lg:hidden")}>
              {/* The switches stay put above the preview, which scrolls by itself. A narrow
                  window previews an invitation only as a phone, and its note scrolls with it. */}
              <div
                className={cx(
                  "flex shrink-0 flex-wrap items-center justify-between gap-3 px-4 pt-5 sm:px-8",
                  !ownWindow && cx("border-b border-secondary pb-4", !previewTools && "max-lg:hidden"),
                )}
              >
                <p className={cx("text-sm text-tertiary", !ownWindow && "max-lg:hidden")}>{previewNote}</p>
                <div className="flex flex-wrap gap-3">
                  {previewTools}
                  <Segmented
                    label="Preview on"
                    value={device}
                    onChange={setDevice}
                    options={[
                      { value: "phone", label: "Phone", icon: Smartphone },
                      { value: "computer", label: "Computer", icon: Monitor },
                    ]}
                    className={ownWindow ? undefined : "max-lg:hidden"}
                  />
                </div>
              </div>

              {/* The preview's window: a background stays put in it and is as tall as it is
                  (--window-height). The padding is inside, so it isn't taken off that height. */}
              <div data-preview-pane className="min-h-0 flex-1 overflow-y-auto overscroll-contain [container-type:size]">
                <div
                  className={cx(
                    // The space above is in here, or the pane would cut off the line around the preview.
                    "px-4 py-5 [--window-height:100cqh] sm:px-8",
                    // Its own window fills the pane and scrolls inside.
                    ownWindow ? "flex h-full flex-col" : "lg:py-8",
                  )}
                >
                  {!ownWindow && <p className="mb-4 text-sm text-tertiary lg:hidden">{previewNote}</p>}
                  {/* A narrow window always previews an invitation's phone layout. */}
                  {wide || view === "preview" ? preview(wide || ownWindow ? device : "phone") : null}
                </div>
              </div>
            </div>
          </div>
        </Dialog>
        <UnsavedChangesDialog
          open={asking}
          onKeepEditing={() => setAsking(false)}
          onLeave={() => {
            setAsking(false);
            onDiscard();
          }}
        />
      </Modal>
    </ModalOverlay>
  );
}
