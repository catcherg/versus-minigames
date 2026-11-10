import { useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ApiError } from '@/api/api-error';
import { removeFriend, requestFriend, respondFriend } from '@/api/friends';
import type { PublicProfile } from '@/api/types';
import { authStyles as form } from '@/auth/auth-styles';
import { FriendRow, RowButton, RowStatus } from '@/components/friend-row';
import { InviteButton } from '@/components/invite-button';
import { FRIENDS_KEY, type FriendLists, useFriends } from '@/hooks/use-friends';
import { MIN_SEARCH_LENGTH, useUsernameSearch } from '@/hooks/use-username-search';
import { USERNAME_MAX_LENGTH } from '@/lib/username';

const EMPTY: FriendLists = { incoming: [], outgoing: [], friends: [] };

function friendlyError(error: unknown): string {
  const code = error instanceof ApiError ? error.code : 'internal';
  switch (code) {
    case 'user_not_found':
      return 'No one has that username.';
    case 'self_request':
      return "That's you.";
    case 'request_not_found':
      return 'That request is no longer there.';
    case 'not_recipient':
      return 'Only the person who got the request can answer it.';
    case 'already_friends':
      return "You're already friends.";
    case 'network':
      return "Can't reach Versus. Check your connection and try again.";
    default:
      return 'Something went wrong. Please try again.';
  }
}

export default function Friends() {
  const queryClient = useQueryClient();
  const friends = useFriends();
  const [search, setSearch] = useState('');
  const results = useUsernameSearch(search);
  // The id of the person a request is in flight for, so only that row is disabled.
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const { refetch } = friends;
  // No Realtime in Phase 1: pick up the other person's changes whenever the tab is opened.
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  const lists = friends.data ?? EMPTY;
  const relation = (id: string): 'incoming' | 'outgoing' | 'friend' | 'none' => {
    if (lists.friends.some((p) => p.id === id)) return 'friend';
    if (lists.incoming.some((p) => p.id === id)) return 'incoming';
    if (lists.outgoing.some((p) => p.id === id)) return 'outgoing';
    return 'none';
  };

  async function run(person: PublicProfile, action: () => Promise<unknown>) {
    setBusyId(person.id);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      // Refetch even after a failure: the list may simply have been out of date.
      await queryClient.invalidateQueries({ queryKey: FRIENDS_KEY });
      setBusyId(null);
    }
  }

  function confirmRemove(person: PublicProfile) {
    Alert.alert(
      `Remove ${person.displayName}?`,
      "You'll have to send a new request to be friends again.",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => void run(person, () => removeFriend(person.id)),
        },
      ],
    );
  }

  async function onRefresh() {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }

  const searching = search.trim().length >= MIN_SEARCH_LENGTH;
  const nothingYet =
    friends.isSuccess &&
    lists.friends.length === 0 &&
    lists.incoming.length === 0 &&
    lists.outgoing.length === 0;

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <TextInput
        style={form.input}
        value={search}
        onChangeText={(text) => {
          setSearch(text);
          setError(null);
        }}
        placeholder="Search by username"
        placeholderTextColor="#8E8E93"
        accessibilityLabel="Search by username"
        autoCapitalize="none"
        autoCorrect={false}
        clearButtonMode="while-editing"
        maxLength={USERNAME_MAX_LENGTH}
        returnKeyType="search"
        testID="friend-search"
      />
      {error ? (
        <Text style={form.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      {searching ? null : <InviteButton />}

      {searching ? (
        <Section title="Search results">
          {results.isPending || results.query === '' ? (
            <ActivityIndicator accessibilityLabel="Searching" />
          ) : results.isError ? (
            <Text style={styles.empty}>Couldn&apos;t search. Check your connection.</Text>
          ) : results.data.length === 0 ? (
            <Text style={styles.empty}>No one has a username starting with that.</Text>
          ) : (
            results.data.map((person) => {
              const state = relation(person.id);
              return (
                <FriendRow key={person.id} profile={person}>
                  {state === 'friend' ? <RowStatus label="Friends" /> : null}
                  {state === 'outgoing' ? <RowStatus label="Requested" /> : null}
                  {state === 'incoming' ? (
                    <RowButton
                      label="Accept"
                      kind="primary"
                      disabled={busyId === person.id}
                      onPress={() => void run(person, () => respondFriend(person.id, true))}
                      accessibilityLabel={`Accept request from ${person.displayName}`}
                    />
                  ) : null}
                  {state === 'none' ? (
                    <RowButton
                      label="Add"
                      kind="primary"
                      disabled={busyId === person.id}
                      onPress={() => void run(person, () => requestFriend(person.username))}
                      accessibilityLabel={`Send a friend request to ${person.displayName}`}
                      testID={`add-${person.username}`}
                    />
                  ) : null}
                </FriendRow>
              );
            })
          )}
        </Section>
      ) : null}

      {friends.isPending ? <ActivityIndicator accessibilityLabel="Loading friends" /> : null}
      {friends.isError ? (
        <Text style={styles.empty}>Couldn&apos;t load your friends. Pull down to try again.</Text>
      ) : null}

      {lists.incoming.length > 0 ? (
        <Section title="Requests">
          {lists.incoming.map((person) => (
            <FriendRow key={person.id} profile={person}>
              <RowButton
                label="Decline"
                disabled={busyId === person.id}
                onPress={() => void run(person, () => respondFriend(person.id, false))}
                accessibilityLabel={`Decline request from ${person.displayName}`}
                testID={`decline-${person.username}`}
              />
              <RowButton
                label="Accept"
                kind="primary"
                disabled={busyId === person.id}
                onPress={() => void run(person, () => respondFriend(person.id, true))}
                accessibilityLabel={`Accept request from ${person.displayName}`}
                testID={`accept-${person.username}`}
              />
            </FriendRow>
          ))}
        </Section>
      ) : null}

      {lists.outgoing.length > 0 ? (
        <Section title="Sent">
          {lists.outgoing.map((person) => (
            <FriendRow key={person.id} profile={person}>
              <RowButton
                label="Cancel"
                disabled={busyId === person.id}
                onPress={() => void run(person, () => removeFriend(person.id))}
                accessibilityLabel={`Cancel request to ${person.displayName}`}
                testID={`cancel-${person.username}`}
              />
            </FriendRow>
          ))}
        </Section>
      ) : null}

      {lists.friends.length > 0 ? (
        <Section title="Friends">
          {lists.friends.map((person) => (
            <FriendRow key={person.id} profile={person}>
              <RowButton
                label="Challenge"
                kind="primary"
                onPress={() =>
                  router.push({
                    pathname: '/challenge/[friendId]',
                    params: { friendId: person.id, name: person.displayName },
                  })
                }
                accessibilityLabel={`Challenge ${person.displayName}`}
                testID={`challenge-${person.username}`}
              />
              <RowButton
                label="Remove"
                kind="danger"
                disabled={busyId === person.id}
                onPress={() => confirmRemove(person)}
                accessibilityLabel={`Remove ${person.displayName} from friends`}
                testID={`remove-${person.username}`}
              />
            </FriendRow>
          ))}
        </Section>
      ) : null}

      {nothingYet && !searching ? (
        <Text style={styles.empty}>No friends yet. Search by username or send an invite link.</Text>
      ) : null}
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 12 },
  section: { marginTop: 8 },
  sectionTitle: { fontSize: 14, fontWeight: '700', opacity: 0.6, textTransform: 'uppercase' },
  empty: { fontSize: 16, opacity: 0.6, textAlign: 'center', marginTop: 24 },
});
