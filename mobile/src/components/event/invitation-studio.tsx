// The invitation designer: the whole screen, with the invitation's controls
// and the invitation as guests see it, changing as the host picks. A phone
// has room for one at a time, so Edit and Preview switch between them; an
// iPad or a tablet held wide shows both side by side. Done, and Android's
// back gesture, close it and keep the changes; the event form saves. The X
// closes it and puts back the invitation as it was when the designer opened,
// asking first if anything changed. The website's InvitationStudio
// (src/components/invitation-studio.tsx) works the same way.
//
// In the event form it's a Modal over the form. "Edit design" on an event's
// screen opens it with no form behind it: the route is the designer (`screen`),
// and Done saves. Either way its controls are the form's own fields and change
// the form's values directly. A registry's or a wishlist's Design screen uses
// it too (src/components/list-designer.tsx), where Done saves.

import { useFocusEffect } from "expo-router";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { BackHandler, Modal, ScrollView, StyleSheet, useWindowDimensions, View, type ScrollViewInstance, type ViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ChoiceSheet } from "@/components/choice-sheet";
import { boxOf, PreviewPaneContext, type PreviewPane } from "@/components/invitation/preview-pane";
import { KeyboardScrollView } from "@/components/keyboard";
import { SegmentedControl } from "@/components/segmented-control";
import { Button, IconButton, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

/** Wide enough to show the controls and the preview side by side. */
const SIDE_BY_SIDE_WIDTH = 900;
/** The controls' column when the preview sits beside them. */
const CONTROLS_WIDTH = 420;
/** The preview at a phone's width, as most guests see it. */
const PREVIEW_WIDTH = 430;

const PREVIEW_NOTE = "What guests see. The guest and their names are examples.";

const ScrollToTopContext = createContext<() => void>(() => {});

/** Scrolls the designer's controls back to the top, for a control that swaps them for others. */
export function useStudioScrollToTop() {
  return useContext(ScrollToTopContext);
}

/** The bar across the top: the X, the title, then what's passed in. */
function StudioHeader({
  heading,
  onClose,
  closeLabel,
  closeDisabled = false,
  children,
}: {
  heading: string;
  /** Without it there's no X. */
  onClose?: () => void;
  closeLabel: string;
  closeDisabled?: boolean;
  children?: ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.header,
        { paddingTop: insets.top + spacing.sm, borderBottomColor: theme.border, backgroundColor: theme.surface },
      ]}
    >
      {onClose ? (
        <View pointerEvents={closeDisabled ? "none" : "auto"} style={{ opacity: closeDisabled ? 0.4 : 1 }}>
          <IconButton icon="close" accessibilityLabel={closeLabel} onPress={onClose} />
        </View>
      ) : null}
      <Text variant="headline" accessibilityRole="header" numberOfLines={1} style={{ flexShrink: 1 }}>
        {heading}
      </Text>
      {children}
    </View>
  );
}

