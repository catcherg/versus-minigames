#!/usr/bin/env bash
# Runs once after the dev container / Codespace is created (devcontainer.json postCreateCommand).
# Versions must match docs/decisions/0002-versions.md.
set -euo pipefail

PNPM_VERSION="12.16.1" # same as "packageManager" in the root package.json

cd "$(dirname "$0")/.."

echo "==> pnpm ${PNPM_VERSION}"
# Corepack is no longer bundled with Node 25+, so install pnpm with npm. The image's npm global
# prefix (/usr/local/share/npm-global) belongs to the node user, so no sudo is needed.
if [ "$(pnpm --version 2>/dev/null || true)" != "${PNPM_VERSION}" ]; then
  npm install --global "pnpm@${PNPM_VERSION}"
  hash -r
fi

echo "==> pnpm install --frozen-lockfile"
pnpm install --frozen-lockfile

echo "==> Toolchain"
echo "node      $(node --version)"
echo "pnpm      $(pnpm --version)"
echo "deno      $(deno --version | head -n 1)"
echo "docker    $(docker --version)"
echo "dockerd   $(docker info --format '{{.ServerVersion}}' 2>/dev/null || echo 'not ready yet (it starts with the container)')"
echo "supabase  $(pnpm exec supabase --version)"

cat <<'EOF'

Ready. Next:
  pnpm lint && pnpm typecheck && pnpm test
  pnpm exec supabase start && pnpm exec supabase test db
See README.md (Quickstart) and docs/dev-environments.md.
EOF
