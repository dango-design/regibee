"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  SECTION_NAV_GRID,
  SECTION_SCROLL_MARGIN,
  SectionNav,
  SectionTitle,
  type PageSection,
} from "@/components/section-nav";
import { Button } from "@/components/ui/button";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/base/input/input";
import { SavedAddressForm } from "@/components/saved-address-form";
import { SavedStatus, useSavedFlash } from "@/components/saved-status";
import { SettingCheckbox } from "@/components/setting-checkbox";
import { CopyLinkButton } from "@/components/copy-link-button";
import { DeleteAccountCard } from "@/components/delete-account-card";
import { FollowLists } from "@/components/follow-lists";
import { GiftProfileForm, type SaveGiftProfile } from "@/components/gift-profile-form";
import { BirthdayEmailsSetting } from "@/components/birthday-emails-setting";
import { PlanEmailsSetting } from "@/components/plan-emails-setting";
import { GiftEmailsSetting } from "@/components/gift-emails-setting";
import { EmailChangeForm } from "@/components/email-change-form";
import { PasswordChangeForm } from "@/components/password-change-form";
import { answerFrom } from "@/lib/action-answer";
import { EMAIL_CHANGE_WORDS, type AccountEmail } from "@/lib/account-email";
import { PASSWORD_WORDS } from "@/lib/account-password";
import type { GiftEmails } from "@/lib/gift-emails";
import { PhotoUploadButton } from "@/components/photo-upload-button";
import { AudienceButton } from "@/components/audience-button";
import { ProfileAvatar } from "@/components/profile-avatar";
import { ReadOnly } from "@/components/read-only";
import { useUnsavedChangesWarning } from "@/components/unsaved-changes-warning";
import { saveProfile, setProfilePhoto, setRegistryProfileAudience } from "@/lib/actions/profile";
import { setProfileListOrder } from "@/lib/actions/list-order";
import { ListOrderEditor, type SaveListOrder } from "@/components/list-order-editor";
import { saveGiftProfile } from "@/lib/actions/gift-profile";
import { MAX_PUBLIC_NOTE_LENGTH, type GiftProfile } from "@/lib/gift-profile";
import { TextArea } from "@/components/base/textarea/textarea";
import type { ListLook } from "@/lib/list-look";
import { listKindLabel } from "@/lib/occasions";
import { profileAudienceButtonLabel, profileAudienceNote, profileAudienceOptions, profileAudienceTitle } from "@/lib/audience-icons";
import { LIST_ACCESS, listVisibility, profileAudience, type ProfileAudience } from "@/lib/list-access";
import { displayName, profilePath } from "@/lib/profile-link";
import { uploadProfilePhoto } from "@/lib/upload-profile-photo";
import type { PhotoUploadResult } from "@/lib/upload-registry-photo";
import { cx } from "@/lib/utils/cx";
import type { FollowPerson, PersonSummary } from "@/lib/follows";
import type { PersonalEventType, RegistryType } from "@/lib/types";

export interface AccountRegistry {
  id: string;
  title: string;
  is_public: boolean;
  is_private?: boolean;
  listed_on_profile: boolean;
  /** The owner's choice of who sees it on their profile. Read it with profileAudience. */
  profile_audience?: string | null;
  has_shipping_address: boolean;
  registry_type: RegistryType;
  event_type: PersonalEventType | null;
  /** Its header, icon and photo, for the Reorder rows. */
  look?: ListLook;
}

