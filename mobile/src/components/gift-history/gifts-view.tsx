// The Friends tab's Gifts view: everyone the viewer has given to or got from,
// newest first, as on the website (src/components/gift-history/gifts-page.tsx).
// Above them are the round-ups that are open and the next birthday, with what
// the viewer gave last time. Only the viewer sees any of it.

import { router, Stack } from "expo-router";
import { useMemo, useState, type ReactNode } from "react";
import { Pressable, RefreshControl, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { historyEntries, occasionLine, shownEntries, type GiftWhen, type HistoryEntry, type HistoryGift } from "@shared/gift-history";
import type { BirthdayLine, GiftsPageData, OpenRoundup } from "@shared/gift-history-page-types";

import { faceOf, GiftFaces } from "@/components/gift-history/faces";
import { OnlyYou, WayArrow } from "@/components/gift-history/parts";
import { HeaderMenu } from "@/components/header-menu";
import { Icon, type IconName } from "@/components/icon";
import { useTintColors } from "@/components/invitation/colors";
import { KeyboardScrollView } from "@/components/keyboard";
import { Button, Divider, EmptyState, ErrorState, Field, haptic, IconButton, LoadingState, Text } from "@/components/ui";
import { UpdateFailedNotice, updatingHeader, useUpdateStatus } from "@/components/update-status";
import { errorMessage } from "@/lib/data";
import { useGiftsPage } from "@/lib/gift-history-data";
import { Grid, pageContent } from "@/lib/layout";
import { usePullToRefresh } from "@/lib/pull-to-refresh";
import { radius, spacing, useTheme } from "@/lib/theme";
import { openSite } from "@/lib/web";

/** Shown before the search has something to do. */
const SEARCH_FROM = 6;

function addGift(when?: GiftWhen) {
  router.push({
    pathname: "/gifts/gift",
    params: when
      ? { year: String(when.year), ...(when.occasion ? { occasion: when.occasion } : {}), ...(when.month ? { month: String(when.month) } : {}) }
      : {},
  });
}

export function GiftsView({ header }: { header: ReactNode }) {
  const theme = useTheme();
  const page = useGiftsPage();
  const pull = usePullToRefresh(page.refetch);
  const update = useUpdateStatus(page, pull.refreshing);
  const data = page.data;
  const hasPartner = data?.history.people.some((person) => person.isPartner);

  return (
    <>
      <Stack.Screen
        options={{
          ...updatingHeader(update, theme.textSecondary, { largeTitle: true }),
          headerRight: data
            ? () => (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <HeaderMenu
                    accessibilityLabel="More actions"
                    title="Gifts"
                    choices={[
                      { label: hasPartner ? "Your partner" : "Add your partner", icon: "heart", onPress: () => router.push("/gifts/partner") },
                    ]}
                  />
                  <IconButton icon="add" accessibilityLabel="Add a gift" onPress={() => addGift(data.startWhen)} />
                </View>
              )
            : () => null,
        }}
      />
      <KeyboardScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl, paddingBottom: 120 })}
        refreshControl={<RefreshControl {...pull} tintColor={theme.tint} />}
      >
        {header}
        {!data ? (
          page.isError ? (
            <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} />
          ) : (
            <LoadingState />
          )
        ) : (
          <>
            {update === "failed" ? <UpdateFailedNotice onRetry={() => page.refetch()} /> : null}
            <Gifts data={data} />
          </>
        )}
      </KeyboardScrollView>
    </>
  );
}

