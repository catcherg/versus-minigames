// The four match notifications (plan D15). Pure: each returns what to send. None carries a
// score, a winner or a coin result, and none suggests a stake (ROADMAP §3.11, §3.16).
import type { PushNotification } from '../../_shared/push.ts';

export function challengeReceived(
  match: { matchId: string; stake: number },
  challengerUsername: string,
  gameName: string,
): PushNotification {
  return {
    title: 'New challenge',
    body: `@${challengerUsername} challenges you to ${gameName} for ${match.stake} coins`,
    data: { url: `/challenge/${match.matchId}` },
  };
}

export function challengeAccepted(matchId: string, opponentUsername: string): PushNotification {
  return {
    title: 'Challenge accepted',
    body: `@${opponentUsername} accepted. Your turn.`,
    data: { url: `/match/${matchId}` },
  };
}

export function opponentFinished(matchId: string, username: string): PushNotification {
  return {
    title: 'Your turn',
    body: `@${username} has played their round`,
    data: { url: `/match/${matchId}` },
  };
}

export function matchSettled(matchId: string): PushNotification {
  return {
    title: 'Match finished',
    body: 'See how it went',
    data: { url: `/match/${matchId}/results` },
  };
}
