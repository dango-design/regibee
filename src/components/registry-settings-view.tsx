"use client";

// A list's Settings page: what its managers see at
// /dashboard/registry/[registryId]/settings. Both that page and the support
// team's copy (/support/lists/[registryId]/settings) load its data on the
// server (src/lib/registry-settings-page.ts). The support team sees it as the
// owner does, with `readOnly`: the section links still work and nothing else
// can be clicked. See "Support view" in CLAUDE.md.
//
// The sections are the phone app's Settings rows, in the same order and words
// (mobile/src/app/registry/[id]/settings/). They follow one save rule:
// - A setting with one value saves as soon as it changes and says "Saved":
//   the photo, the date, who can open the list, who sees it on the profile,
//   the gift hold, the boxes, the zip code. The ones people rarely change
//   show their value with a Change button (src/components/setting-row.tsx).
// - A group of text fields has one Save.
// - Leaving with text that isn't saved asks first: by a link, the Back
//   button, a reload or closing the tab (useUnsavedChangesWarning).

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarDays, Copy, Check, Globe, Link2, Lock, MapPin, Users, Mail, LinkIcon, ImageIcon, UserMinus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import { SelectField } from "@/components/base/select/select-field";
import { TextArea } from "@/components/base/textarea/textarea";
import { AddressFields } from "@/components/address-fields";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { MAY_HAVE_SAVED, answerFrom, noAnswer } from "@/lib/action-answer";
import {
  updateListDetails,
  updateListSharing,
  updateRegistryPhoto,
  updatePaymentMethods,
  updateShippingAddress,
  updateZipCode,
  inviteManagerByEmail,
  generateInviteLink,
  replaceRegistryLink,
  removeManager,
  revokeInvite,
} from "@/lib/actions/registry";
import { CategoryManager } from "@/components/category-manager";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { DeleteRegistryCard } from "@/components/delete-registry-card";
import { ProfileListingField } from "@/components/profile-listing-field";
import {
  LIST_ACCESS,
  LIST_VISIBILITIES,
  accessChangeWarning,
  listVisibility,
  profileAudience,
  profileAudienceColumns,
  profileChangeNotice,
  visibilityColumns,
  type ListVisibility,
  type ProfileAudience,
} from "@/lib/list-access";
import { ShareLinkField } from "@/components/share-link-field";
import { StoreRegistriesCard } from "@/components/store-registries-card";
import { parseRetailerRegistries } from "@/lib/retailers";
import { copyFor, namesItsOwner, ownersListName } from "@/lib/registry-copy";
import { WhoItsForRow } from "@/components/who-its-for-row";
import { managerInviteHtml, managerInviteSubject } from "@/lib/email-templates";
import { listNounFor } from "@/lib/occasions";
import { PreviewEmailButton } from "@/components/email-pane";
import { PhotoAskLine } from "@/components/photo-ask-line";
import { PhotoUploadButton } from "@/components/photo-upload-button";
import { offerPhotoAsk } from "@/lib/photo-ask";
import { RegistryAvatar, monogramFor } from "@/components/registry-avatar";
import { uploadRegistryPhoto } from "@/lib/upload-registry-photo";
import { ReservationPrivacyCard } from "@/components/reservation-privacy-card";
import { GiftHoldCard } from "@/components/gift-hold-card";
import { RegistryGroupsCard } from "@/components/registry-groups-card";
import { ChoiceList, SaveNote, SettingRow, useSaveStatus } from "@/components/setting-row";
import { useUnsavedChangesWarning } from "@/components/unsaved-changes-warning";
import { giftHoldHours, readReservationPrivacy } from "@/lib/gifts";
import { GiftProfileForm } from "@/components/gift-profile-form";
import { saveListGiftProfile } from "@/lib/actions/gift-profile";
import { parseGiftProfile, someoneElsesProfileWords } from "@/lib/gift-profile";
import type { RegistrySettingsSection } from "@/lib/registry-settings-sections";
import {
  SECTION_NAV_GRID,
  SECTION_SCROLL_MARGIN,
  SectionNav,
  SectionTitle,
  type PageSection,
} from "@/components/section-nav";
import type { RegistrySettingsData, RegistrySettingsRegistry } from "@/lib/registry-settings-types";

const ACCESS_CHOICES = LIST_VISIBILITIES.map((value) => ({
  value,
  label: LIST_ACCESS[value].label,
  description: LIST_ACCESS[value].description,
  icon: { private: Lock, link: Link2, public: Globe }[value],
}));

/** "March 3, 2027", from a list's YYYY-MM-DD date, as the phone app shows it. */
function formatListDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

type DetailsText = { title: string; description: string };

function detailsText(registry: RegistrySettingsRegistry): DetailsText {
  return {
    title: registry.title,
    description: registry.description || "",
  };
}