function Gifts({ data }: { data: GiftsPageData }) {
  const theme = useTheme();
  const { history, birthday, roundups, startWhen } = data;
  const entries = useMemo(() => historyEntries(history), [history]);
  const [query, setQuery] = useState("");
  const shown = shownEntries(entries, query);

  return (
    <>
      {birthday || roundups.length > 0 ? (
        <Grid>
          {roundups.map((roundup) => (
            <RoundupLink key={roundup.key} roundup={roundup} />
          ))}
          {birthday ? <BirthdayLink key="birthday" birthday={birthday} /> : null}
        </Grid>
      ) : null}

      {history.gifts.length === 0 && shown.length === 0 && !query ? (
        <EmptyState
          icon="gift"
          title="Remember who gave what"
          message="Write down gifts you got and gifts you gave. Ones from Regibee lists show up here too. Only you see them."
          action={<Button title="Add a gift" icon="add" size="medium" onPress={() => addGift(startWhen)} />}
        />
      ) : (
        <View style={{ gap: spacing.md }}>
          {entries.length >= SEARCH_FROM ? (
            <Field
              accessibilityLabel="Find a person or a gift"
              placeholder="Find a person or a gift"
              leading={<Icon name="search" size={17} color={theme.textTertiary} />}
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
              autoComplete="off"
              returnKeyType="search"
              clearButtonMode="while-editing"
            />
          ) : (
            <OnlyYou />
          )}
          {shown.length === 0 ? (
            <Text variant="callout" tone="secondary" accessibilityLiveRegion="polite" style={{ textAlign: "center", paddingVertical: spacing.xl }}>
              Nothing matches “{query}”.
            </Text>
          ) : (
            <View style={[styles.list, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              {shown.map((entry, i) => (
                <View key={entry.key}>
                  {i > 0 ? <Divider inset={FACES_WIDTH + spacing.lg + spacing.md} /> : null}
                  <EntryRow entry={entry} />
                </View>
              ))}
            </View>
          )}
        </View>
      )}
    </>
  );
}

function RoundupLink({ roundup, style }: { roundup: OpenRoundup; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <TopCard
      icon="gift"
      fill={theme.tintSoft}
      ink={theme.tint}
      title={roundup.question}
      detail={roundup.line}
      style={style}
      onPress={() =>
        router.push({ pathname: roundup.thanks ? "/gifts/round-up/[key]/thanks" : "/gifts/round-up/[key]", params: { key: roundup.key } })
      }
    />
  );
}

function BirthdayLink({ birthday, style }: { birthday: BirthdayLine; style?: StyleProp<ViewStyle> }) {
  const colors = useTintColors("sunshineSoft");
  return (
    <TopCard
      icon="cake"
      fill={colors.fill}
      ink={colors.ink}
      title={`${birthday.name} has a birthday ${birthday.when.toLowerCase()}`}
      detail={birthday.lastGift}
      style={style}
      onPress={() => openSite(birthday.href)}
    />
  );
}

/** Something to do now, over the list. */
function TopCard({
  icon,
  fill,
  ink,
  title,
  detail,
  onPress,
  style,
}: {
  icon: IconName;
  fill: string;
  ink: string;
  title: string;
  detail: string | null;
  onPress: () => void;
  /** Lets a grid make the cards in a row the same height. */
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={[title, detail].filter(Boolean).join(title.endsWith("?") ? " " : ". ")}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [styles.topCard, { backgroundColor: fill, opacity: pressed ? 0.7 : 1 }, style]}
    >
      <Icon name={icon} size={22} color={ink} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="callout" style={{ fontWeight: "600" }}>
          {title}
        </Text>
        {detail ? (
          <Text variant="footnote" tone="secondary">
            {detail}
          </Text>
        ) : null}
      </View>
      <Icon name="chevronRight" size={14} color={theme.textTertiary} />
    </Pressable>
  );
}

/** Room for a couple's two faces, so every name starts at the same place. */
const FACES_WIDTH = 78;

function EntryRow({ entry }: { entry: HistoryEntry }) {
  const theme = useTheme();
  const latest = entry.gifts[0];
  const got = entry.gifts.find((gift) => gift.way === "in");
  const gave = entry.gifts.find((gift) => gift.way === "out");
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={[
        entry.name,
        latest ? occasionLine(latest) : null,
        `You got: ${got?.title ?? "nothing yet"}`,
        `You gave: ${gave?.title ?? "nothing yet"}`,
      ]
        .filter(Boolean)
        .join(". ")}
      onPress={() => {
        haptic();
        router.push({ pathname: "/gifts/[entry]", params: { entry: entry.key } });
      }}
      style={({ pressed }) => [styles.entry, { backgroundColor: pressed ? theme.surfaceAlt : "transparent" }]}
    >
      <View style={{ width: FACES_WIDTH, alignItems: "center" }}>
        <GiftFaces people={entry.people.map(faceOf)} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        {/* The occasion goes under a name that needs the room. */}
        <View style={styles.entryTop}>
          <Text variant="headline">{entry.name}</Text>
          {latest ? (
            <Text variant="footnote" tone="secondary">
              {occasionLine(latest)}
            </Text>
          ) : null}
        </View>
        <LatestLine way="in" gift={got} />
        <LatestLine way="out" gift={gave} />
      </View>
    </Pressable>
  );
}

/** The last gift one way, with its arrow: in for one that came to the viewer. */
function LatestLine({ way, gift }: { way: "in" | "out"; gift: HistoryGift | undefined }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <WayArrow way={way} />
      <Text variant="subhead" tone={gift ? "secondary" : "tertiary"} numberOfLines={1} style={{ flex: 1 }}>
        {gift?.title ?? "Nothing yet"}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  topCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg },
  list: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  entry: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingLeft: spacing.sm, paddingRight: spacing.lg, paddingVertical: 14 },
  entryTop: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", columnGap: spacing.md },
});
