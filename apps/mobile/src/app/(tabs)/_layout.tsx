import { NativeTabs } from 'expo-router/native-tabs';

import { usePendingInviteResume } from '@/hooks/use-pending-invite-resume';
import { usePushRegistration } from '@/hooks/use-push-registration';
import { colors } from '@/theme';

// The system tab bar with SF Symbols: the bar, its selection behaviour and its icons are the
// platform's own. Each tab draws its own title, as the bar brings no header.
export default function TabsLayout() {
  // An invite opened before sign-in is picked up again here, once the person has a profile.
  usePendingInviteResume();
  // Push: ask for permission and register this device, now that onboarding is done.
  usePushRegistration();

  return (
    <NativeTabs tintColor={colors.youText}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} />
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="friends">
        <NativeTabs.Trigger.Icon sf={{ default: 'person.2', selected: 'person.2.fill' }} />
        <NativeTabs.Trigger.Label>Friends</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="wallet">
        <NativeTabs.Trigger.Icon
          sf={{ default: 'circle.circle', selected: 'circle.circle.fill' }}
        />
        <NativeTabs.Trigger.Label>Wallet</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Icon
          sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }}
        />
        <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
