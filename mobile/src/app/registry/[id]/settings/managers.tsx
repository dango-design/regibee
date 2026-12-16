// Who helps manage the list: the managers, an email invite, an invite link
// and the invites still open. The website's Managers section says the same.

import * as Clipboard from "expo-clipboard";
import { useEffect, useState } from "react";
import { Alert, Share, StyleSheet, View } from "react-native";

import { offerPhotoAsk } from "@shared/photo-ask";

import { ChoiceSheet } from "@/components/choice-sheet";
import { PreviewEmailToggle } from "@/components/event/email-preview";
import { HeaderMenu } from "@/components/header-menu";
import { ErrorText, ListSettingsScreen } from "@/components/list-settings";
import { NavRow } from "@/components/nav-row";
import { Button, Divider, Field, haptic, LoadingState, Pill, Section, Text } from "@/components/ui";
import { PhotoAskLine } from "@/components/photo-ask-line";
import { errorMessage } from "@/lib/data";
import { initials } from "@/lib/format";
import { useGenerateInviteLink, useInviteManager, useManagers, useRemoveManager, useRevokeInvite } from "@/lib/settings-data";
import { SITE_URL } from "@/lib/supabase";
import { spacing, useTheme } from "@/lib/theme";
import type { RegistryDetail } from "@/lib/types";

const MAX_USES: { label: string; value: number | null }[] = [
  { label: "1 use", value: 1 },
  { label: "5 uses", value: 5 },
  { label: "10 uses", value: 10 },
  { label: "Unlimited", value: null },
];

/** A button's words, swapped for `done` for two seconds after it worked. */
function useFlash(label: string, done: string) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!on) return;
    const timer = setTimeout(() => setOn(false), 2000);
    return () => clearTimeout(timer);
  }, [on]);
  return [on ? done : label, () => setOn(true), on] as const;
}

export default function ManagersScreen() {
  return <ListSettingsScreen title="Managers">{(detail) => <Managers detail={detail} />}</ListSettingsScreen>;
}

