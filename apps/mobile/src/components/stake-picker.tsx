import { ECONOMY } from '@versus/game-core';
import { Pressable, StyleSheet, Text, View } from 'react-native';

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
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20 },
  value: { alignItems: 'center', minWidth: 120 },
  amount: { fontSize: 44, fontWeight: '700', fontVariant: ['tabular-nums'] },
  unit: { fontSize: 14, opacity: 0.6 },
  step: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: '#208AEF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dimmed: { opacity: 0.3 },
  stepText: { fontSize: 28, color: '#208AEF', fontWeight: '600', lineHeight: 32 },
});
