// A send's email as a guest gets it, for the composer's Preview and for "See
// the email" on the Messages tab. The website draws the email itself, but its
// template can't be shared with the app, so the app asks the website's
// server for the HTML (previewEventSend in src/lib/actions/event-sends.ts)
// and shows it in a web view. Links in it don't open.

import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

import type { SendContent, SendKind } from "@shared/event-sends";

import { Text } from "@/components/ui";
import { runAction } from "@/lib/api";
import { errorMessage } from "@/lib/data";
import { radius, spacing, useTheme } from "@/lib/theme";

// Email HTML has no viewport tag, so a phone would draw it 980 points wide and shrink it.
const VIEWPORT = '<meta name="viewport" content="width=device-width, initial-scale=1">';

// Tells the app how tall the email is, so the web view can be that tall and
// the screen scrolls instead of the web view.
const HEIGHT_SCRIPT = `(function () {
  function send() {
    window.ReactNativeWebView.postMessage(String(Math.ceil(document.documentElement.scrollHeight)));
  }
  window.addEventListener("load", send);
  if (window.ResizeObserver) new ResizeObserver(send).observe(document.body);
  send();
})();
true;`;

function withViewport(html: string): string {
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (head) => `${head}${VIEWPORT}`) : `${VIEWPORT}${html}`;
}

export function EmailPreview({
  eventId,
  kind,
  content,
  guestId = null,
}: {
  eventId: string;
  kind: SendKind;
  content: SendContent;
  /** The guest to draw it for, such as the first one it goes to. Null for a sample guest. */
  guestId?: string | null;
}) {
  const theme = useTheme();
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [height, setHeight] = useState(480);
  const key = JSON.stringify([eventId, kind, content, guestId]);

  // Waits a moment after the last change, so typing doesn't ask the server for every letter.
  useEffect(() => {
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const { result } = await runAction<{ html: string }>("eventSends.previewEventSend", eventId, { kind, content, guestId });
        if (stale) return;
        setHtml(withViewport(result.html));
        setError(null);
      } catch (e) {
        if (!stale) setError(errorMessage(e));
      }
    }, 400);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
    // `key` covers every input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (error && !html) {
    return (
      <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
        {error}
      </Text>
    );
  }
  if (!html) {
    return (
      <View style={[styles.frame, { height, borderColor: theme.border, alignItems: "center", justifyContent: "center" }]}>
        <ActivityIndicator color={theme.tint} />
      </View>
    );
  }
  return (
    <View style={[styles.frame, { height, borderColor: theme.border }]}>
      <WebView
        originWhitelist={["*"]}
        source={{ html }}
        style={{ flex: 1, backgroundColor: "#ffffff" }}
        scrollEnabled={false}
        injectedJavaScript={HEIGHT_SCRIPT}
        onMessage={(event: WebViewMessageEvent): void => {
          const next = Number(event.nativeEvent.data);
          if (Number.isFinite(next) && next > 0) setHeight(Math.min(Math.max(next, 200), 4000));
        }}
        // The email is drawn as it is. Its links and button don't go anywhere.
        onShouldStartLoadWithRequest={(request): boolean => !/^https?:/i.test(request.url) || request.isTopFrame === false}
        accessibilityLabel="Email preview"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    backgroundColor: "#ffffff",
    marginBottom: spacing.xs,
  },
});
