import { Stack } from 'expo-router';

import { colors, fonts } from '@/theme';

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.paper },
        headerShadowVisible: false,
        headerTintColor: colors.you,
        headerTitleStyle: {
          fontFamily: fonts.display,
          fontSize: 22,
          color: colors.ink,
        },
        contentStyle: { backgroundColor: colors.paper },
      }}
    >
      <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      <Stack.Screen
        name="verify"
        options={{ headerTitle: 'Enter code', headerBackTitle: 'Back' }}
      />
    </Stack>
  );
}
