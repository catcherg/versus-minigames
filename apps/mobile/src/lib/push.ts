import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { isExpoPushToken, readEasProjectId } from './push-logic';
import { secureStoreKv } from './secure-store-kv';
import { supabase } from './supabase';

/** The token this device registered, kept so sign-out can remove exactly that row. */
const REGISTERED_TOKEN_KEY = 'versus.push-token';

// iOS only for now (team decision, 2026-11-10). The column also accepts 'android'.
const PLATFORM = Platform.OS === 'ios' ? 'ios' : 'android';

async function saveToken(userId: string, token: string): Promise<void> {
  if (!isExpoPushToken(token)) return;
  // RLS allows INSERT of own rows only. ignoreDuplicates makes this ON CONFLICT DO NOTHING, so
  // registering again needs no UPDATE grant. A database trigger moves a token that another
  // account registered on this phone to the new owner.
  const { error } = await supabase
    .from('push_tokens')
    .upsert(
      { user_id: userId, token, platform: PLATFORM },
      { onConflict: 'user_id,token', ignoreDuplicates: true },
    );
  if (error) throw error;
  await secureStoreKv.setItem(REGISTERED_TOKEN_KEY, token);
}

/**
 * Asks for notification permission (once) and registers this device's Expo push token for the
 * signed-in user. Best effort: it never throws, because push is optional.
 * Returns what happened, for logging and tests on a device.
 */
export async function registerPushToken(
  userId: string,
): Promise<'registered' | 'no-project-id' | 'denied' | 'failed'> {
  try {
    // Checked first, so a build without a project id never shows a pointless permission prompt.
    const projectId = readEasProjectId(Constants.expoConfig?.extra, Constants.easConfig);
    if (!projectId) {
      if (__DEV__) {
        console.warn('Push is off: no EAS project id yet (run `eas init`, ROADMAP task 0.7).');
      }
      return 'no-project-id';
    }

    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted && permission.canAskAgain) {
      permission = await Notifications.requestPermissionsAsync();
    }
    if (!permission.granted) return 'denied';

    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await saveToken(userId, token);
    return 'registered';
  } catch {
    // For example: no network, or a simulator without push support.
    return 'failed';
  }
}

/** Re-registers when the system hands out a new token. Returns a function that stops listening. */
export function watchPushToken(userId: string): () => void {
  const subscription = Notifications.addPushTokenListener(() => {
    void registerPushToken(userId);
  });
  return () => subscription.remove();
}

/**
 * Removes this device's token for the signed-in user, so a signed-out phone gets no pushes.
 * Call it before signing out (the delete runs as the user, under RLS). Best effort.
 */
export async function unregisterPushToken(): Promise<void> {
  try {
    const token = await secureStoreKv.getItem(REGISTERED_TOKEN_KEY);
    if (!token) return;
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id;
    if (userId) {
      await supabase.from('push_tokens').delete().eq('user_id', userId).eq('token', token);
    }
    await secureStoreKv.removeItem(REGISTERED_TOKEN_KEY);
  } catch {
    // Signing out must still work. The take-over trigger covers the next person on this phone.
  }
}
