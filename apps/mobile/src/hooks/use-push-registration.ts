import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';

import { useSession } from '@/auth/session-provider';
import { FRIENDS_KEY } from '@/hooks/use-friends';
import { MATCHES_KEY } from '@/hooks/use-matches';
import { registerPushToken, watchPushToken } from '@/lib/push';
import { matchIdOf, notificationRoute } from '@/lib/push-logic';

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
      const route = notificationRoute(notification.request.content.data);
      if (route === '/friends') void queryClient.invalidateQueries({ queryKey: FRIENDS_KEY });
      else if (route) void queryClient.invalidateQueries({ queryKey: MATCHES_KEY });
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
    // A challenge or match push. The match and results screens arrive with the second half of
    // task 3.7; until then every match push opens the challenge screen for that match.
    void queryClient.invalidateQueries({ queryKey: MATCHES_KEY });
    const matchId = matchIdOf(route);
    if (matchId) router.navigate(`/challenge/${matchId}`);
    else router.navigate('/');
  }, [lastResponse, queryClient, router]);
}
