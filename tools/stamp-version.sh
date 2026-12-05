#!/bin/sh
# Stamp a new version before each release, so every phone downloads the new files (see the loader in index.html).
# Usage:  sh tools/stamp-version.sh && git add version.json && git commit ...
cd "$(dirname "$0")/.." || exit 1
v=$(date -u +%Y%m%d-%H%M%S)
printf '{ "v": "%s" }\n' "$v" > version.json
echo "version.json -> $v"
