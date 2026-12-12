"use client";

import { useState } from "react";
import Link from "next/link";
import { Button as AriaButton } from "react-aria-components";
import { Check, Loader2, Paintbrush } from "lucide-react";
import { titleFontStyle } from "@/app/invitation-fonts";
import { hasCoverPhoto, heroWords, ListHeroBand } from "@/components/list-hero-band";
import { Tooltip } from "@/components/base/tooltip/tooltip";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { setProfileHeader } from "@/lib/actions/profile";
import { setListHeader } from "@/lib/actions/registry";
import { registrySettingsHref } from "@/lib/registry-settings-sections";
import { DEFAULT_TITLE_FONT, TITLE_FONTS } from "@/lib/title-font-choices";
import {
  HEADER_COLORS,
  patternsFor,
  type HeaderChoice,
  type HeaderColor,
  type HeaderPhotoPlace,
  type HeaderOccasion,
  type HeaderPattern,
  type ListHeader,
} from "@/lib/list-headers";
import { HEADER_BAND, listHeaderVars } from "@/lib/list-header-style";
import { cx } from "@/lib/utils/cx";

const PHOTO_PLACES: { id: HeaderPhotoPlace; label: string }[] = [
  { id: "circle", label: "In a circle" },
  { id: "cover", label: "As the cover" },
];

function choiceClass(selected: boolean) {
  return cx(
    "flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-3 text-base transition outline-none focus-visible:ring-2 focus-visible:ring-brand-solid",
    selected ? "border-brand-solid font-semibold text-primary ring-1 ring-brand-solid" : "border-secondary text-secondary hover:border-primary",
  );
}

export interface HeaderPickerProps {
  /** The name on the preview of the band: the list's title, or the person's name. */
  title: string;
  /** What the band shows now. */
  header: ListHeader;
  /** The kind of list. Patterns that suit it come first. Null for a profile. */
  occasion?: HeaderOccasion | null;
  /** Opens the picker as soon as it mounts. For stories. */
  defaultOpen?: boolean;
  /**
   * Offers the title's font and, with a photo, whether it covers the band.
   * A list has both. A profile has neither: its photo always shows in a circle.
   */
  forList?: { photoUrl: string | null; photoSettingsHref: string };
  /** Saves the choice. Stories and the demo pass a stand-in. */
  save: (choice: HeaderChoice) => Promise<{ error: string | null }>;
}

/**
 * The Header button among the tools in a band (a paintbrush, named "Header"
 * for screen readers and in its tooltip), and the dialog it opens: a preview
 * of the band, its colors and its patterns. Saving reloads the page's data,
 * so the band changes behind the dialog. A list's page uses it through
 * ListHeaderPicker, and a profile through ProfileHeaderPicker.
 */
export function HeaderPicker({
  title,
  header,
  occasion = null,
  defaultOpen = false,
  forList,
  save: saveChoice,
}: HeaderPickerProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [color, setColor] = useState<HeaderColor>(header.color);
  const [pattern, setPattern] = useState<HeaderPattern>(header.pattern);
  const [font, setFont] = useState(header.font ?? DEFAULT_TITLE_FONT);
  const [photo, setPhoto] = useState<HeaderPhotoPlace>(header.photo ?? "circle");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openPicker = () => {
    // Start from what's saved, not from a choice that was cancelled.
    setColor(header.color);
    setPattern(header.pattern);
    setFont(header.font ?? DEFAULT_TITLE_FONT);
    setPhoto(header.photo ?? "circle");
    setError(null);
    setOpen(true);
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    const result = await saveChoice({ color: color.id, pattern: pattern.id, ...(forList && { font, photo }) });
    setSaving(false);
    if (result.error) setError(result.error);
    else setOpen(false);
  };

  const photoUrl = forList?.photoUrl ?? null;
  const preview: ListHeader = { color, pattern, font, photo };
  const cover = hasCoverPhoto(preview, photoUrl);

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
              header={preview}
              photoUrl={photoUrl}
              className="flex h-28 flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border border-secondary px-4 text-center"
            >
              <span
                className={cx("line-clamp-2 text-2xl font-bold break-words", heroWords(cover).title)}
                style={titleFontStyle(font)}
              >
                {title}
              </span>
            </ListHeroBand>
          </div>

          {photoUrl ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium text-secondary">Photo</legend>
              <div role="radiogroup" aria-label="Photo" className="grid grid-cols-2 gap-2">
                {PHOTO_PLACES.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={photo === option.id}
                    onClick={() => setPhoto(option.id)}
                    className={choiceClass(photo === option.id)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </fieldset>
          ) : (
            forList && (
              <p className="text-sm text-tertiary">
                <Link href={forList.photoSettingsHref} className="font-medium text-brand-tertiary hover:underline">
                  Add a photo
                </Link>{" "}
                to use it as the cover.
              </p>
            )
          )}

          {forList && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium text-secondary">Title font</legend>
              <div role="radiogroup" aria-label="Title font" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {TITLE_FONTS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={font === option.id}
                    onClick={() => setFont(option.id)}
                    className={choiceClass(font === option.id)}
                    style={titleFontStyle(option.id)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          {/* A cover photo hides the band, so its color and pattern would change nothing here. */}
          {!cover && (
            <>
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
                  {patternsFor(occasion).map((option) => {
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

            </>
          )}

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

export interface ListHeaderPickerProps extends Omit<HeaderPickerProps, "save" | "occasion" | "forList"> {
  registryId: string;
  /** The list's own photo, which can cover the band. */
  photoUrl?: string | null;
  /** Put in front of the link to Settings. The demo passes "/demo". */
  basePath?: string;
  occasion: HeaderOccasion | null;
  saveAction?: (registryId: string, choice: HeaderChoice) => Promise<{ error: string | null }>;
}

/** The Header button on a list's own page. Any of its managers can use it. */
export function ListHeaderPicker({
  registryId,
  photoUrl = null,
  basePath = "",
  saveAction = setListHeader,
  ...props
}: ListHeaderPickerProps) {
  return (
    <HeaderPicker
      {...props}
      forList={{ photoUrl, photoSettingsHref: registrySettingsHref(registryId, "general", basePath) }}
      save={(choice) => saveAction(registryId, choice)}
    />
  );
}

/** The Header button on your own profile. */
export function ProfileHeaderPicker({
  saveAction = setProfileHeader,
  ...props
}: Omit<HeaderPickerProps, "save" | "forList"> & { saveAction?: HeaderPickerProps["save"] }) {
  return <HeaderPicker {...props} save={saveAction} />;
}
