# ICM Conventions for Versus Minigames

This repository applies the Interpretable Context Methodology (ICM) to keep coding-agent context small, modular, and auditable.

## Five-Layer Hierarchy

Agents read down the layers and stop as soon as they have what they need:

```text
Layer 0: CLAUDE.md                 "Where am I?"            Always loaded (<80 lines)
Layer 1: CONTEXT.md                "Where do I go?"         Read on entry (<80 lines)
Layer 2: Area or Stage CONTEXT.md  "What do I do?"          Read per task (<80 lines)
Layer 3: docs/references/*.md      "What rules apply?"      Loaded selectively (<200 lines)
Layer 4: outputs, plans, code      "What am I working on?"  Per-task artifacts
```

- **Layer 3 is the factory:** stable rules, conventions, and design constraints.
- **Layer 4 is the product:** per-run specs, plans, stage outputs, and diffs.

## Core Rules

1. **`CONTEXT.md` is routing, not content:** Every `CONTEXT.md` answers three questions: what this folder is, what to load, and what the process is. Never paste full rules or long examples into a `CONTEXT.md`.
2. **Selective section routing:** Every Inputs table specifies the exact section of a file to read (or "Full file" only when truly needed). Never auto-import `ROADMAP.md` or large docs into `CLAUDE.md`.
3. **Canonical sources:** Every rule lives in ONE file. Other files link to it. If a rule appears in two places, turn one into a pointer.
4. **One-way references:** Downstream layers point to upstream layers (stages -> references -> code/ROADMAP). Reference files never point back to stages or `CONTEXT.md` routers.
5. **Stage contracts:** Every workflow stage `CONTEXT.md` uses the standard shape: `Inputs`, `Process`, `Checkpoints` (for creative/design stages), `Audit` (pass/fail table), and `Outputs`.
6. **Stage handoffs via `output/`:** Workflow stages write plain-text markdown to `output/`. Humans can inspect and edit any output file before the next stage runs.
7. **Specs are contracts:** Specification stages define WHAT and WHEN (rules, invariants, UX states), never HOW (exact component props or line-by-line code).
8. **Docs over outputs:** Agents learn coding and UI patterns from canonical reference docs (`docs/references/`, ADRs, `AGENTS.md`), not by copying older files or past stage outputs.

## Trigger Keywords

- **`status`**: Scan `docs/references/status.md` ("Current Snapshot") and all `workflows/*/stages/*/output/` folders to render pipeline completion status.
- **`audit-context`**: Verify all ICM guardrails below across the repository and report any violations.

## Quality Guardrails

- Root `CLAUDE.md` and every `CONTEXT.md`: **under 80 lines**.
- Every file in `docs/references/`: **under 200 lines** (split if larger).
- No `@ROADMAP.md` or bulk `@file` imports in `CLAUDE.md`.
- Every persistent empty folder (such as `output/`) contains a `.gitkeep` file.
- No Unicode em dashes in ICM context or reference files.
- Do not commit ephemeral `workflows/*/stages/*/output/*.md` run artifacts unless intentionally archiving a run.
