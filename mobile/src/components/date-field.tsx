// A date or time, picked with the phone's own picker. Dates are kept as
// YYYY-MM-DD and times as HH:MM, the way the website stores them.
//
// Opening the picker changes nothing. On iPhone it opens in a sheet: the
// value changes only on Done, and Clear empties an optional field. A tap
// outside the sheet or a swipe down leaves the field as it was. Android
// opens its own date or time dialog, which has OK and Cancel. The field's X
// clears it on both.

import DateTimePicker from "@react-native-community/datetimepicker";
import { useEffect, useMemo, useState } from "react";
import { Animated, Modal, PanResponder, Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/icon";
import { haptic, Text } from "@/components/ui";
import { formatEventDate, toYmd } from "@/lib/format";
import { radius, spacing, useTheme } from "@/lib/theme";

function fromYmd(ymd: string | null) {
  if (!ymd) return new Date();
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function fromTime(time: string | null) {
  const now = new Date();
  if (!time) {
    now.setHours(18, 0, 0, 0);
    return now;
  }
  const [h, m] = time.split(":").map(Number);
  now.setHours(h || 0, m || 0, 0, 0);
  return now;
}

function toTime(date: Date) {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/** "6:30 PM" from "18:30". */
export function formatTime(time: string | null) {
  if (!time) return null;
  return fromTime(time).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function DateField({
  label,
  value,
  onChange,
  mode = "date",
  placeholder,
  hint,
  clearable = true,
}: {
  label: string;
  /** YYYY-MM-DD for a date, HH:MM for a time, or null. */
  value: string | null;
  onChange: (value: string | null) => void;
  mode?: "date" | "time";
  placeholder?: string;
  hint?: string;
  clearable?: boolean;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const shown = mode === "date" ? formatEventDate(value) : formatTime(value);
  // With no value, the picker starts on today, or 6 PM, but nothing is saved until it's picked.
  const current = mode === "date" ? fromYmd(value) : fromTime(value);
  const toValue = (date: Date) => (mode === "date" ? toYmd(date) : toTime(date));

  return (
    <View style={{ gap: 6 }}>
      <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
        {label}
      </Text>
      <View style={[styles.field, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${shown ?? "not set"}`}
          onPress={() => {
            haptic();
            setOpen(true);
          }}
          style={{
            flex: 1,
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.sm,
            minHeight: 48,
            paddingLeft: spacing.md,
          }}
        >
          <Icon name={mode === "date" ? "calendar" : "clock"} size={17} color={theme.tint} />
          <Text variant="body" style={{ color: shown ? theme.text : theme.placeholder }}>
            {shown ?? placeholder ?? (mode === "date" ? "Pick a date" : "Pick a time")}
          </Text>
        </Pressable>
        {value && clearable ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Clear ${label}`}
            onPress={() => {
              haptic();
              onChange(null);
            }}
            style={styles.clear}
          >
            <Icon name="close" size={16} color={theme.textTertiary} />
          </Pressable>
        ) : null}
      </View>
      {hint ? (
        <Text variant="footnote" tone="tertiary">
          {hint}
        </Text>
      ) : null}
      {Platform.OS === "android" ? (
        // Rendering the picker opens Android's dialog. It closes itself.
        open ? (
          <DateTimePicker
            value={current}
            mode={mode}
            display="default"
            accentColor={theme.tint}
            onChange={(event, next) => {
              setOpen(false);
              if (event.type === "set" && next) onChange(toValue(next));
            }}
          />
        ) : null
      ) : (
        <PickerSheet
          visible={open}
          title={label}
          mode={mode}
          start={current}
          onClose={() => setOpen(false)}
          onDone={(date) => {
            setOpen(false);
            onChange(toValue(date));
          }}
          onClear={
            value && clearable
              ? () => {
                  setOpen(false);
                  onChange(null);
                }
              : undefined
          }
        />
      )}
    </View>
  );
}

const OPEN_MS = 250;
const CLOSE_MS = 200;
const CLOSE_DISTANCE = 80;
const CLOSE_VELOCITY = 0.5;

/** iPhone's sheet: the picker, with Done to keep what's picked and Clear to empty the field. */
function PickerSheet({
  visible,
  title,
  mode,
  start,
  onClose,
  onDone,
  onClear,
}: {
  visible: boolean;
  title: string;
  mode: "date" | "time";
  /** Where the picker starts each time the sheet opens. */
  start: Date;
  onClose: () => void;
  onDone: (date: Date) => void;
  /** Shown when the field has a value it may lose. */
  onClear?: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  // What's picked so far. Nothing outside the sheet changes until Done.
  const [draft, setDraft] = useState(start);
  // The Modal stays up after `visible` turns false until the sheet has slid away.
  const [mounted, setMounted] = useState(visible);
  const [progress] = useState(() => new Animated.Value(0));
  const [drag] = useState(() => new Animated.Value(0));
  const [height, setHeight] = useState(480);
  if (visible && !mounted) {
    setMounted(true);
    setDraft(start);
  }

  useEffect(() => {
    if (visible) {
      drag.setValue(0);
      Animated.timing(progress, {
        toValue: 1,
        duration: OPEN_MS,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(progress, {
        toValue: 0,
        duration: CLOSE_MS,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
  }, [visible, progress, drag]);

  const pan = useMemo(() => {
    const springBack = () =>
      Animated.spring(drag, {
        toValue: 0,
        useNativeDriver: true,
        bounciness: 0,
      }).start();
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 8 && g.dy > Math.abs(g.dx),
      onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy > CLOSE_DISTANCE || g.vy > CLOSE_VELOCITY) onClose();
        else springBack();
      },
      onPanResponderTerminate: springBack,
    });
  }, [drag, onClose]);

  const translateY = Animated.add(progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }), drag);

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.fill}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: progress }]}>
          <Pressable accessibilityLabel="Cancel" onPress={onClose} style={styles.fill} />
        </Animated.View>
        <Animated.View
          onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
          style={[
            styles.sheet,
            {
              backgroundColor: theme.surface,
              paddingBottom: Math.max(insets.bottom, spacing.lg),
              transform: [{ translateY }],
            },
          ]}
        >
          {/* Only the top drags the sheet down, so the time wheels still turn. */}
          <View {...pan.panHandlers}>
            <View style={[styles.grabber, { backgroundColor: theme.border }]} />
            <View style={styles.header}>
              <Text variant="headline" accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>
                {title}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  haptic();
                  onDone(draft);
                }}
                style={styles.headerButton}
              >
                <Text variant="callout" tone="tint" style={{ fontWeight: "700" }}>
                  Done
                </Text>
              </Pressable>
            </View>
          </View>
          <View style={{ alignItems: "center", paddingHorizontal: spacing.md }}>
            <DateTimePicker
              value={draft}
              mode={mode}
              display={mode === "date" ? "inline" : "spinner"}
              accentColor={theme.tint}
              themeVariant={theme.dark ? "dark" : "light"}
              onChange={(_, next) => {
                if (next) setDraft(next);
              }}
            />
          </View>
          {onClear ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                haptic();
                onClear();
              }}
              style={({ pressed }) => [styles.clearRow, { backgroundColor: pressed ? theme.surfaceAlt : "transparent" }]}
            >
              <Text variant="callout" tone="danger" style={{ fontWeight: "600" }}>
                Clear
              </Text>
            </Pressable>
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radius.md,
    borderWidth: 1,
  },
  // 44 points square, so the X is easy to hit.
  clear: {
    width: 44,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  fill: { flex: 1, justifyContent: "flex-end" },
  backdrop: { backgroundColor: "rgba(0,0,0,0.5)" },
  sheet: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingTop: spacing.sm,
  },
  grabber: {
    alignSelf: "center",
    width: 36,
    height: 5,
    borderRadius: 3,
    marginBottom: spacing.xs,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
  },
  headerButton: {
    minHeight: 44,
    minWidth: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
  },
  clearRow: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: spacing.lg,
    borderRadius: radius.md,
  },
});
