import * as Clipboard from "expo-clipboard";
import { Platform, Pressable } from "react-native";

import { Icon } from "@/components/icon";
import { Button, haptic, Text } from "@/components/ui";
import { radius, useTheme } from "@/lib/theme";

async function pasteFromClipboard(onPaste: (text: string) => void) {
  try {
    const text = await Clipboard.getStringAsync();
    if (text) onPaste(text);
  } catch {
    // The browser preview can refuse clipboard access. The owner can still type.
  }
}

/**
 * Pastes a link from the clipboard. On iPhone it's Apple's own Paste button,
 * which pastes without the "Allow Paste" prompt.
 *
 * `compact` is a small pill that sits inside a text field, at its end, like
 * the field's "Open" button. Apple's button draws nothing below about 36
 * points tall, so it can't be any smaller.
 */
export function PasteLinkButton({ onPaste, compact }: { onPaste: (text: string) => void; compact?: boolean }) {
  const theme = useTheme();

  if (Platform.OS === "ios" && Clipboard.isPasteButtonAvailable) {
    return (
      <Clipboard.ClipboardPasteButton
        acceptedContentTypes={["url", "plain-text"]}
        displayMode="iconAndLabel"
        cornerStyle={compact ? "capsule" : "medium"}
        backgroundColor={compact ? theme.tintSoft : theme.tint}
        foregroundColor={compact ? theme.tint : theme.onTint}
        style={compact ? { height: 36, width: 100 } : { height: 44, width: 110 }}
        onPress={(data) => {
          if (data.type === "text" && data.text) onPaste(data.text);
        }}
      />
    );
  }

  if (compact) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Paste"
        hitSlop={6}
        onPress={() => {
          haptic();
          void pasteFromClipboard(onPaste);
        }}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
          paddingHorizontal: 10,
          paddingVertical: 5,
          borderRadius: radius.pill,
          backgroundColor: theme.tintSoft,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Icon name="paste" size={13} color={theme.tint} weight="semibold" />
        <Text variant="footnote" tone="tint" style={{ fontWeight: "600" }}>
          Paste
        </Text>
      </Pressable>
    );
  }

  return <Button title="Paste" icon="paste" size="medium" onPress={() => void pasteFromClipboard(onPaste)} />;
}
