-- Migration 0006: Darts and Word Race can be played (ROADMAP §9.2, §9.4, ADR 0005).
-- Darts needs no table: its whole round is the match seed. Word Race needs boards, each with
-- the full list of valid words, which no client may ever read (§3.10). The rows are in 0007.

create table public.word_race_boards (
  id        int generated always as identity primary key,
  grid      text not null unique check (grid ~ '^[A-Z]{16}$'),  -- row by row; 'Q' means "Qu"
  words     text[] not null check (cardinality(words) > 0),     -- every valid word, from the offline solver
  max_score int not null check (max_score > 0)
);

alter table public.word_race_boards enable row level security;  -- no policy: no client access
revoke all on table public.word_race_boards from public, anon, authenticated, service_role;
-- The api reads a board when a challenge is accepted and copies it into match_secrets.config.
grant select on table public.word_race_boards to service_role;

update public.games set enabled = true where id in ('darts', 'word_race');
