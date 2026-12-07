// A baby registry's registries at stores, so guests' gifts count toward the
// store's perks. Linking or removing one saves at once.

import { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";

import { isLinkForStore, isStoreId, MAX_RETAILER_REGISTRIES, parseRetailerRegistries, STORES, type StoreId } from "@shared/retailers";

import { ChoiceSheet } from "@/components/choice-sheet";
import { HeaderMenu } from "@/components/header-menu";
import { ErrorText, ListSettingsScreen } from "@/components/list-settings";
import { NavRow } from "@/components/nav-row";
import { Button, Divider, Field, Pill, Section, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useSaveStoreRegistries } from "@/lib/settings-data";
import { spacing } from "@/lib/theme";
import type { RegistryDetail } from "@/lib/types";

export default function StoreRegistriesScreen() {
  return <ListSettingsScreen title="Store registries">{(detail) => <Stores detail={detail} />}</ListSettingsScreen>;
}

function Stores({ detail }: { detail: RegistryDetail }) {
  const registryId = detail.registry.id;
  const settings = (detail.registry.settings ?? {}) as Record<string, unknown>;
  const save = useSaveStoreRegistries(registryId);
  const linked = parseRetailerRegistries(settings);
  const [store, setStore] = useState<StoreId | null>(null);
  const [picking, setPicking] = useState(false);
  const [link, setLink] = useState("");
  const [error, setError] = useState<string | null>(null);
  const available = STORES.filter((s) => !linked.some((l) => l.store === s.id));
  const storeName = (id: string) => STORES.find((s) => s.id === id)?.name ?? id;

  function add() {
    setError(null);
    if (!store || !isStoreId(store)) {
      setError("Choose a store.");
      return;
    }
    const typed = link.trim();
    if (!typed) {
      setError(`Paste the link to your ${storeName(store)} registry.`);
      return;
    }
    // A link typed without https:// gets it, as on the website.
    const url = /^https?:\/\//i.test(typed) ? typed : `https://${typed}`;
    if (!isLinkForStore(url, store)) {
      setError(`That doesn't look like a ${storeName(store)} link.`);
      return;
    }
    save.mutate([...linked, { store, url }], {
      onSuccess: () => {
        setStore(null);
        setLink("");
      },
      onError: (e) => setError(errorMessage(e)),
    });
  }

  return (
    <>
      <View style={{ gap: spacing.sm }}>
        <Text variant="footnote" tone="secondary">
          Link your registry at Amazon, Target or another store, so guests&apos; gifts count toward its perks.
        </Text>
        <View style={styles.pills}>
          <Pill label="Completion discount" tone="tint" />
          <Pill label="Longer returns" tone="tint" />
          <Pill label="Welcome box" tone="tint" />
        </View>
      </View>

      {linked.length > 0 ? (
        <Section>
          {linked.map((l, index) => (
            <View key={l.store}>
              {index > 0 ? <Divider inset={spacing.lg} /> : null}
              <View style={styles.linked}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="callout" style={{ fontWeight: "600" }}>
                    {storeName(l.store)}
                  </Text>
                  <Text variant="caption" tone="tertiary" numberOfLines={1}>
                    {l.url}
                  </Text>
                </View>
                {/* Removing is rare, so it's in a "…" menu and asks first, as on the website. */}
                <HeaderMenu
                  size="small"
                  accessibilityLabel={`More actions for ${storeName(l.store)} registry`}
                  title={storeName(l.store)}
                  choices={[
                    {
                      label: "Remove",
                      icon: "unlink",
                      destructive: true,
                      onPress: () =>
                        Alert.alert(
                          `Remove your ${storeName(l.store)} registry?`,
                          "Its link comes off this list. Your registry at the store stays as it is, and you can link it again later.",
                          [
                            { text: "Cancel", style: "cancel" },
                            {
                              text: "Remove",
                              style: "destructive",
                              onPress: () =>
                                save.mutate(
                                  linked.filter((x) => x.store !== l.store),
                                  { onError: (e) => setError(errorMessage(e)) }
                                ),
                            },
                          ]
                        ),
                    },
                  ]}
                />
              </View>
            </View>
          ))}
        </Section>
      ) : null}

      {linked.length < MAX_RETAILER_REGISTRIES && available.length > 0 ? (
        <View style={{ gap: spacing.md }}>
          <Text variant="headline">Add a store registry</Text>
          <Section>
            <NavRow icon="store" label="Store" detail={store ? storeName(store) : "Choose"} onPress={() => setPicking(true)} />
          </Section>
          <Field
            label="Registry link"
            value={link}
            onChangeText={setLink}
            placeholder="Paste the link to your registry"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />
          <Button title="Link" size="medium" onPress={add} loading={save.isPending} />
          <ChoiceSheet
            visible={picking}
            onClose={() => setPicking(false)}
            title="Store"
            choices={available.map((s) => ({ key: s.id, label: s.name, selected: store === s.id, onPress: () => setStore(s.id) }))}
          />
        </View>
      ) : null}
      <ErrorText error={error} />
    </>
  );
}

const styles = StyleSheet.create({
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  linked: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingLeft: spacing.lg, paddingRight: spacing.sm, paddingVertical: spacing.md },
});
