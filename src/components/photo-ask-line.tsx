"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Check } from "lucide-react";
import { PhotoUploadButton } from "@/components/photo-upload-button";
import { Button } from "@/components/ui/button";
import { answerFrom } from "@/lib/action-answer";
import { closePhotoAsk, setProfilePhoto } from "@/lib/actions/profile";
import { hidePhotoAsk, shownPhotoAsk, subscribePhotoAsk } from "@/lib/photo-ask";
import { uploadProfilePhoto } from "@/lib/upload-profile-photo";
import type { PhotoUploadResult } from "@/lib/upload-registry-photo";
import { cx } from "@/lib/utils/cx";

/**
 * Asks someone without a profile photo to add one, in the place they just
 * followed, approved or invited someone (src/lib/photo-ask.ts). Shows nothing
 * until offerPhotoAsk names this spot. "Not now" means it never asks again.
 */
export function PhotoAskLine({
  spot,
  as: Root = "span",
  className,
  upload = uploadProfilePhoto,
  saveAction = setProfilePhoto,
  closeAction = closePhotoAsk,
}: {
  spot: string;
  /** "li" in a list. */
  as?: "span" | "li";
  className?: string;
  /** Stories pass stand-ins, so nothing is uploaded or saved. */
  upload?: (publicId: string, file: File) => Promise<PhotoUploadResult>;
  saveAction?: typeof setProfilePhoto;
  closeAction?: typeof closePhotoAsk;
}) {
  const shown = useSyncExternalStore(subscribePhotoAsk, shownPhotoAsk, () => null);
  const [added, setAdded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Leaving the page takes the line with it.
  useEffect(() => () => hidePhotoAsk(spot), [spot]);

  if (shown?.spot !== spot) return null;

  const save = async (url: string) => {
    const result = await answerFrom(saveAction(url));
    if (result.error) setError(result.error);
    else setAdded(true);
  };

  const notNow = () => {
    hidePhotoAsk();
    // If it doesn't save, it only means being asked once more.
    void closeAction().catch(() => {});
  };

  // Spans, not divs and paragraphs: some rows put this inside a span.
  return (
    <Root
      className={cx(
        "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl bg-brand-primary px-4 py-3 text-left text-sm whitespace-normal",
        className,
      )}
    >
      <span role="status" className="min-w-0 flex-[1_1_12rem] text-primary">
        {added ? (
          <span className="inline-flex items-center gap-1.5">
            <Check aria-hidden="true" className="size-4 shrink-0 text-fg-brand-primary" />
            Photo added
          </span>
        ) : (
          shown.text
        )}
      </span>
      {!added && (
        <span className="flex shrink-0 items-center gap-1">
          <PhotoUploadButton
            label="Add photo"
            upload={(file) => upload(shown.publicId, file)}
            onUploaded={save}
            onError={setError}
          />
          <Button type="button" variant="ghost" className="h-10" onClick={notNow}>
            Not now
          </Button>
        </span>
      )}
      {error && (
        <span role="alert" className="basis-full text-error-primary">
          {error}
        </span>
      )}
    </Root>
  );
}
