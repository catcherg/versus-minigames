import {
  WORD_RACE,
  wordFromPath,
  type WordRacePublicConfig,
  type WordRaceState,
} from '@versus/game-core';
import { useEffect, useRef, useState } from 'react';
import {
  type GestureResponderEvent,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { colors, fonts, radius, space, text } from '@/theme';

import type { GameRendererProps } from '../registry';
import { extendPath, tileAt } from './trace';

const SIZE = WORD_RACE.GRID_SIZE;
const MAX_GRID_PT = 360;
const GAP = 8;

type Note = { tone: 'good' | 'bad' | 'plain'; text: string };
const HINT: Note = { tone: 'plain', text: 'Swipe across touching letters to spell a word.' };

// Word Race (ROADMAP §9.4). Swipe across touching tiles to spell a word and lift to send it.
// The phone only knows the grid: the server holds the word list and decides every word.
export function WordRaceGame({
  publicConfig,
  publicState,
  score,
  endsAtMs,
  nowMs,
  act,
}: GameRendererProps) {
  const { grid, wordCount } = publicConfig as WordRacePublicConfig;
  const { found } = publicState as WordRaceState;
  const { width } = useWindowDimensions();
  const gridPt = Math.min(width - space.xl * 2, MAX_GRID_PT);

  const [path, setPath] = useState<readonly number[]>([]);
  const pathRef = useRef<readonly number[]>([]);
  const [note, setNote] = useState<Note>(HINT);
  // Words sent and not yet answered, oldest first. Answers come back in the order sent.
  const sent = useRef<string[]>([]);

  // Every answer brings a new publicState: it answers the oldest word still waiting.
  useEffect(() => {
    const word = sent.current.shift();
    if (word === undefined) return;
    const hit = found.find((f) => f.word === word);
    setNote(
      hit
        ? { tone: 'good', text: `${word.toUpperCase()}  +${hit.points}` }
        : { tone: 'bad', text: `${word.toUpperCase()} isn't in the word list` },
    );
    // Only a new answer runs this, not a change in what is found.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publicState]);

  function touch(e: GestureResponderEvent) {
    const next = extendPath(
      pathRef.current,
      tileAt(gridPt, e.nativeEvent.locationX, e.nativeEvent.locationY),
    );
    if (next === pathRef.current) return;
    pathRef.current = next;
    setPath(next);
  }

  function lift() {
    const traced = pathRef.current;
    pathRef.current = [];
    setPath([]);
    const word = wordFromPath(grid, traced);
    if (!word) return;
    if (word.length < WORD_RACE.MIN_WORD_LENGTH) {
      setNote({ tone: 'plain', text: 'Words need at least 3 letters.' });
    } else if (found.some((f) => f.word === word) || sent.current.includes(word)) {
      setNote({ tone: 'plain', text: `${word.toUpperCase()} is already found` });
    } else {
      sent.current.push(word);
      setNote({ tone: 'plain', text: `${word.toUpperCase()}…` });
      act({ type: 'word', word, path: [...traced] });
    }
  }

  function cancel() {
    pathRef.current = [];
    setPath([]);
  }

  const seconds = Math.ceil(Math.max(0, endsAtMs - nowMs()) / 1000);
  const tracing = wordFromPath(grid, path) ?? '';
  const cell = (gridPt - GAP * (SIZE - 1)) / SIZE;

  return (
    <View style={styles.container}>
      <View style={styles.strip}>
        <View style={styles.stat}>
          <Text style={styles.value} testID="word-race-score">
            {score}
          </Text>
          <Text style={styles.caption}>score</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.value} testID="word-race-found">
            {found.length}/{wordCount}
          </Text>
          <Text style={styles.caption}>words</Text>
        </View>
        <View style={styles.stat}>
          <Text
            style={styles.value}
            accessibilityLabel={`${seconds} seconds left`}
            testID="word-race-time"
          >
            {seconds}
          </Text>
          <Text style={styles.caption}>seconds</Text>
        </View>
      </View>

      <Text
        style={[
          styles.note,
          tracing ? styles.tracing : null,
          !tracing && note.tone === 'good' ? styles.good : null,
          !tracing && note.tone === 'bad' ? styles.bad : null,
        ]}
        accessibilityLiveRegion="polite"
        testID="word-race-note"
      >
        {tracing ? tracing.toUpperCase() : note.text}
      </Text>

      <View style={{ width: gridPt, height: gridPt }}>
        <View style={styles.grid} pointerEvents="none">
          {[...grid].map((tile, i) => {
            const on = path.includes(i);
            return (
              <View
                key={i}
                style={[
                  styles.tile,
                  { width: cell, height: cell },
                  on ? styles.tileOn : null,
                  path[path.length - 1] === i ? styles.tileLast : null,
                ]}
              >
                <Text style={[styles.letter, on ? styles.letterOn : null]}>
                  {tile === 'Q' ? 'Qu' : tile}
                </Text>
              </View>
            );
          })}
        </View>
        {/* On top and with no children, so a touch's position is always relative to the grid. */}
        <View
          style={StyleSheet.absoluteFill}
          onStartShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={touch}
          onResponderMove={touch}
          onResponderRelease={lift}
          onResponderTerminate={cancel}
          accessible
          accessibilityLabel={`Letter grid: ${[...grid].join(' ')}. Swipe across touching letters to spell a word.`}
          testID="word-race-grid"
        />
      </View>

      <ScrollView style={styles.foundBox} contentContainerStyle={styles.found}>
        {found.length === 0 ? (
          <Text style={styles.caption}>Longer words score more: 3 letters 100, 5 letters 250.</Text>
        ) : (
          [...found].reverse().map((f) => (
            <View key={f.word} style={styles.chip}>
              <Text style={styles.chipWord}>{f.word}</Text>
              <Text style={styles.chipPoints}>{f.points}</Text>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: space.xl,
    paddingTop: space.sm,
    gap: space.md,
  },
  strip: { flexDirection: 'row', justifyContent: 'space-around', alignSelf: 'stretch' },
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
  note: { ...text.label, textAlign: 'center', minHeight: 30, lineHeight: 30 },
  tracing: { fontSize: 24, letterSpacing: 2, color: colors.youText },
  good: { color: colors.gain },
  bad: { color: colors.rivalText },
  grid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  tile: {
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileOn: { backgroundColor: colors.you, borderColor: colors.you },
  tileLast: { backgroundColor: colors.youDeep, borderColor: colors.youDeep },
  letter: { fontSize: 34, fontWeight: '700', color: colors.ink },
  letterOn: { color: colors.onDark },
  foundBox: { alignSelf: 'stretch', flex: 1 },
  found: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, justifyContent: 'center' },
  chip: {
    flexDirection: 'row',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 2,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipWord: text.label,
  chipPoints: { ...text.label, color: colors.inkSoft, fontVariant: ['tabular-nums'] },
});
