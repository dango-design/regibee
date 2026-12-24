// "Who gave you what?" after Christmas or a party: everyone who likely gave the
// viewer something, with a field for each. The website's round-up page
// (src/components/gift-history/roundup-page.tsx). Done goes on to the thanks
// (thanks.tsx), when there's anyone left to thank.

import { useQueryClient } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, Keyboard, Pressable, StyleSheet, View, type TextInputInstance } from "react-native";

import {
  asPicked,
  GIFT_TITLE_MAX,
  knownPeople,
  type GiftHistory,
  type GiftWay,
  type PickedPerson,
} from "@shared/gift-history";
import type { RoundupPageData } from "@shared/gift-history-page-types";
import {
  addedRow,
  answeredRows,
  giftsToThank,
  placeRows,
  roundupGift,
  roundupRows,
  roundupWayLabels,
  rowQuestion,
  withAddedRows,
  type RoundupRow,
} from "@shared/gift-roundup";

import { faceOf, GiftFaces } from "@/components/gift-history/faces";
import { PeoplePicker, type PeoplePickerHandle } from "@/components/gift-history/people-picker";
import { Icon } from "@/components/icon";
import { ItemImage } from "@/components/item-image";
import { KeyboardScrollView } from "@/components/keyboard";
import { SegmentedControl } from "@/components/segmented-control";
import { Button, Divider, EmptyState, ErrorState, Field, haptic, LoadingState, Text } from "@/components/ui";
import { useSession } from "@/lib/auth";
import { errorMessage } from "@/lib/data";
import { giftHistoryKeys, useGiftAction, useRoundup } from "@/lib/gift-history-data";
import { pageContent } from "@/lib/layout";
import { radius, spacing, useTheme } from "@/lib/theme";
import { openSite } from "@/lib/web";

/** How much taller a row gets once its gift is saved. The keyboard's Next moves to the field below,
 *  which this keeps above the keyboard when the row over it grows. */
const SAVED_ROW_GROWS = 44;

export default function RoundupScreen() {
  const theme = useTheme();
  const { key } = useLocalSearchParams<{ key: string }>();
  const page = useRoundup(key);
  return (
    <>
      <Stack.Screen options={{ title: page.data?.roundup.title ?? "" }} />
      {page.data ? (
        <Fill data={page.data} />
      ) : (
        <View style={{ flex: 1, backgroundColor: theme.background }}>
          {page.data === null ? (
            <EmptyState
              icon="gift"
              title="This page is gone"
              action={<Button title="Go to Gifts" size="medium" onPress={() => openSite("/dashboard/following/gifts")} />}
            />
          ) : page.isError ? (
            <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} />
          ) : (
            <LoadingState />
          )}
        </View>
      )}
    </>
  );
}

/** Saves what's typed in a row's field. False when that failed. */
type Flush = () => Promise<boolean>;
/** Tells Done about a row's field. It returns what takes the row off again. */
type Register = (flush: Flush) => () => void;

