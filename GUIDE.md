# Le guide d'Éclaireur

Tout ce qu'on peut lui dire, et ce qui se passe derrière. La présentation et l'installation sont dans [README.md](README.md).

## Tes fichiers : ce qui part, ce qui ne part pas

**Rien ne part, sauf si tu branches une IA en ligne, comme Claude.**

| | Sans IA branchée | Avec une IA branchée |
|---|---|---|
| Les noms et les dates des fichiers | restent sur ton Mac | elle peut les recevoir, pour le dossier ouvert |
| Le texte ou l'image d'un papier | restent sur ton Mac | elle reçoit ceux qu'elle choisit de lire |
| Ce que tu dis | reste sur ton Mac | elle le reçoit, sauf les ordres simples, avec ce que tu as sous les yeux |
| Le son de ta voix | n'est pas enregistré | elle ne le reçoit jamais |
| Ce que tu as « fermé à l'IA » | reste sur ton Mac | Éclaireur ne le lui donne jamais |
| Ce que tu fais pendant un rangement | reste sur ton Mac | elle ne voit et n'entend rien |
| Ce que tu parcours sur tes disques | reste sur ton Mac | elle ne voit et n'entend rien |
| Le nom de tes disques et la place libre | restent sur ton Mac | elle peut les demander |

