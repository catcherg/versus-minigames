import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';

import { useSession } from '@/auth/session-provider';
import { FRIENDS_KEY } from '@/hooks/use-friends';
import { registerPushToken, watchPushToken } from '@/lib/push';
import { notificationRoute } from '@/lib/push-logic';

/**
 * Everything push-related for a signed-in user with a profile. Call it from the tabs layout:
 * the permission prompt then appears after onboarding instead of at first launch, and a tapped
 * notification navigates only once the tabs are on screen (see usePendingInviteResume for why).
 */
export function usePushRegistration(): void {
  const auth = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const userId = auth.status === 'signedIn' ? auth.session.user.id : null;

  // Register this device, and again whenever the system rotates the token.
  useEffect(() => {
    if (!userId) return;
    void registerPushToken(userId);
    return watchPushToken(userId);
  }, [userId]);

  // A push that arrives while the app is open: refresh what it is about.
  useEffect(() => {
    const subscription = Notifications.addNotificationReceivedListener((notification) => {
      if (notificationRoute(notification.request.content.data) === '/friends') {
        void queryClient.invalidateQueries({ queryKey: FRIENDS_KEY });
      }
    });
    return () => subscription.remove();
  }, [queryClient]);

  // A tapped notification, including the one that launched the app.
  const lastResponse = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (lastResponse?.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const route = notificationRoute(lastResponse.notification.request.content.data);
    Notifications.clearLastNotificationResponse();
    if (!route) return;
    if (route === '/friends') {
      void queryClient.invalidateQueries({ queryKey: FRIENDS_KEY });
      router.navigate(route);
      return;
    }
    // Challenge and match pushes (Phase 3). Their screens arrive with tasks 3.7 (PRs 6 and 7);
    // until then a tap opens Home instead of a route that does not exist yet.
    router.navigate('/');
  }, [lastResponse, queryClient, router]);
}
