// A date shown as a row, "Due date · March 3, 2027 ›", for a date people
// rarely change. Tapping it opens the phone's calendar: in a sheet with Save
// on iPhone, in Android's own date dialog on Android. Nothing changes until
// a date is saved, so opening it and backing out leaves no date behind.
//
// `onChange` runs with the new date, YYYY-MM-DD, or null when it's removed.
// A screen that saves at once returns the save's promise: the sheet waits for
// it and shows its error.

import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Platform, View } from "react-native";

import { ChoiceSheet } from "@/components/choice-sheet";
import { EditSheet } from "@/components/edit-sheet";
import { type IconName } from "@/components/icon";
import { NavRow } from "@/components/nav-row";
import { errorMessage } from "@/lib/data";
import { formatEventDate, toYmd } from "@/lib/format";
import { useTheme } from "@/lib/theme";

function fromYmd(ymd: string | null) {
  if (!ymd) return new Date();
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function DateRow({
  label,
  value,
  onChange,
  icon = "calendar",
  clearable = true,
  emptyText = "Not set",
}: {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void | Promise<unknown>;
  icon?: IconName;
  /** Offers "Remove date" when there's one. */
  clearable?: boolean;
  /** What the row says with no date. */
  emptyText?: string;
}) {
  const theme = useTheme();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [choicesOpen, setChoicesOpen] = useState(false);
  const [draft, setDraft] = useState<Date>(() => fromYmd(value));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function commit(next: string | null) {
    setSaving(true);
    setError(null);
    try {
      await onChange(next);
      setSheetOpen(false);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  function openPicker() {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: fromYmd(value),
        mode: "date",
        onChange: (event, next) => {
          if (event.type === "set" && next) void onChange(toYmd(next));
        },
      });
      return;
    }
    setDraft(fromYmd(value));
    setError(null);
    setSheetOpen(true);
  }

  return (
    <>
      <NavRow
        icon={icon}
        label={label}
        detail={formatEventDate(value) ?? emptyText}
        onPress={() => {
          // Android's dialog has no way to remove a date, so ask first.
          if (Platform.OS === "android" && value && clearable) setChoicesOpen(true);
          else openPicker();
        }}
      />
      <ChoiceSheet
        visible={choicesOpen}
        onClose={() => setChoicesOpen(false)}
        title={label}
        choices={[
          { label: "Change date", onPress: openPicker },
          { label: "Remove date", destructive: true, onPress: () => void onChange(null) },
        ]}
      />
      <EditSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={label}
        onSave={() => void commit(toYmd(draft))}
        saving={saving}
        error={error}
        secondary={value && clearable ? { label: "Remove date", onPress: () => void commit(null) } : undefined}
      >
        <View style={{ alignItems: "center" }}>
          <DateTimePicker
            value={draft}
            mode="date"
            display="inline"
            accentColor={theme.tint}
            themeVariant={theme.dark ? "dark" : "light"}
            onChange={(_, next) => {
              if (next) setDraft(next);
            }}
          />
        </View>
      </EditSheet>
    </>
  );
}
