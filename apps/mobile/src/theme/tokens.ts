// The app's visual tokens. One place for colour, type, spacing and corner sizes, so a screen
// never carries its own hex value. The idea behind them is a fight card: my corner is
// ultramarine, my opponent's is signal red, and coins are marigold.
import { type ColorValue, DynamicColorIOS } from 'react-native';

const light = {
  /** Screen background. */
  paper: '#F1EFF8',
  /** Cards, fields and rows that sit on the paper. */
  surface: '#FFFFFF',
  /** The balance panel. */
  panel: '#15112E',
  ink: '#15112E',
  inkSoft: '#5F5A7A',
  line: '#E0DCEC',
  placeholder: '#9A96B0',

  /** My corner as a fill, and every primary action. White text sits on it. */
  you: '#4330E8',
  youDeep: '#2E1FB8',
  /** My colour as text or an outline on paper or a surface. */
  youText: '#4330E8',
  youTint: '#E7E4FD',
  /** The opponent's corner. Fills only: as text use `rivalText`. */
  rival: '#F0443A',
  rivalText: '#C4281F',

  coin: '#FFB61E',
  coinDeep: '#8A5A00',

  gain: '#0E7C55',

  onDark: '#FFFFFF',
  onDarkSoft: 'rgba(255,255,255,0.74)',
} as const;

export type ColorName = keyof typeof light;

const dark: Record<ColorName, string> = {
  paper: '#0E0B20',
  surface: '#1A1635',
  panel: '#231D4A',
  ink: '#F4F2FF',
  inkSoft: '#ABA6C8',
  line: '#322C57',
  placeholder: '#77729A',

  you: '#4E3BF2',
  youDeep: '#3626C4',
  youText: '#A195FF',
  youTint: '#2A2364',
  rival: '#F0443A',
  rivalText: '#FF8279',

  coin: '#FFB61E',
  coinDeep: '#8A5A00',

  gain: '#45CF9C',

  onDark: '#FFFFFF',
  onDarkSoft: 'rgba(255,255,255,0.74)',
};

/**
 * A dartboard looks the same in both appearances, and Skia needs plain strings. Singles are
 * dark and pale by turns; trebles and doubles are red and green by turns.
 */
export const dartboard = {
  backdrop: '#0B0918',
  dark: '#1D1A2B',
  pale: '#F3E7CB',
  red: '#DC3B30',
  green: '#1E8C57',
  wire: '#8F8AA6',
  number: '#F4F2FF',
} as const;

/** The raw values per appearance, for the few places that need a plain string. */
export const palette = { light, dark } as const;

/**
 * Colours that follow the phone's light or dark appearance by themselves (the app is iOS only).
 * They work inside a static StyleSheet, so no screen reads the colour scheme.
 */
export const colors = Object.fromEntries(
  (Object.keys(light) as ColorName[]).map((name) => [
    name,
    DynamicColorIOS({ light: light[name], dark: dark[name] }),
  ]),
) as Record<ColorName, ColorValue>;

/**
 * The display face is Kanit ExtraBold Italic, loaded in the root layout. It is for titles,
 * scores and coin amounts only; labels, buttons and data stay on the system font.
 */
export const fonts = { display: 'Kanit_800ExtraBold_Italic' } as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 10, md: 14, lg: 20, pill: 999 } as const;
