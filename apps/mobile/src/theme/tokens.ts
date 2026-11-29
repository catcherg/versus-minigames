// The app's visual tokens. One place for colour, type, spacing and corner sizes, so a screen
// never carries its own hex value. The idea behind them is a fight card: my corner is
// ultramarine, my opponent's is signal red, and coins are marigold.

export const colors = {
  /** Screen background. */
  paper: '#F1EFF8',
  /** Cards, fields and rows that sit on the paper. */
  surface: '#FFFFFF',
  ink: '#15112E',
  inkSoft: '#5F5A7A',
  line: '#E0DCEC',

  /** My corner, and every primary action. */
  you: '#4330E8',
  youTint: '#E7E4FD',
  /** The opponent's corner. Fills only: as text on paper it is too light, use `rivalText`. */
  rival: '#F0443A',
  rivalText: '#C4281F',
  rivalTint: '#FDE7E5',

  coin: '#FFB61E',
  coinDeep: '#8A5A00',
  coinTint: '#FFF1CF',

  gain: '#0E7C55',

  onDark: '#FFFFFF',
  onDarkSoft: 'rgba(255,255,255,0.74)',
} as const;

/**
 * iOS system faces (the app is iOS only, and tab icons and fonts wait for task 9.2 before any
 * font file ships). The display face is for titles, scores and coin amounts; everything else
 * is the system font.
 */
export const fonts = {
  display: 'AvenirNextCondensed-HeavyItalic',
  displayUpright: 'AvenirNextCondensed-Heavy',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 10, md: 14, lg: 20, pill: 999 } as const;
