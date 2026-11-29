import { StyleSheet } from 'react-native';

import { colors, field, space, text } from '@/theme';

/** Form pieces shared by sign-in, verify, onboarding, the invite screen, Friends and Profile. */
export const authStyles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: space.xl,
    gap: space.md,
    backgroundColor: colors.paper,
  },
  title: text.title,
  subtitle: { ...text.bodySoft, marginBottom: space.sm },
  input: field,
  code: { fontSize: 30, letterSpacing: 10, textAlign: 'center', fontVariant: ['tabular-nums'] },
  linkButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  linkText: text.link,
  linkTextDisabled: { color: colors.inkSoft, fontWeight: '400' },
  error: text.error,
});
