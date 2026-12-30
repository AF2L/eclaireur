#!/bin/bash
# Une seule application Éclaireur sur le Mac, bien signée et à jour avec le projet.
cd "$(dirname "$0")/.."; A="/Applications/Éclaireur.app"; R=0; non() { echo "✖ $1"; R=1; }; oui() { echo "✔ $1"; }
codesign --verify --deep --strict "$A" 2>/dev/null && oui "installée et bien signée" || non "l'application manque ou sa signature est abîmée"
[ "$(plutil -extract CFBundleIdentifier raw "$A/Contents/Info.plist" 2>/dev/null)" = com.af2l.eclaireur ] && ! grep -qa "ECLAIREUR_SANS_MOTEUR" "$A/Contents/MacOS/Eclaireur" && oui "c'est la vraie, pas la version d'essai" || non "c'est la version d'essai"
diff -rq --exclude .DS_Store page "$A/Contents/Resources/eclaireur/page" > /dev/null && diff -rq --exclude .DS_Store --exclude lecteur moteur "$A/Contents/Resources/eclaireur/moteur" > /dev/null && oui "à jour avec le projet" || non "elle n'est pas à jour"
L=$(/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -dump | sed -n 's/^path: *\(.*claireur[^/]*\.app\) (0x.*/\1/p' | sort -u)
[ "$(echo "$L" | grep -c .)" = 1 ] && oui "le Mac n'en connaît qu'une" || non "le Mac en connaît plusieurs : $L"
F=$(find /Applications "$HOME/Applications" "$HOME/Desktop" "$HOME/.Trash" "$PWD" "${TMPDIR:-/tmp}" -maxdepth 7 -name "*claireur*.app" -prune 2>/dev/null | sort -u); [ "$(echo "$F" | grep -c .)" = 1 ] && oui "une seule copie sur le disque" || non "plusieurs copies : $F"
# Le programme en marche et le fichier installé doivent être le même : une ancienne fenêtre restée ouverte garde l'ancien.
P=$(LC_ALL=C pgrep -f "^/Applications/[^/]*claireur[.]app/Contents/MacOS/Eclaireur"); if [ -n "$P" ]; then I=$(stat -f %i "$A/Contents/MacOS/Eclaireur"); [ "$(echo "$P" | grep -c .)" = 1 ] && lsof -a -p "$P" -d txt -Fi | grep -qx "i$I" && oui "celle qui est ouverte est bien celle installée" || non "une ancienne version est encore ouverte"; fi
exit $R
