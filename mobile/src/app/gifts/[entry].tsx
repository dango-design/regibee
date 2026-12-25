// One person's or couple's gifts: what they gave the viewer beside what the
// viewer gave them, by occasion, as on the website
// (src/components/gift-history/entry-page.tsx). Only the viewer sees it.

import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";

import {
  byOccasion,
  giftCardLines,
  removeEntryText,
  shortName,
  wayLabels,
  type GiftWay,
  type HistoryGift,
  type OccasionGroup,
} from "@shared/gift-history";
import type { EntryPageData } from "@shared/gift-history-page-types";

import { ConfirmDelete } from "@/components/confirm-delete";
import { faceOf, GiftFaces } from "@/components/gift-history/faces";
import { OnlyYou, WayArrow } from "@/components/gift-history/parts";
import { HeaderMenu } from "@/components/header-menu";
import { Icon } from "@/components/icon";
import { ItemImage } from "@/components/item-image";
import { ProfileAvatar } from "@/components/profile-avatar";
import { Button, EmptyState, ErrorState, haptic, LoadingState, Text } from "@/components/ui";
import { UpdateFailedNotice, updatingHeader, useUpdateStatus } from "@/components/update-status";
import { errorMessage } from "@/lib/data";
import { useGiftAction, useGiftEntry } from "@/lib/gift-history-data";
import { pageContent } from "@/lib/layout";
import { usePullToRefresh } from "@/lib/pull-to-refresh";
import { radius, spacing, useTheme } from "@/lib/theme";
import { openSite } from "@/lib/web";

/** From this window width, a gift's picture sits beside its words instead of above them. */
const WIDE_CARDS = 640;

export default function GiftEntryScreen() {
  const theme = useTheme();
  const { entry: key } = useLocalSearchParams<{ entry: string }>();
  const [asking, setAsking] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const { run, isPending: removing } = useGiftAction();
  // While they're being removed, this page would load again and find nobody.
  const page = useGiftEntry(key, { enabled: !removing });
  const pull = usePullToRefresh(page.refetch);
  // It always loads once more when it opens (useGiftEntry). That only shows when the copy is old.
  const update = useUpdateStatus({ ...page, isFetchedAfterMount: true }, pull.refreshing);
  const data = page.data;
  const stored = data?.entry.people.flatMap((person) => person.id ?? []) ?? [];

  async function remove() {
    setRemoveError(null);
    try {
      await run("removeHistoryPeople", [stored], { wait: false });
      setAsking(false);
      router.back();
    } catch (e) {
      setRemoveError(errorMessage(e));
    }
  }

  return (
    <>
      <Stack.Screen
        options={{
          ...updatingHeader(update, theme.textSecondary),
          headerRight: data
            ? () => (
                <HeaderMenu
                  accessibilityLabel={`More actions for ${data.entry.name}`}
                  title={data.entry.name}
                  choices={[
                    { label: "Edit people", icon: "edit", onPress: () => router.push({ pathname: "/gifts/people", params: { entry: key } }) },
                    ...(data.entry.people.length === 1
                      ? [
                          {
                            label: "Same person as…",
                            icon: "people" as const,
                            onPress: () => router.push({ pathname: "/gifts/same-person", params: { entry: key } }),
                          },
                        ]
                      : []),
                    ...(stored.length > 0
                      ? [{ label: "Remove from Gifts", icon: "trash" as const, destructive: true, onPress: () => setAsking(true) }]
                      : []),
                  ]}
                />
              )
            : undefined,
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl, paddingBottom: 48 })}
        refreshControl={<RefreshControl {...pull} tintColor={theme.tint} />}
      >
        {data === null ? (
          <EmptyState
            icon="gift"
            title="This page is gone"
            action={<Button title="Go to Gifts" size="medium" onPress={() => openSite("/dashboard/following/gifts")} />}
          />
        ) : !data ? (
          page.isError ? (
            <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} />
          ) : (
            <LoadingState />
          )
        ) : (
          <>
            {update === "failed" ? <UpdateFailedNotice onRetry={() => page.refetch()} /> : null}
            <Entry data={data} entryKey={key} />
          </>
        )}
      </ScrollView>
      {data ? (
        <ConfirmDelete
          visible={asking}
          onClose={() => {
            setAsking(false);
            setRemoveError(null);
          }}
          title={`Remove ${data.entry.name}?`}
          message={removeEntryText(data.entry)}
          phrase={null}
          confirmLabel="Remove"
          cancelLabel="Keep"
          working={removing}
          error={removeError}
          onConfirm={remove}
        />
      ) : null}
    </>
  );
}

