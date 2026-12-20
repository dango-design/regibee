// The Design screen for a registry or a wishlist, from "Design" in the "…"
// menu on its managers' screen: the invitation's designer (InvitationStudio
// and InvitationDesigner) with the list's guest page as the preview. Done
// saves the design, and uploads a new photo first. Any of the list's managers
// can use it. The website's is src/components/list-designer.tsx, with the
// same designs, tabs and words (@shared/list-design).

import type { ImagePickerAsset } from "expo-image-picker";
import { useMemo, useState } from "react";
import { Alert, ScrollView, View } from "react-native";

import { coveredQuantity, listProgress } from "@shared/gifts";
import { designFromHeader, designOccasion, headerFromDesign, listDesign, sameListDesign, type ListDesign } from "@shared/list-design";
import { HEADER_COLORS, headerChoice, headerOccasion, listHeader, type HeaderChoice } from "@shared/list-headers";
import { listIcon } from "@shared/list-look";
import { listPreview, previewNote, SAMPLE_ITEMS, type ListPreview } from "@shared/list-preview";
import { listKindLabel } from "@shared/occasions";
import { copyForRegistry } from "@shared/registry-copy";

import { DesignedListGifts, ListAccentColors, ListPictureBehind, useListBackdrop, useListGround } from "@/components/designed-list";
import { InvitationDesigner } from "@/components/event/invitation-designer";
import { InvitationStudio } from "@/components/event/invitation-studio";
import { DesignedPublicListHero, PublicListHero, type ListHeroPage } from "@/components/public-list/hero";
import { GuestItemCard, type GuestItemActions } from "@/components/public-list/item-card";
import { Text } from "@/components/ui";
import { errorMessage, useSetListDesign } from "@/lib/data";
import { pickPhoto, uploadListPhoto } from "@/lib/photos";
import { useSaveListPhoto } from "@/lib/settings-data";
import { spacing, useTheme } from "@/lib/theme";
import type { RegistryDetail } from "@/lib/types";

// A photo can fill the whole page, so it keeps more detail than the circle
// needs, as on the website.
const PHOTO_MAX_SIDE = 2000;

const NO_ACTIONS: GuestItemActions = { openGift: () => {}, cover: () => {}, details: () => {}, openGroupGift: () => {} };

/** Mount it to open it: it starts from what's saved. */
export function ListDesigner({ detail, onClose }: { detail: RegistryDetail; onClose: () => void }) {
  const r = detail.registry;
  // What was saved when it opened. Saving reloads the list, which mustn't move the starting point.
  const [{ saved, header, photoUrl, start }] = useState(() => {
    const design = listDesign(r.settings);
    const choice = headerChoice(r.settings);
    return {
      saved: design,
      header: choice,
      photoUrl: r.photo_url,
      start: design ?? designFromHeader(listHeader(choice)),
    };
  });
  const [look, setLook] = useState(start);
  // The saved photo, none, or one that uploads on Done.
  const [photo, setPhoto] = useState<string | null | ImagePickerAsset>(photoUrl);
  const [saving, setSaving] = useState(false);
  // The order of the designs stays while someone tries a few.
  const [occasion] = useState(() => designOccasion(headerOccasion(r.registry_type, r.event_type), start.pattern));
  const saveDesign = useSetListDesign(r.id);
  const savePhoto = useSaveListPhoto(r.id);

  const list = useMemo(
    () =>
      listPreview({
        title: r.title,
        kind: listKindLabel(r.registry_type ?? "baby", r.event_type),
        isBaby: r.registry_type === "baby",
        eventDate: r.event_date,
        description: r.description,
        ownerName: detail.noteFrom,
        names: r.honoree_names,
        items: detail.items,
        categories: detail.categories,
        // The count gives away what's hidden from the owner, so it stays at none.
        fulfilledItems: detail.reservationsHidden ? 0 : listProgress(detail.items, (i) => coveredQuantity(i.purchases)).gifted,
      }),
    [r, detail],
  );

  const shownPhoto = photo && typeof photo === "object" ? photo.uri : photo;
  const designChanged = !sameListDesign(look, start);
  // The list's own icon follows its header's pattern, which is saved with the design.
  const icon = listIcon(r.registry_type, r.event_type, designChanged ? headerFromDesign(look).pattern : header?.pattern);
  const photoChanged = photo !== photoUrl;

  const addPhoto = async () => {
    try {
      const picked = await pickPhoto();
      if (picked) setPhoto(picked);
    } catch (e) {
      Alert.alert("Couldn't add the photo", errorMessage(e));
    }
  };

  const done = async () => {
    if (!designChanged && !photoChanged) return onClose();
    setSaving(true);
    try {
      if (photoChanged) {
        await savePhoto.mutateAsync(photo && typeof photo === "object" ? await uploadListPhoto(r.id, photo, PHOTO_MAX_SIDE) : photo);
      }
      if (designChanged) await saveDesign.mutateAsync(look);
      onClose();
    } catch (e) {
      Alert.alert("Couldn't save the design", errorMessage(e));
      setSaving(false);
    }
  };

  return (
    <InvitationStudio
      visible
      ownWindow
      heading="Design"
      previewNote={previewNote(list.items.length > 0)}
      onClose={done}
      onDiscard={onClose}
      hasChanges={designChanged || photoChanged}
      saving={saving}
      controls={
        <InvitationDesigner
          list={{ occasion, icon, hasNote: Boolean(list.description?.trim()) }}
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
          uploading={false}
          pictureError=""
          onAddPicture={addPhoto}
          onRemovePicture={() => setPhoto(null)}
          titleField={null}
          wordsFields={null}
          sectionsField={null}
        />
      }
      // Until something changes, the preview is the page as guests see it now.
      preview={() => (
        <PreviewPage
          list={list}
          look={designChanged ? look : saved}
          header={header}
          icon={icon}
          photoUrl={shownPhoto}
          selfPurchasedLabel={copyForRegistry(r).selfPurchasedLabel}
        />
      )}
    />
  );
}

