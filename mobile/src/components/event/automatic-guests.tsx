// Who one of the reminders Regibee sends by itself goes to, as of now, in its
// editor: the group, the names, and a list where the host can leave guests
// out. The website's is src/components/automatic-reminder.tsx, with the same
// words. The rules are automaticGuests in @shared/message-timeline.

import { useState } from "react";
import { Pressable, View } from "react-native";

import { automaticCount, type AutomaticGuest } from "@shared/message-timeline";
import { recipientsLine } from "@shared/recipients";

import { SelectBox } from "@/components/event/guest-tags";
import { Button, Card, Divider, Field, haptic, Text } from "@/components/ui";
import { spacing } from "@/lib/theme";

/** A list this long gets a search box. */
const SEARCH_FROM = 8;

/** Whether the host changed who is left out. */
export function sameSkip(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  return a.size === b.size && [...a].every((id) => b.has(id));
}

export function AutomaticGuests({
  group,
  guests,
  skip,
  onChange,
}: {
  /** "Everyone going". */
  group: string;
  guests: { emailed: AutomaticGuest[]; missed: { id: string; name: string; reason: string }[] };
  /** The ids left out. Some can be guests who aren't in the group now, and they stay left out. */
  skip: ReadonlySet<string>;
  /** Left out when the server can't leave guests out yet, so there's only the names. */
  onChange?: (skip: Set<string>) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const { emailed, missed } = guests;
  const getting = emailed.filter((g) => !g.off);
  const off = emailed.length - getting.length;
  const matches = (name: string) => name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
  const shown = emailed.filter((g) => matches(g.name));
  const ticked = shown.filter((g) => !g.off).length;

  function set(ids: string[], on: boolean) {
    const next = new Set(skip);
    for (const id of ids) {
      if (on) next.delete(id);
      else next.add(id);
    }
    haptic();
    onChange?.(next);
  }

  return (
    <Card style={{ gap: spacing.sm }}>
      <Text variant="callout" style={{ fontWeight: "600" }}>
        {group}
        <Text variant="callout" tone="tertiary">
          {" "}
          · {automaticCount(emailed)} now
        </Text>
      </Text>
      {getting.length > 0 ? (
        <Text variant="footnote" tone="secondary">
          {recipientsLine(
            getting.map((g) => g.name),
            getting.length,
            6,
          )}
        </Text>
      ) : null}
      {onChange && emailed.length + missed.length > 0 ? (
        <Button
          title={open ? "Done" : "Change guests"}
          size="small"
          variant="secondary"
          onPress={() => {
            setOpen(!open);
            setSearch("");
          }}
          style={{ alignSelf: "flex-start" }}
        />
      ) : null}
      {open ? (
        <>
          {emailed.length >= SEARCH_FROM ? (
            <Field label="Search guests" value={search} onChangeText={setSearch} autoCorrect={false} />
          ) : null}
          {shown.length > 0 ? (
            <Button
              title={ticked === shown.length ? "Clear all" : "Select all"}
              size="small"
              variant="ghost"
              onPress={() =>
                set(
                  shown.map((g) => g.id),
                  ticked < shown.length,
                )
              }
              style={{ alignSelf: "flex-start" }}
            />
          ) : null}
          {shown.map((guest) => (
            <View key={guest.id} style={{ gap: spacing.sm }}>
              <Divider />
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: !guest.off }}
                accessibilityLabel={guest.name}
                onPress={() => set([guest.id], guest.off)}
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 36, opacity: pressed ? 0.6 : 1 })}
              >
                <View style={{ marginTop: -8 }}>
                  <SelectBox selected={!guest.off} />
                </View>
                <Text variant="callout" style={{ flex: 1 }}>
                  {guest.name}
                </Text>
              </Pressable>
            </View>
          ))}
          {missed.length > 0 ? (
            <Text variant="footnote" style={{ fontWeight: "600" }}>
              Can&apos;t get this email
            </Text>
          ) : null}
          {missed.map((guest) => (
            <View key={guest.id} style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md }}>
              <Text variant="footnote" tone="secondary" style={{ flex: 1 }}>
                {guest.name}
              </Text>
              <Text variant="footnote" tone="tertiary">
                {guest.reason}
              </Text>
            </View>
          ))}
        </>
      ) : null}
      {[
        off > 0 ? `You left out ${off === 1 ? "1 guest" : `${off} guests`}.` : "",
        missed.length > 0 && !open ? `${missed.length === 1 ? "1 guest" : `${missed.length} guests`} can't get this email.` : "",
        "Regibee checks the list again on the day.",
      ].map((line) =>
        line ? (
          <Text key={line} variant="footnote" tone="tertiary">
            {line}
          </Text>
        ) : null,
      )}
    </Card>
  );
}