function Entry({ data, entryKey }: { data: EntryPageData; entryKey: string }) {
  const theme = useTheme();
  const wide = useWindowDimensions().width >= WIDE_CARDS;
  const { entry, history, ideas } = data;
  const partner = history.people.find((person) => person.isPartner);
  const labels = wayLabels(Boolean(partner) && !entry.people.some((person) => person.isPartner));
  const groups = byOccasion(entry.gifts);
  const them = entry.people.length === 1 ? shortName(entry.people[0].name) : "them";
  const ideasLine = `${ideas} gift ${ideas === 1 ? "idea" : "ideas"} saved for ${them}`;

  function add(way: GiftWay, group?: OccasionGroup) {
    const like = group && (group.in[0] ?? group.out[0]);
    router.push({
      pathname: "/gifts/gift",
      params: {
        entry: entryKey,
        way,
        ...(like
          ? {
              year: String(like.year),
              ...(like.occasion ? { occasion: like.occasion } : {}),
              ...(like.month ? { month: String(like.month) } : {}),
            }
          : {}),
      },
    });
  }

  return (
    <>
      <View style={styles.top}>
        <GiftFaces people={entry.people.map(faceOf)} size="lg" behind={theme.background} />
        <Text variant="display" accessibilityRole="header" style={{ textAlign: "center" }}>
          {entry.name}
        </Text>
        <OnlyYou />
        <View style={styles.buttons}>
          {entry.people.map((person) =>
            person.path ? (
              <Pressable
                key={person.key}
                accessibilityRole="link"
                accessibilityLabel={`${person.name}'s profile`}
                onPress={() => {
                  haptic();
                  openSite(person.path!);
                }}
                style={({ pressed }) => [
                  styles.profile,
                  { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.6 : 1 },
                ]}
              >
                <ProfileAvatar name={person.name} photoUrl={person.photoUrl} size={28} colors={{ bg: theme.tintSoft, ink: theme.tint }} />
                <Text variant="subhead" tone="tint" style={{ fontWeight: "600", flexShrink: 1 }}>
                  {shortName(person.name)}
                </Text>
              </Pressable>
            ) : null,
          )}
          <Button title="Add a gift" icon="add" size="medium" onPress={() => add("in")} />
        </View>
      </View>

      {ideas > 0 ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={ideasLine}
          onPress={() => {
            haptic();
            router.navigate({ pathname: "/saved", params: { tab: "ideas", at: String(Date.now()) } });
          }}
          style={({ pressed }) => [styles.ideas, { backgroundColor: theme.tintSoft, opacity: pressed ? 0.7 : 1 }]}
        >
          <Icon name="lightbulb" size={20} color={theme.tint} />
          <Text variant="callout" tone="tint" style={{ flex: 1, fontWeight: "500" }}>
            {ideasLine}
          </Text>
          <Icon name="chevronRight" size={14} color={theme.tint} />
        </Pressable>
      ) : null}

      <View style={{ gap: spacing.lg }}>
        {/* Each column's own label says it to a screen reader. */}
        <View style={styles.columns} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {(["in", "out"] as const).map((way) => (
            <View key={way} style={styles.columnTitle}>
              <WayArrow way={way} size={16} />
              <Text variant="headline" style={{ flexShrink: 1 }}>
                {labels[way]}
              </Text>
            </View>
          ))}
        </View>
        {groups.length === 0 ? (
          <View style={styles.columns}>
            <AddTile label={labels.in} onPress={() => add("in")} />
            <AddTile label={labels.out} onPress={() => add("out")} />
          </View>
        ) : null}
        {groups.map((group) => (
          <View key={group.key} style={{ gap: spacing.sm }}>
            <Text variant="callout" tone="secondary" accessibilityRole="header" style={{ fontWeight: "600" }}>
              {group.title}
            </Text>
            <View style={styles.columns}>
              {(["in", "out"] as const).map((way) =>
                group[way].length === 0 ? (
                  <AddTile key={way} label={`${labels[way]}, ${group.title}`} onPress={() => add(way, group)} />
                ) : (
                  <View key={way} accessibilityLabel={labels[way]} style={styles.column}>
                    {group[way].map((gift) => (
                      <GiftCard key={gift.id} gift={gift} side={labels[way]} lines={giftCardLines(gift, entry, history.people)} wide={wide} />
                    ))}
                  </View>
                ),
              )}
            </View>
          </View>
        ))}
      </View>
    </>
  );
}

