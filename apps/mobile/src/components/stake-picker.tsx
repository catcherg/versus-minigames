import { ECONOMY } from '@versus/game-core';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/theme';

/**
 * Picks a stake between `min` and `max` in steps of ECONOMY.STAKE_STEP. It only moves by the
 * amount the person presses: there is no preset, shortcut or suggested amount (ROADMAP §3.16).
 */
export function StakePicker(props: {
  value: number;
  min: number;
  max: number;
  onChange: (stake: number) => void;
}) {
  const { value, min, max, onChange } = props;
  const step = ECONOMY.STAKE_STEP;
  const canLower = value - step >= min;
  const canRaise = value + step <= max;
  return (
    <View style={styles.row}>
      <StepButton
        label="−"
        accessibilityLabel={`Lower the stake by ${step}`}
        disabled={!canLower}
        onPress={() => onChange(value - step)}
        testID="stake-minus"
      />
      <View
        style={styles.value}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Stake"
        accessibilityValue={{ min, max, now: value, text: `${value} coins` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'increment' && canRaise) onChange(value + step);
          if (event.nativeEvent.actionName === 'decrement' && canLower) onChange(value - step);
        }}
      >
        <Text style={styles.amount} testID="stake-value">
          {value}
        </Text>
        <Text style={styles.unit}>coins each</Text>
      </View>
      <StepButton
        label="+"
        accessibilityLabel={`Raise the stake by ${step}`}
        disabled={!canRaise}
        onPress={() => onChange(value + step)}
        testID="stake-plus"
      />
    </View>
  );
}

function StepButton(props: {
  label: string;
  accessibilityLabel: string;
  disabled: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.step, (pressed || props.disabled) && styles.dimmed]}
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel}
      accessibilityState={{ disabled: props.disabled }}
      hitSlop={8}
      testID={props.testID}
    >
      <Text style={styles.stepText}>{props.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  value: { alignItems: 'center', minWidth: 120 },
  amount: {
    fontFamily: fonts.display,
    fontStyle: 'italic',
    fontSize: 64,
    lineHeight: 68,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
    paddingRight: 6,
  },
  unit: { fontSize: 14, color: colors.inkSoft },
  step: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.youTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dimmed: { opacity: 0.35 },
  stepText: { fontSize: 30, color: colors.you, fontWeight: '600', lineHeight: 34 },
});
