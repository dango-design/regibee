// "Text invitations": steps through the guests who have a number and haven't
// been invited, one at a time, as on the website (src/components/text-invites-dialog.tsx).
// Each step opens Messages with the guest's own RSVP link
// (src/lib/text-invites.ts). Regibee sends nothing and can't tell whether the
// text went, so the host says so before the guest counts as invited.

import { useState } from "react";
import { Linking, Platform, View } from "react-native";

import type { EventPageData } from "@shared/events-page-types";
import type { EventGuest } from "@shared/events";
import { formatPhone, smsLink, textInviteMessage } from "@shared/text-invites";

import { Button, Card, haptic, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useRunEventAction } from "@/lib/events-data";
import { SITE_URL } from "@/lib/supabase";
import { radius, spacing, useTheme } from "@/lib/theme";

export function TextInvitesCard({
  data,
  guests,
  onDone,
}: {
  data: EventPageData;
  /** The guests to text, taken when it started, so the list doesn't shift under the host. */
  guests: EventGuest[];
  /** Called when the host finishes or stops, with how many were marked invited. */
  onDone: (texted: number) => void;
}) {
  const theme = useTheme();
  const { run } = useRunEventAction();
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState<"open" | "confirm">("open");
  const [texted, setTexted] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const guest = guests[index] ?? null;
  const link = guest ? `${SITE_URL}/e/${data.event.slug}?g=${encodeURIComponent(guest.token)}` : "";
  const body = guest ? textInviteMessage({ eventTitle: data.event.title, hostName: data.event.hosted_by, url: link }) : "";

  function next() {
    setIndex((i) => i + 1);
    setStep("open");
    setError(null);
  }

  async function openMessages() {
    if (!guest) return;
    try {
      await Linking.openURL(smsLink(guest.phone ?? null, body, Platform.OS === "android" ? "android" : "ios"));
      setStep("confirm");
    } catch {
      setError("This phone can't send texts.");
    }
  }

  async function sent() {
    if (!guest) return;
    setSaving(true);
    setError(null);
    try {
      await run("events.markTextInvited", data.event.id, guest.id);
      haptic("success");
      setTexted((n) => n + 1);
      next();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  if (!guest) {
    return (
      <Card>
        <Text variant="subhead" style={{ fontWeight: "600" }}>
          Done. {texted === 1 ? "1 guest" : `${texted} guests`} marked as invited.
        </Text>
        <View style={{ flexDirection: "row" }}>
          <Button title="Done" size="small" onPress={() => onDone(texted)} />
        </View>
      </Card>
    );
  }

  return (
    <Card>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.sm }}>
        <Text variant="footnote" tone="tertiary">
          Text invitations · {index + 1} of {guests.length}
        </Text>
        <Button title="Stop" size="small" variant="ghost" onPress={() => onDone(texted)} />
      </View>
      <View style={{ gap: 2 }}>
        <Text variant="headline">{guest.name}</Text>
        <Text variant="footnote" tone="tertiary">
          {guest.phone ? formatPhone(guest.phone) : ""}
        </Text>
      </View>
      <View style={{ backgroundColor: theme.surfaceAlt, borderRadius: radius.md, padding: spacing.md }}>
        <Text variant="footnote" tone="secondary" selectable>
          {body}
        </Text>
      </View>
      {step === "confirm" ? (
        <Text variant="subhead" style={{ fontWeight: "600" }} accessibilityLiveRegion="polite">
          Did you send it to {guest.name}?
        </Text>
      ) : null}
      {error ? (
        <Text variant="footnote" tone="danger">
          {error}
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
        {step === "open" ? (
          <>
            <Button title="Open Messages" icon="message" size="small" onPress={openMessages} />
            <Button title="Skip" size="small" variant="ghost" onPress={next} />
          </>
        ) : (
          <>
            <Button title="Sent" icon="check" size="small" loading={saving} onPress={sent} />
            <Button title="Not yet" size="small" variant="secondary" disabled={saving} onPress={() => setStep("open")} />
          </>
        )}
      </View>
    </Card>
  );
}
