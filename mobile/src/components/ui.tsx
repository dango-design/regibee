// The app's building blocks, styled with Regibee's colors and fonts.

import * as Haptics from "expo-haptics";
import { forwardRef, useId, useImperativeHandle, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text as RNText,
  TextInput as RNTextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputInstance,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";

import { Icon, type IconName } from "@/components/icon";
import { fonts, radius, spacing, useTheme } from "@/lib/theme";

export function haptic(kind: "tap" | "success" | "warning" = "tap") {
  if (Platform.OS === "web") return;
  if (kind === "success") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  else if (kind === "warning") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  else Haptics.selectionAsync();
}

type TextVariant = "display" | "title" | "headline" | "body" | "callout" | "subhead" | "footnote" | "caption";

const textStyles: Record<TextVariant, TextStyle> = {
  display: { fontFamily: fonts.displayHeavy, fontSize: 32, lineHeight: 38, letterSpacing: -0.5 },
  title: { fontFamily: fonts.display, fontSize: 22, lineHeight: 28, letterSpacing: -0.2 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: "600" },
  body: { fontSize: 17, lineHeight: 23 },
  callout: { fontSize: 16, lineHeight: 21 },
  subhead: { fontSize: 15, lineHeight: 20 },
  footnote: { fontSize: 13, lineHeight: 18 },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: "500" },
};

export function Text({
  variant = "body",
  tone = "primary",
  style,
  ...props
}: TextProps & { variant?: TextVariant; tone?: "primary" | "secondary" | "tertiary" | "tint" | "danger" | "success" }) {
  const theme = useTheme();
  const color = {
    primary: theme.text,
    secondary: theme.textSecondary,
    tertiary: theme.textTertiary,
    tint: theme.tint,
    danger: theme.danger,
    success: theme.success,
  }[tone];
  return <RNText {...props} style={[textStyles[variant], { color }, style]} />;
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export function Button({
  title,
  onPress,
  variant = "primary",
  icon,
  loading,
  disabled,
  size = "large",
  style,
  accessibilityLabel,
  colors: custom,
}: {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  size?: "large" | "medium" | "small";
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  /** Colors of its own, in place of the variant's, such as an invitation's accent. */
  colors?: { bg: string; fg: string; border: string };
}) {
  const theme = useTheme();
  const colors = custom ?? {
    primary: { bg: theme.solid, fg: theme.onSolid, border: theme.solid },
    secondary: { bg: theme.surface, fg: theme.text, border: theme.border },
    ghost: { bg: "transparent", fg: theme.tint, border: "transparent" },
    danger: { bg: theme.dangerSoft, fg: theme.danger, border: theme.dangerSoft },
  }[variant];
  const height = { large: 52, medium: 44, small: 36 }[size];
  const inactive = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: Boolean(inactive), busy: Boolean(loading) }}
      disabled={inactive}
      onPress={() => {
        haptic();
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.button,
        {
          height,
          backgroundColor: colors.bg,
          borderColor: colors.border,
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
          paddingHorizontal: size === "small" ? spacing.md : spacing.lg,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors.fg} />
      ) : (
        <>
          {icon ? <Icon name={icon} size={size === "small" ? 15 : 18} color={colors.fg} weight="semibold" /> : null}
          <RNText style={[styles.buttonText, { color: colors.fg, fontSize: size === "small" ? 15 : 17 }]}>{title}</RNText>
        </>
      )}
    </Pressable>
  );
}

/**
 * How far past its edges a control of this size answers a tap, so the area
 * that answers is at least 44pt each way (Apple's and Google's smallest tap
 * target), while it looks as big as it is.
 */
export function hitSlopFor(width: number, height = width) {
  const x = Math.max(0, Math.ceil((MIN_TAP - width) / 2));
  const y = Math.max(0, Math.ceil((MIN_TAP - height) / 2));
  return { top: y, bottom: y, left: x, right: x };
}

const MIN_TAP = 44;