function Fill({ data }: { data: RoundupPageData }) {
  const theme = useTheme();
  const { roundup, history, guests, nothing } = data;
  const partner = history.people.find((person) => person.isPartner);
  const [way, setWay] = useState<GiftWay>(roundup.ways[0]);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { run } = useGiftAction();
  // Every row's, on both sides, for Done.
  const flushes = useRef(new Set<Flush>());
  const register = useCallback<Register>((flush) => {
    flushes.current.add(flush);
    return () => {
      flushes.current.delete(flush);
    };
  }, []);
  const queryClient = useQueryClient();
  const { userId } = useSession();

  const rows = useMemo(
    () =>
      Object.fromEntries(
        roundup.ways.map((side) => [side, roundupRows({ history, roundup, way: side, guests, nothing })]),
      ) as Partial<Record<GiftWay, RoundupRow[]>>,
    [history, roundup, guests, nothing],
  );
  const words = roundupWayLabels(Boolean(partner));
  const count = (side: GiftWay) => {
    const list = rows[side] ?? [];
    return `${answeredRows(list)} of ${list.length}`;
  };

  async function done() {
    if (finishing) return;
    setFinishing(true);
    setError(null);
    try {
      // The button in the header doesn't take the focus from a field, so nothing has saved it yet.
      const saved = await Promise.all([...flushes.current].map((flush) => flush()));
      // The row says what went wrong.
      if (saved.includes(false)) return;
      await run("finishRoundup", [roundup.key]);
      haptic("success");
      Keyboard.dismiss();
      // With the gifts that were only just saved.
      const now = queryClient.getQueryData<RoundupPageData>(giftHistoryKeys.roundup(userId, roundup.key)) ?? data;
      if (giftsToThank(now.history.gifts, roundup, now.thanked).length > 0) {
        router.push({ pathname: "/gifts/round-up/[key]/thanks", params: { key: roundup.key } });
      } else {
        router.back();
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setFinishing(false);
    }
  }

  return (
    <>
      <Stack.Screen
        options={{ headerRight: () => <Button title="Done" size="small" variant="ghost" loading={finishing} onPress={done} /> }}
      />
      <KeyboardScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        bottomOffset={spacing.xl + SAVED_ROW_GROWS}
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.md, paddingBottom: 80 })}
      >
        {error ? (
          <Text variant="footnote" tone="danger" accessibilityRole="alert" style={{ textAlign: "center" }}>
            {error}
          </Text>
        ) : null}
        {roundup.ways.length > 1 ? (
          <SegmentedControl
            role="tab"
            accessibilityLabel="Which gifts"
            value={way}
            onChange={(next) => {
              // Leaving a field saves it.
              Keyboard.dismiss();
              setWay(next);
            }}
            options={roundup.ways.map((side) => ({ value: side, label: `${words[side]} · ${count(side)}` }))}
          />
        ) : (
          <Text variant="subhead" tone="secondary" style={{ textAlign: "center" }}>
            {count(way)} filled in
          </Text>
        )}
        {/* The other side stays, hidden, so a half-typed gift is still there after a look at it. */}
        {roundup.ways.map((side) => (
          <View key={side} style={side === way ? null : { display: "none" }}>
            <Side
              way={side}
              rows={rows[side] ?? []}
              roundup={roundup}
              history={history}
              partner={partner ? asPicked(partner) : null}
              register={register}
            />
          </View>
        ))}
      </KeyboardScrollView>
    </>
  );
}

function Side({
  way,
  rows,
  roundup,
  history,
  partner,
  register,
}: {
  way: GiftWay;
  rows: RoundupRow[];
  roundup: RoundupPageData["roundup"];
  history: GiftHistory;
  partner: PickedPerson | null;
  register: Register;
}) {
  // People added here with "Someone else".
  const [added, setAdded] = useState<RoundupRow[]>([]);
  const all = useMemo(() => withAddedRows(rows, added), [rows, added]);
  // Saving a gift can give someone their own row, with a new key and another
  // place in the list. Here each row stays where it was when the page opened.
  const [places, setPlaces] = useState<string[][]>([]);
  const placed = useMemo(() => placeRows(all, places), [all, places]);
  if (JSON.stringify(placed.places) !== JSON.stringify(places)) setPlaces(placed.places);
  const [picking, setPicking] = useState(false);
  const fields = useRef(new Map<number, TextInputInstance>());

  /** The keyboard's Next goes to the next empty field. */
  function focusNext(place: number) {
    const next = [...fields.current.keys()].filter((other) => other > place).sort((a, b) => a - b)[0];
    if (next === undefined) Keyboard.dismiss();
    else fields.current.get(next)?.focus();
  }

  return (
    <View>
      {placed.rows.length === 0 ? (
        <Text variant="callout" tone="secondary" style={{ textAlign: "center", paddingVertical: spacing.xl }}>
          Nobody here yet. Add the first person below.
        </Text>
      ) : null}
      {placed.rows.map(({ place, row }, i) => (
        <View key={place}>
          {i > 0 ? <Divider /> : null}
          <Row
            row={row}
            way={way}
            roundup={roundup}
            partner={partner}
            fieldRef={(field) => {
              if (field) fields.current.set(place, field);
              else fields.current.delete(place);
            }}
            onNext={() => focusNext(place)}
            register={register}
          />
        </View>
      ))}
      <View style={{ marginTop: spacing.lg }}>
        {picking ? (
          <SomeoneElse
            history={history}
            onAdd={(people) => {
              setPicking(false);
              setAdded((before) => [...before, addedRow(people)]);
            }}
            onCancel={() => setPicking(false)}
          />
        ) : (
          <Button title="Someone else" icon="personAdd" variant="secondary" size="medium" onPress={() => setPicking(true)} />
        )}
      </View>
    </View>
  );
}

