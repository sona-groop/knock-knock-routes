#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Builds the Linux download for a release: dist/KnockKnockRoutes-Linux.tar.gz
# dist/KnockKnockRoutes-Linux-Installer.sh, and the web version, dist/KnockKnockRoutes-Web.zip.
#   bash scripts/make-linux-download.sh [TAG]     (default: the newest tag)
# The download holds the app's code from TAG. The starter "knock-knock-routes" at the top runs it.
set -euo pipefail
cd "$(dirname "$0")/.."
TAG=${1:-$(git describe --tags --abbrev=0)}
OUT=dist; mkdir -p "$OUT"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
git archive --prefix=KnockKnockRoutes/ "$TAG" | tar x -C "$W"
# Only the starter and the .sh scripts may be marked as programs.
find "$W/KnockKnockRoutes" -type f -exec chmod a-x {} +
chmod +x "$W/KnockKnockRoutes/knock-knock-routes" "$W/KnockKnockRoutes"/scripts/*.sh
tar czf "$OUT/KnockKnockRoutes-Linux.tar.gz" --owner=0 --group=0 --sort=name -C "$W" KnockKnockRoutes
cp scripts/linux-installer.sh "$OUT/KnockKnockRoutes-Linux-Installer.sh"
(cd "$W/KnockKnockRoutes/www" && zip -qr - .) > "$OUT/KnockKnockRoutes-Web.zip"
echo "Made $OUT/KnockKnockRoutes-Web.zip, $OUT/KnockKnockRoutes-Linux.tar.gz and $OUT/KnockKnockRoutes-Linux-Installer.sh from $TAG."