export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  color,
  size = 22,
}: {
  icon: IconName;
  onPress: () => void;
  accessibilityLabel: string;
  color?: string;
  size?: number;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      // At least 10pt past the edges, as before, and 44pt in all for a small icon.
      hitSlop={Math.max(10, hitSlopFor(size + 12).top)}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => ({ padding: 6, opacity: pressed ? 0.5 : 1 })}
    >
      <Icon name={icon} size={size} color={color ?? theme.tint} />
    </Pressable>
  );
}

export function Card({ children, style, ...props }: { children: ReactNode; style?: StyleProp<ViewStyle> } & PressableProps) {
  const theme = useTheme();
  const body = [styles.card, { backgroundColor: theme.surface, borderColor: theme.border }, style];
  if (!props.onPress) return <View style={body}>{children}</View>;
  return (
    <Pressable {...props} style={({ pressed }) => [body, pressed ? { opacity: 0.85, transform: [{ scale: 0.99 }] } : null]}>
      {children}
    </Pressable>
  );
}

export function Pill({
  label,
  tone = "neutral",
  icon,
}: {
  label: string;
  /** "surface" is the neutral pill for a row already shaded surfaceAlt, where the neutral grey wouldn't show. */
  tone?: "neutral" | "surface" | "tint" | "accent" | "success" | "danger";
  icon?: IconName;
}) {
  const theme = useTheme();
  const colors = {
    neutral: { bg: theme.surfaceAlt, fg: theme.textSecondary },
    surface: { bg: theme.surface, fg: theme.textSecondary },
    tint: { bg: theme.tintSoft, fg: theme.tint },
    accent: { bg: theme.accentSoft, fg: theme.onAccentSoft },
    success: { bg: theme.successSoft, fg: theme.success },
    danger: { bg: theme.dangerSoft, fg: theme.danger },
  }[tone];
  return (
    <View style={[styles.pill, { backgroundColor: colors.bg }]}>
      {icon ? <Icon name={icon} size={11} color={colors.fg} weight="bold" /> : null}
      <RNText style={[styles.pillText, { color: colors.fg }]}>{label}</RNText>
    </View>
  );
}

/**
 * A pill that filters what's shown, such as "Still wanted" on Saved or a
 * category on a list. The one that's on has a soft tint, not the solid teal of
 * a main button, so it doesn't read as a button to press. A count shows after
 * the label in a small badge, the same on every screen, as the website's
 * Saved tab shows it.
 *
 * For a single choice someone rarely changes, use a row that opens a
 * ChoiceSheet instead. For a label that's been added to something, use Tag.
 * For something that happens when tapped, use Button.
 */
export function Chip({
  label,
  selected,
  onPress,
  icon,
  count,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** Shown before the label. */
  icon?: IconName;
  /** How many things the filter shows, in a badge after the label. */
  count?: number;
}) {
  const theme = useTheme();
  const fg = selected ? theme.tint : theme.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={count === undefined ? label : `${label}, ${count}`}
      accessibilityState={{ selected }}
      // 36pt tall to look at, 44pt to tap. Chips are always wider than 44pt,
      // so the tap area grows only up and down, not into the next chip.
      hitSlop={{ top: (MIN_TAP - CHIP_HEIGHT) / 2, bottom: (MIN_TAP - CHIP_HEIGHT) / 2 }}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? theme.tintSoft : theme.surface,
          borderColor: selected ? theme.tint : theme.border,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      {icon ? <Icon name={icon} size={15} color={theme.tint} /> : null}
      <RNText style={{ color: fg, fontSize: 15, fontWeight: selected ? "600" : "500" }}>{label}</RNText>
      {count === undefined ? null : (
        <View style={[styles.chipCount, { backgroundColor: selected ? theme.surface : theme.surfaceAlt }]}>
          <RNText style={[styles.chipCountText, { color: selected ? theme.tint : theme.textSecondary }]}>{count}</RNText>
        </View>
      )}
    </Pressable>
  );
}

const CHIP_HEIGHT = 36;

/**
 * Props for a sideways ScrollView of chips. A scroll view cuts off taps at its
 * edges, so it gets room above and below for the chips' 44pt tap area, and a
 * negative margin so it takes no more space than before.
 * Use as `<ScrollView horizontal {...CHIP_ROW}>`.
 */
