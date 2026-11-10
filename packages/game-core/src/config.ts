// Tunable constants (ROADMAP Appendix A). Task 3.1 adds the rest of the appendix.
// The SQL money functions in supabase/migrations/0002_wallet_ledger.sql repeat the economy
// numbers as literals; the API integration tests fail if the two ever disagree.

/** Version of the in-app rules page (ROADMAP §3.15). Bump it when the rules change meaning. */
export const RULES_VERSION = 1;

export const ECONOMY = {
  STARTER_GRANT: 1000,
  REFILL_AMOUNT: 500,
  REFILL_THRESHOLD: 50,
  REFILL_COOLDOWN_H: 24,
  FEE_BPS: 1000, // 10%
  STAKE_STEP: 5,
} as const;
