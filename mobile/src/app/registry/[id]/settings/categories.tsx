// The list's categories: rename or delete each from its "…" menu, or add one.
// Each change saves at once, as on the website.

import { useState } from "react";
import { Alert, View } from "react-native";

import { HeaderMenu } from "@/components/header-menu";
import { ErrorText, ListSettingsScreen } from "@/components/list-settings";
import { Button, Divider, Field, IconButton, Section, Text } from "@/components/ui";
import { errorMessage, useCreateCategory } from "@/lib/data";
import { useDeleteCategory, useRenameCategory } from "@/lib/settings-data";
import { spacing } from "@/lib/theme";
import type { RegistryDetail } from "@/lib/types";

export default function CategoriesScreen() {
  return <ListSettingsScreen title="Categories">{(detail) => <Categories detail={detail} />}</ListSettingsScreen>;
}

function Categories({ detail }: { detail: RegistryDetail }) {
  const registryId = detail.registry.id;
  const create = useCreateCategory();
  const rename = useRenameCategory(registryId);
  const remove = useDeleteCategory(registryId);
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [newName, setNewName] = useState("");
  const [error, setError] = useState<string | null>(null);

  return (
    <>
      {detail.categories.length > 0 ? (
        <Section>
          {detail.categories.map((category, index) => (
            <View key={category.id}>
              {index > 0 ? <Divider inset={spacing.lg} /> : null}
              {editing?.id === category.id ? (
                <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center", padding: spacing.sm }}>
                  <View style={{ flex: 1 }}>
                    <Field
                      value={editing.name}
                      onChangeText={(name) => setEditing({ ...editing, name })}
                      autoFocus
                      accessibilityLabel={`New name for ${category.name}`}
                    />
                  </View>
                  <Button
                    title="Save"
                    size="small"
                    disabled={!editing.name.trim()}
                    onPress={() => {
                      rename.mutate({ categoryId: category.id, name: editing.name }, { onError: (e) => setError(errorMessage(e)) });
                      setEditing(null);
                    }}
                  />
                  <IconButton icon="close" accessibilityLabel="Cancel" onPress={() => setEditing(null)} />
                </View>
              ) : (
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 50, paddingLeft: spacing.lg, paddingRight: spacing.sm }}>
                  <Text variant="callout" style={{ flex: 1 }}>
                    {category.name}
                  </Text>
                  {/* Rename and Delete share one "…" menu, as on the website. */}
                  <HeaderMenu
                    size="small"
                    accessibilityLabel={`More actions for ${category.name}`}
                    title={category.name}
                    choices={[
                      { label: "Rename", icon: "edit", onPress: () => setEditing({ id: category.id, name: category.name }) },
                      {
                        label: "Delete",
                        icon: "trash",
                        destructive: true,
                        onPress: () =>
                          Alert.alert(`Delete the ${category.name} category?`, "Its items stay on the list, with no category.", [
                            { text: "Cancel", style: "cancel" },
                            {
                              text: "Delete",
                              style: "destructive",
                              onPress: () => remove.mutate(category.id, { onError: (e) => setError(errorMessage(e)) }),
                            },
                          ]),
                      },
                    ]}
                  />
                </View>
              )}
            </View>
          ))}
        </Section>
      ) : null}
      <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center" }}>
        <View style={{ flex: 1 }}>
          <Field
            value={newName}
            onChangeText={setNewName}
            placeholder="New category name"
            returnKeyType="done"
            accessibilityLabel="New category name"
          />
        </View>
        <IconButton
          icon="add"
          accessibilityLabel="Add category"
          onPress={() => {
            if (!newName.trim()) return;
            create.mutate({ registryId, name: newName }, { onSuccess: () => setNewName(""), onError: (e) => setError(errorMessage(e)) });
          }}
        />
      </View>
      <ErrorText error={error} />
    </>
  );
}