export const CHIP_ROW = {
  style: { marginVertical: -(MIN_TAP - CHIP_HEIGHT) / 2 },
  contentContainerStyle: { gap: spacing.sm, paddingVertical: (MIN_TAP - CHIP_HEIGHT) / 2 },
} satisfies { style: ViewStyle; contentContainerStyle: ViewStyle };

/**
 * A label that's been added to something, such as a guest's tag or a thing
 * someone likes. With `onRemove` it has an X, which answers taps over 44pt
 * though it looks small. The website's guest tags look the same
 * (src/components/guest-tags.tsx).
 */
export function Tag({
  label,
  icon,
  onRemove,
  removeLabel,
  removing,
}: {
  label: string;
  /** Shown before the label, such as "tag" for a guest's tag. */
  icon?: IconName;
  onRemove?: () => void;
  /** What screen readers call the X. Defaults to "Remove" and the label. */
  removeLabel?: string;
  /** While the removal is saving. */
  removing?: boolean;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.tag,
        { backgroundColor: theme.surfaceAlt, borderColor: theme.border, paddingRight: onRemove ? 2 : 8, opacity: removing ? 0.5 : 1 },
      ]}
    >
      {icon ? <Icon name={icon} size={12} color={theme.textTertiary} /> : null}
      <RNText style={[styles.tagText, { color: theme.textSecondary }]} numberOfLines={1}>
        {label}
      </RNText>
      {onRemove ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={removeLabel ?? `Remove ${label}`}
          disabled={removing}
          hitSlop={hitSlopFor(TAG_REMOVE)}
          onPress={() => {
            haptic();
            onRemove();
          }}
          style={({ pressed }) => [styles.tagRemove, { opacity: pressed ? 0.5 : 1 }]}
        >
          <Icon name="close" size={11} color={theme.textTertiary} weight="bold" />
        </Pressable>
      ) : null}
    </View>
  );
}

const TAG_REMOVE = 22;

/**
 * The app has three heading levels, and only three:
 *
 * - A screen's or a card's title: `Text variant="title"`, in the display font.
 * - A group heading, over a group of rows or fields: GroupHeading, 17pt semibold.
 * - A field label, over one field or one control: FieldLabel, 13pt grey.
 *
 * A group heading must never look like a field label, or people can't tell
 * which fields a setting under it covers.
 */
export function GroupHeading({
  children,
  trailing,
  style,
}: {
  children: ReactNode;
  /** Beside the heading, at the right, such as a "Who sees this" button. */
  trailing?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const heading = (
    <Text variant="headline" accessibilityRole="header" style={trailing ? { flex: 1 } : undefined}>
      {children}
    </Text>
  );
  if (!trailing) return <View style={style}>{heading}</View>;
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap: spacing.sm }, style]}>
      {heading}
      {trailing}
    </View>
  );
}

/** The label over one field or control. See GroupHeading for the other levels. */
export function FieldLabel({
  children,
  style,
  readWithField = false,
}: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
  /** The field below has this name too, so screen readers skip the text and don't say it twice. */
  readWithField?: boolean;
}) {
  return (
    <Text
      variant="footnote"
      tone="secondary"
      accessibilityElementsHidden={readWithField}
      importantForAccessibility={readWithField ? "no" : "auto"}
      style={[{ fontWeight: "600" }, style]}
    >
      {children}
    </Text>
  );
}

/**
 * React Native's text input, for a box that isn't a Field. Give it an
 * `accessibilityLabel`. Use this one, not React Native's, so Android reads it.
 *
 * TalkBack skips a field's own label while the field shows text, even a
 * placeholder, and says only "you@example.com, edit box". It does read the label
 * of a view that names the field, so then the field is set to name itself:
 * "you@example.com, edit box for Email". A field with nothing in it, or with a
 * password, is read by its label already, and would say it twice.
 */
export const TextInput = forwardRef<TextInputInstance, TextInputProps>(function TextInput(props, ref) {
  const id = useId();
  const { accessibilityLabel, placeholder, secureTextEntry, value } = props;
  const shown = (secureTextEntry ? null : value) || placeholder;
  const namesItself = Platform.OS === "android" && accessibilityLabel && shown && shown !== accessibilityLabel;
  return <RNTextInput ref={ref} id={id} accessibilityLabelledBy={namesItself ? id : undefined} {...props} />;
});

