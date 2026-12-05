# Reference Library

Canonical Layer 3 documentation for Versus Minigames. Every rule lives in one file below. Load only the specific section required by your task.

## Reference Routing

| Topic | File | Key Sections |
|-------|------|--------------|
| Hard rules, scope, workflow | `non-negotiables.md` | Non-Negotiables, Working Agreement, Locked Stack, Naming Conventions |
| System design, numbers, ADRs | `architecture.md` | Data Paths, Repo Layout, Key Numbers, ADR Index |
| Live progress and blockers | `status.md` | Current Snapshot, Open Blockers, Spec Gaps, Phase History |
| CLI, pnpm, Docker, EAS | `commands-and-tooling.md` | Daily Commands, Package Manager Rules, Native Builds, Formatting |
| Postgres, pgTAP, Hono API | `backend-and-db.md` | Edge Function Rules, Database and SQL, Testing Gotchas, Game Content |
| Expo UI, theme, navigation | `mobile-ui.md` | Design System, Navigation and Realtime, API and Renderers, Unit Tests |
| iOS simulator verification | `simulator-qa.md` | Simulator and Metro, Env Overrides, Input Quirks, Network and Deep Links |
| ICM rules for this repo | `icm-conventions.md` | Five-Layer Hierarchy, Core Rules, Quality Guardrails |
| Hosted environments deploy | `../dev-environments.md` | Full file (hosted `dev` deploy steps) |

## ROADMAP.md Selective Section Map

`ROADMAP.md` is the canonical V1 specification. Never load the entire file. Read only the section needed:

| Need | Section in `ROADMAP.md` |
|------|-------------------------|
| Working agreement and process | §0 |
| Product journeys and scope / never-cut list | §1, §2 |
| Global constraints and locked stack | §3, §4 |
| Architecture and API route contracts | §5, §6 |
| Database schema, SQL functions, RLS | §7 |
| Match lifecycle, settlement, timers, economy, EV | §8 |
| GameModule contract and game specs | §9 (§9.0 contract, §9.1-9.6 games) |
| Elo, guardrail, Darts Bot, integrity, AI features | §10 |
| Phase tasks and checkboxes | §11 |
| Testing strategy, V1 DoD, open decisions | §12, §13, §14 |
| Constants, prompt log, PR, walkthrough templates | Appendix A, B, C, D |
