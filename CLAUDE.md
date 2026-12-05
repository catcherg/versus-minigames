# Versus Minigames

Friends-only iOS mobile app for head-to-head virtual-coin skill games (server-authoritative, <= 2 min rounds). This repo uses **Interpretable Context Methodology (ICM)**: read down the layers and stop as soon as you have what you need.

- `ROADMAP.md` is the canonical V1 specification. Never load it in full; read only the section required (index in `docs/references/CONTEXT.md`).
- If any reference file disagrees with `ROADMAP.md`, `ROADMAP.md` wins.

## Folder Map

```text
versus-minigames-app/
├── CLAUDE.md              (Layer 0: you are here, always loaded)
├── CONTEXT.md             (Layer 1: task routing and shared resources)
├── apps/mobile/           (Layer 2: CONTEXT.md + AGENTS.md, Expo iOS app)
├── packages/game-core/    (Layer 2: CONTEXT.md, pure deterministic rules)
├── supabase/              (Layer 2: CONTEXT.md, SQL, pgTAP, Hono api)
├── scripts/               (Layer 2: CONTEXT.md, content/board generators)
├── web/                   (Layer 2: CONTEXT.md, static invite landing)
├── workflows/             (Layer 2/4: repeatable multi-stage ICM pipelines)
├── docs/references/       (Layer 3: canonical rules, status, CLI, gotchas)
├── docs/{decisions,plans,ai,evidence}/  (ADRs, plans, write-ups, screenshots)
├── ROADMAP.md             (V1 spec, read selectively by § section)
└── PROMPT_LOG.md          (append an entry for every AI-assisted change)
```

## Triggers

| Keyword | Action |
|---------|--------|
| `status` | Read `docs/references/status.md` ("Current Snapshot") and scan `workflows/*/stages/*/output/` to show pipeline progress |
| `audit-context` | Check ICM guardrails in `docs/references/icm-conventions.md` across the repo |

## Routing

| You want to... | Go To |
|----------------|-------|
| Route any coding task or find shared resources | `CONTEXT.md` |
| Work on pure game rules, Elo, economy, guardrail | `packages/game-core/CONTEXT.md` |
| Work on SQL migrations, RLS, pgTAP, or Hono `api` | `supabase/CONTEXT.md` |
| Work on Expo screens, theme, or game renderers | `apps/mobile/CONTEXT.md` |
| Run a repeatable multi-stage pipeline (new game or phase) | `workflows/CONTEXT.md` |
| Check hard rules, live status, commands, or gotchas | `docs/references/CONTEXT.md` |

## What to Load

| Task | Load These | Do NOT Load |
|------|-----------|-------------|
| Any task (baseline) | `docs/references/non-negotiables.md` ("Non-Negotiables"), matching area `CONTEXT.md` | Full `ROADMAP.md`, `PROMPT_LOG.md` history, unrelated subsystem docs |
| Pure game logic | `packages/game-core/CONTEXT.md` + `ROADMAP.md` §9.x | `mobile-ui.md`, `simulator-qa.md`, `backend-and-db.md` |
| Backend / SQL / API | `supabase/CONTEXT.md` + `backend-and-db.md` | `mobile-ui.md`, `simulator-qa.md` |
| Mobile UI / simulator | `apps/mobile/CONTEXT.md` + `apps/mobile/AGENTS.md` + `mobile-ui.md` | `backend-and-db.md` (unless changing API contract) |
| Planning / closeout | `workflows/feature-phase/CONTEXT.md` + `docs/references/status.md` | Unrelated phase plans or evidence images |

## Closeout Rule

After every task: run checks (`docs/references/commands-and-tooling.md`), tick `ROADMAP.md` §11 if applicable, update `docs/references/status.md` ("Current Snapshot"), append `PROMPT_LOG.md`, and make a Conventional Commit.
