// The theme on the app's Planning tab: its name and colors, a board of
// pictures and links, and an invitation design that suits its name
// (sceneForTheme). It opens from the Summary. The website's is in
// src/components/event-planning/theme.tsx.
//
// Board pictures upload like an invitation's picture, to the event's own
// folder, so only a host who can edit can add one.

import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import * as WebBrowser from "expo-web-browser";

import { normalizeThemeColor, THEME_COLOR_PRESETS } from "@shared/event-colors";
import { sceneForTheme } from "@shared/event-plan-scene";
import type { PlanTheme as Theme, ThemePicture } from "@shared/event-planning";
import { scenePicture } from "@shared/event-scenes";

import { HeaderMenu } from "@/components/header-menu";
import { Icon } from "@/components/icon";
import { Sheet } from "@/components/sheet";
import { showToast } from "@/components/toast";
import { Button, Field, haptic, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { SITE_URL } from "@/lib/supabase";
import { radius, spacing, useTheme } from "@/lib/theme";

import { QuickAdd, SavedText, SheetBody } from "./controls";
import { newId, usePlan } from "./plan-context";

/** The most pictures and links a board takes (PLAN_ROW_LIMITS.picture). */
const MOST_PICTURES = 40;
/** The most colors a theme has. */
const MOST_COLORS = 6;

/** The theme's colors as a row of dots. */
export function ThemeColors({ colors, size = 28 }: { colors: string[]; size?: number }) {
  const theme = useTheme();
  if (colors.length === 0) return null;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Theme colors" style={{ flexDirection: "row", gap: size / 4 }}>
      {colors.map((color, i) => (
        <View key={`${color}-${i}`} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, borderWidth: 1, borderColor: theme.border }} />
      ))}
    </View>
  );
}

