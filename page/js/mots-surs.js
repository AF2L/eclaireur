// Les phrases sûres : une par action, toujours la même. Choisies en les faisant dire par six voix à la vraie dictée (essais/mots-surs.mjs) :
// ce sont celles qu'elle écrit juste. « Le numéro deux » passe avec toutes les voix ; « la deux » devient souvent « à deux ». « Plus petit » passe ; « dézoome » devient « des hommes ». L'écran en propose une dès qu'il hésite, et « Ana, aide » les montre toutes.
import { nu } from './ordres.js';
import { APPEL } from './appel.js';
const LISTE = ['dossier', 'cherche', 'porte'], ICI = [...LISTE, 'disques'], PAPIER = ['fichier'], VU = ['fichier', 'infos'];
/** geste, titre à l'écran, phrase à dire, où elle marche, et les mots qui font penser à ce geste. */
export const SURS = [
  ['ouvrir', 'Ouvrir', 'ouvre le numéro deux', ICI, /\b(?:ouvr|rouvr|montr|affich|entre)|\bfais (?:moi )?voir\b/],
  ['copier', 'Copier', 'copie le numéro deux dans le dossier $D', LISTE, /\b(?:re)?copi/],
  ['deplacer', 'Déplacer', 'déplace le numéro deux dans le dossier $D', LISTE, /\b(?:deplac|boug|gliss|bascul|transf|mets?\b|mettr)/],
  ['supprimer', 'Jeter', 'supprime le numéro deux', LISTE, /\b(?:supprim|jet|effac|vir[eé]|balanc|enlev|corbeille|poubelle)/],
  ['dupliquer', 'Faire un double', 'copie le numéro deux ici', LISTE, /\b(?:dupliqu|double)/],
  ['renommer', 'Changer le nom', 'renomme le numéro deux en plage', LISTE, /\b(?:renomm|rebaptis|appell|nom)/],
  ['nommer', 'Trouver un nom', 'cherche un nom pour le numéro deux', LISTE, /\b(?:cherch|trouv|propos|invent)\w*\b.*\bnom\b|\bnom\b.*\b(?:ia|seul)\b/],
  ['creer', 'Nouveau dossier', 'nouveau dossier Mariage', LISTE, /\b(?:cree|creer|nouveau|fabriqu)/],
  ['trier', 'Mettre en ordre', 'les plus récents d’abord', LISTE, /\b(?:tri|class|rang|ordre|recents?|anciens?)/],
  ['infos', 'Savoir le poids, la date', 'les infos du numéro deux', LISTE, /\b(?:infos?|poids|pese|taille|date)/],
  ['chercher', 'Chercher', 'cherche la facture', ICI, /\b(?:re)?(?:cherch|trouv)|\bou (?:est|sont)\b/],
  ['personne', 'Voir une personne', 'zoome sur la personne du milieu', PAPIER, /\b(?:zoom|agrandi|rappro|appro|montr|sonne|zone)\w*.*\b(?:personn|visage|tete|homme|femme)/],
  ['partie', 'Voir une partie', 'zoome sur la partie gauche', PAPIER, /\b(?:zoom|agrandi|rappro|appro|montr|sonne|zone)\w*.*\b(?:partie|parti|moitie|cote|coin)\b/],
  ['zoomer', 'Voir de plus près', 'zoome un peu', PAPIER, /\b(?:zoom|agrandi|rappro|appro|grossi|plus (?:grand|pres|gros))/],
  ['dezoomer', 'Voir de plus loin', 'plus petit', PAPIER, /\b(?:dezoom|recul|redui|eloign|plus (?:petit|loin))/],
  ['entier', 'Voir en entier', 'photo entière', PAPIER, /\b(?:enti[eè]r|normal)/],
  ['cote', 'Regarder à côté', 'à droite', PAPIER, /\b(?:gauche|droite|haut|bas)\b/],
  ['suivant', 'La photo d’après', 'la photo suivante', PAPIER, /\b(?:suivant|prochain|apres)/],
  ['precedent', 'La photo d’avant', 'la photo précédente', PAPIER, /\b(?:preced|avant)/],
  ['copier', 'Copier', 'copie la photo dans le dossier $D', VU, /\b(?:re)?copi/],
  ['deplacer', 'Déplacer', 'déplace la photo dans le dossier $D', VU, /\b(?:deplac|boug|gliss|mets?\b|mettr)/],
  ['supprimer', 'Jeter', 'supprime la photo', VU, /\b(?:supprim|jet|effac|vir[eé]|balanc|enlev|corbeille|poubelle)/],
  ['renommer', 'Changer le nom', 'renomme la photo en plage', VU, /\b(?:renomm|rebaptis|appell|nom)/],
  ['nommer', 'Trouver un nom', 'cherche un nom pour la photo', VU, /\b(?:cherch|trouv|propos|invent)\w*\b.*\bnom\b|\bnom\b.*\b(?:ia|seul)\b/],
  ['disques', 'Voir les disques', 'affiche les disques', ['accueil', 'disques'], /\bdisques?|\bcle\b|\bssd\b/],
  ['aller', 'Ouvrir un dossier', 'ouvre mes documents', ['accueil', 'disques'], /\b(?:ouvr|montr|affich|documents?|dossier)/],
  ['chercher', 'Chercher', 'cherche la facture', ['accueil'], /\b(?:re)?(?:cherch|trouv)|\bou (?:est|sont)\b/],
  ['revenir', 'Revenir', 'retour en arrière', [...LISTE, ...VU, 'corbeille', 'ferme'], /\b(?:revien|retour|arriere|sors|quitt)/],
  ['annuler', 'Défaire', 'annule', [...LISTE, ...VU, 'disques'], /\b(?:annul|defai|remets?\b)/],
];
const la = m => SURS.filter(s => s[3].includes(m));
/** Celles qui marchent à cet endroit : [{ titre, dis }]. « dossier » : un vrai dossier à l'écran, pour que l'exemple marche tel quel. */
export const surs = (moment, dossier = 'Documents') => la(moment).map(([geste, titre, dis]) => ({ geste, titre, dis: dis.replace('$D', dossier) }));
/** « Dis « Ana, copie le numéro deux dans le dossier Documents ». » : la phrase sûre du geste qu'on devine dans une phrase mal comprise. Vide si rien ne s'y devine. */
export function sure(phrase, moment, dossier = 'Documents') { const p = nu(phrase), s = la(moment).map(s => [p.search(s[4]), s]).filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0])[0]?.[1]; return s ? `Dis « ${APPEL}, ${s[2].replace('$D', dossier)} ».` : ''; }
/** « Aide », « qu'est-ce que je peux dire ? », « donne-moi les phrases » : les montrer toutes. */
export const demandeAide = phrase => /^(?:(?:euh|bon|alors|ok|dis|dis moi|tu peux|peux tu|montre|montre moi|donne|donne moi|affiche|rappelle|rappelle moi|et|c'est quoi|quel(?:le)?s sont) )*(?:l'aide|de l'aide|aide|aidez?(?: moi| nous)?|a l'aide|(?:les |des |toutes les |tous les |mes )?(?:phrases|mots|commandes|ordres|consignes)(?: (?:sures?|surs?|a dire|que je peux dire|qui marchent|possibles))?|(?:est ce )?que? (?:je peux|on peut|puis je) (?:te )?(?:dire|demander|faire)|qu'est ce (?:que |qu')(?:je peux|on peut) (?:te )?(?:dire|demander|faire)|(?:je (?:peux|dois) (?:te )?dire quoi)|comment (?:on|je) (?:te )?(?:parle|dit|fait|fais)|quoi dire)$/.test(nu(phrase).replace(/ (?:s'il te plait|stp)$/, ''));
