import { Stack } from 'expo-router';

export default function AuthLayout() {
  return (
    <Stack>
      <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      <Stack.Screen
        name="verify"
        options={{ headerTitle: 'Enter code', headerBackTitle: 'Back' }}
      />
    </Stack>
  );
}
