// The single bridge from Edge Functions to packages/game-core (ADR 0001).
// All function code imports game-core through this file and nowhere else, so moving to the
// bundled fallback (plan B in ADR 0001) changes only the line below.
// Keep import-like text out of comments here: the Supabase CLI finds files to mount and upload
// by scanning source text for import/export statements, comments included (ADR 0001).
export * from '../../../packages/game-core/src/index.ts';
