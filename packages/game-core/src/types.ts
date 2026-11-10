// The game module contract (ROADMAP §9.0).
export type GameId = 'dev_tap' | 'darts' | 'trivia' | 'word_race' | 'pool';

export interface ActionContext {
  /** Server-measured ms since this player's round started. */
  elapsedMs: number;
}

export type Validation = { ok: true } | { ok: false; code: string; message: string };

export interface GameModule<Content, Config, PublicConfig, State, PublicState, Action, Outcome> {
  id: GameId;
  rulesVersion: number;
  /** ≤ 120_000 */
  roundLimitMs: number;
  /** Server only. Same seed + content ⇒ identical config for both players. */
  createConfig(seed: string, content: Content): Config;
  /** What the phone may see at round start: no answers, no word lists. */
  publicConfig(config: Config): PublicConfig;
  initialState(config: Config): State;
  publicState(config: Config, state: State): PublicState;
  validate(config: Config, state: State, action: Action, ctx: ActionContext): Validation;
  apply(
    config: Config,
    state: State,
    action: Action,
    ctx: ActionContext,
  ): { state: State; outcome: Outcome };
  isFinished(config: Config, state: State, ctx: ActionContext): boolean;
  score(state: State): number;
  /** Called only when scores are equal. > 0: a wins, < 0: b wins, 0: draw. */
  tiebreak(a: State, b: State): number;
}

/** 'a' or 'b' wins, or a draw: higher score, then the game's tiebreak (ROADMAP §8). */
export function decideWinner<State>(
  game: { score(state: State): number; tiebreak(a: State, b: State): number },
  a: State,
  b: State,
): 'a' | 'b' | 'draw' {
  const diff = game.score(a) - game.score(b) || game.tiebreak(a, b);
  return diff > 0 ? 'a' : diff < 0 ? 'b' : 'draw';
}