function Managers({ detail }: { detail: RegistryDetail }) {
  const theme = useTheme();
  const registryId = detail.registry.id;
  const isOwner = detail.role === "owner";
  const data = useManagers(registryId);
  const invite = useInviteManager(registryId);
  const generate = useGenerateInviteLink(registryId);
  const removeManager = useRemoveManager(registryId);
  const revoke = useRevokeInvite(registryId);
  const [email, setEmail] = useState("");
  const [sendLabel, markSent] = useFlash("Send invite", "Sent");
  const [copyLabel, markCopied, copied] = useFlash("Copy link", "Copied");
  const [maxUses, setMaxUses] = useState<number | null>(1);
  const [pickingUses, setPickingUses] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const invites = data.data?.invites ?? [];

  return (
    <>
      <Text variant="footnote" tone="secondary">
        Managers can edit this list and see its gifts.
      </Text>

      {data.isPending ? (
        <LoadingState />
      ) : (
        <Section>
          {(data.data?.managers ?? []).map((m, index) => (
            <View key={m.id}>
              {index > 0 ? <Divider inset={spacing.lg} /> : null}
              <View style={styles.person}>
                <View style={[styles.avatar, { backgroundColor: theme.tintSoft }]}>
                  <Text variant="footnote" tone="tint" style={{ fontWeight: "700" }}>
                    {initials(m.name || m.email)}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="subhead" style={{ fontWeight: "600" }} numberOfLines={1}>
                    {m.name || m.email}
                  </Text>
                  {m.email && m.name ? (
                    <Text variant="caption" tone="tertiary" numberOfLines={1}>
                      {m.email}
                    </Text>
                  ) : null}
                </View>
                <Pill label={m.role === "owner" ? "Owner" : "Manager"} tone={m.role === "owner" ? "accent" : "neutral"} />
                {isOwner && m.role !== "owner" ? (
                  // In a "…" menu, as on the website, so nobody is removed by
                  // a stray tap. It still asks first.
                  <HeaderMenu
                    size="small"
                    accessibilityLabel={`More actions for ${m.name || m.email}`}
                    title={m.name || m.email}
                    choices={[
                      {
                        label: "Remove as manager",
                        icon: "personRemove",
                        destructive: true,
                        onPress: () =>
                          Alert.alert("Remove this manager?", "They will lose access to the list.", [
                            { text: "Cancel", style: "cancel" },
                            {
                              text: "Remove",
                              style: "destructive",
                              onPress: () => removeManager.mutate(m.id, { onError: (e) => setError(errorMessage(e)) }),
                            },
                          ]),
                      },
                    ]}
                  />
                ) : null}
              </View>
            </View>
          ))}
        </Section>
      )}

      <View style={{ gap: spacing.sm }}>
        <Text variant="headline">Invite by email</Text>
        <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center" }}>
          <View style={{ flex: 1 }}>
            <Field
              value={email}
              onChangeText={setEmail}
              placeholder="coparent@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="emailAddress"
              accessibilityLabel="Email address"
            />
          </View>
          <Button
            title={sendLabel}
            size="medium"
            disabled={!email.trim()}
            loading={invite.isPending}
            onPress={() =>
              invite.mutate(email, {
                onSuccess: (result) => {
                  offerPhotoAsk("manager-email", result);
                  setEmail("");
                  markSent();
                },
                onError: (e) => setError(errorMessage(e)),
              })
            }
          />
        </View>
        <PreviewEmailToggle action="emailPreviews.previewManagerInvite" args={[registryId]} />
        <PhotoAskLine spot="manager-email" />
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text variant="headline">Invite link</Text>
        <Section>
          <NavRow
            icon="link"
            label="Max uses"
            detail={MAX_USES.find((o) => o.value === maxUses)?.label}
            onPress={() => setPickingUses(true)}
          />
        </Section>
        <Button
          title="Generate"
          size="medium"
          variant="secondary"
          icon="link"
          loading={generate.isPending}
          onPress={() =>
            generate.mutate(maxUses, {
              onSuccess: (result) => {
                setLink(`${SITE_URL}/invite/${result.token}`);
                offerPhotoAsk("manager-link", result);
              },
              onError: (e) => setError(errorMessage(e)),
            })
          }
        />
        {link ? (
          <Section>
            <View style={{ padding: spacing.lg, gap: spacing.md }}>
              <Text variant="caption" selectable>
                {link}
              </Text>
              <View style={{ flexDirection: "row", gap: spacing.sm }}>
                <Button
                  title={copyLabel}
                  icon={copied ? "check" : "copy"}
                  size="small"
                  variant="secondary"
                  onPress={async () => {
                    await Clipboard.setStringAsync(link);
                    haptic("success");
                    markCopied();
                  }}
                />
                <Button title="Share" icon="share" size="small" variant="ghost" onPress={() => Share.share({ message: link })} />
              </View>
            </View>
          </Section>
        ) : null}
        <PhotoAskLine spot="manager-link" />
        <ChoiceSheet
          visible={pickingUses}
          onClose={() => setPickingUses(false)}
          title="Max uses"
          choices={MAX_USES.map((option) => ({
            label: option.label,
            selected: option.value === maxUses,
            onPress: () => setMaxUses(option.value),
          }))}
        />
      </View>

      {invites.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <Text variant="headline">Active invites</Text>
          <Section>
            {invites.map((inv, index) => (
              <View key={inv.id}>
                {index > 0 ? <Divider inset={spacing.lg} /> : null}
                <View style={styles.person}>
                  <View style={{ flex: 1 }}>
                    <Text variant="subhead" numberOfLines={1}>
                      {inv.email ?? "Invite link"}
                    </Text>
                    <Text variant="caption" tone="tertiary">
                      {inv.max_uses ? `${inv.use_count}/${inv.max_uses} used` : `${inv.use_count} used`} · expires{" "}
                      {new Date(inv.expires_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                    </Text>
                  </View>
                  {isOwner ? (
                    // In a "…" menu like the managers above, as on the
                    // website, not a button on every row. It still asks first.
                    <HeaderMenu
                      size="small"
                      accessibilityLabel={`More actions for ${inv.email ?? "invite link"}`}
                      title={inv.email ?? "Invite link"}
                      choices={[
                        {
                          label: "Revoke invite",
                          icon: "close",
                          destructive: true,
                          onPress: () =>
                            Alert.alert("Revoke this invite?", "The link will stop working.", [
                              { text: "Cancel", style: "cancel" },
                              {
                                text: "Revoke",
                                style: "destructive",
                                onPress: () => revoke.mutate(inv.id, { onError: (e) => setError(errorMessage(e)) }),
                              },
                            ]),
                        },
                      ]}
                    />
                  ) : null}
                </View>
              </View>
            ))}
          </Section>
        </View>
      ) : null}
      <ErrorText error={error} />
    </>
  );
}

const styles = StyleSheet.create({
  person: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  avatar: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
});
