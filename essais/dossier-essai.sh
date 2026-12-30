#!/bin/bash
# Fabrique le dossier « Essai Éclaireur » des essais : des photos, des badges, des papiers inventés, et des pièges. Refuse de toucher à un dossier qu'il n'a pas fait.
# Les images sont celles de demo/images, recadrées. Leurs noms ne disent pas ce qu'on y voit : ce sont des mots français que la dictée écrit parfois de travers, et c'est ce qu'on essaie.
#   essais/dossier-essai.sh [où]     (par défaut : ~/Documents/Essai Éclaireur)
set -euo pipefail
ICI="$(cd "$(dirname "$0")/.." && pwd)"; OU="${1:-$HOME/Documents/Essai Éclaireur}"; I="$ICI/demo/images"; MARQUE=".fait-par-eclaireur"
if [ -e "$OU" ]; then [ -e "$OU/$MARQUE" ] || { echo "« $OU » existe et n'est pas à moi : je n'y touche pas."; exit 1; }; chflags -R nouchg "$OU"; chmod -R u+rwX "$OU"; rm -rf "$OU"; fi
mkdir -p "$OU"/{Photos,Badges,Papiers,Vacances,"À trier"}; touch "$OU/$MARQUE"
p() { sips "$I/$1.jpg" -c "$2" "$3" --cropOffset "$4" "$5" --out "$OU/Photos/$6" > /dev/null; }   # image, haut, large, décalé de haut, de gauche, nom
p lac 900 1500 60 60 "Le viaduc.jpg"; p mer 900 1500 60 60 "Le pont du train.jpg"; p phoque 900 1500 120 60 "La prairie.jpg"; p erable 900 1500 60 60 "Les chênes.jpg"
p voiture 900 1500 60 60 "Le belvédère.jpg"; p statues 940 600 20 500 "La croix du Bois.jpg"; p lac 600 1000 380 100 "La vieille maison.jpg"; p pomme 900 900 60 350 "Le blason.jpg"
sips -s format png "$OU/Photos/Le blason.jpg" --out "$OU/Photos/Le blason.png" > /dev/null; rm "$OU/Photos/Le blason.jpg"
n=0; for f in bleu-1 bleu-2 cuivre-1 cuivre-2 etoile feuille-1 feuille-2 lune soleil vague-1 vague-2 vert-1; do
  sips -s format png "$I/pomme.jpg" -c 420 420 --cropOffset $((n * 40)) $((300 + n * 50)) --out "$OU/Badges/$f.png" > /dev/null; n=$((n + 1)); done
for f in "$ICI"/demo/Maison/{Voiture,Recettes,Assurance}; do cp -Rp "$f" "$OU/Papiers/"; done
