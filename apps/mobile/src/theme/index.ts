import { StyleSheet, type TextStyle, useColorScheme } from 'react-native';

import { colors, dartboard, fonts, palette, radius, space } from './tokens';

export { colors, dartboard, fonts, radius, space };

/**
 * The plain colour values for the phone's current appearance. Only for native navigation
 * options: the stack header does not follow a dynamic colour.
 */
export function usePalette() {
  return palette[useColorScheme() === 'dark' ? 'dark' : 'light'];
}

/** Header options shared by every native stack. */
export function useStackHeader() {
  const p = usePalette();
  return {
    headerStyle: { backgroundColor: p.paper },
    headerShadowVisible: false,
    headerTintColor: p.youText,
    headerTitleStyle: { fontFamily: fonts.display, fontSize: 20, color: p.ink },
    contentStyle: { backgroundColor: p.paper },
  } as const;
}

/**
 * Text styles as plain objects, for spreading into a screen's own StyleSheet. Display styles pad
 * the right edge: the italic overhang is clipped otherwise.
 */
export const text = {
  hero: {
    fontFamily: fonts.display,
    fontSize: 52,
    lineHeight: 58,
    color: colors.ink,
    paddingRight: 6,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 34,
    lineHeight: 38,
    color: colors.ink,
    paddingRight: 4,
  },
  heading: { fontSize: 17, fontWeight: '700', color: colors.ink },
  body: { fontSize: 16, lineHeight: 23, color: colors.ink },
  bodySoft: { fontSize: 16, lineHeight: 23, color: colors.inkSoft },
  label: { fontSize: 16, fontWeight: '600', color: colors.ink },
  small: { fontSize: 14, lineHeight: 19, color: colors.inkSoft },
  error: { fontSize: 15, lineHeight: 20, color: colors.rivalText },
  ok: { fontSize: 15, lineHeight: 20, color: colors.gain },
  link: { fontSize: 16, fontWeight: '600', color: colors.youText },
} as const satisfies Record<string, TextStyle>;

/** The same text styles, ready for a `style` prop. */
export const type = StyleSheet.create(text);

/** Every text field. */
export const field = {
  minHeight: 54,
  borderWidth: 1.5,
  borderColor: colors.line,
  borderRadius: radius.md,
  paddingHorizontal: space.lg,
  paddingVertical: space.md,
  fontSize: 18,
  backgroundColor: colors.surface,
  color: colors.ink,
  // Explicit, because iOS reuses native text fields: without it a field can inherit the
  // code field's wide spacing from the verify screen.
  letterSpacing: 0,
} as const satisfies TextStyle;

/** Shared layout pieces. */
export const layout = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  scroll: { padding: space.xl, gap: space.lg },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.xl,
    gap: space.md,
    backgroundColor: colors.paper,
  },
  field,
});
