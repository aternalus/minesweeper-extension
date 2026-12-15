#!/usr/bin/env bash
# Updates this Minesweeper extension folder to the latest version on GitHub.
# Usage (macOS / Linux):  bash update.sh
set -euo pipefail

REPO="aternalus/minesweeper-extension"
DIR="$(cd "$(dirname "$0")" && pwd)"

version() { sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' "$DIR/manifest.json"; }
OLD="$(version)"

if [ -d "$DIR/.git" ] && command -v git >/dev/null 2>&1; then
  echo "Updating with git…"
  git -C "$DIR" pull --ff-only
else
  echo "Downloading the latest version…"
  TMP="$(mktemp -d)"
  trap 'rm -rf "$TMP"' EXIT
  curl -fsSL "https://codeload.github.com/$REPO/zip/refs/heads/main" -o "$TMP/latest.zip"
  unzip -q "$TMP/latest.zip" -d "$TMP"
  SRC="$(find "$TMP" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
  [ -f "$SRC/manifest.json" ] || { echo "Download looked wrong; nothing changed." >&2; exit 1; }
  cp -R "$SRC/." "$DIR/"
  chmod +x "$DIR/update.sh" 2>/dev/null || true
fi

NEW="$(version)"
if [ "$OLD" = "$NEW" ]; then
  echo "Already up to date (version $NEW)."
else
  echo "Updated $OLD -> $NEW."
fi
echo "Last step: open the Minesweeper popup and click Reload,"
echo "or click the reload icon on its card in chrome://extensions."
