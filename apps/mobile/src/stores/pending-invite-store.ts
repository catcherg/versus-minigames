import { secureStoreKv } from '@/lib/secure-store-kv';

import { createPendingInviteStore } from './pending-invite';

/** The app's pending-invite store, kept in the Keychain next to the session. */
export const pendingInvite = createPendingInviteStore(secureStoreKv);
