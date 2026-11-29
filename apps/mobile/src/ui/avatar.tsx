import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/theme';

type Tone = 'you' | 'rival' | 'neutral';

/** A person as a disc with their initial. There are no profile photos in V1. */
export function Avatar({
  name,
  size = 44,
  tone = 'neutral',
}: {
  name: string;
  size?: number;
  tone?: Tone;
}) {
  const initial = name.trim().charAt(0).toUpperCase() || '?';
  return (
    <View
      style={[
        styles.disc,
        { width: size, height: size, borderRadius: size / 2 },
        tone === 'you' && styles.you,
        tone === 'rival' && styles.rival,
      ]}
      accessible={false}
    >
      <Text
        style={[styles.initial, { fontSize: size * 0.5 }, tone !== 'neutral' && styles.onFill]}
        accessible={false}
      >
        {initial}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  disc: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.youTint },
  you: { backgroundColor: colors.you },
  rival: { backgroundColor: colors.rival },
  initial: { fontFamily: fonts.displayUpright, color: colors.you },
  onFill: { color: colors.onDark },
});
