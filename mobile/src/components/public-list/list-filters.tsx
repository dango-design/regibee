// The store and price filters and the sort on someone else's list, in a row
// under its search field. The website has a select menu for each
// (src/components/public-registry-grid.tsx); here each button opens a sheet
// of choices. The choices and the rules are the website's (@shared/list-filters).
//
// The sheet (ListFilterSheet) is drawn by the screen, outside the list's
// design, so it keeps Regibee's own colors like the screen's other sheets.

import { ScrollView } from "react-native";

import {
  LIST_SORTS,
  NO_FILTERS,
  PRICE_FILTERS,
  storeFilters,
  type FilterableItem,
  type ListFilters,
} from "@shared/list-filters";

import { ChoiceSheet } from "@/components/choice-sheet";
import { Button, CHIP_ROW } from "@/components/ui";
import { useTheme } from "@/lib/theme";

export type FilterKind = "store" | "price" | "sort";

const TITLES: Record<FilterKind, string> = { store: "Store", price: "Price", sort: "Sort by" };

type Choice = { value: string; label: string };

function choicesFor(kind: FilterKind, items: readonly FilterableItem[]): Choice[] {
  if (kind === "store") return storeFilters(items);
  return kind === "price" ? PRICE_FILTERS : LIST_SORTS;
}

/** One row that scrolls sideways, with a button per filter saying what's chosen. One that isn't on its first choice is tinted. */
export function ListFilterButtons({
  items,
  filters,
  onOpen,
}: {
  items: readonly FilterableItem[];
  filters: ListFilters;
  onOpen: (kind: FilterKind) => void;
}) {
  const theme = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" {...CHIP_ROW}>
      {(["store", "price", "sort"] as const).map((kind) => {
        const choices = choicesFor(kind, items);
        // No store filter unless the items come from two stores or more.
        if (choices.length === 0) return null;
        const label = (choices.find((choice) => choice.value === filters[kind]) ?? choices[0]).label;
        const active = filters[kind] !== NO_FILTERS[kind];
        return (
          <Button
            key={kind}
            title={label}
            icon="chevronDown"
            size="small"
            variant="secondary"
            colors={active ? { bg: theme.tintSoft, fg: theme.tint, border: theme.tint } : undefined}
            accessibilityLabel={`${TITLES[kind]}: ${label}`}
            onPress={() => onOpen(kind)}
          />
        );
      })}
    </ScrollView>
  );
}

/** The choices for one filter, as a sheet. `kind` stays set while it closes, so its choices don't vanish. */
export function ListFilterSheet({
  visible,
  kind,
  items,
  filters,
  onChange,
  onClose,
}: {
  visible: boolean;
  kind: FilterKind;
  items: readonly FilterableItem[];
  filters: ListFilters;
  onChange: (filters: ListFilters) => void;
  onClose: () => void;
}) {
  return (
    <ChoiceSheet
      visible={visible}
      onClose={onClose}
      title={TITLES[kind]}
      choices={choicesFor(kind, items).map((choice) => ({
        key: choice.value,
        label: choice.label,
        selected: filters[kind] === choice.value,
        onPress: () => onChange({ ...filters, [kind]: choice.value }),
      }))}
    />
  );
}
