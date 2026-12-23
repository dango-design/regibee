// The Account screen: your profile, settings, sign out and deleting the
// account. It opens from the avatar at the top right of Home, on top of the
// tabs. The website's Account page is src/components/account-settings.tsx.

import { router } from "expo-router";
import { useState } from "react";
import * as Application from "expo-application";
import * as WebBrowser from "expo-web-browser";
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { Icon, type IconName } from "@/components/icon";
import { PASSWORD_WORDS } from "@shared/account-password";
import { BIRTHDAY_REMINDER_DAYS } from "@shared/gift-profile";
import { GIFT_EMAIL_CHOICES, GIFT_EMAILS_HINT, type GiftEmails } from "@shared/gift-emails";
import { PLAN_EMAILS_HINT, PLAN_EMAILS_LABEL } from "@shared/plan-week";

import { ConfirmDelete } from "@/components/confirm-delete";
import { NavRow } from "@/components/nav-row";
import { ProfileAvatar } from "@/components/profile-avatar";
import { Chip, Divider, Section, SwitchRow, Text } from "@/components/ui";
import { VersionSection } from "@/components/version-section";
import { useDeleteAccount } from "@/lib/account";
import { PUSH_SUPPORTED, useNotificationsSwitch } from "@/lib/notifications";
import { errorMessage } from "@/lib/data";
import { useAccountPage, useMyProfile, useRunPeopleAction, useSessionEmailSync } from "@/lib/people-data";
import { useChangeProfilePhoto } from "@/lib/profile-photo";
import { signOut, useSession } from "@/lib/auth";
import { clearCache } from "@/lib/query";
import { SITE_URL } from "@/lib/supabase";
import { spacing, useTheme } from "@/lib/theme";
import { pageContent } from "@/lib/layout";

export default function AccountScreen() {
  const theme = useTheme();
  const { session, demo, endDemo } = useSession();
  // The same name and photo as the avatar at the top of Home. Not loaded in the demo.
  const profile = useMyProfile();
  const photo = useChangeProfilePhoto();
  const name = demo ? "Remi & Max" : (profile.data?.fullName ?? session?.user.email ?? "You");
  const open = (path: string) => WebBrowser.openBrowserAsync(`${SITE_URL}${path}`);
  const deletion = useDeleteAccount();
  const deleteRow = (
    <Row
      icon="trash"
      label={
        deletion.status === "checking"
          ? "Checking your account…"
          : deletion.status === "deleting"
            ? "Deleting account…"
            : "Delete account"
      }
      destructive
      onPress={deletion.start}
    />
  );

  function confirmSignOut() {
    const run = async () => {
      await clearCache();
      await signOut();
    };
    if (Platform.OS === "web") {
      run();
      return;
    }
    Alert.alert("Sign out?", undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: run },
    ]);
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl, paddingBottom: spacing.xxl * 2 })}
    >
      <View style={styles.profile}>
        <ProfilePhotoButton name={name} photoUrl={demo ? null : profile.data?.photoUrl} publicId={demo ? null : profile.data?.publicId} onPick={photo.change} busy={photo.busy} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="headline" numberOfLines={1}>
            {name}
          </Text>
          {session?.user.email && session.user.email !== name ? (
            <Text variant="subhead" tone="secondary" numberOfLines={1}>
              {session.user.email}
            </Text>
          ) : null}
          {photo.error ? (
            <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
              {photo.error}
            </Text>
          ) : null}
        </View>
      </View>

      {demo ? null : (
        <AccountSections />
      )}

      <Section title="On regibee.com">
        <Row icon="lock" label="Privacy policy" onPress={() => open("/privacy")} />
        <Divider inset={52} />
        <Row icon="document" label="Terms of use" onPress={() => open("/terms")} />
      </Section>

      {demo ? (
        <Section footer="Changes here aren't saved.">
          <Row icon="signOut" label="Leave the demo" destructive onPress={endDemo} />
          <Divider inset={52} />
          {deleteRow}
        </Section>
      ) : (
        <Section footer="Delete account deletes your account, lists, events and profile. This can't be undone.">
          <Row icon="signOut" label="Sign out" destructive onPress={confirmSignOut} />
          <Divider inset={52} />
          {deleteRow}
        </Section>
      )}

      <VersionSection />
      <ConfirmDelete {...deletion.dialog} />

      <Text variant="caption" tone="tertiary" style={{ textAlign: "center" }}>
        Regibee {Application.nativeApplicationVersion ?? ""}
        {Application.nativeBuildVersion ? ` (${Application.nativeBuildVersion})` : ""}
      </Text>
    </ScrollView>
  );
}

