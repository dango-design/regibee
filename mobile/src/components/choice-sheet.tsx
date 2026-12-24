// A list of choices that slides up from the bottom of the screen, such as
// which email to use for a contact. For a "…" button in a header, use
// HeaderMenu instead: it opens the system's own menu.
//
// Use it instead of Alert.alert for a list: Android's alert shows at most
// three buttons and drops the rest.
//
// Its title is a headline, so a question such as "Who sees your birthday?"
// reads as one. A `message` under it says more, for a sheet that explains
// something before offering what to do about it.
//
// The backdrop fades in while the sheet slides up. A tap on the backdrop, a
// swipe down on the sheet, Cancel or Android's back button closes it, and
// calls `onCancel` once it has slid away.
//
// With `add`, a last row makes a choice that isn't listed yet, such as a new
// category. It turns into a field in place and the sheet stays open, so
// people can see what they're adding to.

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/icon";
import { Button, Divider, Field, FieldLabel, haptic, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { radius, spacing, useTheme } from "@/lib/theme";

export interface SheetChoice {
  /** Told apart from the others when two labels match. Defaults to the label. */
  key?: string;
  label: string;
  /** A second, smaller line under the label. */
  detail?: string;
  /** Drawn before the label, such as a list's swatch (ListSwatch). */
  leading?: ReactNode;
  /** Shown in red, for a choice that deletes something. */
  destructive?: boolean;
  /** Has a checkmark, for the current choice when the sheet picks one of several. */
  selected?: boolean;
  /**
   * Starts a second group under a line, for a choice of another kind than the
   * ones above it, such as "Save as a gift idea instead" after a list of lists.
   */
  separate?: boolean;
  onPress: () => void;
}

export interface SheetAdd {
  /** The row's words, such as "New category…". */
  label: string;
  /** The field's name, such as "New category". */
  fieldLabel: string;
  /** Makes the choice and chooses it. The sheet then closes, or shows the error if this throws. */
  onAdd: (text: string) => Promise<void>;
}

const OPEN_MS = 250;
const CLOSE_MS = 200;

// iPhone can't open an alert or another dialog while this one is still
// closing, so a choice runs once the closing animation is over.
const AFTER_CLOSE_MS = Platform.OS === "ios" ? CLOSE_MS + 150 : 0;

// How far, or how fast, a swipe down has to go to close the sheet.
const CLOSE_DISTANCE = 80;
const CLOSE_VELOCITY = 0.5;

export function ChoiceSheet({
  visible,
  onClose,
  title,
  message,
  choices,
  add,
  cancelLabel = "Cancel",
  onCancel,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  /** A few lines under the title. */
  message?: string;
  choices: SheetChoice[];
  /** A row under the choices to type one that isn't there yet. */
  add?: SheetAdd;
  /** The bottom row's words, such as "Don't send". */
  cancelLabel?: string;
  /** Runs when the sheet closes without a choice, after onClose. */
  onCancel?: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  // The Modal stays up after `visible` turns false until the sheet has slid away.
  const [mounted, setMounted] = useState(visible);
  // 0 is closed, 1 is open. The sheet's height turns it into a distance.
  const [progress] = useState(() => new Animated.Value(0));
  // How far the sheet has been dragged down, while a swipe is under way.
  const [drag] = useState(() => new Animated.Value(0));
  const [height, setHeight] = useState(400);
  if (visible && !mounted) setMounted(true);

  // What's typed in the `add` field, or null while it's still a row.
  const [typed, setTyped] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  // Each opening starts with the row.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setTyped(null);
      setWorking(false);
      setAddError(null);
    }
  }
  // Goes up each time the sheet opens or closes, so an add that finishes after
  // someone closed the sheet doesn't close it again.
  const opening = useRef(0);

  useEffect(() => {
    opening.current += 1;
    if (visible) {
      drag.setValue(0);
      Animated.timing(progress, { toValue: 1, duration: OPEN_MS, useNativeDriver: true }).start();
    } else {
      Animated.timing(progress, { toValue: 0, duration: CLOSE_MS, useNativeDriver: true }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
  }, [visible, progress, drag]);

  // Closing without a choice.
  const dismiss = useMemo(
    () => () => {
      onClose();
      if (onCancel) setTimeout(onCancel, AFTER_CLOSE_MS);
    },
    [onClose, onCancel],
  );

  const stopAdding = () => {
    setTyped(null);
    setAddError(null);
  };

  const submitAdd = async () => {
    const text = typed?.trim();
    if (!add || !text || working) return;
    const mine = opening.current;
    setWorking(true);
    setAddError(null);
    try {
      await add.onAdd(text);
      if (opening.current === mine) onClose();
    } catch (e) {
      if (opening.current !== mine) return;
      setAddError(errorMessage(e));
      setWorking(false);
    }
  };

  // Cancel and Android's back button go back to the choices first.
  const back = typed !== null && !working ? stopAdding : dismiss;

  const pan = useMemo(() => {
    const springBack = () => Animated.spring(drag, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
    return PanResponder.create({
      // Only a mostly vertical drag downwards, so taps on choices still work.
      onMoveShouldSetPanResponder: (_, g) => g.dy > 8 && g.dy > Math.abs(g.dx),
      onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy > CLOSE_DISTANCE || g.vy > CLOSE_VELOCITY) {
          dismiss();
        } else {
          springBack();
        }
      },
      onPanResponderTerminate: springBack,
    });
  }, [drag, dismiss]);

  const translateY = Animated.add(progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }), drag);

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={back} statusBarTranslucent>
      {/* react-native-keyboard-controller's, which works on Android too. */}
      <KeyboardAvoidingView behavior="padding" enabled={Boolean(add)} style={styles.fill}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: progress }]}>
          <Pressable accessibilityLabel={cancelLabel} onPress={dismiss} style={styles.fill} />
        </Animated.View>
        <Animated.View
          {...pan.panHandlers}
          onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
          style={[
            styles.sheet,
            { backgroundColor: theme.surface, paddingBottom: Math.max(insets.bottom, spacing.lg), transform: [{ translateY }] },
          ]}
        >
          <View style={[styles.grabber, { backgroundColor: theme.border }]} />
          <View style={styles.top}>
            <Text variant="headline" accessibilityRole="header">
              {title}
            </Text>
            {message ? (
              <Text variant="subhead" tone="secondary">
                {message}
              </Text>
            ) : null}
          </View>
          <ScrollView style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled">
            {choices.map((choice, index) => (
              <View key={choice.key ?? choice.label}>
                {choice.separate && index > 0 ? (
                  <View style={[styles.groupGap, { backgroundColor: theme.surfaceAlt }]} />
                ) : index > 0 ? (
                  <Divider inset={spacing.lg} />
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  // Without it, screen readers also read the names of the icons.
                  accessibilityLabel={choice.detail ? `${choice.label}, ${choice.detail}` : choice.label}
                  accessibilityState={choice.selected === undefined ? undefined : { selected: choice.selected }}
                  onPress={() => {
                    haptic();
                    onClose();
                    setTimeout(choice.onPress, AFTER_CLOSE_MS);
                  }}
                  style={({ pressed }) => [
                    styles.row,
                    styles.rowWithCheck,
                    { backgroundColor: pressed ? theme.surfaceAlt : "transparent" },
                  ]}
                >
                  {choice.leading}
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="callout" tone={choice.destructive ? "danger" : undefined} numberOfLines={2}>
                      {choice.label}
                    </Text>
                    {choice.detail ? (
                      <Text variant="footnote" tone="tertiary" numberOfLines={1}>
                        {choice.detail}
                      </Text>
                    ) : null}
                  </View>
                  {choice.selected ? <Icon name="check" size={18} color={theme.tint} weight="semibold" /> : null}
                </Pressable>
              </View>
            ))}
          </ScrollView>
          {/* Under the part that scrolls, so a long list never hides it. */}
          {add ? <Divider /> : null}
          {add && typed === null ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={add.label}
              onPress={() => {
                haptic();
                setTyped("");
              }}
              style={({ pressed }) => [
                styles.row,
                styles.rowWithCheck,
                { backgroundColor: pressed ? theme.surfaceAlt : "transparent" },
              ]}
            >
              <Icon name="add" size={18} color={theme.tint} weight="semibold" />
              <Text variant="callout" style={{ flex: 1 }}>
                {add.label}
              </Text>
            </Pressable>
          ) : null}
          {add && typed !== null ? (
            <View style={styles.adding}>
              <FieldLabel readWithField>{add.fieldLabel}</FieldLabel>
              <View style={styles.addingRow}>
                <View style={{ flex: 1 }}>
                  <Field
                    value={typed}
                    onChangeText={setTyped}
                    accessibilityLabel={add.fieldLabel}
                    autoFocus
                    editable={!working}
                    returnKeyType="done"
                    onSubmitEditing={() => void submitAdd()}
                  />
                </View>
                <Button title="Add" size="medium" onPress={() => void submitAdd()} loading={working} disabled={!typed.trim()} />
              </View>
              {addError ? (
                <Text variant="footnote" tone="danger" accessibilityRole="alert">
                  {addError}
                </Text>
              ) : null}
            </View>
          ) : null}
          <Divider />
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              haptic();
              back();
            }}
            style={({ pressed }) => [styles.row, { alignItems: "center", backgroundColor: pressed ? theme.surfaceAlt : "transparent" }]}
          >
            <Text variant="callout" tone="tint" style={{ fontWeight: "600" }}>
              {cancelLabel}
            </Text>
          </Pressable>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: "flex-end" },
  backdrop: { backgroundColor: "rgba(0,0,0,0.5)" },
  // On a tablet it keeps to a phone's width, in the middle of the bottom edge.
  sheet: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    maxHeight: "80%",
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingTop: spacing.sm,
  },
  grabber: { alignSelf: "center", width: 36, height: 5, borderRadius: 3, marginBottom: spacing.sm },
  top: { gap: spacing.xs, paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  groupGap: { height: spacing.sm },
  adding: { gap: 6, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  addingRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  rowWithCheck: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  row: { minHeight: 52, justifyContent: "center", gap: 2, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
});