/**
 * A text field. Screen readers call it by its `label`. A field without one, such
 * as a search box, needs an `accessibilityLabel`: a placeholder isn't a name,
 * and it goes away once someone types.
 */
export const Field = forwardRef<
  TextInputInstance,
  TextInputProps & { label?: string; hint?: string; error?: string | null; leading?: ReactNode; trailing?: ReactNode }
>(function Field(
  { label, hint, error, leading, trailing, style, autoFocus = false, onLayout, accessibilityLabel = label, accessibilityHint, ...props },
  ref,
) {
  const theme = useTheme();
  // On Android, autoFocus takes focus before the field has a place on the
  // screen, so the page jumps to its top. Closing the keyboard goes back
  // there. Taking focus once the field is laid out leaves the page alone.
  const focusOnLayout = useRef(autoFocus && Platform.OS === "android");
  const input = useRef<TextInputInstance>(null);
  useImperativeHandle(ref, () => input.current!, []);
  return (
    <View style={{ gap: 6 }}>
      {label ? <FieldLabel readWithField>{label}</FieldLabel> : null}
      <View
        style={[
          styles.field,
          { backgroundColor: theme.surface, borderColor: error ? theme.danger : theme.border },
          props.multiline ? { minHeight: 88, alignItems: "flex-start", paddingVertical: 12 } : null,
        ]}
      >
        {leading}
        <TextInput
          ref={input}
          accessibilityLabel={accessibilityLabel}
          accessibilityHint={accessibilityHint ?? (error || hint)}
          placeholderTextColor={theme.placeholder}
          selectionColor={theme.tint}
          autoFocus={autoFocus && Platform.OS !== "android"}
          onLayout={(event) => {
            onLayout?.(event);
            if (!focusOnLayout.current) return;
            focusOnLayout.current = false;
            input.current?.focus();
          }}
          {...props}
          style={[{ flex: 1, color: theme.text, fontSize: 17, paddingVertical: 0 }, props.multiline ? { textAlignVertical: "top" } : null, style]}
        />
        {trailing}
      </View>
      {error ? (
        <Text variant="footnote" tone="danger">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="footnote" tone="tertiary">
          {hint}
        </Text>
      ) : null}
    </View>
  );
});

