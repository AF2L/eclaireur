#!/bin/bash
# Refait demo/Essai, ou le dossier donné : la démonstration, neuve. Des papiers inventés en vrac, plus une vidéo, deux sons, un ZIP et un fichier inconnu.
# Il est à part, pour que l'essayer ne change jamais les papiers qui servent aux essais.
cd "$(dirname "$0")" || exit 1
D=${1:-$PWD/Essai}
[ -d Rangement ] || python3 rangement.py || exit 1
./dates.sh; rm -rf "$D" && cp -Rp Rangement "$D" && cp -p Sortes/Divers/* "$D/Téléchargements/"