export function PlanTheme() {
  const themeColors = useTheme();
  const { plan, update, askRemove, applyScene, sceneInUse, uploadPicture, canEdit } = usePlan();
  const { theme } = plan;
  const [uploading, setUploading] = useState(0);
  // The color being changed, or "new" for one being added.
  const [coloring, setColoring] = useState<number | "new" | null>(null);
  const [applying, setApplying] = useState(false);
  const setTheme = (change: (t: Theme) => Theme) => update((p) => ({ ...p, theme: change(p.theme) }));
  const addPicture = (picture: Omit<ThemePicture, "id">) => setTheme((t) => ({ ...t, pictures: [...t.pictures, { id: newId(), ...picture }] }));
  const setPicture = (id: string, change: Partial<ThemePicture>) =>
    setTheme((t) => ({ ...t, pictures: t.pictures.map((picture) => (picture.id === id ? { ...picture, ...change } : picture)) }));
  const scene = sceneForTheme(theme.name);

  const addPictures = async () => {
    const room = MOST_PICTURES - theme.pictures.length;
    if (room <= 0) {
      showToast({ message: `A board can have up to ${MOST_PICTURES} pictures and links.`, icon: "info" });
      return;
    }
    // The system photo picker needs no permission to choose a photo.
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1, allowsMultipleSelection: true, selectionLimit: room });
    if (result.canceled) return;
    const assets = result.assets.slice(0, room);
    setUploading((n) => n + assets.length);
    await Promise.all(
      assets.map(async (asset) => {
        try {
          const url = await uploadPicture(asset);
          addPicture({ src: url, caption: "", link: null });
        } catch (e) {
          showToast({ message: "Not added", detail: errorMessage(e), icon: "error" });
        } finally {
          setUploading((n) => n - 1);
        }
      }),
    );
  };

  return (
    <View style={{ gap: spacing.xl }}>
      <View style={{ gap: spacing.md }}>
        <SavedText label="Theme" value={theme.name} onSave={(name) => setTheme((t) => ({ ...t, name }))} placeholder="Name your theme" maxLength={80} size={26} bold />
        <View accessibilityLabel="Colors" style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {theme.colors.map((color, i) => (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={`Color ${i + 1}: ${color}. Change`}
              disabled={!canEdit}
              onPress={() => {
                haptic();
                setColoring(i);
              }}
              style={[styles.dot, { backgroundColor: color, borderColor: themeColors.border }]}
            />
          ))}
          {canEdit && theme.colors.length < MOST_COLORS ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add a color"
              onPress={() => {
                haptic();
                setColoring("new");
              }}
              style={[styles.dot, styles.newDot, { borderColor: themeColors.border }]}
            >
              <Icon name="add" size={16} color={themeColors.textTertiary} />
            </Pressable>
          ) : null}
        </View>
        <SavedText
          label="About the theme"
          value={theme.note}
          onSave={(note) => setTheme((t) => ({ ...t, note }))}
          placeholder="What you're picturing"
          maxLength={1000}
          size={15}
          multiline
        />
      </View>

      <View style={{ gap: spacing.md }}>
        <Text variant="headline" accessibilityRole="header">
          Board
        </Text>
        <View style={styles.board}>
          {theme.pictures.map((picture, i) => (
            <BoardTile
              key={picture.id}
              picture={picture}
              color={theme.colors[i % Math.max(theme.colors.length, 1)] ?? "#e6dccf"}
              onCaption={(caption) => setPicture(picture.id, { caption })}
              onRemove={() =>
                askRemove({
                  title: `Remove "${picture.caption || "this picture"}"?`,
                  description: "It comes off the board.",
                  onConfirm: () => setTheme((t) => ({ ...t, pictures: t.pictures.filter((p) => p.id !== picture.id) })),
                })
              }
            />
          ))}
          {Array.from({ length: uploading }, (_, i) => (
            <View key={`uploading-${i}`} style={styles.tile}>
              <View accessibilityLabel="Uploading a picture" style={[styles.picture, { backgroundColor: themeColors.surfaceAlt, borderColor: themeColors.border }]} />
            </View>
          ))}
          {canEdit ? (
            <View style={styles.tile}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add pictures"
                onPress={() => {
                  haptic();
                  void addPictures();
                }}
                style={({ pressed }) => [styles.picture, styles.addTile, { borderColor: themeColors.border, opacity: pressed ? 0.7 : 1 }]}
              >
                <Icon name="imageAdd" size={20} color={themeColors.textTertiary} />
                <Text variant="subhead" tone="tertiary" style={{ fontWeight: "500" }}>
                  Add pictures
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>
        <QuickAdd
          label="Add a link"
          hint="Paste a link"
          onAdd={(text) => {
            const found = text.match(/(?:https?:\/\/|www\.)\S+/i)?.[0] ?? (/^\S+\.\S{2,}$/.test(text) ? text : null);
            if (!found) return void showToast({ message: "Paste a link that starts with https://", icon: "info" });
            const link = /^https?:/i.test(found) ? found : `https://${found}`;
            const caption = text.replace(found, "").trim();
            addPicture({ src: null, caption: caption || siteName(link), link });
          }}
        />
      </View>

      {scene ? (
        <View style={[styles.match, { borderColor: themeColors.border, backgroundColor: themeColors.surface }]}>
          <Text variant="headline" accessibilityRole="header">
            Invitation to match
          </Text>
          <Image source={{ uri: `${SITE_URL}${scenePicture(scene.id, "small")}` }} contentFit="cover" style={styles.scene} accessibilityIgnoresInvertColors />
          <Text variant="subhead" tone="secondary">
            {scene.label}
          </Text>
          {sceneInUse === scene.id ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Icon name="check" size={15} color={themeColors.tint} weight="bold" />
              <Text variant="subhead" tone="tint" style={{ fontWeight: "600" }}>
                On the invitation
              </Text>
            </View>
          ) : applyScene ? (
            <View style={{ gap: spacing.xs, alignItems: "flex-start" }}>
              <Button
                title={applying ? "Saving…" : "Use on the invitation"}
                variant="secondary"
                size="small"
                disabled={applying}
                onPress={async () => {
                  setApplying(true);
                  await applyScene(scene.id);
                  setApplying(false);
                }}
              />
              <Text variant="caption" tone="tertiary">
                Guests see it right away.
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <ColorSheet
        visible={coloring !== null}
        adding={coloring === "new"}
        value={typeof coloring === "number" ? (theme.colors[coloring] ?? null) : null}
        onClose={() => setColoring(null)}
        onPick={(color) => {
          const at = coloring;
          setColoring(null);
          if (at === "new") setTheme((t) => ({ ...t, colors: [...t.colors, color].slice(0, MOST_COLORS) }));
          else if (typeof at === "number") setTheme((t) => ({ ...t, colors: t.colors.map((c, i) => (i === at ? color : c)) }));
        }}
        onRemove={() => {
          const at = coloring;
          setColoring(null);
          if (typeof at !== "number") return;
          askRemove({
            title: "Remove this color?",
            description: "It comes off the theme.",
            onConfirm: () => setTheme((t) => ({ ...t, colors: t.colors.filter((_, i) => i !== at) })),
          });
        }}
      />
    </View>
  );
}

/** A picture on the board, or a block in one of the theme's colors for a link with no picture. */
function BoardTile({ picture, color, onCaption, onRemove }: { picture: ThemePicture; color: string; onCaption: (caption: string) => void; onRemove: () => void }) {
  const theme = useTheme();
  const { canEdit } = usePlan();
  const face = picture.src ? (
    <Image source={{ uri: picture.src }} contentFit="cover" style={[styles.picture, { borderColor: theme.border }]} accessibilityLabel={picture.caption} accessibilityIgnoresInvertColors />
  ) : (
    <View style={[styles.picture, { backgroundColor: color, borderColor: theme.border, alignItems: "center", justifyContent: "center" }]}>
      <Icon name="link" size={20} color="rgba(17,24,39,0.6)" />
    </View>
  );
  return (
    <View style={[styles.tile, { gap: 4 }]}>
      {picture.link ? (
        <Pressable accessibilityRole="link" accessibilityLabel={`Open ${picture.caption || "this link"}`} onPress={() => void WebBrowser.openBrowserAsync(picture.link!).catch(() => {})}>
          {face}
        </Pressable>
      ) : (
        face
      )}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <View style={{ flex: 1 }}>
          <SavedText label="Caption" value={picture.caption} onSave={onCaption} placeholder="Add a caption" maxLength={120} size={14} />
        </View>
        {canEdit ? (
          <HeaderMenu
            accessibilityLabel={`More actions for ${picture.caption || "this picture"}`}
            title={picture.caption || "Picture"}
            size="small"
            color={theme.textTertiary}
            choices={[{ label: "Remove", icon: "trash", destructive: true, onPress: onRemove }]}
          />
        ) : null}
      </View>
    </View>
  );
}

/** Picks a color: one of a few to start from, or any color typed as #a1b2c3. */
function ColorSheet({
  visible,
  adding,
  value,
  onClose,
  onPick,
  onRemove,
}: {
  visible: boolean;
  adding: boolean;
  value: string | null;
  onClose: () => void;
  onPick: (color: string) => void;
  onRemove: () => void;
}) {
  const theme = useTheme();
  const [typed, setTyped] = useState("");
  const typedColor = normalizeThemeColor(typed.startsWith("#") ? typed : `#${typed}`);
  const close = () => {
    setTyped("");
    onClose();
  };
  const pick = (color: string) => {
    haptic();
    setTyped("");
    onPick(color);
  };
  return (
    <Sheet visible={visible} onClose={close} title={adding ? "Add a color" : "Change the color"}>
      <SheetBody>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md, paddingVertical: spacing.sm }}>
          {THEME_COLOR_PRESETS.map((preset) => (
            <Pressable
              key={preset.color}
              accessibilityRole="button"
              accessibilityLabel={preset.label}
              accessibilityState={{ selected: value === preset.color }}
              onPress={() => pick(preset.color)}
              style={[styles.swatch, { backgroundColor: preset.color, borderColor: value === preset.color ? theme.tint : theme.border, borderWidth: value === preset.color ? 3 : 1 }]}
            />
          ))}
        </View>
        <Field
          label="Or type a color"
          value={typed}
          onChangeText={setTyped}
          placeholder={value ?? "#bcd3b5"}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={7}
          returnKeyType="done"
          onSubmitEditing={() => typedColor && pick(typedColor)}
          leading={<View style={[styles.preview, { backgroundColor: typedColor ?? value ?? "transparent", borderColor: theme.border }]} />}
          trailing={
            typedColor ? (
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => pick(typedColor)}>
                <Text variant="callout" tone="tint" style={{ fontWeight: "600" }}>
                  Use
                </Text>
              </Pressable>
            ) : null
          }
        />
        {!adding ? (
          <Pressable accessibilityRole="button" onPress={onRemove} style={{ paddingVertical: spacing.md }}>
            <Text variant="callout" tone="danger">
              Remove this color
            </Text>
          </Pressable>
        ) : null}
      </SheetBody>
    </Sheet>
  );
}

/** "etsy.com" for a link, as its caption until a host writes one. */
function siteName(link: string): string {
  try {
    return new URL(link).hostname.replace(/^www\./, "");
  } catch {
    return "Link";
  }
}

const styles = StyleSheet.create({
  dot: { width: 40, height: 40, borderRadius: 20, borderWidth: 1 },
  newDot: { borderStyle: "dashed", alignItems: "center", justifyContent: "center" },
  board: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  tile: { width: "48%", maxWidth: 260 },
  picture: { width: "100%", aspectRatio: 4 / 3, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  addTile: { borderWidth: 1, borderStyle: "dashed", alignItems: "center", justifyContent: "center", gap: 6 },
  match: { borderRadius: radius.xl, borderWidth: 1, padding: spacing.lg, gap: spacing.sm },
  scene: { width: "100%", aspectRatio: 4 / 3, borderRadius: radius.lg },
  swatch: { width: 44, height: 44, borderRadius: 22 },
  preview: { width: 22, height: 22, borderRadius: 11, borderWidth: 1 },
});