**Qui lit les fichiers ?** Un petit programme fait pour Éclaireur. Il copie le texte déjà écrit dans les PDF, Word et Excel. Pour un scan ou une photo, il utilise Vision, une petite IA d'Apple livrée avec macOS, qui reconnaît les lettres dans l'image. Selon Apple, tout son travail se fait [sur l'appareil](https://developer.apple.com/documentation/vision/recognizing-text-in-images). Vision ne comprend pas le papier et ne répond à aucune question.

**Et pour zoomer sur quelqu'un ?** Vision encore : il dit où sont les personnes et les visages, sans savoir qui c'est. Rien n'est envoyé.

**Et pour trouver un nom ?** Seulement quand tu dis « cherche un nom » : Apple Intelligence, l'IA d'Apple installée sur le Mac, lit le début du papier ou regarde la photo, et propose. Éclaireur utilise le modèle [rangé sur l'appareil](https://developer.apple.com/documentation/foundationmodels), jamais celui des serveurs d'Apple. La date vient du papier, lue sans IA. Rien n'est renommé sans ton oui.

À savoir aussi :

- Ce qu'une IA a reçu est traité par son éditeur, comme un papier collé dans une conversation. Pour Claude, c'est Anthropic.
- Dans un dossier déjà ouvert, une IA branchée peut lire sans redemander. Pour un nouveau dossier, il lui faut ton oui.
- Une phrase dite quand aucune IA n'écoute est oubliée aussitôt. Rien n'est gardé pour une IA branchée plus tard.
- Éclaireur garde une copie du texte et de l'image des papiers lus, dans un dossier réservé à ton compte, pour aller plus vite. Un programme malveillant déjà installé sur le Mac pourrait le lire, comme le reste de tes fichiers.
- Une IA qui a déjà accès à ton Mac, comme Claude Code, peut lire tes fichiers sans passer par Éclaireur.

Mesuré le 27 décembre 2026 : pendant un essai complet, micro et voix allumés, ni Éclaireur, ni sa fenêtre, ni la dictée d'Apple n'ont échangé avec Internet. `./essais/lancer.sh application` refait cette mesure. Sa limite : le compteur peut manquer un échange de moins d'une demi-seconde (remesuré le 28 décembre avec deux compteurs plus rapides : 10 demandes témoins vues sur 10).

## Ana : le mot d'appel

Commence par **« Ana »** : « Ana, ouvre mes documents ». Le reste de ce qui se dit dans la pièce est oublié aussitôt : ni affiché, ni cherché, ni envoyé à une IA.

- « Ana » tout seul marche aussi : l'écran dit « Je t'écoute », et la phrase suivante est pour lui.
- **Pour regarder**, « Ana » une fois suffit. Pendant 8 secondes après une réponse, les ordres courts se disent sans lui : « suivant », « le 2 », « page 4 », « plus grand », « reviens ». Une recherche ou un nom de dossier demande toujours « Ana ».
- **Pour toucher aux fichiers** (copier, coller, déplacer, renommer, jeter, éjecter, ranger, annuler), il faut toujours « Ana », même pour répondre : **« Ana, oui »**. Quelqu'un à côté qui dit « oui » ne fait rien bouger, et l'écran rappelle quoi dire.
- **« Non » et « stop »** marchent sans « Ana » : ils ne font qu'arrêter. « Non » refuse une question tant qu'elle est à l'écran. « Coupe le micro » marche toujours aussi.
- Répéter les mots d'Ana (« range tout » après « Je range tout ? ») ne compte pas : ce serait peut-être son écho. Dis « Ana, oui ».
- La ligne sous le bouton dit où on en est : « Dis « Ana », puis ta demande ».
- Pourquoi « Ana » : la dictée d'Apple l'a bien écrit 12 fois sur 12, « Éclaireur » environ 7 fois sur 12 (`essais/mesures/appel.mjs`, trois voix fabriquées, pas le vrai micro).
- Du bruit derrière : après ta première demande, il retient la force de ta voix et met en sourdine ce qui est nettement plus faible. Une musique au fond ne gêne presque pas ; une conversation au fond fait encore rater une demande sur trois à une sur deux ; juste à côté de toi, il ne s'en sort pas. Aucun fichier ne bouge sans « Ana, oui ».
- Limite : si une vraie Anna est dans la pièce, « Anna, ouvre la boutique » ressemble à une demande et lance une recherche. Aucun fichier ne bouge.

## Les phrases sûres

Dis **« Ana, aide »** : l'écran montre une phrase courte par action. Ce sont celles que la dictée d'Apple écrit le mieux, essayées avec six voix fabriquées. Si Éclaireur hésite, il propose lui-même la bonne phrase.

- Dans un dossier (toujours avec « Ana » pour toucher aux fichiers) : « ouvre le numéro deux », « copie le numéro deux dans le dossier Vacances », « supprime le numéro deux », « renomme le numéro deux en plage », « cherche un nom pour le numéro deux », « annule ».
- Dans une photo : « zoome sur la personne du milieu », « zoome sur la partie gauche », « zoome un peu », « plus petit », « photo entière », « la photo suivante », « cherche un nom pour la photo ».
- Dis « le numéro deux » plutôt que « la deux » : la dictée se trompe beaucoup moins.
- Si la phrase est coupée (« supprime le numéro… »), il demande lequel : dis juste « le deux ». Pour éjecter, redis « Ana » : « Ana, éjecte le deux ».
- « Ana » se dit au début, au milieu ou à la fin : « tu peux ouvrir les photos, Ana ».
- Tu peux aussi parler normalement. Un ordre direct est presque toujours compris ; une phrase noyée dans une conversation, environ une fois sur deux sans IA. Dans le doute, il ne touche à rien et le dit.

## Ce que tu peux dire

| Tu dis | Ça fait |
|---|---|
| « stop », « continue » | fige, reprend |
| « reviens », « suivant », « encore » | passage d'avant, d'après, le même |
| « reviens au contrat », « le 3 » | saute à ce plan |
| « plus grand », « plus petit », « descends », « page 4 » | bouge dans le document |
| « montre tout », « ouvre le dossier voiture » | se promène dans les dossiers |
| « plus vite », « moins vite » | règle le film |
| « silence », puis « parle » | fait taire Ana, puis la remet. Le micro reste allumé |
| « coupe le micro » | éteint le micro et la voix. Seul un clic les rallume |
| « Ana, oui », « non » | répond à la question affichée. Une longue liste défile d'abord en entier |
| « Ana, annule » | refuse la question affichée ; sinon, défait les derniers gestes (pendant 24 heures) |
| « montre la facture du garage », puis « le 2 » ou « celui de juillet » | s'il y en a plusieurs, il les numérote et tu choisis |
| « avance », « va à 1 minute 20 », « coupe le son » | dans une vidéo ou un son |
| « Ana, déballe tout » | devant un ZIP |
| « montre mes disques », « va dans Documents », « ouvre le SSD » | parcourt le Mac comme le Finder, voir plus bas |
| « range mes fichiers », « trie mes téléchargements » | lance le rangement, voir plus bas |
| n'importe quoi d'autre | part à l'IA si elle écoute, avec ce que tu as sous les yeux ; sinon Éclaireur cherche lui-même, voir plus bas |

## Sans IA : dis-le comme ça vient

Pas de phrase à apprendre. Éclaireur repère les mots qui comptent et demande à Spotlight, la recherche d'Apple, sur tout le Mac.

| Tu dis | Il montre |
|---|---|
| « euh, tu peux me retrouver la facture d'électricité ? » | les papiers qui ont ces mots, dans le nom ou dans le texte |
| « la facture du garagiste », et aucun papier n'a les deux mots | ce qu'il a avec « facture », et il le dit |
| « la photo du baptême », et aucune photo ne s'appelle comme ça | toutes les photos, les plus récentes d'abord, et il le dit |
| « c'est quoi qui prend toute la place ? » | les plus gros fichiers |
| « qu'est-ce que j'ai téléchargé en dernier ? » | les Téléchargements, par date |
| « combien j'ai payé d'électricité ? » | il dit qu'il faut une IA pour répondre, et montre les papiers qui en parlent |
| « bonjour, tu m'entends ? » | il répond, et dit quoi demander |
| une conversation à côté de lui | rien : sans « Ana », la phrase est oubliée |

Il ne fait aucun geste (copier, jeter, renommer) sur une phrase vague. Les photos de l'application Photos ne sont pas dans la liste.

## Comme le Finder

« Montre mes disques » : le disque du Mac, les SSD et les clés branchés, la place qui reste, puis tes dossiers. Tout se fait sur le Mac, sans IA. Les lignes qui touchent aux fichiers commencent par « Ana ».

| Tu dis | Ça fait |
|---|---|
| « ouvre le SSD », « va dans Documents », « le 2 », « Voiture » | entre |
| « remonte », « reviens », « la suite », « affiche la corbeille », « j'ai fini » | se déplace, puis sort |
| « infos du 2 », « combien de place il reste sur le SSD » | taille, dates, emplacement, droits, place libre |
| « les plus récents », « les plus gros », « par ordre alphabétique », « affiche les fichiers cachés » | change la liste |
| « cherche assurance sur mon Mac », « mes fichiers récents », « cherche l'étiquette rouge » | cherche |
| « Ana, copie le 2 sur le SSD », ou « Ana, copie le 2 » puis « Ana, colle ici » | copie. « Déplace » marche pareil |
| « Ana, renomme le 2 en … », « Ana, crée un dossier … », « Ana, duplique le 2 » | renomme, crée, duplique |
| « Ana, cherche un nom pour le 2 », « Ana, renomme la photo avec l'IA » | l'IA d'Apple, sur le Mac, propose un nom ; tu dis « Ana, oui » ou « non » |
| « zoome sur la partie gauche », « le coin en haut à droite », « le milieu » | montre cette partie de la photo |
| « zoome sur la personne du milieu », « le personnage du fond », « le visage de gauche », « la deuxième personne » | montre cette personne. Il ne sait pas qui c'est, ni reconnaître un homme, une femme ou un habit |
| « Ana, mets le 2 à la corbeille », « Ana, remets le 1 », « Ana, vide la corbeille » | jette, remet, vide |
| « Ana, zippe le 2 », « Ana, déballe le 2 », « Ana, mets une étiquette rouge sur le 2 », « Ana, fais un raccourci du 2 » | comme dans le Finder |
| « Ana, éjecte le SSD » | débranche proprement |
| « ouvre le 2 en vrai », « montre le 2 dans le Finder » | passe la main à une autre application |
| « donne ce dossier à Claude » | l'IA peut alors lire ce dossier |

- Chaque geste demande « Ana, oui ». « Oui » sans « Ana », « c'est bon » ou « non mais d'accord » ne comptent pas. Rien n'est jamais remplacé.
- « Ana, annule » revient en arrière. Il demande d'abord si le geste date de plus de dix minutes, ou si ce qu'il a créé a changé depuis. Vider la corbeille ne s'annule pas, et demande deux fois « Ana, oui ».
- Pendant une copie, « annule » ou « stop » l'arrête. Si « annule » ne peut pas remettre un original, il garde la copie : il reste toujours un exemplaire.
- Copier un raccourci ne copie que le raccourci : la question le dit.
- Déplacer vers un autre disque : il copie, vérifie que l'original n'a pas changé entre-temps, puis le met à la corbeille.
- **Accès complet au disque** : le Mac garde fermés la corbeille, Mail et quelques autres endroits. Toi seul peux les ouvrir. Au premier lancement, un écran demande les deux accords d'un coup, le micro et les fichiers : **Tout autoriser** ouvre la bonne page des réglages, tu allumes Éclaireur dans la liste. « Ana, ouvre les autorisations » le fait revenir.
- Ce qu'il ne fait pas : effacer ou formater un disque, se connecter à un serveur, AirDrop, onglets, dossiers intelligents, changer les droits, remettre à sa place ce que le Finder a jeté.
- Essayé sur de faux disques (format du Mac et format des clés), pas encore sur un vrai SSD.

## Ranger, à la voix

Tout se fait sur le Mac, sans IA : un programme compare les mots des fichiers en vrac à ceux des dossiers déjà rangés. Pendant ce temps, aucune IA ne peut lire, montrer ou entendre quoi que ce soit par Éclaireur.

1. **Ce qui est sûr**, en paquets numérotés : « Ana, oui », « Ana, range le 1 », « pas le 2 », « montre le 3 », « un par un ».
2. **Le reste, un fichier à la fois** : « Ana, dans Voiture », « Ana, le 1 », « Ana, dans Sport » (il propose de créer le dossier), « Ana, corbeille », ou « passe ».

« J'ai fini » arrête. « Ana, annule » revient d'un pas pendant le tri, et remet tout après la fin (24 heures). Il ne remplace jamais un fichier du même nom, et ne touche pas aux dossiers de programmes ni aux dossiers reçus tout faits.

« Trie mes téléchargements » ouvre les vrais Téléchargements, Bureau et Documents, après « Ana, oui ». Pas encore essayé sur de vrais dossiers.

## Brancher une IA

- **Une IA avec un terminal** : `node moteur/ia.mjs aide`
- **Par MCP** : `node moteur/mcp.mjs` (déjà déclaré dans `.mcp.json`, pour ce dossier seulement)

L'IA a dix outils. `disques` lui donne le nom des disques et la place libre, rien d'autre. `proposer` peut aussi copier un papier sur un disque branché, après ton « Ana, oui ». Pendant que tu parcours tes disques, elle attend.

## Ce qu'il faut savoir

- Les papiers et les images du dossier `demo` sont inventés. `demo/Essai` est fait pour jouer ; `demo/essai.sh` le remet à neuf.
- **Papiers en désordre** : l'IA peut ouvrir Téléchargements, Bureau et Documents ensemble, après un seul « Ana, oui ». Elle cherche par le contenu, pas par le nom. Rien ne bouge sur le disque.
- « Fermer à l'IA » cache un dossier ou un fichier, même s'il change de nom ou si l'IA ouvre le dossier du dessus.
- Au-delà de 4 000 fichiers, il garde les plus utiles : les papiers d'abord, les plus récents d'abord, les dossiers de programmes en dernier. Il dit combien il y en a en tout.
- Quatre IA tournent sur le Mac, chacune pour une seule chose : écrire ce que tu dis (dictée d'Apple), lire les papiers scannés et repérer les personnes (Vision, d'Apple), proposer un nom quand tu le demandes (Apple Intelligence), et la voix d'Ana (Pocket TTS, de Kyutai). Aucune ne réfléchit à ta place. Aux vraies questions, c'est ton IA qui répond, si elle est en train d'écouter. L'écran le dit.
- Le micro est coupé tant que tu n'as pas cliqué. Il se coupe aussi, avec la voix, dès que la fenêtre n'est plus visible.
- Le micro entend aussi Ana. Éclaireur retire de ce qu'il entend la phrase qu'elle vient de dire : elle ne peut pas répondre à sa propre question. Avec un casque, le problème n'existe pas.
- Ta voix est écrite par la dictée d'Apple, sur ce Mac. Rien n'est enregistré. Le texte d'une vraie question part ensuite à l'IA, si l'une d'elles écoute ; un ordre simple ou un rangement, jamais.
- La voix suit le micro. C'est Pocket TTS, voix « estelle », à installer à part (voir le README) : tout se fait sur le Mac. Elle occupe environ 2 Go de mémoire et s'arrête seule après cinq minutes sans parler.
- C'est un prototype. Une IA qui a un terminal peut, si elle triche, appeler elle-même l'adresse du « oui ». Une version finie devra l'empêcher.
