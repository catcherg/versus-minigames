import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { pendingInvite } from '@/stores/pending-invite-store';

/**
 * Brings a person back to the invite they opened before signing in. Call it from the tabs layout:
 * that layout only mounts once the person has a profile and the root guards have finished
 * switching, so the navigation below is not overridden by a guard redirect. (Calling it from the
 * root layout raced with that redirect and the invite screen never appeared.)
 *
 * The code stays stored until the invite screen finishes with it, so it also survives the app
 * being closed in between.
 */
export function usePendingInviteResume(): void {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    void pendingInvite.get().then((code) => {
      if (code && !cancelled) router.push({ pathname: '/i/[code]', params: { code } });
    });
    return () => {
      cancelled = true;
    };
  }, [router]);
}
