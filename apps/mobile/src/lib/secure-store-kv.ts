import * as SecureStore from 'expo-secure-store';

import type { KeyValueStore } from './chunked-storage';

/**
 * expo-secure-store (iOS Keychain, Android Keystore) as a KeyValueStore. It uses the default
 * accessibility, WHEN_UNLOCKED: the session is readable only while the phone is unlocked.
 */
export const secureStoreKv: KeyValueStore = {
  getItem: (key) => SecureStore.getItemAsync(key),
  setItem: (key, value) => SecureStore.setItemAsync(key, value),
  removeItem: (key) => SecureStore.deleteItemAsync(key),
};
