# Invite Landing Site (`web/`)

Static landing page and universal link verification files (`apple-app-site-association`, `assetlinks.json`) for friend invite links.

## Inputs

| Source | File/Location | Section/Scope | Why |
|--------|--------------|---------------|-----|
| Web docs | `README.md` | Full file | Deployment, domain, and Apple Team ID setup |
| Invite config | `../docs/references/commands-and-tooling.md` | Native Builds and EAS | `INVITE_HOST` and `INVITE_BASE_URL` behavior |
| Deep link testing | `../docs/references/simulator-qa.md` | Two-User Flows, Deep Links, and Network Simulation | `xcrun simctl openurl` test command |

## Process

1. Keep `web/` dependency-free static HTML, CSS, and JSON (no build step, no web app scope creep per `ROADMAP.md` §2).
2. Ensure `.well-known/apple-app-site-association`, `_headers`, and `_redirects` preserve exact JSON content types and `/i/<code>` routing.
3. Test invite fallback links locally on the iOS simulator (`versus://i/<code>`).

## Audit

| Check | Pass Condition |
|-------|---------------|
| Scope boundary | Static invite landing only (no browser gameplay or account UI) |
| Valid JSON | `.well-known/` files parse cleanly as JSON |
| Formatting | `pnpm format:check` passes |

## Outputs

| Artifact | Location | Format |
|----------|----------|--------|
| Static landing assets | `web/` | HTML, CSS, JSON |
