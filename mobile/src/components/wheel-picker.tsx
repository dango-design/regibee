// A wheel that scrolls through choices and stops on one, like the system's
// date picker, for a value with no year, such as a birthday's month or day.
// The middle row is the chosen one. A tap on another row picks it.
// Screen readers treat it as one adjustable control: swipe up or down to
// change it.

import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from "react-native";

import { haptic, Text } from "@/components/ui";
import { radius, useTheme } from "@/lib/theme";

const ROW = 40;
const VISIBLE = 5;
const PAD = ROW * Math.floor(VISIBLE / 2);

export interface WheelItem<T> {
  value: T;
  label: string;
}

export function WheelPicker<T>({
  items,
  value,
  onChange,
  accessibilityLabel,
  flex = 1,
}: {
  items: WheelItem<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Such as "Month". */
  accessibilityLabel: string;
  flex?: number;
}) {
  const theme = useTheme();
  const scroll = useRef<ScrollViewInstance>(null);
  const selectedIndex = Math.max(
    0,
    items.findIndex((item) => item.value === value),
  );
  // The row in the middle while the wheel moves, for its look and a tick.
  // Null while it's still.
  const [moving, setMoving] = useState<number | null>(null);
  const middle = moving ?? selectedIndex;
  const lastTick = useRef(selectedIndex);

  // When the value changes from outside, such as a day that the new month
  // doesn't have, move the wheel to it.
  useEffect(() => {
    scroll.current?.scrollTo({ y: selectedIndex * ROW, animated: true });
    lastTick.current = selectedIndex;
  }, [selectedIndex, items.length]);

  const indexAt = (y: number) => Math.min(items.length - 1, Math.max(0, Math.round(y / ROW)));

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = indexAt(e.nativeEvent.contentOffset.y);
    if (index !== lastTick.current) {
      lastTick.current = index;
      setMoving(index);
      haptic();
    }
  };

  const settle = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = indexAt(e.nativeEvent.contentOffset.y);
    setMoving(null);
    if (items[index] && items[index].value !== value) onChange(items[index].value);
  };

  const step = (by: number) => {
    const next = items[selectedIndex + by];
    if (next) onChange(next.value);
  };

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ text: items[selectedIndex]?.label }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => step(e.nativeEvent.actionName === "increment" ? 1 : -1)}
      style={{ flex, height: ROW * VISIBLE }}
    >
      <View pointerEvents="none" style={[styles.band, { backgroundColor: theme.surfaceAlt }]} />
      <ScrollView
        ref={scroll}
        showsVerticalScrollIndicator={false}
        snapToInterval={ROW}
        decelerationRate="fast"
        contentOffset={{ x: 0, y: selectedIndex * ROW }}
        contentContainerStyle={{ paddingVertical: PAD }}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onMomentumScrollEnd={settle}
        // Android stops without momentum when the finger lifts slowly.
        onScrollEndDrag={(e) => {
          if (!e.nativeEvent.velocity?.y) settle(e);
        }}
        nestedScrollEnabled
      >
        {items.map((item, index) => {
          const distance = Math.abs(index - middle);
          return (
            <Pressable
              key={String(item.value)}
              importantForAccessibility="no"
              onPress={() => {
                if (item.value !== value) onChange(item.value);
              }}
              style={styles.row}
            >
              <Text
                variant="body"
                style={{
                  color: distance === 0 ? theme.text : theme.textTertiary,
                  fontWeight: distance === 0 ? "600" : "400",
                  opacity: distance > 1 ? 0.5 : 1,
                }}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  band: { position: "absolute", left: 0, right: 0, top: PAD, height: ROW, borderRadius: radius.sm },
  row: { height: ROW, alignItems: "center", justifyContent: "center" },
});
