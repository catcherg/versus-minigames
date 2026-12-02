import { Canvas, Circle, Path } from '@shopify/react-native-skia';
import { BOARD } from '@versus/game-core';
import { memo, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { dartboard } from '@/theme';

import { type BoardLayout, boardWedges, DRAWN_RADIUS_MM, numberPositions } from './board-layout';

const NUMBER_BOX = 28;

// The board itself: drawn once for a layout and never again during a round. The numbers are
// real text, on top of the canvas.
export const DartBoard = memo(function DartBoard({ layout }: { layout: BoardLayout }) {
  const wedges = useMemo(() => boardWedges(layout), [layout]);
  const numbers = useMemo(() => numberPositions(layout), [layout]);
  const { centerX: cx, centerY: cy, ptPerMm: k } = layout;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Canvas style={StyleSheet.absoluteFill}>
        <Circle cx={cx} cy={cy} r={DRAWN_RADIUS_MM * k} color={dartboard.backdrop} />
        {wedges.map((w, i) => (
          <Path
            key={i}
            path={w.path}
            color={
              w.band === 'ring'
                ? w.odd
                  ? dartboard.green
                  : dartboard.red
                : w.odd
                  ? dartboard.pale
                  : dartboard.dark
            }
          />
        ))}
        {wedges.map((w, i) => (
          <Path
            key={`w${i}`}
            path={w.path}
            color={dartboard.wire}
            style="stroke"
            strokeWidth={0.6}
          />
        ))}
        <Circle cx={cx} cy={cy} r={BOARD.OUTER_BULL * k} color={dartboard.green} />
        <Circle cx={cx} cy={cy} r={BOARD.INNER_BULL * k} color={dartboard.red} />
        <Circle
          cx={cx}
          cy={cy}
          r={BOARD.OUTER_BULL * k}
          color={dartboard.wire}
          style="stroke"
          strokeWidth={0.6}
        />
      </Canvas>
      {numbers.map((p) => (
        <Text
          key={p.value}
          style={[styles.number, { left: p.x - NUMBER_BOX / 2, top: p.y - NUMBER_BOX / 2 }]}
          allowFontScaling={false}
        >
          {p.value}
        </Text>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  number: {
    position: 'absolute',
    width: NUMBER_BOX,
    height: NUMBER_BOX,
    lineHeight: NUMBER_BOX,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: dartboard.number,
    fontVariant: ['tabular-nums'],
  },
});
