import { StyleSheet } from 'react-native';

/** Shared by the sign-in and verify screens. */
export const authStyles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 24, gap: 12 },
  title: { fontSize: 28, fontWeight: '700' },
  subtitle: { fontSize: 16, opacity: 0.7, marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: '#8E8E93',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 18,
    backgroundColor: '#FFFFFF',
    color: '#000000',
    // Explicit, because iOS reuses native text fields: without it a field can inherit the
    // code field's wide spacing from the verify screen.
    letterSpacing: 0,
  },
  code: { fontSize: 28, letterSpacing: 8, textAlign: 'center', fontVariant: ['tabular-nums'] },
  button: {
    minHeight: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#208AEF',
  },
  buttonDisabled: { opacity: 0.4 },
  buttonPressed: { opacity: 0.8 },
  buttonText: { color: '#FFFFFF', fontSize: 17, fontWeight: '600' },
  linkButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  linkText: { color: '#208AEF', fontSize: 16 },
  linkTextDisabled: { color: '#8E8E93' },
  error: { color: '#C62828', fontSize: 15 },
});
