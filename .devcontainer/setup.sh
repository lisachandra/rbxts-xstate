#!/bin/bash

set -e

curl -sSf https://mise.run | sh
export PATH="$HOME/.local/bin:$PATH"
echo "$HOME/.local/bin" >> "$GITHUB_PATH"
eval "$(mise activate bash)"
mise trust
mise install
pnpm install
