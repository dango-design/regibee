// "Your profile" and "Registries on your profile": the website's Account page
// (src/components/account-settings.tsx), with the same server actions,
// including the order of the lists on the profile.

import { Stack } from "expo-router";
import { useState } from "react";
import { Alert, Share, View } from "react-native";
import { ScrollViewContainer } from "react-native-reorderable-list";

import { MAX_PUBLIC_NOTE_LENGTH } from "@shared/gift-profile";
import { LIST_ACCESS, listVisibility, profileAudience, type ProfileAudience } from "@shared/list-access";
import { orderLists } from "@shared/list-order";
import type { AccountRegistry } from "@shared/people-page-types";
import { displayName, profilePath } from "@shared/profile-link";
import { listKindLabel } from "@shared/occasions";

import { KeyboardScrollView } from "@/components/keyboard";
import { ListOrderRows, REORDER_HINT } from "@/components/list-order-rows";
import { SavedNote, useSavedFlash } from "@/components/audience-button";
import { ProfileAudienceChips } from "@/components/profile-audience-chips";
import { ProfileAvatar } from "@/components/profile-avatar";
import { useUnsavedChangesWarning } from "@/components/unsaved-changes-warning";
import { Button, Card, ErrorState, Field, haptic, LoadingState, SwitchRow, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { profileForm, useAccountPage, useRunPeopleAction } from "@/lib/people-data";
import { useChangeProfilePhoto } from "@/lib/profile-photo";
import { SITE_URL } from "@/lib/supabase";
import { spacing, useTheme } from "@/lib/theme";
import { openSite } from "@/lib/web";
import { pageContent } from "@/lib/layout";

export default function ProfileScreen() {
  const theme = useTheme();
  const page = useAccountPage();
  const data = page.data;
  if (!data) {
    return page.isError ? <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} /> : <LoadingState />;
  }
  return (
    <>
      <Stack.Screen options={{ title: "Your profile" }} />
      <KeyboardScrollView
        // Its Reorder mode drags rows inside the page (ListOrderRows), which
        // needs this kind of scroll view.
        ScrollViewComponent={ScrollViewContainer as never}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl, paddingBottom: 120 })}
      >
        <ProfileCard profile={data.profile} />
        <ProfileRegistries registries={data.registries} />
      </KeyboardScrollView>
    </>
  );
}

