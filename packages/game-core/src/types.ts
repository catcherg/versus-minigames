// The game module contract (ROADMAP §9.0). Every game implements GameModule; the server runs it
// authoritatively and the phone may run it for previews and practice.
//
// The interface uses method syntax on purpose: it lets a concrete module be stored as
// AnyGameModule without a cast. The price is that `action` reaches a module as untrusted JSON,
// so every module's validate() must check the action's shape itself.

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

export type AnyGameModule = GameModule<
  unknown,
  unknown,
  unknown,
  unknown,
  unknown,
  unknown,
  unknown
>;

/** `rated`: whether a match in this game changes the players' ratings (ADR 0004). */
export type GameEntry = { module: AnyGameModule; rated: boolean };
export type GameRegistry = Partial<Record<GameId, GameEntry>>;
