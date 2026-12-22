// A sheet that slides up from the bottom of the screen with a title and any
// content, such as the audience choices or the birthday wheels. It looks and
// moves like ChoiceSheet (choice-sheet.tsx), which is for a plain list of
// choices.
//
// The backdrop fades in while the sheet slides up. A tap on the backdrop, a
// swipe down on the grabber or title, or Android's back button closes it.

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Animated, Modal, PanResponder, Pressable, StyleSheet, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

const OPEN_MS = 250;
const CLOSE_MS = 200;

// How far, or how fast, a swipe down has to go to close the sheet.
const CLOSE_DISTANCE = 80;
const CLOSE_VELOCITY = 0.5;

export function Sheet({
  visible,
  onClose,
  title,
  children,
  footer,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Under the content, such as a note said once. */
  footer?: ReactNode;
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

  useEffect(() => {
    if (visible) {
      drag.setValue(0);
      Animated.timing(progress, { toValue: 1, duration: OPEN_MS, useNativeDriver: true }).start();
    } else {
      Animated.timing(progress, { toValue: 0, duration: CLOSE_MS, useNativeDriver: true }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
  }, [visible, progress, drag]);

  // Only the grabber and title take the swipe, so wheels and lists inside
  // keep their own drags.
  const pan = useMemo(() => {
    const springBack = () => Animated.spring(drag, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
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
      {/* A field in the sheet, like a search, stays above the keyboard.
          react-native-keyboard-controller's, which works on Android too. */}
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: progress }]}>
          <Pressable accessibilityLabel="Close" onPress={onClose} style={styles.fill} />
        </Animated.View>
        <Animated.View
          onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
          accessibilityViewIsModal
          style={[
            styles.sheet,
            { backgroundColor: theme.surface, paddingBottom: Math.max(insets.bottom, spacing.lg), transform: [{ translateY }] },
          ]}
        >
          <View {...pan.panHandlers}>
            <View style={[styles.grabber, { backgroundColor: theme.border }]} />
            <Text variant="headline" accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
          </View>
          {children}
          {footer}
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
    maxHeight: "85%",
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingTop: spacing.sm,
  },
  grabber: { alignSelf: "center", width: 36, height: 5, borderRadius: 3, marginBottom: spacing.sm },
  title: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
});
