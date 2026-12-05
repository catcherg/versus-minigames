# Repeatable Workflows (`workflows/`)

Numbered ICM stage pipelines for repeatable, multi-step engineering workflows with human-editable handoffs between stages.

## Available Pipelines

| Workflow | Go To | Use When |
|----------|-------|----------|
| Add a new minigame | `new-game/CONTEXT.md` | Implementing Trivia, Pool, or any future `GameModule` end-to-end |
| Execute a roadmap phase | `feature-phase/CONTEXT.md` | Planning, building, verifying, and closing out a phase or multi-PR feature |

## Triggers

| Keyword | Action |
|---------|--------|
| `status` | Scan every `workflows/*/stages/*/output/` folder and print ASCII pipeline progress (COMPLETE if non-`.gitkeep` files exist, PENDING otherwise) |

## Stage Handoff Rules

- Each stage writes its markdown artifact to its own `output/` folder (`[slug]-[artifact].md`).
- Inspect or edit any file in `output/` before starting the next stage; the next stage reads whatever you leave there.
- Start a fresh agent session per stage whenever context grows large.
- Stage `output/*.md` files are git-ignored working artifacts (only `.gitkeep` is committed). Permanent artifacts live in `docs/plans/`, `docs/decisions/`, `docs/evidence/`, and source folders.
