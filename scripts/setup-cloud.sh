#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

export COREPACK_ENABLE_DOWNLOAD_PROMPT=0 NODE_USE_ENV_PROXY=1
bin="$HOME/.local/bin"
mkdir -p "$bin"
export PATH="$bin:$PATH"

if [[ "pnpm@$(pnpm --version)" != "$(node -p 'require("./package.json").packageManager')" ]]; then
  corepack enable --install-directory "$bin" pnpm
  hash -r
fi
version=$(cat .nvmrc)
if [[ "$(node --version)." != "v$version."* ]]; then
  PNPM_CONFIG_GLOBAL_BIN_DIR="$bin" pnpm runtime set --global node "$version"
  hash -r
fi
node --version
pnpm --version
pnpm install --frozen-lockfile
pnpm exec playwright install --only-shell chromium
pnpm --dir desktop exec install-electron
