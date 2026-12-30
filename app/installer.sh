#!/bin/bash
# Fabrique la vraie application, remplace celle d'avant dans Applications, et n'en laisse qu'une seule sur le Mac.
set -euo pipefail
cd "$(dirname "$0")/.."
LS=/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister; BUT="/Applications/Éclaireur.app"
ATELIER=$(mktemp -d); ATELIER=$(cd "$ATELIER" && pwd -P); NEUF="$ATELIER/Éclaireur.app"; trap '"$LS" -u "$NEUF" 2>/dev/null || true; rm -rf "$ATELIER"' EXIT
./app/construire.sh vrai "$ATELIER" > /dev/null
# Le « É » du nom empêche pgrep de la retrouver : on cherche le reste du chemin.
ouvertes() { LC_ALL=C pgrep -f "^/Applications/[^/]*claireur[.]app/Contents/${1:-}" || true; }
P=$(ouvertes MacOS/Eclaireur); if [ -n "$P" ]; then kill $P; for _ in $(seq 60); do [ -z "$(ouvertes)" ] && break; sleep .1; done; [ -z "$(ouvertes)" ] || { echo "✖ l'ancienne application ne s'arrête pas : rien n'est remplacé"; exit 1; }; fi
rm -rf "$BUT"; ditto "$NEUF" "$BUT"; "$LS" -u "$NEUF" 2>/dev/null || true; rm -rf "$NEUF"; "$LS" -f "$BUT"; ./app/verifier.sh
