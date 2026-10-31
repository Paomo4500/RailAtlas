#!/bin/zsh
set -eu
cd "$(dirname "$0")"
if [[ ! -x node_modules/.bin/cap ]]; then
  npm ci
fi
npm run ios:sync
npm run ios:open
