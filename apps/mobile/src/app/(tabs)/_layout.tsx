import { Tabs } from 'expo-router/js-tabs';
import { type ColorValue, Text } from 'react-native';

import { usePendingInviteResume } from '@/hooks/use-pending-invite-resume';
import { usePushRegistration } from '@/hooks/use-push-registration';
import { useMatchesSync } from '@/hooks/use-matches';
import { useWalletSync } from '@/hooks/use-wallet';

// Use glyphs iOS draws as text: one with an emoji form ignores the tint colour.
// Text glyphs stand in for icons until
// the asset pass (task 9.2), so this PR adds no native dependency.
function glyph(symbol: string) {
  function TabGlyph({ color, size }: { color: ColorValue; size: number }) {
    return (
      <Text style={{ color, fontSize: size - 2 }} accessible={false}>
        {symbol}
      </Text>
    );
  }
  return TabGlyph;
}

export default function TabsLayout() {
  // An invite opened before sign-in is picked up again here, once the person has a profile.
  usePendingInviteResume();
  // Push: ask for permission and register this device, now that onboarding is done.
  usePushRegistration();
  // Wallet: follow my balance over Realtime for as long as the tabs are mounted.
  useWalletSync();
  // Matches: a new challenge or a settled match shows up without a refresh.
  useMatchesSync();

  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: '#208AEF' }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: glyph('⌂') }} />
      <Tabs.Screen name="friends" options={{ title: 'Friends', tabBarIcon: glyph('♢') }} />
      <Tabs.Screen name="wallet" options={{ title: 'Wallet', tabBarIcon: glyph('¤') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: glyph('◯') }} />
    </Tabs>
  );
}
