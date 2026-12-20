// An email as a guest gets it, before it goes out. The website draws most
// emails itself, but its templates can't be shared with the app, so the app
// asks the website's server for the HTML and shows it in a web view. Links in
// it don't open.
//
// - EmailPreview is a send's email, for the composer's Preview and for "See
//   the email" on the Messages tab (previewEventSend in
//   src/lib/actions/event-sends.ts).
// - PreviewEmailToggle is a "Preview email" button that shows any other email
//   under it, from an action in src/lib/actions/email-previews.ts.
// - useSentEmail and SentEmailCopy are the copy Regibee kept of an email that went
//   (openSentEmail in src/lib/actions/event-sends.ts).
// - ActionEmailPreview is the email alone, for a screen that always shows it,
//   such as the day-before note (src/app/event-day-before.tsx).

import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

import type { SendContent, SendKind } from "@shared/event-sends";

import { Button, Text } from "@/components/ui";
import { runAction, UnknownActionError } from "@/lib/api";
import { errorMessage } from "@/lib/data";
import { isDemo } from "@/lib/demo";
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
  automatic = false,
  sendId = null,
}: {
  eventId: string;
  kind: SendKind;
  content: SendContent;
  /** The guest to draw it for, such as the first one it goes to. Null for a sample guest. */
  guestId?: string | null;
  /** A reminder Regibee sends by itself, which goes in the owner's name. */
  automatic?: boolean;
  /** A send that's saved already, which shows the host who sent it. */
  sendId?: string | null;
}) {
  return <ActionEmailPreview action="eventSends.previewEventSend" args={[eventId, { kind, content, guestId, automatic, sendId }]} />;
}

/**
 * A "Preview email" button, and the email under it once tapped. It follows
 * what's typed while it's open. The demo has none, as on the website: it
 * sends no emails, and the server draws one only for an account.
 */
export function PreviewEmailToggle({ action, args }: { action: string; args: unknown[] }) {
  const [open, setOpen] = useState(false);
  if (isDemo()) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      <Button
        title={open ? "Hide preview" : "Preview email"}
        size="small"
        variant="ghost"
        onPress={() => setOpen(!open)}
        style={{ alignSelf: "flex-start" }}
      />
      {open ? <ActionEmailPreview action={action} args={args} showSubject /> : null}
    </View>
  );
}

/** The copy Regibee kept of an email that went, as a guest got it. */
export interface SentEmail {
  subject: string;
  /** "Maya via Regibee" */
  from: string;
  html: string;
}

/**
 * Asks for the copy of an email that went. It answers "loading", then the
 * copy, or why there's none: "none" for an email from before Regibee kept
 * them, or a website that doesn't have them yet, and "failed" when it didn't
 * load. `which` is null for an email that hasn't gone, and the demo has none.
 */
export function useSentEmail(
  eventId: string,
  which: { sendId?: string; messageId?: string; guestId: string | null } | null,
): SentEmail | "loading" | "none" | "failed" {
  const { sendId = null, messageId = null, guestId = null } = which ?? {};
  const ask = (sendId !== null || messageId !== null) && !isDemo();
  const key = [eventId, sendId, messageId, guestId].join();
  const [answer, setAnswer] = useState<{ key: string; email: SentEmail | "none" | "failed" } | null>(null);

  useEffect(() => {
    if (!ask) return;
    let stale = false;
    const done = (email: SentEmail | "none" | "failed") => {
      if (!stale) setAnswer({ key, email });
    };
    runAction<{ email: SentEmail | null }>("eventSends.openSentEmail", eventId, { sendId, messageId, guestId }).then(
      ({ result }) => done(result.email ?? "none"),
      (e) => done(e instanceof UnknownActionError ? "none" : "failed"),
    );
    return () => {
      stale = true;
    };
  }, [ask, key, eventId, sendId, messageId, guestId]);

  if (!ask) return "none";
  return answer?.key === key ? answer.email : "loading";
}

/** The copy useSentEmail found, or `children` when there's none. */
export function SentEmailCopy({ email, children }: { email: ReturnType<typeof useSentEmail>; children: ReactNode }) {
  if (email === "loading") return <EmailLoading height={FIRST_HEIGHT} />;
  return typeof email === "string" ? children : <EmailWebView html={withViewport(email.html)} />;
}

/** The email a server action draws. */
export function ActionEmailPreview({
  action,
  args,
  showSubject = false,
  hideIfMissing = false,
}: {
  action: string;
  args: unknown[];
  /** Puts the subject above the email. The composer shows its own. */
  showSubject?: boolean;
  /** Shows nothing when the website doesn't have the action yet. An app update can reach phones before the website's. */
  hideIfMissing?: boolean;
}) {
  const [html, setHtml] = useState<string | null>(null);
  const [subject, setSubject] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const key = JSON.stringify([action, args]);

  // Waits a moment after the last change, so typing doesn't ask the server for every letter.
  useEffect(() => {
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const { result } = await runAction<{ html: string; subject: string }>(action, ...args);
        if (stale) return;
        setHtml(withViewport(result.html));
        setSubject(result.subject);
        setError(null);
        setMissing(false);
      } catch (e) {
        if (stale) return;
        setError(errorMessage(e));
        setMissing(e instanceof UnknownActionError);
      }
    }, 400);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
    // `key` covers every input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (missing && hideIfMissing) return null;
  if (error && !html) {
    return (
      <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
        {error}
      </Text>
    );
  }
  if (!html) return <EmailLoading height={FIRST_HEIGHT} />;
  const email = <EmailWebView html={html} />;
  if (!showSubject) return email;
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="footnote" tone="secondary">
        {subject}
      </Text>
      {email}
    </View>
  );
}

/** How tall an email is until it says. */
const FIRST_HEIGHT = 480;

function EmailLoading({ height }: { height: number }) {
  const theme = useTheme();
  return (
    <View style={[styles.frame, { height, borderColor: theme.border, alignItems: "center", justifyContent: "center" }]}>
      <ActivityIndicator color={theme.tint} />
    </View>
  );
}

/** An email's HTML, as tall as the email. */
function EmailWebView({ html }: { html: string }) {
  const theme = useTheme();
  const [height, setHeight] = useState(FIRST_HEIGHT);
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