export function SwitchRow({
  label,
  description,
  value,
  onValueChange,
  icon,
  leading,
  disabled,
}: {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  icon?: IconName;
  /** Drawn in place of the icon, such as a list's swatch (ListSwatch). */
  leading?: ReactNode;
  /** While it's loading or saving. */
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => {
        haptic();
        onValueChange(!value);
      }}
      style={styles.row}
    >
      {leading ?? (icon ? <Icon name={icon} size={20} color={theme.tint} /> : null)}
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="callout">{label}</Text>
        {description ? (
          <Text variant="footnote" tone="tertiary">
            {description}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={(next) => {
          haptic();
          onValueChange(next);
        }}
        trackColor={{ true: theme.tint, false: theme.border }}
        thumbColor={Platform.OS === "android" ? theme.surface : undefined}
      />
    </Pressable>
  );
}

/**
 * A whole number with − and + buttons. Tapping the number opens the number pad
 * to type one instead, for a big count. A typed number is kept between `min`
 * and `max`; clearing it puts the last number back.
 */
export function Stepper({
  value,
  onChange,
  min = 1,
  max = 99,
  label = "How many",
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  /** What screen readers call the number. */
  label?: string;
}) {
  const theme = useTheme();
  // What's typed while the number pad is open. Null shows the value.
  const [typed, setTyped] = useState<string | null>(null);
  const clamp = (next: number) => Math.min(max, Math.max(min, next));
  const step = (delta: number) => {
    setTyped(null);
    const next = clamp(value + delta);
    if (next !== value) {
      haptic();
      onChange(next);
    }
  };
  const commit = () => {
    if (typed === null) return;
    const parsed = parseInt(typed, 10);
    setTyped(null);
    if (Number.isNaN(parsed)) return;
    const next = clamp(parsed);
    if (next !== value) onChange(next);
  };
  return (
    <View style={[styles.stepper, { borderColor: theme.border, backgroundColor: theme.surface }]}>
      <Pressable accessibilityLabel="Fewer" accessibilityRole="button" onPress={() => step(-1)} hitSlop={6} style={styles.stepperButton}>
        <Icon name="minus" size={16} color={value <= min ? theme.placeholder : theme.tint} weight="bold" />
      </Pressable>
      <TextInput
        accessibilityLabel={label}
        value={typed ?? String(value)}
        onChangeText={(text) => setTyped(text.replace(/[^0-9]/g, "").slice(0, String(max).length))}
        onFocus={() => setTyped(String(value))}
        onBlur={commit}
        onSubmitEditing={commit}
        keyboardType="number-pad"
        returnKeyType="done"
        selectTextOnFocus
        maxLength={String(max).length}
        style={{ color: theme.text, fontSize: 17, fontWeight: "600", minWidth: 36, paddingVertical: 0, paddingHorizontal: 2, textAlign: "center" }}
      />
      <Pressable accessibilityLabel="More" accessibilityRole="button" onPress={() => step(1)} hitSlop={6} style={styles.stepperButton}>
        <Icon name="add" size={16} color={value >= max ? theme.placeholder : theme.tint} weight="bold" />
      </Pressable>
    </View>
  );
}

export function Section({ title, children, footer }: { title?: string; children: ReactNode; footer?: string }) {
  const theme = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      {/* A group heading, not a small grey label, so it doesn't look like a field's label. */}
      {title ? <GroupHeading style={{ marginLeft: 4 }}>{title}</GroupHeading> : null}
      <View style={[styles.section, { backgroundColor: theme.surface, borderColor: theme.border }]}>{children}</View>
      {footer ? (
        <Text variant="footnote" tone="tertiary" style={{ marginLeft: 4 }}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

export function Divider({ inset = 0 }: { inset?: number }) {
  const theme = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.border, marginLeft: inset }} />;
}

export function ProgressBar({ value, color }: { value: number; color?: string }) {
  const theme = useTheme();
  const clamped = Math.max(0, Math.min(1, value));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={{ height: 6, borderRadius: 3, backgroundColor: theme.surfaceAlt, overflow: "hidden" }}
    >
      <View style={{ width: `${clamped * 100}%`, height: "100%", borderRadius: 3, backgroundColor: color ?? theme.solid }} />
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  action,
}: {
  icon: IconName;
  title: string;
  message?: string;
  action?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: theme.accentSoft }]}>
        <Icon name={icon} size={30} color={theme.onAccentSoft} />
      </View>
      <Text variant="title" style={{ textAlign: "center" }}>
        {title}
      </Text>
      {message ? (
        <Text variant="callout" tone="secondary" style={{ textAlign: "center", maxWidth: 320 }}>
          {message}
        </Text>
      ) : null}
      {action ? <View style={{ marginTop: spacing.sm, alignSelf: "stretch", alignItems: "center" }}>{action}</View> : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <EmptyState
      icon="error"
      title="Couldn't load this"
      message={message}
      action={onRetry ? <Button title="Try again" icon="refresh" variant="secondary" onPress={onRetry} size="medium" /> : null}
    />
  );
}

export function LoadingState() {
  const theme = useTheme();
  return (
    <View style={styles.empty}>
      <ActivityIndicator color={theme.tint} />
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  buttonText: { fontWeight: "600" },
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
    gap: spacing.md,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    alignSelf: "flex-start",
  },
  pillText: { fontSize: 12, fontWeight: "600" },
  chip: {
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 14,
    height: CHIP_HEIGHT,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  chipCount: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" },
  chipCountText: { fontSize: 12, fontWeight: "600", fontVariant: ["tabular-nums"] },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingLeft: 8,
    minHeight: 24,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    alignSelf: "flex-start",
    maxWidth: "100%",
  },
  tagText: { fontSize: 13, fontWeight: "500", flexShrink: 1 },
  tagRemove: { width: TAG_REMOVE, height: TAG_REMOVE, alignItems: "center", justifyContent: "center" },
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 50,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 52,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: radius.pill,
    height: 40,
  },
  stepperButton: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  section: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    padding: spacing.xxl,
    minHeight: 280,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
});