/** The designer's screen before the designer can show: while the event loads, or with what went wrong. */
export function StudioPlaceholder({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <StudioHeader heading="Invitation" onClose={onClose} closeLabel="Close" />
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

export function InvitationStudio({
  visible = true,
  screen = false,
  onClose,
  onDiscard,
  hasChanges = false,
  heading = "Invitation",
  previewNote = PREVIEW_NOTE,
  previewTools,
  ownWindow = false,
  saving = false,
  error = null,
  controls,
  preview,
}: {
  /** Not used with `screen`. */
  visible?: boolean;
  /** The designer is the route's whole screen, not a Modal over one. */
  screen?: boolean;
  onClose: () => void;
  /**
   * Closes the designer and puts back what was there when it opened. Without
   * it, as on a view that can't change anything, there's no X.
   */
  onDiscard?: () => void;
  /** Something changed since the designer opened, so the X asks first. */
  hasChanges?: boolean;
  heading?: string;
  /** A line above the preview. */
  previewNote?: string;
  /** Switches above the preview, such as which guest it shows. They stay put as it scrolls. */
  previewTools?: ReactNode;
  /** The preview scrolls by itself and fills the pane, like a screen, so what's behind it stays put. */
  ownWindow?: boolean;
  /** Done is saving. The X waits for it. */
  saving?: boolean;
  /** Why Done couldn't save. */
  error?: string | null;
  /** The invitation's fields. */
  controls: ReactNode;
  /** The invitation as guests see it. Drawn only while it shows. */
  preview: () => ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const sideBySide = width >= SIDE_BY_SIDE_WIDTH;
  const [view, setView] = useState<"edit" | "preview">("edit");
  const controlsScroll = useRef<ScrollViewInstance>(null);
  const scrollToTop = useCallback(() => controlsScroll.current?.scrollTo({ y: 0, animated: false }), []);
  // Lets the preview scroll itself to a part, and know what shows (preview-pane.tsx).
  const previewScroll = useRef<ScrollViewInstance>(null);
  const previewPane = useRef<ViewInstance>(null);
  const previewOffset = useRef(0);
  const [cover, setCover] = useState<ReactNode>(null);
  const pane = useMemo<PreviewPane>(
    () => ({
      show: (view, animated = true) => {
        void Promise.all([boxOf(view), boxOf(previewPane.current)]).then(([box, shown]) => {
          if (!box || !shown) return;
          const y = previewOffset.current + box.y - shown.y - (shown.height - box.height) / 2;
          previewScroll.current?.scrollTo({ y: Math.max(0, y), animated });
        });
      },
      measure: () => boxOf(previewPane.current),
      cover: setCover,
    }),
    [],
  );
  const showControls = sideBySide || view === "edit";
  const showPreview = sideBySide || view === "preview";
  const [asking, setAsking] = useState(false);

  const exit = () => {
    if (!onDiscard) return;
    if (hasChanges) setAsking(true);
    else onDiscard();
  };

  const back = () => {
    if (!saving) onClose();
  };

  // Android's back does the same as Done. A Modal hears it as onRequestClose.
  useFocusEffect(
    useCallback(() => {
      if (!screen) return;
      const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
        if (!saving) onClose();
        return true;
      });
      return () => subscription.remove();
    }, [screen, saving, onClose]),
  );

  const content = (
    <>
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        <StudioHeader
          heading={heading}
          onClose={onDiscard ? exit : undefined}
          closeLabel="Close without saving"
          closeDisabled={saving}
        >
          <View style={{ flex: 1, alignItems: "center" }}>
            {sideBySide ? null : (
              <SegmentedControl
                accessibilityLabel="Show"
                role="tab"
                value={view}
                onChange={setView}
                options={[
                  { value: "edit", label: "Edit" },
                  { value: "preview", label: "Preview" },
                ]}
                style={{ width: 180 }}
              />
            )}
          </View>
          <Button title="Done" size="small" loading={saving} onPress={onClose} />
        </StudioHeader>
        {error ? (
          <Text
            variant="footnote"
            tone="danger"
            accessibilityRole="alert"
            style={{ textAlign: "center", paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }}
          >
            {error}
          </Text>
        ) : null}

        <View style={{ flex: 1, flexDirection: "row" }}>
          {/* Hidden, not removed, while the preview shows, so the controls keep their state and scroll. */}
          <View
            style={[
              sideBySide ? { width: CONTROLS_WIDTH, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: theme.border } : { flex: 1 },
              !showControls && styles.hidden,
            ]}
          >
            <KeyboardScrollView
              ref={controlsScroll}
              contentContainerStyle={{ padding: spacing.lg, gap: spacing.xxl, paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.xl }}
            >
              <ScrollToTopContext.Provider value={scrollToTop}>{controls}</ScrollToTopContext.Provider>
            </KeyboardScrollView>
          </View>

          {showPreview && ownWindow ? (
            <View
              style={[styles.window, { backgroundColor: theme.surfaceAlt, paddingBottom: Math.max(insets.bottom, spacing.md) }]}
            >
              <Text variant="footnote" tone="tertiary">
                {previewNote}
              </Text>
              <View style={[styles.windowFrame, { borderColor: theme.border, backgroundColor: theme.background }]}>{preview()}</View>
            </View>
          ) : showPreview ? (
            <View style={{ flex: 1, backgroundColor: theme.surfaceAlt }}>
              {previewTools ? (
                <View style={[styles.tools, { borderBottomColor: theme.border }]}>
                  <View style={{ width: "100%", maxWidth: PREVIEW_WIDTH, alignSelf: "center" }}>{previewTools}</View>
                </View>
              ) : null}
              <View ref={previewPane} collapsable={false} style={{ flex: 1 }}>
                <ScrollView
                  ref={previewScroll}
                  scrollEventThrottle={16}
                  onScroll={(event) => {
                    previewOffset.current = event.nativeEvent.contentOffset.y;
                  }}
                  contentContainerStyle={{
                    padding: spacing.lg,
                    gap: spacing.md,
                    paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.xl,
                  }}
                >
                  <View style={{ width: "100%", maxWidth: PREVIEW_WIDTH, alignSelf: "center", gap: spacing.md }}>
                    <Text variant="footnote" tone="tertiary">
                      {previewNote}
                    </Text>
                    <PreviewPaneContext.Provider value={pane}>{preview()}</PreviewPaneContext.Provider>
                  </View>
                </ScrollView>
                {cover}
              </View>
            </View>
          ) : null}
        </View>
      </View>

      {/* The website's words (UnsavedChangesDialog in src/components/unsaved-changes-warning.tsx). */}
      <ChoiceSheet
        visible={asking}
        onClose={() => setAsking(false)}
        title="Leave without saving?"
        message="Your changes will be lost."
        cancelLabel="Keep editing"
        choices={[{ label: "Leave", destructive: true, onPress: () => onDiscard?.() }]}
      />
    </>
  );

  if (screen) return content;
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={back}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {content}
    </Modal>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  hidden: { display: "none" },
  tools: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  window: { flex: 1, gap: spacing.sm, paddingTop: spacing.md, paddingHorizontal: spacing.lg },
  windowFrame: { flex: 1, width: "100%", maxWidth: PREVIEW_WIDTH, alignSelf: "center", borderWidth: 1, borderRadius: radius.xl, overflow: "hidden" },
});