export function RegistrySettingsView({
  registryId,
  data,
  readOnly = false,
}: {
  registryId: string;
  /** The page's data, from src/lib/registry-settings-page.ts. */
  data: RegistrySettingsData;
  /** The support team's copy: shown as it is, but nothing can be changed. */
  readOnly?: boolean;
}) {
  // The list as last saved. A save here updates it, without waiting for the server's copy.
  const [registry, setRegistry] = useState<RegistrySettingsRegistry>(data.registry);
  // These change only through actions that refresh the page, which sends them
  // again. Guests (anonymous sessions) have no profile page to list a registry on.
  const { categories, managers, invites, eventTitles, hasProfile } = data;
  const isOwner = registry.owner_id === data.currentUserId;
  // Who the email inviting a manager says it's from: the person sending it
  // (inviteManagerByEmail).
  const inviterName = data.viewerName || "Someone";

  // Details: the text fields as typed, and as last saved.
  const [details, setDetails] = useState<DetailsText>(() => detailsText(data.registry));
  const [savingDetails, setSavingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState("");
  const [detailsSaved, setDetailsSaved] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [removingPhoto, setRemovingPhoto] = useState(false);
  const [confirmingPhoto, setConfirmingPhoto] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [dateDraft, setDateDraft] = useState("");
  const dateSave = useSaveStatus();

  // Sharing.
  const [accessOpen, setAccessOpen] = useState(false);
  // A change that waits for its warning's confirm.
  const [pendingAccess, setPendingAccess] = useState<ListVisibility | null>(null);
  const accessSave = useSaveStatus();
  const [accessNotice, setAccessNotice] = useState<string | null>(null);

  // Payment methods and shipping address: typed, with one Save each.
  const [payments, setPayments] = useState(() => {
    const saved = data.registry.settings?.payment_methods;
    return { venmo: saved?.venmo || "", paypal: saved?.paypal || "", zelle: saved?.zelle || "" };
  });
  const [savingPayment, setSavingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [address, setAddress] = useState(data.registry.settings?.shipping_address || "");
  const [savingAddress, setSavingAddress] = useState(false);
  const [addressError, setAddressError] = useState("");
  const [addressSuccess, setAddressSuccess] = useState(false);

  // Sales tax: the zip code in a dialog, and the box that saves when ticked.
  const [zipOpen, setZipOpen] = useState(false);
  const [zipDraft, setZipDraft] = useState("");
  const [savingZip, setSavingZip] = useState(false);
  const [zipError, setZipError] = useState("");
  const taxSave = useSaveStatus();

  // Manager state
  const [inviteEmail, setInviteEmail] = useState("");
  const [invitingEmail, setInvitingEmail] = useState(false);
  const [inviteEmailError, setInviteEmailError] = useState("");
  const [inviteEmailSuccess, setInviteEmailSuccess] = useState(false);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [generatedLink, setGeneratedLink] = useState("");
  const [linkCopied, setLinkCopied] = useState(false);
  const [maxUses, setMaxUses] = useState<string>("1");
  // What the confirm dialog asks about. It's kept after the dialog closes, so
  // the dialog's words don't change while it fades out.
  const [asking, setAsking] = useState<{ kind: "manager" | "invite"; id: string } | null>(null);
  const [askOpen, setAskOpen] = useState(false);
  const [askWorking, setAskWorking] = useState(false);
  const [askError, setAskError] = useState("");

  const savedDetails = detailsText(registry);
  const detailsChanged =
    details.title !== savedDetails.title ||
    details.description !== savedDetails.description;
  const savedPayments = registry.settings?.payment_methods;
  const paymentsChanged =
    payments.venmo.trim() !== (savedPayments?.venmo || "") ||
    payments.paypal.trim() !== (savedPayments?.paypal || "") ||
    payments.zelle.trim() !== (savedPayments?.zelle || "");
  const addressChanged = address.trim() !== (registry.settings?.shipping_address || "").trim();
  // The gift profile keeps its own text, and says when it has changes.
  const [giftProfileUnsaved, setGiftProfileUnsaved] = useState(false);
  const unsaved = !readOnly && (detailsChanged || paymentsChanged || addressChanged || giftProfileUnsaved);
  const { warning: leaveWarning } = useUnsavedChangesWarning(unsaved);

  const saveDetails = async () => {
    setDetailsError("");
    setDetailsSaved(false);
    if (!details.title.trim()) {
      setDetailsError("Give your list a name.");
      return;
    }
    setSavingDetails(true);
    const result = await answerFrom(updateListDetails(registryId, {
      title: details.title,
      description: details.description,
    }));
    setSavingDetails(false);
    if (result.error !== null) {
      setDetailsError(result.error);
      return;
    }
    setDetails({ title: details.title.trim(), description: details.description.trim() });
    setRegistry((current) => ({
      ...current,
      title: details.title.trim(),
      description: details.description.trim() || null,
      // The link follows the title.
      slug: result.slug ?? current.slug,
    }));
    setDetailsSaved(true);
    setTimeout(() => setDetailsSaved(false), 2000);
  };

  // Who it's for saves on its own, from its dialog.
  const saveHonorees = async (names: string): Promise<{ error: string } | { error: null; saved: string }> => {
    const result = await answerFrom(updateListDetails(registryId, { honoreeNames: names }));
    if (result.error !== null) return { error: result.error };
    const saved = result.honorees === undefined ? names.trim() || null : result.honorees;
    setRegistry((current) => ({ ...current, honoree_names: saved, parent_names: saved }));
    return { error: null, saved: saved ?? "" };
  };

  const saveDate = async (eventDate: string | null) => {
    setDateOpen(false);
    const ok = await dateSave.run(() => updateListDetails(registryId, { eventDate }));
    if (ok) setRegistry((current) => ({ ...current, event_date: eventDate }));
  };

  // Who can open the list and who sees it on the profile save through
  // updateListSharing, like the Share panel on the list's page.
  const saveAccess = async (next: ListVisibility) => {
    setPendingAccess(null);
    setAccessOpen(false);
    setAccessNotice(null);
    const before = { visibility: listVisibility(registry), audience: profileAudience(registry) };
    let saved: { visibility: ListVisibility; audience: ProfileAudience } = before;
    const ok = await accessSave.run(async () => {
      const result = await updateListSharing(registryId, { visibility: next });
      if (result.error === null) saved = { visibility: result.visibility, audience: result.audience };
      return result;
    });
    if (!ok) return;
    const { visibility, audience } = saved;
    setRegistry((current) => ({
      ...current,
      ...visibilityColumns(visibility),
      ...(visibility === "private" ? { listed_on_profile: false } : {}),
      ...(isOwner ? profileAudienceColumns(audience, visibility) : {}),
    }));
    if (isOwner && hasProfile) setAccessNotice(profileChangeNotice(before, visibility, isOwner));
  };

  const chooseAccess = (next: ListVisibility) => {
    if (next === listVisibility(registry)) {
      setPendingAccess(null);
      setAccessOpen(false);
      return;
    }
    const warning = accessChangeWarning(listVisibility(registry), next, {
      events: eventTitles,
      onProfile: isOwner && hasProfile && profileAudience(registry) !== "hidden",
      isOwner,
    });
    if (warning) setPendingAccess(next);
    else void saveAccess(next);
  };

  // The profile field shows "Saved", or the error, from this promise.
  const saveAudience = async (audience: ProfileAudience): Promise<{ error?: string | null }> => {
    const visibility = listVisibility(registry);
    const before = profileAudience(registry);
    setRegistry((current) => ({ ...current, ...profileAudienceColumns(audience, visibility) }));
    let error: string | null;
    try {
      error = (await updateListSharing(registryId, { visibility, profileAudience: audience })).error;
    } catch (thrown) {
      error = noAnswer(thrown, "We couldn't save that. Try again.");
    }
    if (error) setRegistry((current) => ({ ...current, ...profileAudienceColumns(before, visibility) }));
    return { error };
  };

  // The photo saves as soon as it's uploaded or removed.
  const savePhoto = async (photoUrl: string | null) => {
    const result = await answerFrom(updateRegistryPhoto(registryId, photoUrl));
    if (result.error) {
      setPhotoError(result.error);
      return;
    }
    setPhotoError(null);
    setRegistry((current) => ({ ...current, photo_url: photoUrl }));
  };

  const handleSavePayment = async () => {
    setSavingPayment(true);
    setPaymentError("");
    setPaymentSuccess(false);
    const formData = new FormData();
    formData.set("venmo", payments.venmo);
    formData.set("paypal", payments.paypal);
    formData.set("zelle", payments.zelle);
    const result = await answerFrom(updatePaymentMethods(registryId, formData));
    if (result?.error) {
      setPaymentError(result.error);
    } else {
      setPaymentSuccess(true);
      setTimeout(() => setPaymentSuccess(false), 2000);
      const trimmed = { venmo: payments.venmo.trim(), paypal: payments.paypal.trim(), zelle: payments.zelle.trim() };
      setPayments(trimmed);
      setRegistry({
        ...registry,
        settings: {
          ...registry.settings,
          payment_methods: {
            venmo: trimmed.venmo || undefined,
            paypal: trimmed.paypal || undefined,
            zelle: trimmed.zelle || undefined,
          },
        },
      });
    }
    setSavingPayment(false);
  };

  const saveZip = async (zipCode: string, taxEnabled: boolean) => {
    const formData = new FormData();
    formData.set("zipCode", zipCode);
    if (taxEnabled) formData.set("taxEnabled", "true");
    const result = await answerFrom(updateZipCode(registryId, formData));
    if (!result?.error) {
      setRegistry((current) => ({
        ...current,
        settings: { ...current.settings, zip_code: zipCode.trim() || undefined, tax_enabled: taxEnabled },
      }));
    }
    return result;
  };

  const handleSaveAddress = async () => {
    setSavingAddress(true);
    setAddressError("");
    setAddressSuccess(false);
    const result = await answerFrom(updateShippingAddress(registryId, address));
    if (result?.error) {
      setAddressError(result.error);
    } else {
      setAddressSuccess(true);
      setTimeout(() => setAddressSuccess(false), 2000);
      setAddress(address.trim());
      setRegistry({
        ...registry,
        settings: {
          ...registry.settings,
          shipping_address: address.trim() || undefined,
        },
      });
    }
    setSavingAddress(false);
  };

  const handleInviteByEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setInvitingEmail(true);
    setInviteEmailError("");
    setInviteEmailSuccess(false);
    const result = await answerFrom(inviteManagerByEmail(registryId, inviteEmail.trim()), MAY_HAVE_SAVED);
    if (result.error) {
      setInviteEmailError(result.error);
    } else {
      setInviteEmailSuccess(true);
      offerPhotoAsk("manager-email", result);
      setInviteEmail("");
      setTimeout(() => setInviteEmailSuccess(false), 3000);
    }
    setInvitingEmail(false);
  };

  const handleGenerateLink = async () => {
    setGeneratingLink(true);
    setGeneratedLink("");
    const uses = maxUses === "unlimited" ? null : parseInt(maxUses);
    const result = await answerFrom(generateInviteLink(registryId, uses));
    if (result.error) {
      setInviteEmailError(result.error);
    } else if ("token" in result && result.token) {
      const url = `${window.location.origin}/invite/${result.token}`;
      setGeneratedLink(url);
      offerPhotoAsk("manager-link", result);
    }
    setGeneratingLink(false);
  };

  // Removing a manager or revoking an invite asks first. The dialog stays
  // open while the action runs, and shows its error if it fails.
  const askToRemoveManager = (managerId: string) => {
    setAskError("");
    setAsking({ kind: "manager", id: managerId });
    setAskOpen(true);
  };

  const askToRevokeInvite = (inviteId: string) => {
    setAskError("");
    setAsking({ kind: "invite", id: inviteId });
    setAskOpen(true);
  };

  const confirmAsked = async () => {
    if (!asking) return;
    setAskWorking(true);
    setAskError("");
    const result =
      asking.kind === "manager"
        ? await answerFrom(removeManager(registryId, asking.id))
        : await answerFrom(revokeInvite(asking.id, registryId));
    setAskWorking(false);
    if (result.error) {
      setAskError(result.error);
      return;
    }
    setAskOpen(false);
  };

  const copy = copyFor({ registryType: registry.registry_type, eventType: registry.event_type });
  const noun = listNounFor(registry.registry_type, registry.event_type);
  const nounTitle = noun.charAt(0).toUpperCase() + noun.slice(1);
  const visibility = listVisibility(registry);
  const audience = profileAudience(registry);
  const accessWarning = pendingAccess
    ? accessChangeWarning(visibility, pendingAccess, {
        events: eventTitles,
        onProfile: isOwner && hasProfile && audience !== "hidden",
        isOwner,
      })
    : null;
  const taxEnabled = registry.settings?.tax_enabled !== false;

  // Cards that show only for some lists and people.
  // A list managed for someone else has its own gift profile. Other lists show their
  // owner's, from the Account page.
  const showGiftProfile =
    hasProfile && registry.registry_type === "personal" && registry.settings?.for_child === true;
  const aboutThem = someoneElsesProfileWords(registry.honoree_names).about;
  // Private lists can't be shared with groups.
  const showGroups = isOwner && hasProfile && !registry.is_private;

  // The page's sections, in order, for its navigation. Their ids are on the
  // cards below, and other pages link to them (src/lib/registry-settings-sections.ts).
  const sections: (PageSection & { id: RegistrySettingsSection })[] = [
    { id: "general", label: "Details" },
    { id: "sharing", label: "Sharing" },
    ...(showGroups ? [{ id: "groups" as const, label: "Share with a group" }] : []),
    { id: "gift-hold", label: "Reserved gifts" },
    { id: "reservations", label: "What's been reserved" },
    ...(showGiftProfile ? [{ id: "gift-profile" as const, label: aboutThem }] : []),
    { id: "payment-methods", label: "Payment methods" },
    { id: "location", label: "Sales tax" },
    { id: "shipping-address", label: "Shipping address" },
    { id: "categories", label: "Categories" },
    ...(registry.registry_type === "baby" ? [{ id: "store-registries" as const, label: "Your store registries" }] : []),
    { id: "managers", label: "Managers" },
    ...(isOwner ? [{ id: "delete-registry" as const, label: `Delete ${noun}` }] : []),
  ];

  // Laid out like the Account page: the sections in a column on the left from
  // lg, and a row of links under the top bar below that.
  return (
    <div className="container mx-auto max-w-2xl px-4 py-8 lg:max-w-5xl">
      <div className="flex items-center gap-2 mb-6">
        {/* The support page has its own way back. */}
        {!readOnly && (
          <Button variant="ghost" size="sm" asChild>
            <Link href={`/dashboard/registry/${registryId}`} aria-label="Back to list">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
        )}
        <h1 className="text-2xl font-bold">{nounTitle} settings</h1>
      </div>

      <div className={SECTION_NAV_GRID}>
        <SectionNav sections={sections} label="Settings sections" />
        <div className="space-y-6" inert={readOnly || undefined}>
          <Card id="general" className={SECTION_SCROLL_MARGIN}>
            <CardHeader>
              <SectionTitle sectionId="general">Details</SectionTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-center gap-4">
                {registry.photo_url || monogramFor(registry.honoree_names || registry.parent_names) ? (
                  <RegistryAvatar
                    photoUrl={registry.photo_url}
                    names={registry.honoree_names || registry.parent_names}
                    className="size-20 text-2xl ring-0 shadow-none"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex size-20 shrink-0 items-center justify-center rounded-full border border-dashed border-primary text-tertiary"
                  >
                    <ImageIcon className="h-6 w-6" />
                  </span>
                )}
                <div className="min-w-0 space-y-2">
                  <p className="text-sm font-medium text-secondary">Photo</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <PhotoUploadButton
                      label={registry.photo_url ? "Change photo" : "Upload photo"}
                      upload={(file) => uploadRegistryPhoto(registryId, file)}
                      onUploaded={savePhoto}
                      onError={setPhotoError}
                    />
                    {registry.photo_url && (
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-10"
                        disabled={removingPhoto}
                        onClick={() => setConfirmingPhoto(true)}
                      >
                        Remove
                      </Button>
                    )}
                    <ConfirmActionDialog
                      open={confirmingPhoto}
                      onOpenChange={setConfirmingPhoto}
                      title="Remove the photo?"
                      description="It comes off the list for everyone."
                      confirmLabel="Remove photo"
                      working={removingPhoto}
                      onConfirm={async () => {
                        setRemovingPhoto(true);
                        await savePhoto(null);
                        setRemovingPhoto(false);
                        setConfirmingPhoto(false);
                      }}
                    />
                  </div>
                  {photoError && <p className="text-xs text-error-primary">{photoError}</p>}
                </div>
              </div>

              <div>
                <SettingRow
                  label={copy.eventDateLabel}
                  value={registry.event_date ? formatListDate(registry.event_date) : "Not set"}
                  icon={CalendarDays}
                  open={dateOpen}
                  onOpenChange={(open) => {
                    if (open) setDateDraft(registry.event_date || "");
                    setDateOpen(open);
                  }}
                >
                  <form
                    className="space-y-4"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void saveDate(dateDraft || null);
                    }}
                  >
                    <Input
                      label={copy.eventDateLabel}
                      type="date"
                      value={dateDraft}
                      onChange={setDateDraft}
                      autoFocus
                    />
                    <div className="flex flex-wrap justify-end gap-2">
                      {registry.event_date && (
                        <Button type="button" variant="ghost" onClick={() => void saveDate(null)}>
                          Remove date
                        </Button>
                      )}
                      <Button type="submit" disabled={!dateDraft || dateDraft === registry.event_date}>
                        Save
                      </Button>
                    </div>
                  </form>
                </SettingRow>
                <SaveNote status={dateSave.status} error={dateSave.error} className="mt-1" />
              </div>

              <WhoItsForRow
                label={copy.honoreeLabel}
                placeholder={copy.honoreePlaceholder}
                value={registry.honoree_names || registry.parent_names || ""}
                ownerName={ownersListName(data.ownerName)}
                catchesSelf={isOwner && namesItsOwner(registry)}
                onSave={saveHonorees}
              />

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveDetails();
                }}
                className="space-y-4"
              >
                <Input
                  label="Title"
                  name="title"
                  value={details.title}
                  onChange={(title) => setDetails((d) => ({ ...d, title }))}
                  isRequired
                />
                <TextArea
                  label="Welcome message"
                  name="description"
                  value={details.description}
                  onChange={(description) => setDetails((d) => ({ ...d, description }))}
                  rows={3}
                />
                {detailsError && <p className="text-sm text-error-primary">{detailsError}</p>}
                <Button type="submit" disabled={savingDetails || (!detailsChanged && !detailsSaved)}>
                  {savingDetails ? "Saving..." : detailsSaved ? "Saved" : "Save"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card id="sharing" className={SECTION_SCROLL_MARGIN}>
            <CardHeader>
              <SectionTitle sectionId="sharing">Sharing</SectionTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div>
                <SettingRow
                  label="Who can open it"
                  value={LIST_ACCESS[visibility].label}
                  icon={ACCESS_CHOICES.find((choice) => choice.value === visibility)?.icon}
                  hint={LIST_ACCESS[visibility].description}
                  open={accessOpen}
                  onOpenChange={(open) => {
                    setAccessOpen(open);
                    if (!open) setPendingAccess(null);
                  }}
                >
                  <div className="space-y-4">
                    <ChoiceList
                      label="Who can open it"
                      choices={ACCESS_CHOICES}
                      value={pendingAccess ?? visibility}
                      onChoose={chooseAccess}
                      disabled={accessSave.saving}
                    />
                    {accessWarning && pendingAccess && (
                      <div className="flex flex-col gap-1 rounded-lg bg-warning-primary px-3 py-2.5 text-sm text-warning-800 dark:text-warning-300">
                        <p className="font-semibold">{accessWarning.title}</p>
                        <p>{accessWarning.text}</p>
                        <div className="mt-2 flex justify-end gap-2">
                          <Button type="button" variant="outline" size="sm" onClick={() => setPendingAccess(null)}>
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={pendingAccess === "private" ? "destructive" : "default"}
                            onClick={() => void saveAccess(pendingAccess)}
                          >
                            {accessWarning.confirm}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </SettingRow>
                <SaveNote status={accessSave.status} error={accessSave.error} className="mt-1" />
                {accessNotice && accessSave.status === "idle" && !accessSave.error && (
                  <p className="text-sm text-tertiary">{accessNotice}</p>
                )}
              </div>

              {isOwner && hasProfile && (
                <ProfileListingField
                  visibility={visibility}
                  audience={audience}
                  onChange={saveAudience}
                  savesOnChange
                  hasShippingAddress={Boolean(registry.settings?.shipping_address)}
                />
              )}

              {visibility !== "private" && (
                <ShareLinkField
                  path={`/r/${registry.slug}`}
                  onReplace={async () => {
                    const result = await answerFrom(replaceRegistryLink(registryId));
                    if ("error" in result) return result;
                    setRegistry((current) => ({ ...current, slug: result.slug }));
                    return { path: `/r/${result.slug}` };
                  }}
                />
              )}
            </CardContent>
          </Card>

          {showGroups && <RegistryGroupsCard registryId={registryId} initial={data.groups} />}

          <GiftHoldCard registryId={registryId} hours={giftHoldHours(registry.settings)} />

          <ReservationPrivacyCard
            registryId={registryId}
            isOwner={isOwner}
            isPersonal={registry.registry_type === "personal"}
            privacy={readReservationPrivacy(registry.settings)}
            onSaved={({ forChild }) =>
              setRegistry((current) => ({ ...current, settings: { ...current.settings, for_child: forChild } }))
            }
          />
          {showGiftProfile && (
            <Card id="gift-profile" className={SECTION_SCROLL_MARGIN}>
              <CardHeader>
                <SectionTitle sectionId="gift-profile">{aboutThem}</SectionTitle>
                <CardDescription>Anyone with this list&apos;s link sees these.</CardDescription>
              </CardHeader>
              <CardContent>
                <GiftProfileForm
                  initial={parseGiftProfile(registry.settings.gift_profile)}
                  onSave={(profile) => saveListGiftProfile(registryId, profile)}
                  child={{ name: registry.honoree_names }}
                  onUnsavedChange={setGiftProfileUnsaved}
                />
              </CardContent>
            </Card>
          )}

          <Card id="payment-methods" className={SECTION_SCROLL_MARGIN}>
            <CardHeader>
              <SectionTitle sectionId="payment-methods">Payment methods</SectionTitle>
              <CardDescription>Gift givers pay you directly. Regibee doesn&apos;t handle the money.</CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSavePayment();
                }}
                className="space-y-4"
              >
                <Input
                  label="Venmo"
                  name="venmo"
                  placeholder="@your-venmo"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck="false"
                  value={payments.venmo}
                  onChange={(venmo) => setPayments((p) => ({ ...p, venmo }))}
                />
                <Input
                  label="PayPal"
                  name="paypal"
                  placeholder="you@email.com or PayPal.me link"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck="false"
                  value={payments.paypal}
                  onChange={(paypal) => setPayments((p) => ({ ...p, paypal }))}
                />
                <Input
                  label="Zelle"
                  name="zelle"
                  placeholder="you@email.com or phone number"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck="false"
                  value={payments.zelle}
                  onChange={(zelle) => setPayments((p) => ({ ...p, zelle }))}
                />
                {paymentError && <p className="text-sm text-error-primary">{paymentError}</p>}
                <Button type="submit" disabled={savingPayment || (!paymentsChanged && !paymentSuccess)}>
                  {savingPayment ? "Saving..." : paymentSuccess ? "Saved" : "Save"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card id="location" className={SECTION_SCROLL_MARGIN}>
            <CardHeader>
              <SectionTitle sectionId="location">Sales tax</SectionTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <SettingRow
                label="Zip code"
                value={registry.settings?.zip_code || "Not set"}
                icon={MapPin}
                hint="Used to estimate sales tax."
                open={zipOpen}
                onOpenChange={(open) => {
                  if (open) {
                    setZipDraft(registry.settings?.zip_code || "");
                    setZipError("");
                  }
                  setZipOpen(open);
                }}
              >
                <form
                  className="space-y-4"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setSavingZip(true);
                    setZipError("");
                    const result = await saveZip(zipDraft, taxEnabled);
                    setSavingZip(false);
                    if (result?.error) setZipError(result.error);
                    else setZipOpen(false);
                  }}
                >
                  <Input
                    label="Zip code"
                    placeholder="e.g., 90210"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    value={zipDraft}
                    onChange={setZipDraft}
                    autoFocus
                  />
                  {zipError && <p className="text-sm text-error-primary">{zipError}</p>}
                  <div className="flex justify-end">
                    <Button type="submit" disabled={savingZip}>
                      {savingZip ? "Saving..." : "Save"}
                    </Button>
                  </div>
                </form>
              </SettingRow>
              <div>
                <Checkbox
                  isSelected={taxEnabled}
                  isDisabled={taxSave.saving}
                  onChange={(on) => void taxSave.run(() => saveZip(registry.settings?.zip_code || "", on))}
                  label="Add estimated sales tax to prices"
                />
                <SaveNote status={taxSave.status} error={taxSave.error} className="mt-1" />
              </div>
            </CardContent>
          </Card>

          <Card id="shipping-address" className={SECTION_SCROLL_MARGIN}>
            <CardHeader>
              <SectionTitle sectionId="shipping-address">Shipping address</SectionTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSaveAddress();
                }}
                className="space-y-4"
              >
                <AddressFields label="Shipping address" hideLabel value={address} onChange={setAddress} />
                {addressError && <p className="text-sm text-error-primary">{addressError}</p>}
                <Button type="submit" disabled={savingAddress || (!addressChanged && !addressSuccess)}>
                  {savingAddress ? "Saving..." : addressSuccess ? "Saved" : "Save"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card id="categories" className={SECTION_SCROLL_MARGIN}>
            <CardHeader>
              <SectionTitle sectionId="categories">Categories</SectionTitle>
            </CardHeader>
            <CardContent>
              <CategoryManager registryId={registryId} categories={categories} inline />
            </CardContent>
          </Card>

          {/* The add-item dialog links to it when a pasted link is from a store
              the owner hasn't linked yet. */}
          {registry.registry_type === "baby" && (
            <StoreRegistriesCard registryId={registryId} initialRegistries={parseRetailerRegistries(registry.settings)} />
          )}

          <Card id="managers" className={SECTION_SCROLL_MARGIN}>
            <CardHeader>
              <SectionTitle
                sectionId="managers"
                className="flex items-center gap-2 font-sans leading-none font-semibold tracking-normal"
              >
                <Users className="h-5 w-5" />
                Managers
              </SectionTitle>
              <CardDescription>Managers can edit this list and see its gifts.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Current managers list */}
              <div className="space-y-2">
                {/* h3s, under the card's h2. */}
                <h3 className="text-sm font-medium text-secondary">Current managers</h3>
                <div className="space-y-2">
                  {managers.map((m) => (
                    <div key={m.id} className="flex items-center justify-between rounded-md border px-3 py-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{m.name}</p>
                          <p className="text-xs text-tertiary truncate">{m.email}</p>
                        </div>
                        <Badge variant={m.role === "owner" ? "default" : "secondary"}>
                          {m.role === "owner" ? "Owner" : "Manager"}
                        </Badge>
                      </div>
                      {/* In a "…" menu, not a button on every row, so nobody is
                          removed by a stray click. It still asks first. */}
                      {isOwner && m.role !== "owner" && (
                        <RowActionsMenu
                          label={`More actions for ${m.name}`}
                          className="shrink-0"
                          actions={[{ id: "remove", label: "Remove as manager", icon: UserMinus, destructive: true }]}
                          onAction={() => askToRemoveManager(m.id)}
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <Separator />

              {/* Invite by email */}
              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-sm font-medium text-secondary">
                  <Mail className="h-4 w-4" />
                  Invite by email
                </h3>
                <form onSubmit={handleInviteByEmail} className="flex gap-2">
                  <div className="flex-1">
                    <Input
                      type="email"
                      aria-label="Email address"
                      placeholder="coparent@example.com"
                      value={inviteEmail}
                      onChange={(val) => setInviteEmail(val)}
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={invitingEmail || !inviteEmail.trim()}
                    className="h-10 shrink-0"
                  >
                    {invitingEmail ? "Sending..." : inviteEmailSuccess ? "Sent" : "Send invite"}
                  </Button>
                </form>
                {inviteEmailError && (
                  <p className="text-sm text-error-primary">{inviteEmailError}</p>
                )}
                <PreviewEmailButton
                  email={{
                    subject: managerInviteSubject(inviterName, registry.title),
                    html: managerInviteHtml({
                      inviterName,
                      registryTitle: registry.title,
                      inviteUrl: "https://www.regibee.com/invite/…",
                    }),
                    from: "Regibee",
                    to: inviteEmail.trim(),
                  }}
                />
                <PhotoAskLine spot="manager-email" />
              </div>

              <Separator />

              {/* Invite link */}
              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-sm font-medium text-secondary">
                  <LinkIcon className="h-4 w-4" />
                  Invite link
                </h3>
                <div className="flex gap-2 items-end">
                  <SelectField
                    label="Max uses"
                    value={maxUses}
                    onChange={setMaxUses}
                    options={[
                      { value: "1", label: "1 use" },
                      { value: "5", label: "5 uses" },
                      { value: "10", label: "10 uses" },
                      { value: "unlimited", label: "Unlimited" },
                    ]}
                    className="w-36"
                  />
                  <Button
                    onClick={handleGenerateLink}
                    disabled={generatingLink}
                    variant="outline"
                    className="h-10 shrink-0"
                  >
                    {generatingLink ? "Generating..." : "Generate"}
                  </Button>
                </div>
                {generatedLink && (
                  <div className="flex items-center gap-2 mt-2 rounded-md border px-3 py-2 bg-muted/50">
                    <code className="text-xs break-all flex-1">{generatedLink}</code>
                    <button
                      type="button"
                      aria-label={linkCopied ? "Copied" : "Copy invite link"}
                      onClick={() => {
                        navigator.clipboard.writeText(generatedLink);
                        setLinkCopied(true);
                        setTimeout(() => setLinkCopied(false), 2000);
                      }}
                      className="text-tertiary hover:text-secondary transition-colors shrink-0 max-sm:-my-3 max-sm:inline-flex max-sm:min-h-11 max-sm:min-w-11 max-sm:items-center max-sm:justify-center"
                    >
                      {linkCopied ? (
                        <Check className="h-4 w-4" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                )}
                <PhotoAskLine spot="manager-link" />
              </div>

              {/* Active invites */}
              {invites.length > 0 && (
                <>
                  <Separator />
                  <div className="space-y-2">
                    <h3 className="text-sm font-medium text-secondary">Active invites</h3>
                    <div className="space-y-2">
                      {invites.map((inv) => {
                        const expired = new Date(inv.expires_at) < new Date();
                        const fullyUsed = inv.max_uses !== null && inv.use_count >= inv.max_uses;
                        return (
                          <div
                            key={inv.id}
                            className={`flex items-center justify-between rounded-md border px-3 py-2 ${expired || fullyUsed ? "opacity-50" : ""}`}
                          >
                            <div className="min-w-0">
                              <p className="text-sm truncate">
                                {inv.email ? inv.email : "Link invite"}
                              </p>
                              <p className="text-xs text-tertiary">
                                {inv.use_count}{inv.max_uses !== null ? `/${inv.max_uses}` : ""} uses
                                {expired && " · Expired"}
                                {fullyUsed && !expired && " · Fully used"}
                                {!expired && !fullyUsed && ` · Expires ${new Date(inv.expires_at).toLocaleDateString()}`}
                              </p>
                            </div>
                            {/* In a "…" menu like the managers above, not a
                                button on every row. It still asks first. */}
                            {isOwner && !expired && !fullyUsed && (
                              <RowActionsMenu
                                label={`More actions for ${inv.email ?? "link invite"}`}
                                className="shrink-0"
                                actions={[{ id: "revoke", label: "Revoke invite", icon: X, destructive: true }]}
                                onAction={() => askToRevokeInvite(inv.id)}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* Only owners can delete a list. */}
          {isOwner && <DeleteRegistryCard registryId={registryId} noun={noun} />}
        </div>
      </div>

      <ConfirmActionDialog
        open={askOpen}
        onOpenChange={setAskOpen}
        title={asking?.kind === "invite" ? "Revoke this invite?" : "Remove this manager?"}
        description={
          asking?.kind === "invite" ? "The link will stop working." : "They will lose access to the list."
        }
        confirmLabel={asking?.kind === "invite" ? "Revoke invite" : "Remove manager"}
        working={askWorking}
        error={askError}
        onConfirm={confirmAsked}
      />
      {leaveWarning}
    </div>
  );
}
