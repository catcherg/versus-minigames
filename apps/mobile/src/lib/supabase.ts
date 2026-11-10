import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import { createChunkedStorage } from './chunked-storage';
import { clientEnv } from './env';
import { secureStoreKv } from './secure-store-kv';

/** The app's Supabase client. Reads run under RLS; every write goes through the `api` function. */
export const supabase = createClient(clientEnv.supabaseUrl, clientEnv.supabasePublishableKey, {
  auth: {
    storage: createChunkedStorage(secureStoreKv),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    // No `lock` option: supabase-js 2.118 deprecates it and coordinates refreshes itself.
  },
});

// Refresh tokens only while the app is in the foreground. Registered once, at module load.
AppState.addEventListener('change', (state) => {
  if (state === 'active') void supabase.auth.startAutoRefresh();
  else void supabase.auth.stopAutoRefresh();
});
