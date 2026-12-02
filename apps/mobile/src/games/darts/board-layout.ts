// Pure module: no React Native or Expo imports, so Vitest can run it in Node.
// Maps between the board (mm, origin at the bull, +y up) and the screen (points, +y down).
import { BOARD, DARTS, SECTORS } from '@versus/game-core';

export type BoardLayout = { centerX: number; centerY: number; ptPerMm: number };
type Point = { x: number; y: number };

/** The radius drawn, in mm: the scoring board plus the ring of numbers. */
export const DRAWN_RADIUS_MM = 204;
/** Where the numbers sit. */
export const NUMBER_RADIUS_MM = 187;

/** Centres the board in the space given and fits the number ring inside it. */
export function boardLayout(width: number, height: number): BoardLayout {
  return {
    centerX: width / 2,
    centerY: height / 2,
    ptPerMm: Math.min(width, height) / 2 / DRAWN_RADIUS_MM,
  };
}

export function toScreen(layout: BoardLayout, x: number, y: number): Point {
  return { x: layout.centerX + x * layout.ptPerMm, y: layout.centerY - y * layout.ptPerMm };
}

export function toBoard(layout: BoardLayout, ptX: number, ptY: number): Point {
  return {
    x: (ptX - layout.centerX) / layout.ptPerMm,
    y: (layout.centerY - ptY) / layout.ptPerMm,
  };
}

/**
 * An aim the server accepts: rounded to 0.1 mm and pulled just inside the 200 mm limit, so
 * rounding can never push it over.
 */
export function clampAim(x: number, y: number): Point {
  const limit = DARTS.MAX_AIM_MM - 0.2;
  const r = Math.hypot(x, y);
  const k = r > limit ? limit / r : 1;
  return { x: Math.round(x * k * 10) / 10 + 0, y: Math.round(y * k * 10) / 10 + 0 };
}

/** A point at `radiusMm`, `degrees` clockwise from straight up, on the screen. */
function polar(layout: BoardLayout, radiusMm: number, degrees: number): Point {
  const rad = (degrees * Math.PI) / 180;
  return toScreen(layout, radiusMm * Math.sin(rad), radiusMm * Math.cos(rad));
}

const n = (value: number) => value.toFixed(2);

/** The SVG path of one sector's band between two radii. */
export function wedgePath(layout: BoardLayout, sector: number, innerMm: number, outerMm: number) {
  const from = sector * 18 - 9;
  const to = sector * 18 + 9;
  const [a, b] = [polar(layout, outerMm, from), polar(layout, outerMm, to)];
  const [c, d] = [polar(layout, innerMm, to), polar(layout, innerMm, from)];
  const [ro, ri] = [outerMm * layout.ptPerMm, innerMm * layout.ptPerMm];
  return (
    `M ${n(a.x)} ${n(a.y)} A ${n(ro)} ${n(ro)} 0 0 1 ${n(b.x)} ${n(b.y)} ` +
    `L ${n(c.x)} ${n(c.y)} A ${n(ri)} ${n(ri)} 0 0 0 ${n(d.x)} ${n(d.y)} Z`
  );
}

export type Band = 'single' | 'ring';
/** Every coloured piece of the board outside the bulls: 20 sectors, four bands each. */
export function boardWedges(layout: BoardLayout): { path: string; band: Band; odd: boolean }[] {
  const bands: [number, number, Band][] = [
    [BOARD.OUTER_BULL, BOARD.TREBLE_INNER, 'single'],
    [BOARD.TREBLE_INNER, BOARD.TREBLE_OUTER, 'ring'],
    [BOARD.TREBLE_OUTER, BOARD.DOUBLE_INNER, 'single'],
    [BOARD.DOUBLE_INNER, BOARD.DOUBLE_OUTER, 'ring'],
  ];
  return SECTORS.flatMap((_, sector) =>
    bands.map(([inner, outer, band]) => ({
      path: wedgePath(layout, sector, inner, outer),
      band,
      odd: sector % 2 === 1,
    })),
  );
}

/** Where each sector's number goes, on the screen. */
export function numberPositions(layout: BoardLayout): { value: number; x: number; y: number }[] {
  return SECTORS.map((value, sector) => ({
    value,
    ...polar(layout, NUMBER_RADIUS_MM, sector * 18),
  }));
}
