// A list's details: its photo, title, honoree, date and welcome message. The
// photo and the date save as soon as they're picked. The text fields have one
// Save, and leaving with unsaved text asks first. The website's Details
// section says the same (src/components/registry-settings-view.tsx).

import { Image } from "expo-image";
import { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";

import { copyFor } from "@shared/registry-copy";

import { DateRow } from "@/components/date-row";
import {
  ErrorText,
  ListSettingsScreen,
  SaveNote,
  useSaveStatus,
  useSavedLabel,
} from "@/components/list-settings";
import { useUnsavedChangesWarning } from "@/components/unsaved-changes-warning";
import { Button, Field, haptic, Section, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { initials } from "@/lib/format";
import { pickPhoto, uploadListPhoto } from "@/lib/photos";
import { useSaveListDetails, useSaveListPhoto } from "@/lib/settings-data";
import { spacing, useTheme } from "@/lib/theme";
import type { RegistryDetail } from "@/lib/types";

export default function ListDetailsScreen() {
  return <ListSettingsScreen title="Details">{(detail) => <Details detail={detail} />}</ListSettingsScreen>;
}

function Details({ detail }: { detail: RegistryDetail }) {
  const theme = useTheme();
  const r = detail.registry;
  const copy = copyFor({ registryType: r.registry_type ?? "baby", eventType: r.event_type });
  const save = useSaveListDetails(r.id);
  const savePhoto = useSaveListPhoto(r.id);
  const dateStatus = useSaveStatus();
  const [saveLabel, markSaved] = useSavedLabel();

  const saved = { title: r.title, honorees: r.honoree_names ?? "", description: r.description ?? "" };
  const [title, setTitle] = useState(saved.title);
  const [honorees, setHonorees] = useState(saved.honorees);
  const [description, setDescription] = useState(saved.description);
  const [error, setError] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const unsaved = title !== saved.title || honorees !== saved.honorees || description !== saved.description;
  useUnsavedChangesWarning(unsaved && !save.isPending);

  async function changePhoto() {
    const asset = await pickPhoto();
    if (!asset) return;
    setPhotoBusy(true);
    setPhotoError(null);
    try {
      const url = await uploadListPhoto(r.id, asset);
      await savePhoto.mutateAsync(url);
      haptic("success");
    } catch (e) {
      setPhotoError(errorMessage(e));
    } finally {
      setPhotoBusy(false);
    }
  }

  function submit() {
    setError(null);
    if (!title.trim()) {
      setError("Give your list a name.");
      return;
    }
    save.mutate(
      { title, honoreeNames: honorees, description },
      { onSuccess: () => markSaved(), onError: (e) => setError(errorMessage(e)) }
    );
  }

  return (
    <>
      <View style={styles.photoRow}>
        {r.photo_url ? (
          <Image source={{ uri: r.photo_url }} style={styles.photo} contentFit="cover" />
        ) : (
          <View style={[styles.photo, { backgroundColor: theme.accentSoft, alignItems: "center", justifyContent: "center" }]}>
            <Text variant="title" style={{ color: theme.onAccentSoft }}>
              {initials(r.honoree_names || r.title)}
            </Text>
          </View>
        )}
        <View style={{ flex: 1, gap: spacing.sm }}>
          <Text variant="subhead" style={{ fontWeight: "600" }}>
            Photo
          </Text>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <Button
              title={r.photo_url ? "Change photo" : "Upload photo"}
              size="small"
              variant="secondary"
              icon="camera"
              loading={photoBusy}
              onPress={changePhoto}
            />
            {r.photo_url ? (
              <Button
                title="Remove"
                size="small"
                variant="ghost"
                onPress={() =>
                  Alert.alert("Remove the photo?", "It comes off the list for everyone.", [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Remove photo",
                      style: "destructive",
                      onPress: () => savePhoto.mutate(null, { onError: (e) => setPhotoError(errorMessage(e)) }),
                    },
                  ])
                }
              />
            ) : null}
          </View>
          <ErrorText error={photoError} />
        </View>
      </View>

      <View style={{ gap: spacing.sm }}>
        <Section>
          <DateRow
            label={copy.eventDateLabel}
            value={r.event_date}
            onChange={(eventDate) => dateStatus.run(() => save.mutateAsync({ eventDate }))}
          />
        </Section>
        <SaveNote note={dateStatus.note} error={dateStatus.error} />
      </View>

      <View style={{ gap: spacing.lg }}>
        <Field label="Title" value={title} onChangeText={setTitle} />
        <Field label={copy.honoreeLabel} value={honorees} onChangeText={setHonorees} placeholder={copy.honoreePlaceholder} />
        <Field label="Welcome message" value={description} onChangeText={setDescription} multiline />
        <ErrorText error={error} />
        <Button title={saveLabel} onPress={submit} loading={save.isPending && !dateStatus.saving} disabled={!unsaved && saveLabel === "Save"} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  photoRow: { flexDirection: "row", gap: spacing.md, alignItems: "center" },
  photo: { width: 72, height: 72, borderRadius: 36 },
});
