// A birthday, shown as a row under its heading: "March 14 ›". A tap opens a sheet
// with month and day wheels, Done, and Remove birthday. The website's
// BirthdayField (src/components/birthday-field.tsx) does the same with a
// dialog.

import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { daysInMonth, formatBirthday, MONTH_OPTIONS, type MonthDay } from "@shared/gift-profile";

import { Icon } from "@/components/icon";
import { Sheet } from "@/components/sheet";
import { Button, haptic, Text } from "@/components/ui";
import { WheelPicker } from "@/components/wheel-picker";
import { spacing, useTheme } from "@/lib/theme";

export function BirthdayRow({
  label,
  value,
  onChange,
  trailing,
}: {
  /** "Birthday", or "Toto's birthday" for a child's list. */
  label: string;
  value: MonthDay | null;
  /** Runs with the new birthday, or null to remove it. */
  onChange: (value: MonthDay | null) => void;
  /** Shown before the value, such as "Saved". */
  trailing?: React.ReactNode;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  // The wheels' place while the sheet is open. A new birthday starts on January 1.
  const [month, setMonth] = useState(value?.month ?? 1);
  const [day, setDay] = useState(value?.day ?? 1);

  const days = daysInMonth(month);
  const dayItems = Array.from({ length: days }, (_, i) => ({ value: i + 1, label: String(i + 1) }));

  function close(next?: MonthDay | null) {
    setOpen(false);
    if (next === undefined) return;
    if (next === null ? value !== null : next.month !== value?.month || next.day !== value?.day) onChange(next);
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value ? formatBirthday(value) : "not added"}`}
        accessibilityHint="Opens month and day"
        onPress={() => {
          haptic();
          setMonth(value?.month ?? 1);
          setDay(value?.day ?? 1);
          setOpen(true);
        }}
        style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.surfaceAlt : "transparent" }]}
      >
        {/* The part's heading already says whose birthday it is. */}
        <Text variant="callout" tone={value ? "primary" : "tint"} style={{ flex: 1 }}>
          {value ? formatBirthday(value) : "Add a birthday"}
        </Text>
        {trailing}
        <Icon name="chevronRight" size={14} color={theme.textTertiary} />
      </Pressable>

      <Sheet visible={open} onClose={() => close()} title={label}>
        <View style={{ flexDirection: "row", gap: spacing.md, paddingHorizontal: spacing.lg }}>
          <WheelPicker
            accessibilityLabel="Month"
            flex={2}
            items={MONTH_OPTIONS}
            value={month}
            onChange={(next) => {
              setMonth(next);
              // February has no 30th: keep the day inside the new month.
              setDay((current) => Math.min(current, daysInMonth(next)));
            }}
          />
          <WheelPicker accessibilityLabel="Day" items={dayItems} value={Math.min(day, days)} onChange={setDay} />
        </View>
        <View style={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.lg }}>
          <Button title="Done" onPress={() => close({ month, day: Math.min(day, days) })} />
          {value ? <Button title="Remove birthday" variant="ghost" onPress={() => close(null)} /> : null}
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg, minHeight: 52 },
});
