# Éclaireur

**Français** · [English](README.en.md)

**Un explorateur de fichiers pour Mac, fait pour les IA : elles cherchent, il montre. Tu regardes et tu parles.**

[![Voir la vidéo](video/apercu.jpg)](video/eclaireur.mp4)

*Moins de deux minutes, avec le son. Les papiers, les images et les voix sont fabriqués. Rien n'est accéléré, seules les attentes vides sont coupées. La réponse de l'IA était préparée d'avance.*

## L'idée

Une IA sait lire tes fichiers, mais elle te les montre mal : un résumé dans une discussion, ou une fenêtre faite pour une souris.

Éclaireur est l'écran qui manque. L'IA dit quoi montrer. Lui ouvre le vrai papier, descend tout seul jusqu'au bon passage, le surligne, et pose la réponse à côté de sa preuve. Si les mots surlignés ne sont pas dans le papier, il refuse de les montrer.

Il marche aussi sans aucune IA branchée : tu parles, il ouvre, il cherche, il range.

- **Voir** : photos, PDF, Word, Excel, vidéos, sons, ZIP. « Ana, ouvre les statues », puis « zoome sur la personne du milieu ».
- **Chercher** : dans les noms et dans le texte des papiers, même scannés.
- **Agir** : copier, déplacer, renommer, jeter, éjecter un disque. Toujours avec « Ana, oui », et « Ana, annule » revient en arrière.
- **Ranger** : il propose où mettre chaque fichier en vrac. Tu dis oui ou non.
- **Trouver un nom** à une photo ou à un papier, avec l'IA d'Apple installée sur le Mac.

Tout ce qu'on peut lui dire est dans [GUIDE.md](GUIDE.md). L'idée de départ et ses doutes sont dans [VISION.md](VISION.md).

## À côté de Freefall ou de Skydive

[Freefall](https://github.com/walidboulanouar/freefall) et Skydive, dans ChatGPT, agissent à ta place sur le Mac : ils cliquent, ils tapent, ils ouvrent. Éclaireur ne les remplace pas. Il s'occupe de l'autre moitié : **montrer** ce qu'une IA a trouvé dans tes fichiers, d'une façon qui se comprend d'un coup d'œil.

Il parle MCP, le langage commun des IA. Il est pensé comme un complément de ces outils, mais n'a pas encore été essayé avec eux.

## Ce qui part, ce qui ne part pas

- **Sans IA branchée, rien ne quitte le Mac.** La dictée, la lecture des papiers scannés, la voix et la recherche se font sur place.
- **Avec une IA en ligne**, comme Claude, elle reçoit les noms des fichiers du dossier ouvert, les papiers qu'elle choisit de lire et tes questions. Jamais le son de ta voix.
- Tu peux fermer un dossier à l'IA, et couper le micro d'un clic. Il est éteint au départ.

Le détail, ligne par ligne : [GUIDE.md](GUIDE.md#tes-fichiers--ce-qui-part-ce-qui-ne-part-pas).

## L'essayer

Il faut un Mac avec une puce Apple, macOS 26 ou plus, Xcode et [Node](https://nodejs.org) 22 ou plus.

```bash
git clone https://github.com/AF2L/eclaireur.git && cd eclaireur
./app/installer.sh
```

L'application est fabriquée sur ton Mac, puis rangée dans Applications. Au premier lancement, elle demande le micro et l'accès aux fichiers.

Pour qu'elle réponde à voix haute (facultatif, environ 1,5 Go) :

```bash
./app/installer-voix.sh
```

## Brancher une IA

Avec Claude Code, ouvert dans ce dossier, c'est déjà prêt (`.mcp.json`). Pour une autre IA qui parle MCP : `node moteur/mcp.mjs`. Avec un simple terminal : `node moteur/ia.mjs aide`.

L'IA a dix outils. Elle peut lire, montrer et proposer. Par Éclaireur, elle ne déplace rien sans ton « Ana, oui ».

## Ce qu'il ne fait pas encore

- C'est un prototype, essayé sur un seul Mac.
- Il ne reconnaît pas qui parle : quelqu'un d'autre peut dire « Ana, oui ».
- Une IA qui a un terminal peut tricher et répondre à ta place.
- Les noms trouvés par l'IA d'Apple sont parfois faux : elle a pris un bébé phoque pour un ours.
- Une conversation à côté de toi lui fait rater des demandes. Il ne touche alors à rien.
- Les gestes sur les disques ont été essayés sur de faux disques, pas sur un vrai SSD.
- Il ne parle que français.

## Les essais

`./essais/lancer.sh` joue tout, dans la vraie fenêtre : plus de 700 phrases dites comme on parle, des fichiers abîmés, des noms bizarres. Le vrai micro n'est jamais ouvert. Certains essais demandent la voix et Apple Intelligence.

## Fait avec

- La voix d'Ana : [Pocket TTS](https://github.com/kyutai-labs/pocket-tts), de Kyutai (code MIT, modèle CC BY 4.0), voix « estelle ».
- Dans la vidéo, les voix qui demandent sont fabriquées aussi avec Pocket TTS : « michael », tirée du corpus [VCTK](https://datashare.ed.ac.uk/handle/10283/3443) (CC BY 4.0), et « marius », donnée par un volontaire (CC0).
- La dictée, Vision, Spotlight et Apple Intelligence, fournis par macOS.
- La police [Schibsted Grotesk](https://github.com/schibsted/schibsted-grotesk) (licence OFL).
- Les images d'exemple sont calculées en 3D avec Blender. Les personnages viennent de [MakeHuman](http://www.makehumancommunity.org) (CC0).

Les papiers d'exemple sont inventés : aucune personne, aucune entreprise réelle.

L'idée et les choix : AF2L. Le code a été écrit avec Claude. La licence de ce projet n'est pas encore choisie.