/** The list's guest page as a visitor sees it. It scrolls, and nothing in it can be tapped. */
function PreviewPage({
  list,
  look,
  header,
  icon,
  photoUrl,
  selfPurchasedLabel,
}: {
  list: ListPreview;
  look: ListDesign | null;
  header: HeaderChoice | null;
  icon: string;
  photoUrl: string | null;
  selfPurchasedLabel: string;
}) {
  const theme = useTheme();
  const backdrop = useListBackdrop(look, photoUrl);
  const ground = useListGround(look, photoUrl);
  const shown = list.items.length > 0 ? list : SAMPLE_ITEMS;
  const page: ListHeroPage = {
    registry: {
      title: list.title,
      description: list.description,
      photo_url: photoUrl,
      event_date: list.eventDate,
      honoree_names: list.names,
      parent_names: null,
      registry_type: list.isBaby ? "baby" : "personal",
    },
    kindLabel: list.kind,
    header,
    icon,
    owner: list.ownerName ? { publicId: "preview", path: "", name: list.ownerName } : null,
    ownerRelation: list.ownerName ? { state: "none", isOwner: false, followsYou: false } : null,
    fulfilledItems: list.fulfilledItems,
    totalItems: list.items.length > 0 ? list.totalItems : shown.items.length,
    giftProfile: null,
    giftProfileName: "",
    showBirthday: false,
  };
  const sections = [...shown.categories, { id: null, name: "Other Items" }]
    .map((category) => ({ ...category, items: shown.items.filter((item) => item.category_id === category.id) }))
    .filter((section) => section.items.length > 0);
  const gifts = sections.map((section) => (
    <View key={section.id ?? "other"} style={{ gap: spacing.md }}>
      <Text variant="title">{section.name}</Text>
      {section.items.map((item) => (
        <GuestItemCard
          key={item.id}
          item={{
            ...item,
            external_url: null,
            quantity_needed: 1,
            quantity_fulfilled: 0,
            is_parent_purchased: false,
            is_open_to_used: false,
            minimum_condition: null,
            notes: null,
          }}
          reservedQty={0}
          coveredQty={0}
          selfPurchasedLabel={selfPurchasedLabel}
          shop={{}}
          actions={NO_ACTIONS}
          categoryName={section.name}
        />
      ))}
    </View>
  ));

  return (
    <View style={{ flex: 1 }}>
      <ListPictureBehind look={look} photoUrl={photoUrl} />
      <ScrollView style={{ flex: 1, backgroundColor: backdrop ?? theme.background }} contentContainerStyle={{ paddingBottom: spacing.xxl, ...ground }}>
        {/* The scroll view still gets the drag. */}
        <View pointerEvents="none">
          {look ? (
            <ListAccentColors look={look}>
              <DesignedPublicListHero page={page} look={look} />
              <DesignedListGifts look={look} photoUrl={photoUrl}>
                {gifts}
              </DesignedListGifts>
            </ListAccentColors>
          ) : (
            <View style={{ padding: spacing.lg, gap: spacing.xl }}>
              <PublicListHero page={page} />
              {gifts}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