function SomeoneElse({
  history,
  onAdd,
  onCancel,
}: {
  history: GiftHistory;
  onAdd: (people: PickedPerson[]) => void;
  onCancel: () => void;
}) {
  const theme = useTheme();
  const picker = useRef<PeoplePickerHandle>(null);
  const [people, setPeople] = useState<PickedPerson[]>([]);
  const [error, setError] = useState<string | null>(null);
  return (
    <View style={[styles.someone, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <PeoplePicker
        ref={picker}
        value={people}
        onChange={(next) => {
          setPeople(next);
          setError(null);
        }}
        known={knownPeople(history)}
        label="Who else?"
        autoFocus
      />
      {error ? (
        <Text variant="footnote" tone="danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <Button
          title="Add"
          size="medium"
          onPress={() => {
            const picked = picker.current?.finish() ?? people;
            if (picked.length > 0) onAdd(picked);
            else setError("Add a name.");
          }}
        />
        <Button title="Cancel" size="medium" variant="secondary" onPress={onCancel} />
      </View>
    </View>
  );
}

function Row({
  row,
  way,
  roundup,
  partner,
  fieldRef,
  onNext,
  register,
}: {
  row: RoundupRow;
  way: GiftWay;
  roundup: RoundupPageData["roundup"];
  partner: PickedPerson | null;
  fieldRef: (field: TextInputInstance | null) => void;
  onNext: () => void;
  register: Register;
}) {
  const theme = useTheme();
  const { run } = useGiftAction();
  const [text, setText] = useState("");
  const [another, setAnother] = useState(false);
  const [busy, setBusy] = useState<"gift" | "nothing" | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Saved here and not loaded again yet. The row shows them at once.
  const [fresh, setFresh] = useState<{ id: string; title: string }[]>([]);
  const waiting = fresh.filter((one) => !row.gifts.some((gift) => gift.id === one.id));
  if (waiting.length !== fresh.length) setFresh(waiting);

  // What's in the field, also after the row is gone.
  const typed = useRef("");
  const saving = useRef<Promise<boolean> | null>(null);
  const mounted = useRef(true);
  const type = (next: string) => {
    typed.current = next;
    setText(next);
  };

  const hasGifts = row.gifts.length > 0 || waiting.length > 0;
  const saidNothing = row.nothing && !hasGifts;
  const asks = another || (!hasGifts && !row.nothing);
  const question = rowQuestion(way, row);
  // Every row has the same buttons, so a screen reader hears whose they are.
  const whose = `${way === "in" ? "from" : "for"} ${row.name}`;

  const save = useCallback<Flush>(() => {
    // Next saves and then moves on, which also leaves the field. This stops the second save.
    if (saving.current) return saving.current;
    const title = typed.current.trim();
    if (!title) return Promise.resolve(true);
    const send = async () => {
      setBusy("gift");
      setError(null);
      try {
        const saved = await run<{ id: string }>("saveHistoryGift", [roundupGift({ title, way, row, roundup, partner })], { wait: false });
        typed.current = "";
        setText("");
        setAnother(false);
        setFresh((before) => [...before, { id: saved.id, title }]);
        return true;
      } catch (e) {
        if (mounted.current) setError(errorMessage(e));
        else Alert.alert(`“${title}” wasn't saved`, errorMessage(e));
        return false;
      } finally {
        saving.current = null;
        setBusy(null);
      }
    };
    saving.current = send();
    return saving.current;
  }, [run, way, row, roundup, partner]);

  // Going back leaves a field without telling it. What's in it is saved then too.
  const latestSave = useRef(save);
  useEffect(() => {
    latestSave.current = save;
  }, [save]);
  useEffect(() => {
    mounted.current = true;
    const unregister = register(() => latestSave.current());
    return () => {
      mounted.current = false;
      unregister();
      void latestSave.current();
    };
  }, [register]);

  async function sayNothing(nothing: boolean) {
    haptic();
    // Half a word in the field isn't a gift.
    type("");
    setBusy("nothing");
    setError(null);
    try {
      await run("setRoundupNothing", [roundup.key, way, row.key, nothing]);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={{ paddingVertical: spacing.lg, gap: spacing.md }}>
      <View style={styles.rowTop}>
        <GiftFaces people={row.people.map(faceOf)} behind={theme.background} />
        <Text variant="headline" accessibilityRole="header" style={{ flex: 1 }}>
          {row.name}
        </Text>
        {row.lastTime ? (
          <Text variant="footnote" tone="secondary" numberOfLines={2} style={{ maxWidth: "45%", textAlign: "right" }}>
            {`Last year: ${row.lastTime}`}
          </Text>
        ) : null}
      </View>
      {row.gifts.map((gift) => {
        const detail = gift.list ? (way === "in" ? `From your ${gift.list.isRegistry ? "registry" : "wishlist"}` : gift.list.title) : null;
        return (
          <GiftLine
            key={gift.id}
            title={gift.title}
            detail={detail}
            imageUrl={gift.imageUrl}
            giftArt={gift.giftArt}
            onEdit={gift.source === "noted" ? () => router.push({ pathname: "/gifts/gift", params: { id: gift.id } }) : undefined}
          />
        );
      })}
      {waiting.map((gift) => (
        <GiftLine key={gift.id} title={gift.title} />
      ))}
      {asks ? (
        <View style={styles.ask}>
          <View style={{ flex: 1 }}>
            <Field
              ref={fieldRef}
              accessibilityLabel={question}
              placeholder={question}
              value={text}
              onChangeText={(next) => {
                type(next);
                setError(null);
              }}
              maxLength={GIFT_TITLE_MAX}
              autoComplete="off"
              autoFocus={another}
              editable={busy !== "nothing"}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => {
                void save();
                onNext();
              }}
              onBlur={() => void save()}
            />
          </View>
          {busy === "gift" ? (
            <View style={styles.beside} accessible accessibilityRole="progressbar" accessibilityLabel="Saving">
              <ActivityIndicator color={theme.textSecondary} />
            </View>
          ) : (
            <Button
              title={another ? "Cancel" : "Nothing"}
              accessibilityLabel={another ? "Cancel" : `Nothing ${whose}`}
              size="medium"
              variant="ghost"
              loading={busy === "nothing"}
              onPress={() => {
                if (!another) return void sayNothing(true);
                type("");
                setAnother(false);
              }}
            />
          )}
        </View>
      ) : (
        <View style={styles.after}>
          {saidNothing ? (
            <Text variant="subhead" tone="secondary">
              Nothing this time
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${hasGifts ? "Another gift" : "Add a gift"} ${whose}`}
            hitSlop={8}
            disabled={busy !== null}
            onPress={() => {
              haptic();
              if (saidNothing) void sayNothing(false);
              else setAnother(true);
            }}
            style={({ pressed }) => [styles.more, { opacity: pressed || busy !== null ? 0.5 : 1 }]}
          >
            <Icon name="add" size={15} color={theme.tint} />
            <Text variant="subhead" tone="tint" style={{ fontWeight: "600" }}>
              {hasGifts ? "Another gift" : "Add a gift"}
            </Text>
          </Pressable>
        </View>
      )}
      {error ? (
        <Text variant="footnote" tone="danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/** A gift that's filled in. One the viewer wrote down opens to change it. */
function GiftLine({
  title,
  detail,
  imageUrl,
  giftArt,
  onEdit,
}: {
  title: string;
  detail?: string | null;
  imageUrl?: string | null;
  giftArt?: string | null;
  onEdit?: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      disabled={!onEdit}
      accessibilityRole={onEdit ? "button" : "text"}
      accessibilityLabel={[title, detail].filter(Boolean).join(". ")}
      accessibilityHint={onEdit ? "Opens it to change" : undefined}
      onPress={() => {
        haptic();
        onEdit?.();
      }}
      style={({ pressed }) => [styles.gift, { opacity: pressed ? 0.6 : 1 }]}
    >
      <ItemImage uri={imageUrl} size={48} art={{ title, giftArt }} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="callout" style={{ fontWeight: "500" }}>
          {title}
        </Text>
        {detail ? (
          <Text variant="footnote" tone="secondary">
            {detail}
          </Text>
        ) : null}
      </View>
      <Icon name="checkCircle" size={24} color={theme.success} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  rowTop: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  ask: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  beside: { width: 88, alignItems: "center" },
  after: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.md, rowGap: spacing.xs },
  more: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 32 },
  gift: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  someone: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
});
