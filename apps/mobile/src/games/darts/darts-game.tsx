import {
  DARTS,
  type DartsAction,
  type DartsConfig,
  type DartsPublicState,
  landingFor,
  swayOffset,
} from '@versus/game-core';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { colors, dartboard, fonts, radius, space, text } from '@/theme';

import type { GameRendererProps } from '../registry';
import { boardLayout, clampAim, toBoard, toScreen } from './board-layout';
import { DartBoard } from './dart-board';
import { currentVisit, segmentName } from './visits';

/** The reticle sits this far above the finger, so the finger does not cover it. */
const FINGER_LIFT_PT = 72;
const RETICLE = 44;
const DOT = 12;
/** If an answer never comes, let the player aim again after this long. */
const ANSWER_WAIT_MS = 5_000;

type Aim = { dart: number; downAt: number; fingerX: number; fingerY: number; t: number };

// Darts (ROADMAP §9.2). Touch and hold to aim: the reticle drifts on the match's sway. Lift to
// throw. The phone sends the aim and the hold time; the landing drawn is the server's.
export function DartsGame({
  publicConfig,
  publicState,
  score,
  endsAtMs,
  nowMs,
  act,
}: GameRendererProps) {
  const { sway } = publicConfig as DartsConfig;
  const { throws } = publicState as DartsPublicState;
  const [area, setArea] = useState<{ width: number; height: number } | null>(null);
  const layout = useMemo(() => (area ? boardLayout(area.width, area.height) : null), [area]);

  const reticle = useRef(new Animated.ValueXY()).current;
  const aim = useRef<Aim | null>(null);
  const frame = useRef<number | null>(null);
  const [aiming, setAiming] = useState(false);
  // The dart in the air: thrown, not yet answered. Its landing is this phone's own preview.
  const [flying, setFlying] = useState<{ dart: number; x: number; y: number } | null>(null);

  const thrown = throws.length;
  const inFlight = flying !== null && flying.dart >= thrown;
  const leftMs = Math.max(0, endsAtMs - nowMs());
  const canAim = layout !== null && !inFlight && thrown < DARTS.DARTS_PER_ROUND && leftMs > 0;

  // The handlers and the frame loop read the latest values through this ref.
  const live = useRef({ sway, layout, thrown, canAim, act });
  live.current = { sway, layout, thrown, canAim, act };

  useEffect(() => {
    if (!inFlight) return;
    const timer = setTimeout(() => setFlying(null), ANSWER_WAIT_MS);
    return () => clearTimeout(timer);
  }, [inFlight]);

  function stopFrames() {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }
  useEffect(() => stopFrames, []);

  /** Where the player is aiming, in board mm: above the finger, without the sway. */
  function aimPoint(a: Aim) {
    const { layout: l } = live.current;
    if (!l) return { x: 0, y: 0 };
    const p = toBoard(l, a.fingerX, a.fingerY - FINGER_LIFT_PT);
    return clampAim(p.x, p.y);
  }

  function draw() {
    const a = aim.current;
    const { layout: l, sway: s } = live.current;
    if (!a || !l) return;
    a.t = Math.min(DARTS.MAX_RELEASE_MS, Math.round(performance.now() - a.downAt));
    const p = aimPoint(a);
    const o = swayOffset(s, a.dart, a.t);
    reticle.setValue(toScreen(l, p.x + o.x, p.y + o.y));
    // Holding for 10 s throws by itself.
    if (a.t >= DARTS.MAX_RELEASE_MS) return release();
    frame.current = requestAnimationFrame(draw);
  }

  function release() {
    const a = aim.current;
    stopFrames();
    aim.current = null;
    setAiming(false);
    if (!a) return;
    const p = aimPoint(a);
    // The hold time sent is the one of the last frame drawn: what the player saw is what flies.
    const action: DartsAction = {
      type: 'throw',
      dart: a.dart,
      aimX: p.x,
      aimY: p.y,
      releaseMs: a.t,
    };
    const landing = landingFor(live.current.sway, action);
    setFlying({ dart: a.dart, ...landing });
    live.current.act(action);
  }

  function cancel() {
    stopFrames();
    aim.current = null;
    setAiming(false);
  }

  function onGrant(e: GestureResponderEvent) {
    if (!live.current.canAim) return;
    aim.current = {
      dart: live.current.thrown,
      downAt: performance.now(),
      fingerX: e.nativeEvent.locationX,
      fingerY: e.nativeEvent.locationY,
      t: 0,
    };
    setAiming(true);
    stopFrames();
    draw();
  }
  function onMove(e: GestureResponderEvent) {
    if (!aim.current) return;
    aim.current.fingerX = e.nativeEvent.locationX;
    aim.current.fingerY = e.nativeEvent.locationY;
  }

  const last = throws[thrown - 1];
  const visit = currentVisit(throws);
  const seconds = Math.ceil(leftMs / 1000);
  const dartNumber = Math.min(thrown + 1, DARTS.DARTS_PER_ROUND);
  const status = inFlight
    ? 'Dart in the air…'
    : last
      ? `${segmentName(last.segment)} · ${last.points}`
      : 'Touch and hold the board to aim. Lift to throw.';

  return (
    <View style={styles.container}>
      <View style={styles.strip}>
        <View style={styles.stat}>
          <Text style={styles.value} testID="darts-score">
            {score}
          </Text>
          <Text style={styles.caption}>score</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.value} testID="darts-dart">
            {dartNumber}/{DARTS.DARTS_PER_ROUND}
          </Text>
          <Text style={styles.caption}>dart</Text>
        </View>
        <View style={styles.stat}>
          <Text
            style={styles.value}
            accessibilityLabel={`${seconds} seconds left`}
            testID="darts-time"
          >
            {seconds}
          </Text>
          <Text style={styles.caption}>seconds</Text>
        </View>
      </View>

      <View
        style={styles.area}
        onLayout={(e: LayoutChangeEvent) =>
          setArea({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })
        }
      >
        {layout ? <DartBoard layout={layout} /> : null}
        {layout
          ? throws.map((t) => {
              const s = toScreen(layout, t.landing.x, t.landing.y);
              return (
                <View
                  key={t.dart}
                  pointerEvents="none"
                  style={[styles.dot, { left: s.x - DOT / 2, top: s.y - DOT / 2 }]}
                />
              );
            })
          : null}
        {layout && inFlight && flying ? (
          <View
            pointerEvents="none"
            style={[
              styles.dot,
              styles.dotFlying,
              {
                left: toScreen(layout, flying.x, flying.y).x - DOT / 2,
                top: toScreen(layout, flying.x, flying.y).y - DOT / 2,
              },
            ]}
          />
        ) : null}
        {aiming ? (
          <Animated.View
            pointerEvents="none"
            style={[styles.reticle, { transform: reticle.getTranslateTransform() }]}
          >
            <View style={styles.reticleDot} />
          </Animated.View>
        ) : null}
        {/* On top and with no children, so a touch's position is always relative to the area. */}
        <View
          style={StyleSheet.absoluteFill}
          onStartShouldSetResponder={() => live.current.canAim}
          onResponderTerminationRequest={() => false}
          onResponderGrant={onGrant}
          onResponderMove={onMove}
          onResponderRelease={release}
          onResponderTerminate={cancel}
          accessible
          accessibilityLabel={`Dartboard. Dart ${dartNumber} of ${DARTS.DARTS_PER_ROUND}, score ${score}, ${seconds} seconds left. Touch and hold to aim, lift to throw.`}
          testID="darts-board"
        />
      </View>

      <Text style={styles.status} accessibilityLiveRegion="polite" testID="darts-status">
        {status}
      </Text>
      <View style={styles.visit}>
        {Array.from({ length: DARTS.DARTS_PER_VISIT }, (_, i) => (
          <View key={i} style={styles.slot}>
            <Text style={styles.slotText}>{visit[i]?.segment ?? '–'}</Text>
          </View>
        ))}
        <View style={[styles.slot, styles.slotTotal]}>
          <Text style={[styles.slotText, styles.slotTotalText]}>
            {visit.reduce((sum, t) => sum + t.points, 0)}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: space.md, paddingTop: space.sm, gap: space.sm },
  strip: { flexDirection: 'row', justifyContent: 'space-around' },
  stat: { alignItems: 'center', minWidth: 88 },
  value: {
    fontFamily: fonts.display,
    fontSize: 34,
    lineHeight: 38,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
    paddingRight: 4,
  },
  caption: text.small,
  area: { flex: 1 },
  dot: {
    position: 'absolute',
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    backgroundColor: colors.coin,
    borderWidth: 2,
    borderColor: dartboard.backdrop,
  },
  dotFlying: { opacity: 0.55 },
  reticle: {
    position: 'absolute',
    left: -RETICLE / 2,
    top: -RETICLE / 2,
    width: RETICLE,
    height: RETICLE,
    borderRadius: RETICLE / 2,
    borderWidth: 3,
    borderColor: colors.coin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reticleDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.coin },
  status: { ...text.label, textAlign: 'center', minHeight: 22 },
  visit: { flexDirection: 'row', gap: space.sm, justifyContent: 'center' },
  slot: {
    minWidth: 64,
    paddingVertical: space.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
  },
  slotText: { ...text.label, fontVariant: ['tabular-nums'] },
  slotTotal: { backgroundColor: colors.youTint, borderColor: colors.youTint },
  slotTotalText: { color: colors.youText },
});
