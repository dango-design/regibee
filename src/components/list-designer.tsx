"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button as AriaButton } from "react-aria-components";
import { Palette } from "lucide-react";
import { Tooltip } from "@/components/base/tooltip/tooltip";
import { GuestListLayout } from "@/components/guest-list-layout";
import { InvitationDesigner, type ListDesignerOptions } from "@/components/invitation-designer";
import { InvitationStudio, type Device } from "@/components/invitation-studio";
import { NavBar } from "@/components/nav-bar";
import { OwnerChip } from "@/components/owner-chip";
import { PreviewWindow } from "@/components/preview-window";
import { PublicRegistryGrid } from "@/components/public-registry-grid";
import { setListDesign, updateRegistryPhoto } from "@/lib/actions/registry";
import { HEADER_COLORS, listHeader, type HeaderChoice, type HeaderOccasion } from "@/lib/list-headers";
import { designFromHeader, designOccasion, headerFromDesign, sameListDesign, storeListDesign, type ListDesign } from "@/lib/list-design";
import type { GiftArtKey } from "@/lib/gift-art";
import { listIcon } from "@/lib/list-look";
import type { ListPreview } from "@/lib/list-preview";
import { uploadRegistryPhoto } from "@/lib/upload-registry-photo";
import { cx } from "@/lib/utils/cx";

// A photo can fill the whole page, so it keeps more detail than the circle
// needs (uploadRegistryPhoto).
const PHOTO_MAX_SIDE = 2000;

// For a list with nothing on it yet.
const SAMPLE_GIFTS: [title: string, price: number, art: GiftArtKey, wanted: boolean][] = [
  ["Dutch oven", 120, "pot", true],
  ["House plant", 34, "plant", false],
  ["Board game", 32, "dice", false],
  ["Candle", 22, "candle", false],
];
const SAMPLE: Pick<ListPreview, "items" | "categories"> = {
  categories: [{ id: "samples", name: "Gifts", sort_order: 0 }],
  items: SAMPLE_GIFTS.map(([title, price, gift_art, is_essential], i) => ({
    id: `sample-${i}`,
    title,
    price,
    gift_art,
    is_essential,
    image_url: null,
    category_id: "samples",
  })),
};

const doNothing = async () => ({ success: true });

/** The list's guest page as a visitor sees it, in a window a phone's or a computer's size. */
function ListPreviewPage({
  list,
  look,
  header,
  icon,
  photoUrl,
  device,
}: {
  list: ListPreview;
  look: ListDesign | null;
  header: HeaderChoice | null;
  icon: string;
  photoUrl: string | null;
  device: Device;
}) {
  const { items, categories, ...top } = list;
  const shown = items.length > 0 ? { items, categories } : SAMPLE;
  return (
    <PreviewWindow
      // Another device starts again from the top of the page.
      key={device}
      width={device === "phone" ? 390 : 1280}
      title="Preview"
      className={cx(
        "mx-auto min-h-0 w-full flex-1",
        device === "phone"
          ? "max-w-[390px] rounded-2xl ring-1 ring-secondary lg:rounded-[2rem] lg:shadow-lg lg:ring-8 lg:ring-gray-900 dark:lg:ring-gray-700"
          : "rounded-xl ring-1 ring-secondary",
      )}
    >
      <div className="min-h-screen bg-primary">
        <NavBar account={null} />
        <GuestListLayout
          {...top}
          look={look}
          header={header}
          icon={icon}
          photoUrl={photoUrl}
          totalItems={items.length > 0 ? top.totalItems : shown.items.length}
          ownerChip={
            top.ownerName && (
              <OwnerChip
                name={top.ownerName}
                path="#"
                publicId="preview"
                state="none"
                returnTo="#"
                requestAction={doNothing}
                cancelAction={doNothing}
              />
            )
          }
        >
          <PublicRegistryGrid
            items={shown.items.map((item) => ({
              ...item,
              external_url: null,
              quantity_needed: 1,
              quantity_fulfilled: 0,
              is_parent_purchased: false,
              is_open_to_used: false,
              minimum_condition: null,
              notes: null,
            }))}
            categories={shown.categories}
            cashFunds={[]}
            parentName={top.ownerName ?? top.title}
            myGifts={{}}
            coverCounts={{}}
            suggestButton={null}
          />
        </GuestListLayout>
      </div>
    </PreviewWindow>
  );
}

export interface ListDesignerProps {
  registryId: string;
  list: ListPreview;
  /** The design it has now (listDesign), or null for a list drawn from its header. */
  design: ListDesign | null;
  /** Its header (headerChoice), or null. */
  header: HeaderChoice | null;
  photoUrl: string | null;
  /** "baby" or "wedding" for those registries (headerOccasion). Null for a wishlist. */
  occasion: HeaderOccasion | null;
  /** Opens the designer as soon as it mounts. For stories. */
  defaultOpen?: boolean;
  /** Stories and the demo pass stand-ins. */
  saveAction?: (registryId: string, design: Record<string, unknown>) => Promise<{ error: string | null }>;
  /** Uploads a photo and makes it the list's, or takes the list's away. */
  savePhoto?: (registryId: string, file: File | null) => Promise<{ error: string | null }>;
}