function ProfileCard({
  profile,
}: {
  profile: {
    public_id: string;
    full_name: string | null;
    // Missing from a website that doesn't send the photo yet.
    avatar_url?: string | null;
    discoverable: boolean;
    findable_by_email: boolean;
    email_follow_requests: boolean;
    // Missing from a website that doesn't have the setting yet.
    show_friends_in_common?: boolean;
    // Missing from a website that doesn't have the public note yet.
    public_note?: string | null;
  };
}) {
  const { run } = useRunPeopleAction();
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState(profile.full_name ?? "");
  // The photo saves as soon as it's uploaded or removed, apart from the form
  // below, as on the website.
  const [photoUrl, setPhotoUrl] = useState<string | null>(profile.avatar_url ?? null);
  const photo = useChangeProfilePhoto();
  const [removingPhoto, setRemovingPhoto] = useState(false);
  const photoBusy = photo.busy || removingPhoto;
  const [photoSaved, flashPhotoSaved] = useSavedFlash();
  const [note, setNote] = useState(profile.public_note ?? "");
  // The name and note as last saved. Save saves the two together.
  const [savedText, setSavedText] = useState({ name: profile.full_name ?? "", note: profile.public_note ?? "" });
  const [saved, flashSaved] = useSavedFlash();
  const [error, setError] = useState<string | null>(null);
  const link = `${SITE_URL}${profilePath({ public_id: profile.public_id, full_name: savedText.name || null })}`;
  const dirty = name.trim() !== savedText.name.trim() || note.trim() !== savedText.note.trim();

  // Leaving the screen with an unsaved name or note asks first.
  useUnsavedChangesWarning(dirty);

  async function save() {
    setError(null);
    setSaving(true);
    try {
      await run("profile.saveProfile", profileForm({ fullName: name, publicNote: note }));
      haptic("success");
      setSavedText({ name, note });
      flashSaved();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function changePhoto() {
    const url = await photo.change(profile.public_id);
    if (!url) return;
    setPhotoUrl(url);
    flashPhotoSaved();
  }

  function confirmRemovePhoto() {
    Alert.alert("Remove your photo?", "Your initials show instead.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove photo", style: "destructive", onPress: removePhoto },
    ]);
  }

  async function removePhoto() {
    photo.setError(null);
    setRemovingPhoto(true);
    try {
      await run("profile.setProfilePhoto", null);
      setPhotoUrl(null);
      flashPhotoSaved();
    } catch (e) {
      photo.setError(errorMessage(e));
    } finally {
      setRemovingPhoto(false);
    }
  }

  return (
    <Card>
      <Text variant="title" style={{ fontSize: 20 }}>
        Your profile
      </Text>
      <Text variant="footnote" tone="secondary">
        Anyone with your profile link sees your name and public note.
      </Text>
      <View style={{ flexDirection: "row", gap: spacing.lg, alignItems: "center" }}>
        <ProfileAvatar name={displayName({ full_name: profile.full_name })} photoUrl={photoUrl} size={80} />
        <View style={{ flex: 1, gap: spacing.sm }}>
          <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
            Profile photo
          </Text>
          <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
            <Button
              title={photoUrl ? "Change photo" : "Upload photo"}
              icon="camera"
              size="small"
              variant="secondary"
              loading={photo.busy}
              disabled={photoBusy}
              onPress={changePhoto}
            />
            {photoUrl ? (
              <Button
                title={removingPhoto ? "Removing..." : "Remove"}
                size="small"
                variant="ghost"
                disabled={photoBusy}
                onPress={confirmRemovePhoto}
              />
            ) : null}
            <SavedNote show={photoSaved} />
          </View>
          {photo.error ? (
            <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
              {photo.error}
            </Text>
          ) : null}
        </View>
      </View>
      <Field
        label="Name"
        value={name}
        onChangeText={setName}
        autoCapitalize="words"
        textContentType="name"
      />
      <Field
        label="Public note"
        value={note}
        onChangeText={setNote}
        hint="Anyone who opens your profile sees this."
        placeholder="Anything you'd like everyone to know"
        maxLength={MAX_PUBLIC_NOTE_LENGTH}
        multiline
      />
      {error ? (
        <Text variant="footnote" tone="danger">
          {error}
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", gap: spacing.md, alignItems: "center" }}>
        <Button title="Save" size="medium" loading={saving} disabled={!dirty} onPress={save} style={{ minWidth: 120 }} />
        <SavedNote show={saved} />
      </View>
      <ProfileSwitches profile={profile} />
      <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
        <Button title="Share link" icon="share" size="small" variant="secondary" onPress={() => Share.share({ message: link })} />
        <Button title="View profile" icon="external" size="small" variant="ghost" onPress={() => openSite(link)} />
      </View>
    </Card>
  );
}

type SwitchField = "discoverable" | "findableByEmail" | "showFriendsInCommon" | "emailFollowRequests";

/** The profile's switches. Each saves as soon as it changes, apart from the name and note. */
function ProfileSwitches({
  profile,
}: {
  profile: {
    discoverable: boolean;
    findable_by_email: boolean;
    email_follow_requests: boolean;
    show_friends_in_common?: boolean;
  };
}) {
  const { run } = useRunPeopleAction();
  const [values, setValues] = useState<Record<SwitchField, boolean>>({
    discoverable: profile.discoverable,
    findableByEmail: profile.findable_by_email,
    showFriendsInCommon: profile.show_friends_in_common ?? false,
    emailFollowRequests: profile.email_follow_requests,
  });
  const [busy, setBusy] = useState<SwitchField | null>(null);
  const [saved, flashSaved] = useSavedFlash();
  const [error, setError] = useState<string | null>(null);

  async function change(field: SwitchField, on: boolean) {
    setError(null);
    setValues((old) => ({ ...old, [field]: on }));
    setBusy(field);
    try {
      await run("profile.saveProfile", profileForm({ [field]: on }));
      haptic("success");
      flashSaved();
    } catch (e) {
      setValues((old) => ({ ...old, [field]: !on }));
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ marginHorizontal: -spacing.lg }}>
        <SwitchRow
          label="Show me in people search"
          value={values.discoverable}
          disabled={busy === "discoverable"}
          onValueChange={(on) => change("discoverable", on)}
        />
        <SwitchRow
          label="Let people find me by my email address"
          description="Only by your whole address. Your email is never shown."
          value={values.findableByEmail}
          disabled={busy === "findableByEmail"}
          onValueChange={(on) => change("findableByEmail", on)}
        />
        {profile.show_friends_in_common !== undefined ? (
          <SwitchRow
            label="Show friends in common"
            description="Your friends see which of their other friends you're friends with."
            value={values.showFriendsInCommon}
            disabled={busy === "showFriendsInCommon"}
            onValueChange={(on) => change("showFriendsInCommon", on)}
          />
        ) : null}
        <SwitchRow
          label="Email me when someone asks to follow me"
          value={values.emailFollowRequests}
          disabled={busy === "emailFollowRequests"}
          onValueChange={(on) => change("emailFollowRequests", on)}
        />
      </View>
      {error ? (
        <Text variant="footnote" tone="danger">
          {error}
        </Text>
      ) : null}
      <View style={{ alignItems: "flex-end", minHeight: 18 }}>
        <SavedNote show={saved} />
      </View>
    </View>
  );
}

/** Puts `shown`, in its new order, back into the places the shown lists had in `all`. */
function mergeShownOrder(all: string[], shown: string[]): string[] {
  const shownSet = new Set(shown);
  let next = 0;
  return all.map((id) => (shownSet.has(id) ? shown[next++] : id));
}

/**
 * Who sees each list on the profile, and the order they show in, as on the
 * website's Account page. Reorder lists only the ones the profile shows. The
 * server sends the lists in the profile's order.
 */
function ProfileRegistries({ registries }: { registries: AccountRegistry[] }) {
  const { run } = useRunPeopleAction();
  const [audiences, setAudiences] = useState<Record<string, ProfileAudience>>(() =>
    Object.fromEntries(registries.map((registry) => [registry.id, profileAudience(registry)]))
  );
  const [order, setOrder] = useState(() => registries.map((registry) => registry.id));
  const [reordering, setReordering] = useState(false);
  // A list added or deleted since this screen opened follows the saved order.
  const ordered = orderLists(registries, order);
  const onProfile = ordered.filter(
    (registry) => listVisibility(registry) !== "private" && (audiences[registry.id] ?? profileAudience(registry)) !== "hidden"
  );

  async function move(shown: string[]) {
    const before = order;
    // The whole order, so lists that aren't shown keep their places.
    const next = mergeShownOrder(ordered.map((registry) => registry.id), shown);
    setOrder(next);
    try {
      await run("listOrder.setProfileListOrder", next);
    } catch (e) {
      setOrder(before);
      Alert.alert("That order didn't save", errorMessage(e));
    }
  }

  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md }}>
        <Text variant="title" style={{ fontSize: 20, flexShrink: 1 }}>
          Registries on your profile
        </Text>
        {onProfile.length > 1 || reordering ? (
          <Button
            title={reordering ? "Done" : "Reorder"}
            size="small"
            variant={reordering ? "primary" : "secondary"}
            onPress={() => setReordering((value) => !value)}
          />
        ) : null}
      </View>
      <Text variant="footnote" tone="secondary">
        {reordering
          ? `The order people see on your profile. ${REORDER_HINT}`
          : "Who sees each list on your profile. Anyone with a list's link can still open it."}
      </Text>
      {registries.length === 0 ? (
        <Text variant="footnote" tone="tertiary">
          You don&apos;t own any registries yet.
        </Text>
      ) : reordering ? (
        <ListOrderRows lists={onProfile} onMove={move} />
      ) : (
        <View style={{ marginHorizontal: -spacing.lg }}>
          {ordered.map((registry) => (
            <ListingRow
              key={registry.id}
              registry={registry}
              audience={audiences[registry.id] ?? profileAudience(registry)}
              setAudience={(audience) => setAudiences((old) => ({ ...old, [registry.id]: audience }))}
            />
          ))}
        </View>
      )}
    </Card>
  );
}

function ListingRow({
  registry,
  audience,
  setAudience,
}: {
  registry: AccountRegistry;
  audience: ProfileAudience;
  setAudience: (audience: ProfileAudience) => void;
}) {
  const { run } = useRunPeopleAction();
  const visibility = listVisibility(registry);

  if (visibility === "private") {
    return (
      <View style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: 2 }}>
        <Text variant="callout">{registry.title}</Text>
        <Text variant="footnote" tone="tertiary">
          Private, so it can&apos;t show on your profile
        </Text>
      </View>
    );
  }

  return (
    // ProfileAudienceChips reaches out to the card's edges; this row already does.
    <View style={{ paddingHorizontal: spacing.lg }}>
      <ProfileAudienceChips
        label={registry.title}
        detail={`${listKindLabel(registry.registry_type, registry.event_type)} · ${LIST_ACCESS[visibility].short}`}
        listTitle={registry.title}
        visibility={visibility}
        value={audience}
        hasShippingAddress={registry.has_shipping_address}
        onValueChange={async (next) => {
          const before = audience;
          setAudience(next);
          try {
            await run("profile.setRegistryProfileAudience", registry.id, next);
          } catch (e) {
            setAudience(before);
            throw e;
          }
        }}
      />
    </View>
  );
}
