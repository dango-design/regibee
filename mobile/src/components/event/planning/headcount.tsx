// Offers to change a ready-made plan's amounts once the guests coming are no
// longer the number it was made for, as the website's HeadcountNotice does
// (src/components/event-planning/shared.tsx).

import { View } from "react-native";

import { Icon } from "@/components/icon";
import { Button, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

import { usePlan } from "./plan-context";

export function HeadcountNotice() {
  const theme = useTheme();
  const { ready, count } = usePlan();
  const next = ready?.choices ? ready.kind.resize(ready.choices, count) : null;
  if (!ready || !next) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: theme.accentSoft }}>
      <Icon name="people" size={18} color={theme.onAccentSoft} />
      <Text variant="subhead" style={{ flex: 1, minWidth: 160, color: theme.text }}>
        {next.coming} are coming. The plan is for {next.planned}.
      </Text>
      <Button title="Update the amounts" variant="secondary" size="small" onPress={() => ready.use(next.choices)} />
    </View>
  );
}
