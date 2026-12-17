// A short message that says something worked, such as "Copied" or "Names
// drawn", and goes away on its own after a few seconds. It's the website's
// toast (sonner) in the app.
//
// Use it for good news only. An error, or a question someone must answer,
// stays an alert, and so does a confirm before a delete.
//
// Call `showToast` from anywhere. `ToastHost`, in the root layout, draws it at
// the top of the screen. On iPhone it draws in a window of its own above every
// screen, so a toast shows over a modal screen too. A tap on it hides it, and
// screen readers read it out.

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, View } from "react-native";
import { FullWindowOverlay } from "react-native-screens";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon, type IconName } from "@/components/icon";
import { haptic, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

export interface Toast {
  message: string;
  /** A second, smaller line. */
  detail?: string;
  /** Defaults to a checkmark. Another icon shows in grey, for news that isn't a success. */
  icon?: IconName;
  /** A button at the end, such as Undo. The toast stays up longer, to give time to tap it. */
  action?: { label: string; onPress: () => void };
  /** How long it stays up, for a toast that must last as long as something it waits for. */
  durationMs?: number;
}

type Shown = Toast & { id: number };

const SHOW_MS = 2600;
const LONG_SHOW_MS = 4000;
// As long as the website's toast with Undo.
const ACTION_SHOW_MS = 10000;
const FADE_MS = 180;

let current: Shown | null = null;
let nextId = 1;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

/** Shows a toast, in place of one that's already showing. */
export function showToast(toast: string | Toast) {
  current = { ...(typeof toast === "string" ? { message: toast } : toast), id: nextId++ };
  emit();
}

function hideToast(id: number) {
  if (current?.id !== id) return;
  current = null;
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function ToastHost() {
  const toast = useSyncExternalStore(subscribe, () => current);
  // The toast on screen, kept while it fades out after `current` clears.
  const [shown, setShown] = useState<Shown | null>(null);
  const [opacity] = useState(() => new Animated.Value(0));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // A new toast shows at once. One that's gone stays until it has faded out.
  if (toast && toast !== shown) setShown(toast);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (!toast) {
      Animated.timing(opacity, { toValue: 0, duration: FADE_MS, useNativeDriver: true }).start(({ finished }) => {
        if (finished) setShown(null);
      });
      return;
    }
    Animated.timing(opacity, { toValue: 1, duration: FADE_MS, useNativeDriver: true }).start();
    AccessibilityInfo.announceForAccessibility(toast.detail ? `${toast.message}. ${toast.detail}` : toast.message);
    timer.current = setTimeout(
      () => hideToast(toast.id),
      toast.durationMs ?? (toast.action ? ACTION_SHOW_MS : toast.detail ? LONG_SHOW_MS : SHOW_MS),
    );
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [toast, opacity]);

  if (!shown) return null;
  const hide = () => hideToast(shown.id);
  const body = (
    <ToastView
      toast={shown}
      opacity={opacity}
      onPress={hide}
      onAction={
        shown.action
          ? () => {
              hide();
              shown.action?.onPress();
            }
          : undefined
      }
    />
  );
  // Mounted only while a toast shows, so the window above the app never
  // stays up to catch taps.
  return Platform.OS === "ios" ? <FullWindowOverlay>{body}</FullWindowOverlay> : body;
}

function ToastView({
  toast,
  opacity,
  onPress,
  onAction,
}: {
  toast: Shown;
  opacity: Animated.Value;
  onPress: () => void;
  onAction?: () => void;
}) {
  const theme = useTheme();
  const good = !toast.icon || toast.icon === "check";
  const insets = useSafeAreaInsets();
  const translateY = opacity.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] });
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { paddingTop: insets.top + spacing.sm }]}>
      <Animated.View style={[styles.wrap, { opacity, transform: [{ translateY }] }]}>
        <Pressable
          accessibilityRole="alert"
          accessibilityHint="Hides this message"
          onPress={onPress}
          style={[
            styles.toast,
            { backgroundColor: theme.surface, borderColor: theme.border, shadowColor: theme.dark ? "#000" : "#17262b" },
          ]}
        >
          <View style={[styles.icon, { backgroundColor: good ? theme.successSoft : theme.surfaceAlt }]}>
            <Icon name={toast.icon ?? "check"} size={14} color={good ? theme.success : theme.textSecondary} weight="bold" />
          </View>
          <View style={{ flexShrink: 1, gap: 1 }}>
            <Text variant="subhead" style={{ fontWeight: "600" }}>
              {toast.message}
            </Text>
            {toast.detail ? (
              <Text variant="footnote" tone="secondary">
                {toast.detail}
              </Text>
            ) : null}
          </View>
          {toast.action && onAction ? (
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => {
                haptic();
                onAction();
              }}
              style={({ pressed }) => [styles.action, { opacity: pressed ? 0.5 : 1 }]}
            >
              <Text variant="subhead" tone="tint" style={{ fontWeight: "600" }}>
                {toast.action.label}
              </Text>
            </Pressable>
          ) : null}
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", paddingHorizontal: spacing.lg },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    maxWidth: 480,
    minHeight: 44,
    paddingVertical: spacing.sm,
    paddingLeft: spacing.sm,
    paddingRight: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  action: { minHeight: 32, justifyContent: "center", paddingLeft: spacing.sm },
  icon: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
});
