#!/bin/bash
# Essais d'Éclaireur. Dans la vraie fenêtre de l'application (version d'essai, posée hors de vue) : ecran, voix, affichage (ou une seule partie : affichage choix), tri-ecran, liste, application, oreille, sans-ia (l'application seule, avec des demandes dites comme on parle), limites (zoom, noms bizarres, fichiers abîmés, gros dossiers, phrases), pieges-francais (les pièges du français parlé).
# zoom-endroits : « zoome sur la partie gauche », « … sur la personne du milieu ». nommer : « trouve un nom », avec l'IA d'Apple installée sur ce Mac.
# mots-surs relit ce que la vraie dictée a écrit des phrases sûres ; « node essais/mots-surs.mjs » les fait réécouter (deux minutes, seul).
# autorisations : l'écran du premier lancement, sur un faux Mac qui dit oui ou non. ordres-rares rejoue ce que la vraie dictée a écrit des ordres rares ; « node essais/ordres-rares.mjs ecouter » les fait réécouter (cinq minutes, seul). porte : la mise en sourdine du bruit.
# regle-ana : « Ana » obligatoire pour toucher aux fichiers, facultatif pour regarder.
# À part, car il mesure et ne juge pas : « node essais/bruit.mjs », la vraie dictée avec une conversation ou de la musique derrière la voix (cinq minutes, seul).
# Sans fenêtre : moteur, tri-moteur, ia, parcours et gestes (sur de faux disques, branchés quelques secondes). parcours-ecran : la même chose à la voix, dans la fenêtre. Ou tout. Le vrai micro n'est jamais ouvert.
set -uo pipefail
cd "$(dirname "$0")/.."
export PATH="$PATH:/opt/homebrew/bin:$(ls -d "$HOME"/.nvm/versions/node/*/bin 2>/dev/null | tail -1)"
mkdir -p donnees/essais
# Un essai interrompu laisse son faux disque branché, et le suivant en compte un de trop.
if [ "${1:-tout}" = tout ]; then for d in "/Volumes/ESSAI SSD"*; do [ -d "$d" ] && hdiutil info | grep -q "/ecl-dmg-" && hdiutil detach "$d" > /dev/null; done; fi
if [ ! -x donnees/lecteur ] || [ -n "$(find moteur/lecteur -name '*.swift' -newer donnees/lecteur)" ]; then swiftc -O -swift-version 5 moteur/lecteur/*.swift -o donnees/lecteur || exit 1; fi
[ -d demo/Maison ] || python3 demo/fabriquer.py || exit 1
[ -d demo/Bazar ] || python3 demo/bazar.py || exit 1
[ -d demo/Rangement ] || python3 demo/rangement.py || exit 1
./demo/dates.sh || exit 1
[ -d demo/Sortes ] || python3 demo/sortes.py || exit 1
[ -d demo/Essai ] || ./demo/essai.sh || exit 1
# La version d'essai se fabrique hors du projet et s'efface à la fin : elle ne doit jamais se mêler à l'application installée.
case "${1:-tout}" in moteur|tri-moteur|ia|parcours|gestes|mots-surs|porte) ;; *) if [ -z "${ECLAIREUR_ESSAI:-}" ]; then
  ATELIER=$(mktemp -d) && ATELIER=$(cd "$ATELIER" && pwd -P); A="$ATELIER/Éclaireur essai.app"
  trap '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -u "$A" 2>/dev/null; rm -rf "$ATELIER"' EXIT
  ./app/construire.sh essai "$ATELIER" > "$ATELIER/dit.txt" || { echo "La version d'essai n'a pas pu être fabriquée."; cat "$ATELIER/dit.txt"; exit 1; }; export ECLAIREUR_ESSAI="$A"; fi ;; esac
un() { case "$1" in
  moteur) node --test --test-reporter=spec essais/moteur.test.mjs ;;
  parcours|gestes) node --test --test-reporter=spec "essais/$1.test.mjs" ;;
  tri-moteur) node --test --test-reporter=spec essais/tri.test.mjs ;;
  ia|ecran|voix|liste|application|oreille|parcours-ecran|sans-ia|limites|pieges-francais|zoom-endroits|nommer|autorisations|ordres-rares|porte|regle-ana) node --no-warnings "essais/$1.mjs" ;;
  mots-surs) node --no-warnings essais/mots-surs.mjs juger ;;
  affichage|tri-ecran) node --no-warnings "essais/$1.mjs" ${2:-} ;;
  *) echo "moteur, tri-moteur, ia, ecran, voix, affichage, tri-ecran, liste, application, oreille, parcours, gestes, parcours-ecran, sans-ia, limites, pieges-francais, mots-surs, zoom-endroits, nommer, autorisations, ordres-rares, porte, regle-ana ou tout"; return 2 ;; esac; }
if [ "${1:-tout}" != tout ]; then un "$@"; exit; fi
# En vagues : trop de fenêtres à la fois ralentiraient le Mac et fausseraient les essais. La voix et l'oreille mesurent des temps : la voix passe sans l'essai du moteur, qui lance d'autres Ana, et l'oreille avec peu de monde.
V="$HOME/Library/Application Support/Éclaireur/autorisations.json"; V0=$(stat -f %m "$V" 2>/dev/null)
# Avant chaque vague, attendre que le Mac soit libre à 60 % (deux minutes au plus) : un autre programme peut l'occuper.
# « voix » et « oreille » mesurent des temps : ratées pendant que le Mac a plus de travail que de cœurs, elles sont rejouées une fois au calme, et c'est écrit. Les autres jamais.
charge() { [ "$(sysctl -n vm.loadavg | awk '{ print int($2) }')" -gt "$(sysctl -n hw.ncpu)" ]; }
calme() { for _ in $(seq 24); do L=$(top -l 2 -s 2 -n 0 | awk '/CPU usage/ { l = $7 } END { print int(l) }'); [ "${L:-0}" -ge 60 ] && return; sleep 3; done; echo "Le Mac est resté occupé (libre à ${L:-?} %) : les temps mesurés peuvent être faux."; }
T=$(mktemp -d); for v in "moteur tri-moteur ecran ia" "parcours affichage" "voix" "tri-ecran ordres-rares" "gestes liste" "parcours-ecran" "sans-ia mots-surs autorisations" "limites zoom-endroits" "pieges-francais nommer porte" "regle-ana" "application oreille"; do calme; for x in $v; do (un $x > "$T/$x" 2>&1; C=$?; if [ $C != 0 ] && charge && { [ $x = voix ] || [ $x = oreille ]; }; then calme; un $x > "$T/$x" 2>&1; C=$?; echo " (au deuxième passage : raté au premier, sur un Mac trop occupé)" > "$T/$x.note"; fi; echo $C > "$T/$x.code") & done; wait; done
R=0; for x in moteur tri-moteur ia parcours gestes ecran voix affichage tri-ecran liste parcours-ecran sans-ia limites pieges-francais mots-surs zoom-endroits nommer autorisations ordres-rares porte regle-ana application oreille; do C=$(cat "$T/$x.code"); if [ "$C" = 0 ]; then echo "$x : bon$(cat "$T/$x.note" 2>/dev/null)"; else echo "$x : RATÉ"; cat "$T/$x"; R=1; fi; done; tail -1 "$T/oreille"
[ "$V0" = "$(stat -f %m "$V" 2>/dev/null)" ] || echo "À vérifier : les vraies autorisations ont changé pendant les essais (normal seulement si tu t'es servi d'Éclaireur en même temps)."
# Les ratés sont redits à la fin, et leur trace est gardée.
[ $R = 0 ] || { mkdir -p donnees/essais; for x in $(ls "$T" | grep -vE "code|note"); do [ "$(cat "$T/$x.code")" = 0 ] || { cp "$T/$x" "donnees/essais/$x.txt"; echo "--- $x"; grep -E -A6 "^ *✖|^erreur /" "$T/$x" | cut -c1-260 | head -30; }; done; }
rm -rf "$T"; exit $R