/** Where a gift would go when only the other side has one. */
function AddTile({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Add a gift: ${label}`}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [styles.addTile, { borderColor: theme.border, backgroundColor: pressed ? theme.surfaceAlt : "transparent" }]}
    >
      <Icon name="add" size={15} color={theme.textSecondary} />
      <Text variant="subhead" tone="secondary" style={{ fontWeight: "500" }}>
        Add
      </Text>
    </Pressable>
  );
}

/** One gift. One the viewer wrote down opens to change it, and one from a list opens the list. */
function GiftCard({ gift, side, lines, wide }: { gift: HistoryGift; side: string; lines: string[]; wide: boolean }) {
  const theme = useTheme();
  const href = gift.source === "regibee" ? gift.list?.href : null;
  const open =
    gift.source === "noted"
      ? () => router.push({ pathname: "/gifts/gift", params: { id: gift.id } })
      : href
        ? () => openSite(href)
        : null;
  return (
    <Pressable
      disabled={!open}
      accessibilityRole={gift.source === "noted" ? "button" : href ? "link" : "text"}
      // The way it went is in a heading that screen readers skip.
      accessibilityLabel={[gift.title, side, ...lines].join(". ")}
      accessibilityHint={gift.source === "noted" ? "Opens it to change" : undefined}
      onPress={() => {
        haptic();
        open?.();
      }}
      style={({ pressed }) => [
        styles.card,
        wide ? { flexDirection: "row", alignItems: "center", gap: spacing.md } : { gap: spacing.sm },
        { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <ItemImage uri={gift.imageUrl} size={56} art={{ title: gift.title, giftArt: gift.giftArt }} />
      <View style={{ flexShrink: 1, flexGrow: wide ? 1 : 0, gap: 2 }}>
        <Text variant="subhead" style={{ fontWeight: "600" }}>
          {gift.title}
        </Text>
        {lines.map((line, i) => (
          <Text key={i} variant="footnote" tone="secondary" numberOfLines={2}>
            {line}
          </Text>
        ))}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: "center", gap: spacing.sm },
  buttons: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: spacing.sm, marginTop: spacing.sm },
  profile: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 44,
    paddingLeft: 7,
    paddingRight: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  ideas: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 48, paddingHorizontal: spacing.lg, paddingVertical: 10, borderRadius: radius.lg },
  columns: { flexDirection: "row", gap: spacing.md },
  columnTitle: { flex: 1, flexDirection: "row", alignItems: "center", gap: 6 },
  column: { flex: 1, gap: spacing.md },
  addTile: {
    flex: 1,
    // Stays small beside a long column, as on the website.
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 80,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderStyle: "dashed",
  },
  card: { flexGrow: 1, padding: spacing.md, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
});
