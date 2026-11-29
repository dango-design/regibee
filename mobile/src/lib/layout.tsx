// Layouts for wide screens: iPads, Android tablets, and the app's window when
// it shares an iPad's screen with another app. A phone looks the same as
// before.
//
// Two rules cover every screen:
// - A page's content stays in a column in the middle of the screen, no wider
//   than PAGE_WIDTH (rows, forms and text) or WIDE_PAGE_WIDTH (pages of cards).
//   Use pageContent() on a scroll view's content. Colored bands at the top of a page
//   still reach both edges.
// - Cards sit side by side in a Grid when there's room for two or more.
//
// Both read the width the content actually gets, not the screen's, so a
// screen opened as a sheet on an iPad, which is narrower than the screen,
// gets the phone layout or fewer columns.

import { Children, cloneElement, isValidElement, useState, type ReactElement, type ReactNode } from "react";
import { useWindowDimensions, View, type StyleProp, type ViewStyle } from "react-native";

import { spacing } from "@/lib/theme";

/** The widest a page of rows, forms and text gets, padding included. Longer lines get hard to read. */
export const PAGE_WIDTH = 760 + spacing.lg * 2;

/** The widest a page of cards in columns gets, padding included. */
export const WIDE_PAGE_WIDTH = 1180 + spacing.lg * 2;

/**
 * A scroll view's content style, kept in a column in the middle of a wide
 * screen. On a phone it's the style as given.
 */
export function pageContent(style: ViewStyle, maxWidth: number = PAGE_WIDTH): ViewStyle {
  return { ...style, width: "100%", maxWidth, alignSelf: "center" };
}

/**
 * One block in a page that's otherwise full width, such as a row under a
 * colored band: the same column as pageContent(), with the page's side
 * padding unless `padded` is false.
 */
export function column(maxWidth: number = PAGE_WIDTH, padded = true): ViewStyle {
  return { width: "100%", maxWidth, alignSelf: "center", ...(padded ? { paddingHorizontal: spacing.lg } : null) };
}

/**
 * The side padding that lines a full-width row up with the page's column,
 * such as chips that scroll sideways from one edge of the screen to the
 * other. Reads the window, so use it only on full-screen pages.
 */
export function useColumnInset(maxWidth: number = PAGE_WIDTH): number {
  const { width } = useWindowDimensions();
  return Math.max(spacing.lg, (width - maxWidth) / 2 + spacing.lg);
}

/**
 * Lays its children out in columns, as many as fit at `minColumnWidth` each,
 * up to `maxColumns`. With room for only one, they stack as before.
 *
 * Each child gets `style={{ flexGrow: 1 }}` added, so cards in the same row
 * are the same height. A card that should match its neighbours passes its
 * `style` on to its outer view.
 */
export function Grid({
  children,
  minColumnWidth = 320,
  maxColumns = 3,
  gap = spacing.md,
  pageWidth = PAGE_WIDTH,
  style,
}: {
  children: ReactNode;
  minColumnWidth?: number;
  maxColumns?: number;
  gap?: number;
  /** The page's widest, as given to pageContent(). Only used for the first guess at the width. */
  pageWidth?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const window = useWindowDimensions();
  // Until it's laid out, guess from the window: right for a full-screen page,
  // and corrected straight after for a sheet.
  const [width, setWidth] = useState<number | null>(null);
  const available = width ?? Math.min(window.width, pageWidth) - spacing.lg * 2;
  const columns = columnCount(available, minColumnWidth, maxColumns, gap);

  const items = Children.toArray(children).filter(isValidElement) as ReactElement<{ style?: StyleProp<ViewStyle> }>[];
  const stretched = items.map((child) => cloneElement(child, { style: [child.props.style, { flexGrow: 1 }] }));

  const onLayout = (e: { nativeEvent: { layout: { width: number } } }) => {
    const next = Math.round(e.nativeEvent.layout.width);
    if (next !== width) setWidth(next);
  };

  if (columns === 1) {
    return (
      <View onLayout={onLayout} style={[{ gap }, style]}>
        {stretched}
      </View>
    );
  }

  const rows: ReactElement[][] = [];
  for (let i = 0; i < stretched.length; i += columns) rows.push(stretched.slice(i, i + columns));
  return (
    <View onLayout={onLayout} style={[{ gap }, style]}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: "row", gap }}>
          {row.map((child, c) => (
            <View key={child.key ?? c} style={{ flex: 1, minWidth: 0 }}>
              {child}
            </View>
          ))}
          {/* Empty cells keep a short last row's cards the same width as the rest. */}
          {Array.from({ length: columns - row.length }, (_, i) => (
            <View key={`empty-${i}`} style={{ flex: 1 }} />
          ))}
        </View>
      ))}
    </View>
  );
}

/** How many columns of at least `min` points, `gap` apart, fit in `width`. */
export function columnCount(width: number, min: number, max: number, gap: number): number {
  return Math.max(1, Math.min(max, Math.floor((width + gap) / (min + gap))));
}

/**
 * Whether there's room for two columns side by side, such as a page and a
 * sidebar. Reads the window, so use it only on full-screen pages.
 */
export function useWideWindow(minWidth = 1000): boolean {
  return useWindowDimensions().width >= minWidth;
}
