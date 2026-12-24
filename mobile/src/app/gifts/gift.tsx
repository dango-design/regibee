// Write down a gift someone gave you, or one you gave, or change one. The
// website's gift dialog (src/components/gift-history/gift-dialog.tsx): someone
// types it in one line, "Dutch oven from Glinda & Fiyero for Christmas", and
// the rows under it fill themselves in. Each row can also be set by itself,
// and then the line doesn't change it.
//
// `id` is the gift to change. `entry` is the person or couple it's added from,
// and then the form closes after one gift. Without it, the form empties for
// the next one. `way`, `occasion`, `year` and `month` are what it starts with.

import { router, Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Alert, Keyboard, Platform, Pressable, ScrollView, StyleSheet, View, type TextInputInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  asPicked,
  entryFor,
  entryName,
  GIFT_NOTE_MAX,
  GIFT_OCCASIONS,
  GIFT_TITLE_MAX,
  giftYears,
  hasOwnMonth,
  knownPeople,
  matchName,
  MONTH_NAMES,
  OCCASION_MAX,
  occasionLine,
  oursLabel,
  readGiftSentence,
  recentPeople,
  samePeople,
  samePick,
  startingDate,
  wayLabels,
  whenRead,
  withOccasion,
  type GiftHistory,
  type GiftInput,
  type GiftOurs,
  type GiftWay,
  type GiftWhen,
  type HistoryGift,
  type PickedPerson,
} from "@shared/gift-history";

import { ChoiceSheet } from "@/components/choice-sheet";
import { faceOf, GiftFaces } from "@/components/gift-history/faces";
import { PartnerFields } from "@/components/gift-history/partner-fields";
import { OnlyYou } from "@/components/gift-history/parts";
import { PeoplePicker, type PeoplePickerHandle } from "@/components/gift-history/people-picker";
import { HeaderMenu } from "@/components/header-menu";
import { Icon } from "@/components/icon";
import { ItemImage } from "@/components/item-image";
import { KeyboardFooter, KeyboardScrollView, useKeyboardFooter } from "@/components/keyboard";
import { SegmentedControl } from "@/components/segmented-control";
import { showToast } from "@/components/toast";
import { Button, Chip, CHIP_ROW, Divider, EmptyState, ErrorState, Field, GroupHeading, haptic, IconButton, LoadingState, Text } from "@/components/ui";
import { useUnsavedChangesWarning } from "@/components/unsaved-changes-warning";
import { ValueRow } from "@/components/value-row";
import { errorMessage } from "@/lib/data";
import { useGiftAction, useGiftHistory } from "@/lib/gift-history-data";
import { pageContent } from "@/lib/layout";
import { radius, spacing, useTheme } from "@/lib/theme";

/** How many recent people have a chip. */
const CHIPS = 6;
/** Room for two rows of names under the people field, above the keyboard. */
const NAMES_ROOM = 96;

type Params = { id?: string; entry?: string; way?: string; occasion?: string; year?: string; month?: string };

/** What the form starts with. It's read once, so a reload behind the form changes nothing in it. */
interface Start {
  gift: HistoryGift | null;
  people: PickedPerson[];
  when: GiftWhen | null;
}

function startFrom(params: Params, history: GiftHistory): Start {
  const year = Number(params.year);
  return {
    gift: history.gifts.find((gift) => gift.id === params.id && gift.source === "noted") ?? null,
    people: params.entry ? (entryFor(history, params.entry)?.people.map(asPicked) ?? []) : [],
    when: year ? { occasion: params.occasion || null, year, month: Number(params.month) || null } : null,
  };
}

export default function GiftScreen() {
  const params = useLocalSearchParams<Params>();
  const { data, error, refetch } = useGiftHistory();
  const [start, setStart] = useState<Start | null>(null);
  if (data && !start) setStart(startFrom(params, data.history));

  return (
    <>
      <Stack.Screen
        options={{
          title: params.id ? "Edit gift" : "Add a gift",
          headerLeft:
            Platform.OS === "ios"
              ? () => <IconButton icon="close" accessibilityLabel="Cancel" onPress={() => router.back()} />
              : undefined,
        }}
      />
      {!data || !start ? (
        error ? (
          <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />
        ) : (
          <LoadingState />
        )
      ) : params.id && !start.gift ? (
        <EmptyState icon="gift" title="This gift is gone" />
      ) : (
        <GiftForm
          history={data.history}
          today={data.today}
          gift={start.gift}
          startPeople={start.people}
          startWhen={start.when}
          startWay={params.way === "out" ? "out" : "in"}
          single={Boolean(params.entry)}
        />
      )}
    </>
  );
}

