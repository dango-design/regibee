// What's new: the website's What's new box (src/components/whats-new-popup.tsx)
// as a modal screen, with the same words. Home opens it once when the account
// has updates it hasn't seen (src/lib/whats-new.ts). Closing it any way, with
// "Got it", the close button or a swipe down, saves that they've been seen.

import { router, Stack } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { Linking, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { popupUpdates, type Update, type UpdateIcon } from "@shared/whats-new";

import { Icon, type IconName } from "@/components/icon";
import { Button, IconButton, Text } from "@/components/ui";
import { useSession } from "@/lib/auth";
import { column, pageContent } from "@/lib/layout";
import { SITE_URL } from "@/lib/supabase";
import { radius, spacing, useTheme } from "@/lib/theme";
import { openSite } from "@/lib/web";
import { markWhatsNewSeen, takeWhatsNew } from "@/lib/whats-new";

const ICONS: Record<UpdateIcon, IconName> = {
  extension: "extension",
  event: "calendar",
  phone: "phone",
  exchange: "gift",
  palette: "palette",
  moon: "moon",
  price: "tag",
  checklist: "checklist",
  friends: "people",
  idea: "lightbulb",
  eye: "eye",
};

/**
 * Opens a big update's link: an email in the mail app, a page of Regibee in
 * the app, anything else in the in-app browser.
 */
function openLink(href: string) {
  if (/^mailto:/i.test(href)) {
    Linking.openURL(href).catch(() => {});
  } else if (href.startsWith("/") || href.startsWith(SITE_URL)) {
    // Close this first, so the page opens on top of Home, not inside the modal.
    router.back();
    openSite(href);
  } else {
    WebBrowser.openBrowserAsync(href).catch(() => {});
  }
}

export default function WhatsNewScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const userId = session?.user.id;
  const [updates] = useState(takeWhatsNew);
  const { big, small } = popupUpdates(updates);

  // Saves on the way out, however the screen closes.
  useEffect(() => {
    if (!userId) return;
    return () => markWhatsNewSeen(userId);
  }, [userId]);

  return (
    <>
      <Stack.Screen
        options={{
          title: "What's new",
          headerLeft:
            Platform.OS === "ios"
              ? () => <IconButton icon="close" accessibilityLabel="Close" onPress={() => router.back()} />
              : undefined,
        }}
      />
      <ScrollView contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl })}>
        {big.length > 0 ? (
          <View style={{ gap: spacing.lg }}>
            {big.map((u) => (
              <BigUpdate key={`${u.date}-${u.title}`} update={u} />
            ))}
          </View>
        ) : null}

        {small.length > 0 ? (
          <View
            style={{
              gap: spacing.sm,
              paddingTop: big.length > 0 ? spacing.lg : 0,
              borderTopWidth: big.length > 0 ? StyleSheet.hairlineWidth : 0,
              borderColor: theme.border,
            }}
          >
            <Text variant="subhead" style={{ fontWeight: "600" }}>
              Also new
            </Text>
            {small.map((u) => (
              <View key={`${u.date}-${u.title}`} style={styles.bullet}>
                <View style={[styles.dot, { backgroundColor: theme.textTertiary }]} />
                <Text variant="subhead" tone="secondary" style={{ flex: 1 }}>
                  {u.title}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
      <View
        style={{
          paddingTop: spacing.md,
          paddingBottom: Math.max(insets.bottom, spacing.lg),
          borderTopWidth: StyleSheet.hairlineWidth,
          borderColor: theme.border,
          backgroundColor: theme.background,
        }}
      >
        <View style={column()}>
          <Button title="Got it" onPress={() => router.back()} />
        </View>
      </View>
    </>
  );
}

function BigUpdate({ update }: { update: Update }) {
  const theme = useTheme();
  return (
    <View style={styles.big}>
      <View style={[styles.icon, { backgroundColor: theme.tintSoft }]}>
        <Icon name={ICONS[update.icon ?? "extension"]} size={18} color={theme.tint} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="headline">{update.title}</Text>
        {update.body ? (
          <Text variant="subhead" tone="secondary">
            {update.body}
          </Text>
        ) : null}
        {update.link ? (
          <Pressable
            accessibilityRole="link"
            onPress={() => openLink(update.link!.href)}
            hitSlop={8}
            style={({ pressed }) => ({ alignSelf: "flex-start", marginTop: spacing.xs, opacity: pressed ? 0.6 : 1 })}
          >
            <Text variant="subhead" tone="tint" style={{ fontWeight: "600" }}>
              {update.link.label}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  big: { flexDirection: "row", gap: spacing.md },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  bullet: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 8 },
});
