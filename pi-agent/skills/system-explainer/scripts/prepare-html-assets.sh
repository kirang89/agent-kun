#!/bin/sh
set -eu

MERMAID_VERSION="11.16.0"
MERMAID_SHA256="74d7c46dabca328c2294733910a8aa1ed0c37451776e8d5295da38a2b758fb9b"
MERMAID_URL="https://cdn.jsdelivr.net/npm/mermaid@${MERMAID_VERSION}/dist/mermaid.min.js"

if [ "$#" -ne 1 ] || [ -z "$1" ]; then
  printf 'Usage: %s <wiki-assets-directory>\n' "$0" >&2
  exit 2
fi

script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
target_dir=$1
temp_file=$(mktemp "${TMPDIR:-/tmp}/system-explainer-mermaid.XXXXXX")
trap 'rm -f "$temp_file"' EXIT HUP INT TERM

mkdir -p "$target_dir"
curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \
  "$MERMAID_URL" --output "$temp_file"

if command -v shasum >/dev/null 2>&1; then
  actual_sha=$(shasum -a 256 "$temp_file" | awk '{print $1}')
elif command -v sha256sum >/dev/null 2>&1; then
  actual_sha=$(sha256sum "$temp_file" | awk '{print $1}')
else
  printf 'Cannot verify Mermaid: shasum or sha256sum is required.\n' >&2
  exit 1
fi

if [ "$actual_sha" != "$MERMAID_SHA256" ]; then
  printf 'Mermaid checksum mismatch: expected %s, got %s.\n' "$MERMAID_SHA256" "$actual_sha" >&2
  exit 1
fi

cp "$script_dir/../assets/styles.css" "$target_dir/styles.css"
mv "$temp_file" "$target_dir/mermaid.min.js"
trap - EXIT HUP INT TERM
