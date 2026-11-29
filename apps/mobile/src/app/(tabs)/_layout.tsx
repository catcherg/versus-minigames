import { Tabs } from 'expo-router/js-tabs';

import { usePendingInviteResume } from '@/hooks/use-pending-invite-resume';
import { usePushRegistration } from '@/hooks/use-push-registration';
import { colors, fonts } from '@/theme';
import { tabIcon } from '@/ui/tab-icon';

export default function TabsLayout() {
  // An invite opened before sign-in is picked up again here, once the person has a profile.
  usePendingInviteResume();
  // Push: ask for permission and register this device, now that onboarding is done.
  usePushRegistration();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.you,
        tabBarInactiveTintColor: colors.inkSoft,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        headerStyle: { backgroundColor: colors.paper },
        headerShadowVisible: false,
        headerTitleAlign: 'left',
        headerTitleStyle: {
          fontFamily: fonts.display,
          fontStyle: 'italic',
          fontWeight: '900',
          fontSize: 30,
          color: colors.ink,
        },
        headerTitleContainerStyle: { paddingLeft: 8 },
        sceneStyle: { backgroundColor: colors.paper },
      }}
    >
      {/* Home draws its own greeting where the title would be. */}
      <Tabs.Screen
        name="index"
        options={{ title: 'Home', headerShown: false, tabBarIcon: tabIcon('home') }}
      />
      <Tabs.Screen name="friends" options={{ title: 'Friends', tabBarIcon: tabIcon('friends') }} />
      <Tabs.Screen name="wallet" options={{ title: 'Wallet', tabBarIcon: tabIcon('wallet') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: tabIcon('profile') }} />
    </Tabs>
  );
}
