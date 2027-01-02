"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, ChevronLeft, ChevronRight, Flag, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { AgreeToTerms } from "@/components/agree-to-terms";
import { ReportDialog } from "@/components/report-dialog";
import { DIALOG_FOOTER_MENU, RowActionsMenu, type RowAction } from "@/components/row-actions-menu";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { answerFrom } from "@/lib/action-answer";
import { removeEventPhoto } from "@/lib/actions/event-photos";
import type { sendReport } from "@/lib/actions/reports";
import { notAddedText, type AlbumPhoto, type EventAlbum } from "@/lib/event-photos";
import { SECTION_CARD } from "@/lib/invitation-style";
import { uploadEventPhoto } from "@/lib/upload-event-photo";
import { cx } from "@/lib/utils/cx";

/**
 * An event's photo album, on the invitation and on the host's Photos tab.
 * Guests on their own link and hosts add photos and see everyone's. Everyone
 * can remove their own, and a host anyone's (see
 * .claude/rules/event-photos.md).
 */
export function EventPhotos({
  slug,
  token,
  album,
  note = "Only guests and hosts see these.",
  signedOut = false,
  readOnly = false,
  uploadAction = uploadEventPhoto,
  removeAction = removeEventPhoto,
  reportAction,
}: {
  slug: string;
  /** The guest's own token, or null for a host. */
  token: string | null;
  album: EventAlbum;
  /** Who sees the photos, under the heading. */
  note?: string;
  /** The viewer has no account, so the button asks them to agree to the terms. */
  signedOut?: boolean;
  /** The support team's copy: photos open, and nothing can be changed. */
  readOnly?: boolean;
  /** These stand in for the server, for stories. */
  uploadAction?: typeof uploadEventPhoto;
  removeAction?: typeof removeEventPhoto;
  reportAction?: typeof sendReport;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ at: number; of: number } | null>(null);
  const [error, setError] = useState("");
  // Photos added or removed here, until the refreshed page brings them.
  const [added, setAdded] = useState<AlbumPhoto[]>([]);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState("");
  const [reporting, setReporting] = useState<AlbumPhoto | null>(null);

  const loaded = new Set(album.photos.map((photo) => photo.id));
  const photos = [...added.filter((photo) => !loaded.has(photo.id)), ...album.photos].filter((photo) => !removed.has(photo.id));
  const at = photos.findIndex((photo) => photo.id === openId);
  const open = at >= 0 ? photos[at] : null;

  const show = (id: string | null) => {
    setOpenId(id);
    setAsking(false);
    setRemoveError("");
  };

  // One at a time: a phone's memory holds few full-size photos.
  const add = async (files: File[]) => {
    setError("");
    let failed = 0;
    let reason = "";
    for (const [i, file] of files.entries()) {
      setProgress({ at: i + 1, of: files.length });
      const result = await answerFrom(
        uploadAction({ slug, token, file }),
        "The photo may not have been added. Check your connection and try again.",
      );
      if (result.error === null) {
        const { photo } = result;
        setAdded((current) => [photo, ...current]);
        continue;
      }
      failed += 1;
      reason = result.error;
      if ("stop" in result && result.stop) {
        failed += files.length - i - 1;
        break;
      }
    }
    setProgress(null);
    if (failed > 0) setError(notAddedText(failed, files.length, reason));
    if (failed < files.length) router.refresh();
  };

  const remove = async (photo: AlbumPhoto) => {
    setRemoving(true);
    setRemoveError("");
    const result = await answerFrom(removeAction({ slug, token, photoId: photo.id }));
    setRemoving(false);
    if (result.error !== null) {
      setRemoveError(result.error);
      return;
    }
    setRemoved((current) => new Set(current).add(photo.id));
    show(null);
    router.refresh();
  };

  const actions = (photo: AlbumPhoto): RowAction[] =>
    readOnly
      ? []
      : [
          ...(photo.mine ? [] : [{ id: "report", label: "Report photo", icon: Flag }]),
          ...(photo.mine || album.canModerate ? [{ id: "remove", label: "Remove photo", icon: Trash2, destructive: true }] : []),
        ];

  return (
    <section
      id="photos"
      aria-labelledby="photos-heading"
      // Never in PostHog's recordings (see "Analytics" in .claude/rules/analytics.md).
      className={cx("ph-no-capture flex scroll-mt-4 flex-col gap-4 rounded-2xl border border-secondary p-4 sm:p-5", SECTION_CARD)}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary">
          <Camera aria-hidden="true" className="size-4.5 text-brand-tertiary" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="photos-heading" className="font-medium text-primary">
            Photos
          </h2>
          <p className="text-sm text-tertiary">{note}</p>
        </div>
        {album.canAdd && !readOnly && (
          <>
            <input
              ref={input}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              tabIndex={-1}
              aria-hidden="true"
              onChange={(event) => {
                const files = [...(event.target.files ?? [])];
                // So picking the same photo again still adds it.
                event.target.value = "";
                if (files.length > 0) void add(files);
              }}
            />
            <Button type="button" variant="outline" disabled={progress !== null} onClick={() => input.current?.click()}>
              <span className="inline-flex items-center gap-1.5">
                {progress ? (
                  <Loader2 aria-hidden="true" className="size-4 shrink-0 animate-spin" />
                ) : (
                  <ImagePlus aria-hidden="true" className="size-4 shrink-0" />
                )}
                {!progress ? "Add photos" : progress.of === 1 ? "Adding…" : `Adding ${progress.at} of ${progress.of}…`}
              </span>
            </Button>
          </>
        )}
      </div>
      {album.canAdd && !readOnly && signedOut && <AgreeToTerms by="adding photos" align="start" />}
      {error && (
        <p role="alert" className="text-sm text-error-primary">
          {error}
        </p>
      )}

      {photos.length > 0 ? (
        <ul className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
          {photos.map((photo, i) => (
            <li key={photo.id}>
              <button
                type="button"
                onClick={() => show(photo.id)}
                aria-label={`Open photo ${i + 1} of ${photos.length}, from ${photo.mine ? "you" : photo.name}`}
                className="block aspect-square w-full cursor-pointer overflow-hidden rounded-lg bg-secondary outline-focus-ring focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- a link that expires, already the right size */}
                <img src={photo.smallUrl} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-tertiary">No photos yet.</p>
      )}

      <Dialog open={open !== null && reporting === null} onOpenChange={(next) => !next && show(null)}>
        <DialogContent size="wide" className="ph-no-capture">
          {open && (
            <div
              className="flex flex-col gap-4"
              onKeyDown={(event) => {
                if (event.key === "ArrowLeft" && at > 0) show(photos[at - 1].id);
                if (event.key === "ArrowRight" && at < photos.length - 1) show(photos[at + 1].id);
              }}
            >
              <DialogHeader className="pr-10">
                <DialogTitle>{open.mine ? "Your photo" : `From ${open.name}`}</DialogTitle>
              </DialogHeader>
              {/* eslint-disable-next-line @next/next/no-img-element -- a link that expires, already the right size */}
              <img
                key={open.id}
                src={open.url}
                alt={`Photo from ${open.mine ? "you" : open.name}`}
                width={open.width}
                height={open.height}
                className="mx-auto h-auto max-h-[70dvh] w-auto max-w-full rounded-lg bg-secondary object-contain"
              />
              {removeError && (
                <p role="alert" className="text-sm text-error-primary">
                  {removeError}
                </p>
              )}
              {asking ? (
                <div className="flex items-center justify-end gap-3">
                  <p className="mr-auto min-w-0 text-sm text-secondary">Remove this photo for everyone?</p>
                  <Button type="button" variant="outline" disabled={removing} onClick={() => setAsking(false)}>
                    Keep it
                  </Button>
                  <Button type="button" variant="destructive" disabled={removing} onClick={() => remove(open)}>
                    {removing ? "Removing…" : "Remove"}
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <RowActionsMenu
                    label="More actions for this photo"
                    placement="top start"
                    className={DIALOG_FOOTER_MENU}
                    actions={actions(open)}
                    onAction={(id) => (id === "report" ? setReporting(open) : setAsking(true))}
                  />
                  <p className="ml-auto text-sm text-tertiary tabular-nums">
                    {at + 1} of {photos.length}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Previous photo"
                    disabled={at === 0}
                    onClick={() => show(photos[at - 1].id)}
                  >
                    <ChevronLeft aria-hidden="true" className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Next photo"
                    disabled={at === photos.length - 1}
                    onClick={() => show(photos[at + 1].id)}
                  >
                    <ChevronRight aria-hidden="true" className="size-4" />
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
      {reporting && (
        <ReportDialog
          open
          onOpenChange={(next) => !next && setReporting(null)}
          target={{ kind: "photo", slug, token, photoId: reporting.id }}
          name={reporting.name}
          {...(reportAction ? { sendAction: reportAction } : {})}
        />
      )}
    </section>
  );
}