type Row = "gift" | "people" | "ours" | "when";

function GiftForm({
  history,
  today,
  gift,
  startPeople,
  startWhen,
  startWay,
  single,
}: {
  history: GiftHistory;
  /** YYYY-MM-DD. */
  today: string;
  /** The gift to change, or null to add one. */
  gift: HistoryGift | null;
  startPeople: PickedPerson[];
  startWhen: GiftWhen | null;
  startWay: GiftWay;
  /** Close after one gift. */
  single: boolean;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const keyboardFooter = useKeyboardFooter();
  const { run } = useGiftAction();
  const known = useMemo(() => knownPeople(history), [history]);
  // Set here until the history has it.
  const [newPartner, setNewPartner] = useState<PickedPerson | null>(null);
  const partnerInHistory = history.people.find((person) => person.isPartner);
  const partner: PickedPerson | null = partnerInHistory ? asPicked(partnerInHistory) : newPartner;

  const [baseWay, setBaseWay] = useState<GiftWay>(gift?.way ?? startWay);
  const [text, setText] = useState("");
  // The line's words can say the other way, "socks to Oz". Tapping the switch
  // after typing wins, until the line changes.
  const [switchedFor, setSwitchedFor] = useState<string | null>(null);
  const read = readGiftSentence(text, baseWay, today);
  const way = switchedFor === text ? baseWay : read.way;

  // What was set in the rows. Null takes it from the line.
  const [title, setTitle] = useState<string | null>(gift?.title ?? null);
  const [giftPeople] = useState(() => (gift ? history.people.filter((person) => gift.people.includes(person.key)).map(asPicked) : null));
  const [people, setPeople] = useState<PickedPerson[] | null>(giftPeople);
  const [when, setWhen] = useState<GiftWhen | null>(gift ? { occasion: gift.occasion, year: gift.year, month: gift.month } : null);
  // The last saved gift's, for the next one when its line doesn't say.
  const [lastWhen, setLastWhen] = useState<GiftWhen | null>(null);
  const [ours, setOurs] = useState<GiftOurs | null>(gift?.ours ?? null);
  const [note, setNote] = useState(gift?.note ?? "");
  const [openRow, setOpenRow] = useState<Row | null>(null);

  const theTitle = title ?? read.title;
  const thePeople = people ?? (read.names.length > 0 ? read.names.map((name) => matchName(name, known)) : startPeople);
  const theWhen = when ?? whenRead(read, lastWhen ?? startWhen ?? { occasion: null, ...startingDate(null, today) }, today);
  const isWithPartner = (picked: PickedPerson[]) => Boolean(partner && picked.some((person) => samePick(person, partner)));
  const withPartner = isWithPartner(thePeople);
  const oursFor = (picked: PickedPerson[]): GiftOurs => (!partner || isWithPartner(picked) ? "me" : (ours ?? "both"));
  const theOurs = oursFor(thePeople);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<{ id: string; title: string; line: string }[]>([]);
  const line = useRef<TextInputInstance>(null);
  const picker = useRef<PeoplePickerHandle>(null);
  const chips = useMemo(() => recentPeople(history, CHIPS), [history]);

  const changed = gift
    ? way !== gift.way ||
      theTitle !== gift.title ||
      note !== (gift.note ?? "") ||
      (ours !== null && ours !== gift.ours) ||
      theWhen.occasion !== gift.occasion ||
      theWhen.year !== gift.year ||
      theWhen.month !== gift.month ||
      !samePeople(thePeople, giftPeople ?? [])
    : Boolean(text.trim() || title?.trim() || note.trim());
  const leave = useUnsavedChangesWarning(changed);

  function toggle(row: Row) {
    // A name still in the people field is one they meant.
    picker.current?.finish();
    Keyboard.dismiss();
    setOpenRow((current) => (current === row ? null : row));
  }

  async function save() {
    if (saving) return;
    const picked = picker.current?.finish() ?? thePeople;
    setError(null);
    if (!theTitle.trim()) {
      setError("Say what the gift was.");
      if (gift) setOpenRow("gift");
      return;
    }
    if (picked.length === 0) {
      setError(way === "in" ? "Say who it was from." : "Say who it was for.");
      setOpenRow("people");
      return;
    }
    setSaving(true);
    const input: GiftInput = {
      way,
      title: theTitle,
      note,
      ...theWhen,
      ours: oursFor(picked),
      people: picked.map(({ id, publicId, name }) => ({ id, publicId, name })),
    };
    try {
      const saved = await run<{ id: string }>("saveHistoryGift", gift ? [input, gift.id] : [input], { wait: false });
      haptic("success");
      if (gift || single) {
        leave();
        router.back();
        return;
      }
      const about = `${way === "in" ? "From" : "To"} ${entryName(picked)}, ${occasionLine(theWhen)}`;
      setAdded((before) => [{ id: saved.id, title: theTitle.trim(), line: about }, ...before]);
      // The list of them is often behind the keyboard.
      showToast({ message: theTitle.trim(), detail: about });
      // The next one is likely for the same occasion, given the same way.
      setBaseWay(way);
      setSwitchedFor(null);
      setLastWhen(theWhen);
      setWhen(null);
      setText("");
      setTitle(null);
      setPeople(null);
      setNote("");
      setOpenRow(null);
      line.current?.focus();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete(one: HistoryGift) {
    Alert.alert(`Delete “${one.title}”?`, "You can't undo this.", [
      { text: "Keep it", style: "cancel" },
      {
        text: "Delete it",
        style: "destructive",
        onPress: async () => {
          setSaving(true);
          setError(null);
          try {
            await run("deleteHistoryGift", [one.id], { wait: false });
            leave();
            router.back();
          } catch (e) {
            setSaving(false);
            setError(errorMessage(e));
          }
        },
      },
    ]);
  }

  return (
    <>
      <Stack.Screen
        options={{
          ...(gift
            ? {
                headerRight: () => (
                  <HeaderMenu
                    accessibilityLabel="More actions"
                    title={gift.title}
                    choices={[{ label: "Delete gift", icon: "trash", destructive: true, onPress: () => confirmDelete(gift) }]}
                  />
                ),
              }
            : {}),
          // Nothing is left to cancel once one is saved.
          ...(added.length > 0
            ? {
                headerLeft: undefined,
                headerRight: () => <Button title="Done" size="small" variant="ghost" onPress={() => router.back()} />,
              }
            : {}),
        }}
      />
      <KeyboardScrollView
        // The names to pick are under the people field, so they stay in sight too.
        bottomOffset={keyboardFooter.bottomOffset + (openRow === "people" ? NAMES_ROOM : 0)}
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.lg })}
        keyboardShouldPersistTaps="handled"
      >
        <OnlyYou />
        <SegmentedControl
          accessibilityLabel="Who gave it"
          value={way}
          onChange={(next) => {
            setBaseWay(next);
            setSwitchedFor(text);
          }}
          options={labelOptions(wayLabels(Boolean(partner) && !withPartner))}
        />

        {gift ? null : (
          <View style={{ gap: spacing.md }}>
            <Field
              ref={line}
              accessibilityLabel="The gift, in one line"
              placeholder={way === "in" ? "Dutch oven from Aunt Rose for Christmas" : "Candles to Aunt Rose for Christmas"}
              value={text}
              onChangeText={(next) => {
                setText(next);
                setError(null);
              }}
              maxLength={GIFT_TITLE_MAX + 100}
              autoComplete="off"
              autoFocus
              returnKeyType="done"
              // Saves, and stays open for the next gift.
              submitBehavior="submit"
              onSubmitEditing={save}
            />
            {chips.length > 0 ? (
              // One row, so the keyboard leaves room for what the line was read as.
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                accessibilityLabel={way === "in" ? "Who it's from" : "Who it's for"}
                style={[CHIP_ROW.style, { marginHorizontal: -spacing.lg }]}
                contentContainerStyle={[CHIP_ROW.contentContainerStyle, { paddingHorizontal: spacing.lg }]}
              >
                {chips.map((chip) => {
                  const chosen = samePeople(chip.people, thePeople);
                  return (
                    <Chip
                      key={chip.key}
                      label={chip.name}
                      selected={chosen}
                      // Tapping the chosen one again takes it off.
                      onPress={() => {
                        setPeople(chosen ? [] : chip.people);
                        setError(null);
                      }}
                    />
                  );
                })}
              </ScrollView>
            ) : null}
          </View>
        )}

        <View style={[styles.rows, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <FactRow label="Gift" value={theTitle || "What was it?"} empty={!theTitle} open={openRow === "gift"} onToggle={() => toggle("gift")}>
            <Field label="Gift" value={theTitle} onChangeText={setTitle} maxLength={GIFT_TITLE_MAX} autoComplete="off" />
            <Field label="Note (optional)" placeholder="The green one" value={note} onChangeText={setNote} maxLength={GIFT_NOTE_MAX} multiline />
          </FactRow>
          <Divider inset={spacing.lg} />
          <FactRow
            label={way === "in" ? "From" : "To"}
            value={thePeople.length > 0 ? entryName(thePeople) : "Who?"}
            leading={thePeople.length > 0 ? <GiftFaces people={thePeople.map(faceOf)} size="sm" /> : null}
            empty={thePeople.length === 0}
            open={openRow === "people"}
            onToggle={() => toggle("people")}
          >
            <PeoplePicker
              ref={picker}
              value={thePeople}
              onChange={(next) => {
                setPeople(next);
                setError(null);
              }}
              known={known}
              label={way === "in" ? "Who it's from" : "Who it's for"}
              autoFocus={thePeople.length === 0}
            />
          </FactRow>
          {withPartner ? null : (
            <>
              <Divider inset={spacing.lg} />
              <FactRow
                label={way === "in" ? "To" : "From"}
                value={partner ? oursLabel(theOurs, partner.name) : "You"}
                open={openRow === "ours"}
                onToggle={() => toggle("ours")}
              >
                {partner ? (
                  <View style={styles.chips}>
                    {(["both", "me", "partner"] as const).map((choice) => (
                      <Chip
                        key={choice}
                        label={oursLabel(choice, partner.name)}
                        selected={theOurs === choice}
                        onPress={() => {
                          setOurs(choice);
                          setOpenRow(null);
                        }}
                      />
                    ))}
                  </View>
                ) : (
                  <PartnerFields
                    known={known}
                    onSaved={(person) => {
                      setNewPartner(person);
                      setOurs("both");
                      setOpenRow(null);
                    }}
                  />
                )}
              </FactRow>
            </>
          )}
          <Divider inset={spacing.lg} />
          <FactRow label="For" value={occasionLine(theWhen)} open={openRow === "when"} onToggle={() => toggle("when")}>
            <WhenFields value={theWhen} onChange={setWhen} today={today} />
          </FactRow>
        </View>

        {added.length > 0 ? (
          <View style={{ gap: spacing.sm }}>
            <GroupHeading>Just added</GroupHeading>
            {added.map((one) => (
              <View key={one.id} style={[styles.added, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <ItemImage uri={null} size={44} art={{ title: one.title }} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="callout" style={{ fontWeight: "600" }}>
                    {one.title}
                  </Text>
                  <Text variant="footnote" tone="secondary">
                    {one.line}
                  </Text>
                </View>
                <Icon name="check" size={18} color={theme.success} weight="semibold" />
              </View>
            ))}
          </View>
        ) : null}
      </KeyboardScrollView>
      <KeyboardFooter
        {...keyboardFooter.footerProps}
        style={{ padding: spacing.lg, paddingBottom: Math.max(insets.bottom, spacing.lg), gap: spacing.sm }}
      >
        {error ? (
          <Text variant="footnote" tone="danger" accessibilityRole="alert" style={{ textAlign: "center" }}>
            {error}
          </Text>
        ) : null}
        <Button title={gift || single ? "Save" : "Save and add another"} onPress={save} loading={saving} />
      </KeyboardFooter>
    </>
  );
}

const labelOptions = (labels: Record<GiftWay, string>) => (["in", "out"] as const).map((value) => ({ value, label: labels[value] }));

/** One fact about the gift. Tapping it opens its fields under it. */
function FactRow({
  label,
  value,
  leading,
  empty = false,
  open,
  onToggle,
  children,
}: {
  label: string;
  value: string;
  leading?: ReactNode;
  /** Nothing filled in yet, so `value` is only a hint. */
  empty?: boolean;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value}`}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          haptic();
          onToggle();
        }}
        style={({ pressed }) => [styles.fact, { backgroundColor: pressed ? theme.surfaceAlt : "transparent" }]}
      >
        <Text variant="subhead" tone="secondary" style={styles.factLabel}>
          {label}
        </Text>
        {leading}
        <Text variant="callout" tone={empty ? "tertiary" : "primary"} style={{ flex: 1, fontWeight: empty ? "400" : "500" }}>
          {value}
        </Text>
        <Icon name={open ? "chevronUp" : "chevronDown"} size={14} color={theme.textTertiary} />
      </Pressable>
      {open ? <View style={styles.factFields}>{children}</View> : null}
    </View>
  );
}

/** What it was for, and when. */
function WhenFields({ value, onChange, today }: { value: GiftWhen; onChange: (when: GiftWhen) => void; today: string }) {
  const [other, setOther] = useState(value.occasion !== null && !GIFT_OCCASIONS.some((option) => option.label === value.occasion));
  const [picking, setPicking] = useState<"occasion" | "year" | "month" | null>(null);
  const close = () => setPicking(null);
  return (
    <View style={{ gap: spacing.md }}>
      <ValueRow label="Occasion" value={other ? "Something else" : (value.occasion ?? "No occasion")} onPress={() => setPicking("occasion")} />
      {other ? (
        <Field
          label="What was it for?"
          placeholder="New job"
          value={value.occasion ?? ""}
          onChangeText={(occasion) => onChange({ ...value, occasion: occasion || null })}
          maxLength={OCCASION_MAX}
          autoComplete="off"
          autoFocus={!value.occasion}
        />
      ) : null}
      <ValueRow label="Year" value={String(value.year)} onPress={() => setPicking("year")} />
      {hasOwnMonth(value.occasion) ? null : (
        <ValueRow label="Month" value={value.month ? MONTH_NAMES[value.month - 1] : "Not sure"} onPress={() => setPicking("month")} />
      )}
      <ChoiceSheet
        visible={picking === "occasion"}
        onClose={close}
        title="Occasion"
        choices={[
          ...[null, ...GIFT_OCCASIONS.map((option) => option.label)].map((occasion) => ({
            label: occasion ?? "No occasion",
            selected: !other && value.occasion === occasion,
            onPress: () => {
              setOther(false);
              onChange(withOccasion(value, occasion, today));
            },
          })),
          {
            label: "Something else",
            selected: other,
            onPress: () => {
              if (other) return;
              setOther(true);
              onChange({ ...value, occasion: null });
            },
          },
        ]}
      />
      <ChoiceSheet
        visible={picking === "year"}
        onClose={close}
        title="Year"
        choices={giftYears(today, value.year).map((year) => ({
          label: String(year),
          selected: year === value.year,
          onPress: () => onChange({ ...value, year }),
        }))}
      />
      <ChoiceSheet
        visible={picking === "month"}
        onClose={close}
        title="Month"
        choices={[
          { label: "Not sure", selected: !value.month, onPress: () => onChange({ ...value, month: null }) },
          ...MONTH_NAMES.map((name, i) => ({
            label: name,
            selected: value.month === i + 1,
            onPress: () => onChange({ ...value, month: i + 1 }),
          })),
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  rows: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  fact: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 50, paddingHorizontal: spacing.lg, paddingVertical: 10 },
  factLabel: { minWidth: 42 },
  factFields: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, paddingTop: spacing.xs },
  added: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: 10,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
