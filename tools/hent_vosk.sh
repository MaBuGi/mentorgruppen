#!/usr/bin/env bash
# Henter talemodellen til tegnebrættets mikrofon (Vosk, engelsk, 41 MB, Apache-2.0) og pakker den til vosk-browser.
# Lægger den i web/public/vosk/ (ikke i git). Køres af .github/workflows/pages.yml og én gang lokalt før npm run dev.
set -euo pipefail
NAVN=vosk-model-small-en-us-0.15
SHA=30f26242c4eb449f948e42cb302dd7a686cb29a3423a8367f99ff41780942498
UD="$(cd "$(dirname "$0")/.." && pwd)/web/public/vosk"
[ -s "$UD/$NAVN.tar.gz" ] && { echo "Findes allerede: $UD/$NAVN.tar.gz"; exit 0; }
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
curl -fsSL --retry 3 -o "$T/m.zip" "https://alphacephei.com/vosk/models/$NAVN.zip"
echo "$SHA  $T/m.zip" | sha256sum -c -
mkdir "$T/u"; unzip -q "$T/m.zip" -d "$T/u"
mkdir -p "$UD"
tar -C "$T/u" -czf "$T/m.tar.gz" "$NAVN"
mv "$T/m.tar.gz" "$UD/$NAVN.tar.gz"
ls -lh "$UD"