async function uploadAndSavePhoto(registryId: string, file: File | null): Promise<{ error: string | null }> {
  const uploaded = file ? await uploadRegistryPhoto(registryId, file, PHOTO_MAX_SIDE) : { url: null };
  if ("error" in uploaded) return { error: uploaded.error };
  const result = await updateRegistryPhoto(registryId, uploaded.url);
  return { error: result.error ?? null };
}

/**
 * The Design button on a list's own page, and the designer it opens: the same
 * one as an invitation's (InvitationStudio and InvitationDesigner), with the
 * list's guest page as the preview. Done saves the design and the photo. Any
 * of the list's managers can use it.
 */
export function ListDesigner({ defaultOpen = false, ...props }: ListDesignerProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <>
      {/* Sized and styled like OwnerListTop's other tools beside it. */}
      <Tooltip title="Design" placement="bottom">
        <AriaButton
          aria-label="Design"
          onPress={() => setOpen(true)}
          className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-secondary transition outline-none hover:bg-primary/80 hover:text-primary focus-visible:ring-2 focus-visible:ring-brand-solid max-sm:size-11"
        >
          <Palette aria-hidden="true" className="size-[18px]" />
        </AriaButton>
      </Tooltip>
      {/* Made anew each time, so it starts from what's saved. */}
      {open && <Designer {...props} onClose={() => setOpen(false)} />}
    </>
  );
}

function Designer({
  registryId,
  list,
  design: saved,
  header,
  photoUrl,
  occasion,
  saveAction = setListDesign,
  savePhoto = uploadAndSavePhoto,
  onClose,
}: Omit<ListDesignerProps, "defaultOpen"> & { onClose: () => void }) {
  const [start] = useState(() => saved ?? designFromHeader(listHeader(header)));
  const [look, setLook] = useState(start);
  // The saved photo, none, or a file that uploads on Done.
  const [photo, setPhoto] = useState<string | null | File>(photoUrl);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  // The order of the designs stays while someone tries a few.
  const [firstOccasion] = useState(() => designOccasion(occasion, start.pattern));

  useEffect(() => {
    if (!(photo instanceof File)) {
      setPhotoPreview(null);
      return;
    }
    const url = URL.createObjectURL(photo);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const shownPhoto = photo instanceof File ? photoPreview : photo;
  const designChanged = !sameListDesign(look, start);
  const photoChanged = photo !== photoUrl;
  const changed = designChanged || photoChanged;
  // A wishlist's icon follows its pattern, so it's worked out from the one
  // being picked: the icon guests get after Done.
  const icon = listIcon(
    occasion === "baby" ? "baby" : "personal",
    occasion,
    designChanged ? headerFromDesign(look).pattern : header?.pattern,
  );

  const pickPhoto = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("That file isn't a photo. Choose a JPEG, PNG or WebP image.");
      return;
    }
    setError(null);
    setPhoto(file);
  };

  const save = async () => {
    if (!changed) return onClose();
    setSaving(true);
    setError(null);
    try {
      if (photoChanged) {
        const result = await savePhoto(registryId, photo instanceof File ? photo : null);
        if (result.error) return setError(result.error);
      }
      if (designChanged) {
        const result = await saveAction(registryId, storeListDesign(look));
        if (result.error) return setError(result.error);
      }
      onClose();
    } catch {
      setError("We couldn't save that. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const options: ListDesignerOptions = { occasion: firstOccasion, icon, hasNote: Boolean(list.description?.trim()) };
  const controls: ReactNode = (
    <>
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          pickPhoto(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <InvitationDesigner
        list={options}
        eventType="other"
        title={list.title}
        value={look}
        // A cover always has a color here, so there's no "None".
        onChange={({ color, pattern, font }) =>
          setLook((current) => ({ ...current, color: color || HEADER_COLORS[0].light.bg, pattern, font }))
        }
        design={look.design}
        onDesignChange={(design) => setLook((current) => ({ ...current, design }))}
        picture={shownPhoto}
        onAddPicture={() => fileInput.current?.click()}
        onDropPicture={pickPhoto}
        onRemovePicture={() => setPhoto(null)}
        titleField={null}
        wordsFields={null}
        wordsSummary={list.description?.trim() ?? ""}
        sectionsField={null}
      />
    </>
  );

  // Until something changes, the preview is the page as guests see it now.
  // That isn't always what the choices say: a baby registry with no header has
  // an illustrated top.
  const shownLook = designChanged ? look : saved;

  return (
    <InvitationStudio
      isOpen
      ownWindow
      heading="Design"
      previewNote={list.items.length > 0 ? "What guests see." : "What guests see. These gifts are examples."}
      onClose={save}
      onDiscard={onClose}
      hasChanges={changed}
      saving={saving}
      error={error}
      controls={controls}
      preview={(device) => (
        <ListPreviewPage list={list} look={shownLook} header={header} icon={icon} photoUrl={shownPhoto} device={device} />
      )}
    />
  );
}