/**
 * The account's picture, with a camera on it. A tap adds a photo or changes
 * it. Removing one is on "Your profile". In the demo, and until the profile
 * has loaded, it's only a picture.
 */
function ProfilePhotoButton({
  name,
  photoUrl,
  publicId,
  onPick,
  busy,
}: {
  name: string;
  photoUrl?: string | null;
  publicId?: string | null;
  onPick: (publicId: string) => Promise<unknown>;
  busy: boolean;
}) {
  const theme = useTheme();
  const avatar = <ProfileAvatar name={name} photoUrl={photoUrl} size={AVATAR} />;
  if (!publicId) return avatar;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={photoUrl ? "Change your profile photo" : "Add a profile photo"}
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={() => void onPick(publicId)}
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
    >
      {avatar}
      <View style={[styles.camera, { backgroundColor: theme.tint, borderColor: theme.background }]}>
        {busy ? <ActivityIndicator size="small" color={theme.onTint} style={styles.spinner} /> : <Icon name="camera" size={12} color={theme.onTint} />}
      </View>
    </Pressable>
  );
}

/**
 * The website's Account page (src/components/account-settings.tsx), as
 * screens: your profile, gift profile, follows and which emails to get.
 */
function AccountSections() {
  const page = useAccountPage();
  const { run } = useRunPeopleAction();
  const data = page.data;
  // After a change of email address, the session catches up here.
  useSessionEmailSync(data?.email?.address);
  const requests = data?.follows.requests.length ?? 0;
  const notifications = useNotificationsSwitch();
  const [birthdayEmails, setBirthdayEmails] = useState<boolean | null>(null);
  const emailsOn = birthdayEmails ?? data?.birthdayEmails ?? true;
  const [planEmails, setPlanEmails] = useState<boolean | null>(null);
  const planEmailsOn = planEmails ?? data?.planEmails ?? true;
  const [giftEmails, setGiftEmails] = useState<GiftEmails | null>(null);
  const giftChoice = giftEmails ?? data?.giftEmails ?? "instant";
  return (
    <>
      <Section>
        <NavRow icon="person1" label="Your profile" detail="Name, photo, profile link" onPress={() => router.push("/account/profile")} />
        <Divider inset={52} />
        <NavRow icon="cake" label="Gift profile" detail="Birthday, sizes, likes" onPress={() => router.push("/account/gift-profile")} />
        <Divider inset={52} />
        <NavRow
          icon="people"
          label="Follows"
          detail={requests > 0 ? undefined : "Requests, followers, blocked"}
          badge={requests}
          onPress={() => router.push("/account/follows")}
        />
        {/* An older website doesn't send the saved address, so the row waits for it. */}
        {data && data.shippingAddress !== undefined ? (
          <>
            <Divider inset={52} />
            <NavRow
              icon="location"
              label="Shipping address"
              detail={data.shippingAddress?.split("\n")[0] ?? "For guests who ask"}
              onPress={() => router.push("/account/address")}
            />
          </>
        ) : null}
        {/* An older website sends no address, so the row waits for one. */}
        {data?.email ? (
          <>
            <Divider inset={52} />
            <NavRow
              icon="mail"
              label="Email address"
              detail={data.email.pending ? `Waiting on ${data.email.pending}` : data.email.address}
              onPress={() => router.push("/account/email")}
            />
          </>
        ) : null}
        {data?.email && data.hasPassword !== undefined ? (
          <>
            <Divider inset={52} />
            <NavRow
              icon="lock"
              label={PASSWORD_WORDS.title}
              detail={data.hasPassword ? undefined : "Not set"}
              onPress={() => router.push("/account/password")}
            />
          </>
        ) : null}
      </Section>
      {PUSH_SUPPORTED ? (
        <Section
          title="Notifications"
          footer="Follow requests, RSVPs and gifts on your lists. Gifts you hid from yourself stay hidden."
        >
          <SwitchRow
            icon="bell"
            label="Notifications on this phone"
            value={notifications.on ?? false}
            disabled={notifications.on === null || notifications.busy}
            onValueChange={notifications.change}
          />
        </Section>
      ) : null}
      {/* An older website sends no choice, so the section waits for one. */}
      {data?.giftEmails ? (
        <Section title="Gift emails" footer={GIFT_EMAILS_HINT}>
          <View style={styles.chips}>
            {GIFT_EMAIL_CHOICES.map((choice) => (
              <Chip
                key={choice.value}
                label={choice.label}
                selected={giftChoice === choice.value}
                onPress={async () => {
                  if (choice.value === giftChoice) return;
                  const before = giftChoice;
                  setGiftEmails(choice.value);
                  try {
                    await run("giftProfile.setGiftEmails", choice.value);
                  } catch (e) {
                    setGiftEmails(before);
                    Alert.alert("That didn't save", errorMessage(e));
                  }
                }}
              />
            ))}
          </View>
        </Section>
      ) : null}
      <Section
        title="Birthday emails"
        footer={`${BIRTHDAY_REMINDER_DAYS} days before the birthday of someone you follow, if they show it to you.`}
      >
        <SwitchRow
          icon="bell"
          label="Email me before birthdays"
          value={emailsOn}
          onValueChange={async (on) => {
            setBirthdayEmails(on);
            try {
              await run("giftProfile.setBirthdayEmails", on);
            } catch (e) {
              setBirthdayEmails(!on);
              Alert.alert("That didn't save", errorMessage(e));
            }
          }}
        />
      </Section>
      {/* An older website sends no choice, so the section waits for one. */}
      {data && data.planEmails !== undefined ? (
        <Section title="Planning emails" footer={PLAN_EMAILS_HINT}>
          <SwitchRow
            icon="mail"
            label={PLAN_EMAILS_LABEL}
            value={planEmailsOn}
            onValueChange={async (on) => {
              setPlanEmails(on);
              try {
                await run("giftProfile.setPlanEmails", on);
              } catch (e) {
                setPlanEmails(!on);
                Alert.alert("That didn't save", errorMessage(e));
              }
            }}
          />
        </Section>
      ) : null}
    </>
  );
}

function Row({ icon, label, onPress, destructive }: { icon: IconName; label: string; onPress: () => void; destructive?: boolean }) {
  const theme = useTheme();
  const color = destructive ? theme.danger : theme.text;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.surfaceAlt : "transparent" }]}
    >
      <Icon name={icon} size={20} color={destructive ? theme.danger : theme.tint} />
      <Text variant="callout" style={{ flex: 1, color }}>
        {label}
      </Text>
      {!destructive ? <Icon name="external" size={15} color={theme.textTertiary} /> : null}
    </Pressable>
  );
}

const AVATAR = 60;

const styles = StyleSheet.create({
  // Over the picture's lower right edge, with a ring in the page's color.
  camera: {
    position: "absolute",
    right: -4,
    bottom: -4,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  spinner: { transform: [{ scale: 0.7 }] },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, padding: spacing.md },
  profile: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, minHeight: 52 },
});
