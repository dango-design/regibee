"use client";

import { useState } from "react";
import { Button as AriaButton } from "react-aria-components";
import { Check, Loader2, Paintbrush } from "lucide-react";
import { ListHeroBand } from "@/components/list-hero-band";
import { Tooltip } from "@/components/base/tooltip/tooltip";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { answerFrom } from "@/lib/action-answer";
import { setProfileHeader } from "@/lib/actions/profile";
import {
  HEADER_COLORS,
  HEADER_PATTERNS,
  type HeaderChoice,
  type HeaderColor,
  type HeaderPattern,
  type ListHeader,
} from "@/lib/list-headers";
import { HEADER_BAND, listHeaderVars } from "@/lib/list-header-style";
import { cx } from "@/lib/utils/cx";

export interface ProfileHeaderPickerProps {
  /** The name on the preview of the band. */
  title: string;
  /** What the band shows now. */
  header: ListHeader;
  /** Opens the picker as soon as it mounts. For stories. */
  defaultOpen?: boolean;
  /** Saves the choice. Stories and the demo pass a stand-in. */
  saveAction?: (choice: HeaderChoice) => Promise<{ error: string | null }>;
}

/**
 * The Header button on your own profile (a paintbrush, named "Header"
 * for screen readers and in its tooltip), and the dialog it opens: a preview
 * of the band, its colors and its patterns. Saving reloads the page's data,
 * so the band changes behind the dialog. A list has a whole design instead
 * (ListDesigner).
 */
export function ProfileHeaderPicker({ title, header, defaultOpen = false, saveAction = setProfileHeader }: ProfileHeaderPickerProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [color, setColor] = useState<HeaderColor>(header.color);
  const [pattern, setPattern] = useState<HeaderPattern>(header.pattern);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openPicker = () => {
    // Start from what's saved, not from a choice that was cancelled.
    setColor(header.color);
    setPattern(header.pattern);
    setError(null);
    setOpen(true);
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    const result = await answerFrom(saveAction({ color: color.id, pattern: pattern.id }));
    setSaving(false);
    if (result.error) setError(result.error);
    else setOpen(false);
  };

  return (
    <>
      {/* Sized and styled like OwnerListTop's other tools beside it. */}
      <Tooltip title="Header" placement="bottom">
        <AriaButton
          aria-label="Header"
          onPress={openPicker}
          className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-secondary transition outline-none hover:bg-primary/80 hover:text-primary focus-visible:ring-2 focus-visible:ring-brand-solid max-sm:size-11"
        >
          <Paintbrush aria-hidden="true" className="size-[18px]" />
        </AriaButton>
      </Tooltip>

      <Dialog open={open} onOpenChange={(next) => !saving && setOpen(next)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Header</DialogTitle>
          </DialogHeader>

          {/* The band as it will look, with the name. */}
          <div aria-hidden="true">
            <ListHeroBand
              header={{ color, pattern }}
              className="flex h-28 flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border border-secondary px-4 text-center"
            >
              <span
                className="line-clamp-2 text-2xl font-bold break-words text-primary"
              >
                {title}
              </span>
            </ListHeroBand>
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium text-secondary">Color</legend>
            <div role="radiogroup" aria-label="Color" className="flex flex-wrap gap-2">
              {HEADER_COLORS.map((option) => {
                const selected = option.id === color.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={option.label}
                    title={option.label}
                    onClick={() => setColor(option)}
                    className={cx(
                      "flex size-9 cursor-pointer items-center justify-center rounded-full border transition outline-none focus-visible:ring-2 focus-visible:ring-brand-solid focus-visible:ring-offset-2 max-sm:size-11",
                      selected ? "border-(--swatch-ink) ring-2 ring-(--swatch-ink) ring-offset-2 ring-offset-bg-primary" : "border-secondary",
                    )}
                    style={
                      {
                        background: `linear-gradient(135deg, ${option.light.bg} 50%, ${option.light.pattern} 50%)`,
                        "--swatch-ink": option.light.ink,
                      } as React.CSSProperties
                    }
                  >
                    {selected && <Check aria-hidden="true" className="size-4" style={{ color: option.light.ink }} />}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium text-secondary">Pattern</legend>
            <div role="radiogroup" aria-label="Pattern" className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {HEADER_PATTERNS.map((option) => {
                const selected = option.id === pattern.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setPattern(option)}
                    className="group flex cursor-pointer flex-col items-center gap-1 rounded-xl outline-none"
                  >
                    <span
                      className={cx(
                        HEADER_BAND,
                        "block h-14 w-full rounded-lg border transition group-focus-visible:ring-2 group-focus-visible:ring-brand-solid",
                        selected ? "border-transparent ring-2 ring-(--header-ink) dark:ring-(--header-ink-dark)" : "border-secondary",
                      )}
                      style={listHeaderVars({ color, pattern: option })}
                    />
                    <span className={cx("text-xs", selected ? "font-semibold text-primary" : "text-tertiary")}>
                      {option.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {error && (
            <p role="alert" className="text-sm text-error-primary">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={save} disabled={saving}>
              <span className="inline-flex items-center gap-1.5">
                {saving && <Loader2 className="size-4 animate-spin" />}
                Save
              </span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
