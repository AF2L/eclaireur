#!/bin/bash
# Fabrique l'application. construire.sh vrai|essai <dossier>. La version d'essai se laisse conduire par essais/pilote.mjs ; elle ne s'installe jamais.
set -euo pipefail
cd "$(dirname "$0")/.."
SORTE=${1:?vrai ou essai}; OU=${2:?dossier}; N=${ECLAIREUR_NODE:-$(command -v node || true)}; D=(); [ "$SORTE" = essai ] && D=(-D ESSAI)
[ -x "$N" ] && [ "$("$N" -p 'process.versions.node.split(".")[0] >= 22 && process.arch === "arm64"')" = true ] || { echo "Il faut Node 22 ou plus, version Apple Silicon (nodejs.org)."; exit 1; }
mkdir -p "$OU"; A="$OU/Éclaireur.app"; [ "$SORTE" = essai ] && A="$OU/Éclaireur essai.app"; C="$A/Contents"
rm -rf "$A"; mkdir -p "$C/MacOS" "$C/Helpers" "$C/Resources/eclaireur" donnees
swiftc -O -parse-as-library -swift-version 5 -target arm64-apple-macos26.0 ${D[@]+"${D[@]}"} app/*.swift -o "$C/MacOS/Eclaireur" 2> "$OU/avis.txt" & S=$!
[ -x donnees/lecteur ] && [ -z "$(find moteur/lecteur -name '*.swift' -newer donnees/lecteur)" ] || swiftc -O -swift-version 5 moteur/lecteur/*.swift -o donnees/lecteur
xcrun actool app/icone/Eclaireur.icon --compile "$C/Resources" --app-icon Eclaireur --platform macosx --minimum-deployment-target 26.0 --output-partial-info-plist "$OU/icone.plist" --output-format human-readable-text > "$OU/icone.txt" 2>&1 || { cat "$OU/icone.txt"; exit 1; }
wait $S || { cat "$OU/avis.txt"; exit 1; }
cp donnees/lecteur "$C/Helpers/eclaireur-lecteur"; cp "$N" "$C/Helpers/eclaireur-moteur"; cp app/Info.plist "$C/Info.plist"
[ "$SORTE" = essai ] && { plutil -replace CFBundleIdentifier -string com.af2l.eclaireur.essai "$C/Info.plist"; plutil -remove LSMultipleInstancesProhibited "$C/Info.plist"; }
rsync -a --exclude .DS_Store moteur page "$C/Resources/eclaireur/"; rm -r "$C/Resources/eclaireur/moteur/lecteur"; [ "${OU#/}" != "$OU" ] || { echo "Donne un chemin complet."; exit 1; }; ./demo/essai.sh "$C/Resources/exemple"
# Sans certificat, la signature est faite sur place (« - ») : l'application marche sur ce Mac, mais il redemande ses accords à chaque nouvelle version.
# Avec un certificat, les accords restent : ECLAIREUR_SIGNATURE="Apple Development: …" ./app/installer.sh
I=${ECLAIREUR_SIGNATURE:--}
codesign --force --sign "$I" "$C/Helpers/eclaireur-lecteur" 2>/dev/null; codesign --force --sign "$I" "$A" 2>/dev/null; codesign --verify --deep --strict "$A"
# Une première lecture d'un papier scanné : le Mac prépare sa reconnaissance de texte maintenant, plutôt qu'à la première ouverture.
printf '{"id":1,"quoi":"ouvrir","f":"%s"}\n' "$C/Resources/exemple/Téléchargements/scan0031.pdf" | "$C/Helpers/eclaireur-lecteur" | grep -q "Tilleuls" || { echo "Le lecteur ne lit pas les papiers scannés."; exit 1; }
rm -f "$OU/avis.txt" "$OU/icone.txt" "$OU/icone.plist"; echo "$A"
