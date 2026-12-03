#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
mkdir -p .cache/bin
corepack enable pnpm --install-directory "$root/.cache/bin"
export PATH="$root/.cache/bin:$PATH"
export COREPACK_HOME="$root/.cache/corepack"
exec corepack pnpm "$@"
