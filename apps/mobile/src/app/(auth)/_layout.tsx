import { Stack } from 'expo-router';

import { useStackHeader } from '@/theme';

export default function AuthLayout() {
  const header = useStackHeader();
  return (
    <Stack screenOptions={header}>
      <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      <Stack.Screen
        name="verify"
        options={{ headerTitle: 'Enter code', headerBackTitle: 'Back' }}
      />
    </Stack>
  );
}