function RegistryListingRow({
  registry,
  action,
  audience,
  setAudience,
}: {
  registry: AccountRegistry;
  action: typeof setRegistryProfileAudience;
  audience: ProfileAudience;
  setAudience: (audience: ProfileAudience) => void;
}) {
  const visibility = listVisibility(registry);
  if (visibility === "private") {
    return (
      <div className="text-sm">
        <p className="font-medium text-secondary">{registry.title}</p>
        <p className="text-tertiary">Private, so it can&apos;t show on your profile</p>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="min-w-0 text-sm">
        <p className="font-medium text-secondary">{registry.title}</p>
        <p className="text-tertiary">
          {listKindLabel(registry.registry_type, registry.event_type)} · {LIST_ACCESS[visibility].short}
        </p>
      </div>
      <AudienceButton<ProfileAudience>
        showLabel
        value={audience}
        options={profileAudienceOptions(visibility)}
        title={profileAudienceTitle(registry.title)}
        ariaLabel={profileAudienceButtonLabel(registry.title, audience)}
        note={profileAudienceNote(registry.has_shipping_address)}
        onChange={async (next) => {
          const before = audience;
          setAudience(next);
          const result = await answerFrom(action(registry.id, next));
          if (result?.error) setAudience(before);
          return result;
        }}
      />
    </div>
  );
}

/** Puts `shown`, in its new order, back into the places the shown lists had in `all`. */
function mergeShownOrder(all: string[], shown: string[]): string[] {
  const shownSet = new Set(shown);
  let next = 0;
  return all.map((id) => (shownSet.has(id) ? shown[next++] : id));
}

/**
 * Who sees each list on the profile, and the order they show in. Reorder
 * lists only the ones the profile shows. Each change saves straight away.
 */
function ProfileRegistries({
  registries,
  listAction,
  orderAction,
}: {
  registries: AccountRegistry[];
  listAction: typeof setRegistryProfileAudience;
  orderAction: SaveListOrder;
}) {
  const [audiences, setAudiences] = useState<Record<string, ProfileAudience>>(() =>
    Object.fromEntries(registries.map((registry) => [registry.id, profileAudience(registry)])),
  );
  const [order, setOrder] = useState(() => registries.map((registry) => registry.id));
  const [reordering, setReordering] = useState(false);
  const byId = new Map(registries.map((registry) => [registry.id, registry]));
  const ordered = order.map((id) => byId.get(id)).filter((registry): registry is AccountRegistry => Boolean(registry));
  const onProfile = ordered.filter(
    (registry) => listVisibility(registry) !== "private" && audiences[registry.id] !== "hidden",
  );

  return (
    <Card id="profile-registries" className={SECTION_SCROLL_MARGIN}>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <SectionTitle sectionId="profile-registries">Registries on your profile</SectionTitle>
          {(onProfile.length > 1 || reordering) && (
            <Button
              variant={reordering ? "default" : "outline"}
              size="sm"
              onClick={() => setReordering((value) => !value)}
            >
              {reordering ? "Done" : "Reorder"}
            </Button>
          )}
        </div>
        <CardDescription>
          {reordering
            ? "The order people see on your profile."
            : "Who sees each list on your profile. Anyone with a list's link can still open it."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {registries.length === 0 ? (
          <p className="text-sm text-tertiary">You don&apos;t own any registries yet.</p>
        ) : reordering ? (
          <ListOrderEditor
            lists={onProfile}
            order={onProfile.map((registry) => registry.id)}
            onOrderChange={(shown) => setOrder((all) => mergeShownOrder(all, shown))}
            // The whole order, so lists that aren't shown keep their places.
            save={(shown) => orderAction(mergeShownOrder(order, shown))}
            label="Order of your registries on your profile"
          />
        ) : (
          <div className="space-y-4">
            {ordered.map((registry) => (
              <RegistryListingRow
                key={registry.id}
                registry={registry}
                action={listAction}
                audience={audiences[registry.id]}
                setAudience={(audience) => setAudiences((old) => ({ ...old, [registry.id]: audience }))}
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** Old section ids that links still use. Follow request emails already sent link to #follows. */
const RENAMED_SECTIONS: Record<string, string> = { follows: "follow-requests" };

export function AccountSettings({
  profile,
  registries,
  saveAction = saveProfile,
  listAction = setRegistryProfileAudience,
  profileOrderAction = setProfileListOrder,
  uploadPhoto,
  photoAction = setProfilePhoto,
  follows,
  followActions,
  giftProfile,
  giftProfileAction = saveGiftProfile,
  birthdayEmails,
  birthdayEmailsAction,
  giftEmails,
  giftEmailsAction,
  planEmails,
  planEmailsAction,
  shippingAddress,
  shippingAddressAction,
  email,
  emailActions,
  hasPassword,
  passwordActions,
  deleteAccountActions,
  basePath = "",
  readOnly,
}: {
  profile: {
    public_id: string;
    full_name: string | null;
    /** The profile photo's URL. */
    avatar_url?: string | null;
    discoverable?: boolean;
    findable_by_email?: boolean;
    email_follow_requests?: boolean;
    /** Leave out to hide the switch. */
    show_friends_in_common?: boolean;
    /** What they wrote for everyone who opens their profile. */
    public_note?: string | null;
  };
  registries: AccountRegistry[];
  follows?: {
    requests: FollowPerson[];
    followers: FollowPerson[];
    following: FollowPerson[];
    blocked?: PersonSummary[];
  };
  saveAction?: typeof saveProfile;
  listAction?: typeof setRegistryProfileAudience;
  /** Saves the order of the lists on the profile. Stories and the demo pass a stand-in. */
  profileOrderAction?: SaveListOrder;
  /** Uploads a profile photo. The site uploads to the account's folder; the demo makes a local URL. */
  uploadPhoto?: (file: File) => Promise<PhotoUploadResult>;
  /** Saves or removes the profile photo. */
  photoAction?: (photoUrl: string | null) => Promise<{ error?: string | null; success?: boolean }>;
  /** Stand-ins for the follow lists' server actions. The demo passes them. */
  followActions?: Pick<
    React.ComponentProps<typeof FollowLists>,
    "approveAction" | "removeAction" | "cancelAction" | "blockAction" | "unblockAction" | "followAction"
  >;
  /** The account's gift profile. Without it, the Gift profile card is left out. */
  giftProfile?: GiftProfile;
  giftProfileAction?: SaveGiftProfile;
  /** Whether birthday reminder emails are on. Without it, the switch is left out. */
  birthdayEmails?: boolean;
  birthdayEmailsAction?: React.ComponentProps<typeof BirthdayEmailsSetting>["action"];
  /** How they hear about gifts on their lists. Leave out to hide the section. */
  giftEmails?: GiftEmails;
  giftEmailsAction?: React.ComponentProps<typeof GiftEmailsSetting>["action"];
  /** Whether the weekly planning email is on. Without it, the switch is left out. */
  planEmails?: boolean;
  planEmailsAction?: React.ComponentProps<typeof PlanEmailsSetting>["action"];
  /** The account's saved address, or null. Leave out to hide the section. */
  shippingAddress?: string | null;
  shippingAddressAction?: React.ComponentProps<typeof SavedAddressForm>["action"];
  /** The account's email address and any change waiting. Leave out to hide the section. */
  email?: AccountEmail;
  /** Stand-ins for changing the address. Stories pass them. */
  emailActions?: Pick<React.ComponentProps<typeof EmailChangeForm>, "changeAction" | "cancelAction">;
  /** Whether the account has a password. Leave out to hide the section. It needs `email` too. */
  hasPassword?: boolean;
  /** Stand-ins for changing the password. Stories pass them. */
  passwordActions?: Pick<React.ComponentProps<typeof PasswordChangeForm>, "changeAction" | "linkAction">;
  /** Stand-ins for the account API in the Account management card. The demo passes them. */
  deleteAccountActions?: React.ComponentProps<typeof DeleteAccountCard>;
  /** Put in front of every link. The demo passes "/demo". */
  basePath?: string;
  /**
   * For the support pages: every button and field shows but can't be used,
   * and the way back to the dashboard is left out. The section links stay.
   */
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [savedName, setSavedName] = useState(profile.full_name);
  const [photoUrl, setPhotoUrl] = useState(profile.avatar_url ?? null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [removingPhoto, setRemovingPhoto] = useState(false);
  const [confirmingPhoto, setConfirmingPhoto] = useState(false);
  const [photoSaved, flashPhotoSaved] = useSavedFlash();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  // The name or note was changed and not saved yet.
  const [profileDirty, setProfileDirty] = useState(false);
  // Follow requests waiting and people blocked, as they change on the page.
  const [followCounts, setFollowCounts] = useState({
    requests: follows?.requests.length ?? 0,
    blocked: follows?.blocked?.length ?? 0,
  });
  const onFollowCountsChange = useCallback((counts: { requests: number; blocked: number }) => {
    setFollowCounts((old) => (old.requests === counts.requests && old.blocked === counts.blocked ? old : counts));
  }, []);

  // The link has the name in it, so it follows the saved name.
  const link = `${basePath}${profilePath({ public_id: profile.public_id, full_name: savedName })}`;

  // The photo saves as soon as it's uploaded or removed, apart from the form
  // below, so there's no second step to forget.
  const savePhoto = async (url: string | null) => {
    const result = await answerFrom(photoAction(url));
    if (result?.error) {
      setPhotoError(result.error);
      return;
    }
    setPhotoError(null);
    setPhotoUrl(url);
    flashPhotoSaved();
    // The menu at the top of the page shows it too.
    router.refresh();
  };

  const handleSave = async (formData: FormData) => {
    setSaving(true);
    setError("");
    setSaved(false);
    const result = await answerFrom(saveAction(formData));
    if (result?.error) {
      setError(result.error);
    } else {
      setSavedName(((formData.get("fullName") as string) || "").trim());
      setProfileDirty(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    }
    setSaving(false);
  };

  // The gift profile keeps its own text, and says when it has changes.
  const [giftProfileUnsaved, setGiftProfileUnsaved] = useState(false);
  const [addressUnsaved, setAddressUnsaved] = useState(false);
  // Leaving with an unsaved name, note, address or gift profile asks first: by a link,
  // the Back button, a reload or closing the tab.
  const { warning: leaveWarning } = useUnsavedChangesWarning(!readOnly && (profileDirty || giftProfileUnsaved || addressUnsaved));

  // One switch, saved on its own. saveProfile leaves out what isn't sent.
  const saveSwitch = (
    field: "discoverable" | "findableByEmail" | "showFriendsInCommon" | "emailFollowRequests",
    on: boolean,
  ) => {
    const formData = new FormData();
    formData.set(field, on ? "true" : "false");
    return saveAction(formData);
  };

  // The page's sections, in order. Their ids are on the cards below, and
  // links from elsewhere use them, like /dashboard/account#follow-requests.
  const sections: PageSection[] = [
    { id: "profile", label: "Your profile" },
    ...(email ? [{ id: "email", label: EMAIL_CHANGE_WORDS.title }] : []),
    ...(email && hasPassword !== undefined ? [{ id: "password", label: PASSWORD_WORDS.title }] : []),
    ...(shippingAddress !== undefined ? [{ id: "shipping-address", label: "Shipping address" }] : []),
    ...(giftProfile ? [{ id: "gift-profile", label: "Gift profile" }] : []),
    ...(follows
      ? [
          { id: "follow-requests", label: "Follow requests", waiting: followCounts.requests },
          { id: "followers", label: "Followers" },
          { id: "following", label: "Following" },
          ...(followCounts.blocked > 0 ? [{ id: "blocked", label: "Blocked" }] : []),
        ]
      : []),
    ...(giftEmails !== undefined ? [{ id: "gift-emails", label: "Gift emails" }] : []),
    ...(birthdayEmails !== undefined ? [{ id: "birthday-emails", label: "Birthday emails" }] : []),
    ...(planEmails !== undefined ? [{ id: "plan-emails", label: "Planning emails" }] : []),
    { id: "profile-registries", label: "Registries on your profile" },
    { id: "account-management", label: "Account management" },
  ];

  return (
    <div className="container mx-auto max-w-2xl px-4 py-8 lg:max-w-5xl">
      <div className="flex items-center gap-2 mb-6">
        {!readOnly && (
          <Button variant="ghost" size="sm" asChild>
            <Link href={`${basePath}/dashboard`} aria-label="Back to dashboard">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
        )}
        <h1 className="text-2xl font-bold">Account</h1>
      </div>

      <div className={SECTION_NAV_GRID}>
        <SectionNav sections={sections} label="Account sections" aliases={RENAMED_SECTIONS} />

        <ReadOnly on={readOnly} className="space-y-6">
          <Card id="profile" className={SECTION_SCROLL_MARGIN}>
            <CardHeader>
              <SectionTitle sectionId="profile">Your profile</SectionTitle>
              <CardDescription>
                Anyone with your profile link sees your name and public note.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="mb-6 flex items-center gap-4">
                <ProfileAvatar
                  name={displayName({ full_name: savedName })}
                  photoUrl={photoUrl}
                  className="size-20"
                  fallbackClassName="text-2xl"
                />
                <div className="min-w-0 space-y-2">
                  <p className="text-sm font-medium text-secondary">Profile photo</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <PhotoUploadButton
                      label={photoUrl ? "Change photo" : "Upload photo"}
                      upload={uploadPhoto ?? ((file) => uploadProfilePhoto(profile.public_id, file))}
                      onUploaded={savePhoto}
                      onError={setPhotoError}
                    />
                    {photoUrl && (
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
                      title="Remove your photo?"
                      description="Your initials show instead."
                      confirmLabel="Remove photo"
                      working={removingPhoto}
                      onConfirm={async () => {
                        setRemovingPhoto(true);
                        await savePhoto(null);
                        setRemovingPhoto(false);
                        setConfirmingPhoto(false);
                      }}
                    />
                    <SavedStatus show={photoSaved} />
                  </div>
                  {photoError && <p className="text-xs text-error-primary">{photoError}</p>}
                </div>
              </div>

              {/* onSubmit, not action: React resets a form after its action runs. */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSave(new FormData(e.currentTarget));
                }}
                onInput={() => setProfileDirty(true)}
                className="space-y-4"
              >
                <Input
                  label="Name"
                  name="fullName"
                  autoComplete="name"
                  defaultValue={profile.full_name ?? ""}
                  isRequired
                />
                <TextArea
                  label="Public note"
                  name="publicNote"
                  defaultValue={profile.public_note ?? ""}
                  hint="Anyone who opens your profile sees this."
                  placeholder="Anything you'd like everyone to know"
                  maxLength={MAX_PUBLIC_NOTE_LENGTH}
                  rows={3}
                />
                {error && <p className="text-sm text-error-primary">{error}</p>}
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Save"}
                  </Button>
                  <SavedStatus show={saved} />
                </div>
              </form>

              {/* Each saves as soon as it changes, apart from the name and note. */}
              <div className="mt-6 space-y-4 border-t border-secondary pt-4">
                <SettingCheckbox
                  initial={Boolean(profile.discoverable)}
                  label="Show me in people search"
                  save={(on) => saveSwitch("discoverable", on)}
                />
                <SettingCheckbox
                  initial={Boolean(profile.findable_by_email)}
                  label="Let people find me by my email address"
                  hint="Only by your whole address. Your email is never shown."
                  save={(on) => saveSwitch("findableByEmail", on)}
                />
                {profile.show_friends_in_common !== undefined && (
                  <SettingCheckbox
                    initial={profile.show_friends_in_common}
                    label="Show friends in common"
                    hint="Your friends see which of their other friends you're friends with."
                    save={(on) => saveSwitch("showFriendsInCommon", on)}
                  />
                )}
                <SettingCheckbox
                  initial={profile.email_follow_requests ?? true}
                  label="Email me when someone asks to follow me"
                  save={(on) => saveSwitch("emailFollowRequests", on)}
                />
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-secondary pt-4">
                <CopyLinkButton path={link} />
                <Button variant="outline" asChild>
                  <Link href={link}>View profile</Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          {email && (
            <Card id="email" className={SECTION_SCROLL_MARGIN}>
              <CardHeader>
                <SectionTitle sectionId="email">{EMAIL_CHANGE_WORDS.title}</SectionTitle>
              </CardHeader>
              <CardContent>
                <EmailChangeForm email={email} {...emailActions} />
              </CardContent>
            </Card>
          )}

          {email && hasPassword !== undefined && (
            <Card id="password" className={SECTION_SCROLL_MARGIN}>
              <CardHeader>
                <SectionTitle sectionId="password">{PASSWORD_WORDS.title}</SectionTitle>
              </CardHeader>
              <CardContent>
                <PasswordChangeForm email={email.address} hasPassword={hasPassword} {...passwordActions} />
              </CardContent>
            </Card>
          )}

          {shippingAddress !== undefined && (
            <Card id="shipping-address" className={SECTION_SCROLL_MARGIN}>
              <CardHeader>
                <SectionTitle sectionId="shipping-address">Shipping address</SectionTitle>
              </CardHeader>
              <CardContent>
                <SavedAddressForm
                  initial={shippingAddress}
                  action={shippingAddressAction}
                  onUnsavedChange={setAddressUnsaved}
                />
              </CardContent>
            </Card>
          )}

          {giftProfile && (
            <Card id="gift-profile" className={SECTION_SCROLL_MARGIN}>
              <CardHeader>
                <SectionTitle sectionId="gift-profile">Gift profile</SectionTitle>
              </CardHeader>
              <CardContent>
                <GiftProfileForm initial={giftProfile} onSave={giftProfileAction} onUnsavedChange={setGiftProfileUnsaved} />
              </CardContent>
            </Card>
          )}

          {/* Follow requests, followers, following and blocked, each its own
              section. #follows is what links used before the sections had
              their own ids, and emails already sent still use it. */}
          {follows && (
            <div id="follows" className={cx("space-y-6", SECTION_SCROLL_MARGIN)}>
              <FollowLists
                requests={follows.requests}
                followers={follows.followers}
                following={follows.following}
                blocked={follows.blocked}
                basePath={basePath}
                onCountsChange={onFollowCountsChange}
                {...followActions}
              />
            </div>
          )}

          {giftEmails !== undefined && (
            <Card id="gift-emails" className={SECTION_SCROLL_MARGIN}>
              <CardHeader>
                <SectionTitle sectionId="gift-emails">Gift emails</SectionTitle>
              </CardHeader>
              <CardContent>
                <GiftEmailsSetting initial={giftEmails} action={giftEmailsAction} />
              </CardContent>
            </Card>
          )}

          {birthdayEmails !== undefined && (
            <Card id="birthday-emails" className={SECTION_SCROLL_MARGIN}>
              <CardHeader>
                <SectionTitle sectionId="birthday-emails">Birthday emails</SectionTitle>
              </CardHeader>
              <CardContent>
                <BirthdayEmailsSetting initial={birthdayEmails} action={birthdayEmailsAction} />
              </CardContent>
            </Card>
          )}

          {planEmails !== undefined && (
            <Card id="plan-emails" className={SECTION_SCROLL_MARGIN}>
              <CardHeader>
                <SectionTitle sectionId="plan-emails">Planning emails</SectionTitle>
              </CardHeader>
              <CardContent>
                <PlanEmailsSetting initial={planEmails} action={planEmailsAction} />
              </CardContent>
            </Card>
          )}

          <ProfileRegistries registries={registries} listAction={listAction} orderAction={profileOrderAction} />

          <DeleteAccountCard {...deleteAccountActions} />
        </ReadOnly>
      </div>
      {leaveWarning}
    </div>
  );
}
