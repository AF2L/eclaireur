// Ce qu'on dit pour parcourir son Mac, comme avec le Finder. Rien de tout ça ne part à une IA.
import { singulier } from './libre.js';
import { nu, motsPleins, polir, souple, entendu, motsDits, estOui, NON, VIDES, PETITS } from './ordres.js';

/** Les phrases à dire ici : elles aident la dictée d'Apple à bien les écrire. */
export const PHRASES_MAC = ['montre mes disques', 'combien de place il reste', 'ouvre le SSD', 'va dans Documents', 'va dans Téléchargements', 'remonte', 'reviens', 'la suite', 'les infos du deux', 'copie le deux', 'déplace le deux', 'colle ici', 'renomme le deux en', 'cherche un nom pour le deux', 'mets le deux à la corbeille', 'nouveau dossier', 'trie par date', 'trie par taille', 'trie par nom', 'les plus récents d’abord', 'les plus gros d’abord', 'par ordre alphabétique', 'cherche', 'sur mon Mac', 'éjecte le SSD', 'éjecte le disque', 'ouvre la corbeille', 'affiche la corbeille', 'vide la corbeille', 'compresse le deux', 'zippe le deux', 'fais un zip du deux', 'déballe le deux', 'mets une étiquette rouge sur le deux', 'fais un raccourci du deux', 'affiche les fichiers cachés', 'dossier du dessus', 'mes fichiers récents', 'mes plus gros fichiers', 'ouvre les autorisations', 'ouvre les réglages', 'annule', 'oui', 'non', 'stop', 'j’ai fini', 'zoome', 'dézoome'];
/** Devant une photo ou un papier : la dictée écrit sinon « zone trois fois » ou « des hommes à fond ». */
export const PHRASES_FICHIER = ['zoome', 'zoome encore', 'zoome deux fois', 'zoome trois fois', 'zoome à fond', 'dézoome', 'dézoome encore', 'dézoome deux fois', 'dézoome trois fois', 'dézoome à fond', 'Anna zoome', 'Anna dézoome', 'plus grand', 'plus petit', 'en entier', 'à gauche', 'à droite', 'plus haut', 'plus bas', 'photo suivante', 'photo précédente', 'zoome sur la personne du milieu', 'zoome sur le personnage du fond', 'zoome sur le visage de gauche', 'zoome sur la partie gauche', 'zoome sur la partie du milieu', 'cherche un nom pour la photo', 'renomme la photo avec l’IA'];
const VOIR = "(?:(?:montre|affiche|ouvre|liste|donne|regarde|voir|fais voir|va|vas|entre|retourne|explore|parcours|parcoure)(?: moi)?(?: (?:voir|dans|a|au|aux|sur))* )";
const STOP = /^(?:stop(?: stop)*|arrete(?: toi| tout| ca)?|attends?)$/, STOCKAGE = /\b(?:place|espace|stockage|gigas?|go)\b/;
const COULEURS = 'rouge|orange|jaune|vert|bleu|violet|gris';
const re = (...l) => new RegExp('^' + l.map(x => x instanceof RegExp ? x.source : x).join('') + '$');
/** « Tu peux le copier », « il faudrait copier le 2 » : ramené à l'ordre simple. */
const simple = p => souple(p.replace(/^il faudrait /, 'il faut ')).replace(/^((?:(?:le|la|les) |l')?)(copi|recopi|dupliqu|deplac|boug|transfer|sauvegard|renomm|nomm|appell?|compress|zipp|deball|dezipp|decompress|eject|debranch|coll|pos|depos|lach|cherch|recherch|trouv|retrouv|entr|vid|jet|cre|donn|ouvr|remont|etiquett|affich|restaur|recuper)(?:er|ir|ez|es)\b/, '$1$2e').replace(/^((?:(?:le|la|les) |l')?)remettre\b/, '$1remets').replace(/^((?:(?:le|la|les) |l')?)envoyer\b/, '$1envoie').replace(/^(le|la|les|l') ?(copie|duplique|deplace|bouge|renomme|compresse|zippe|deballe|ejecte|colle|jette|supprime|efface|mets|remets|envoie|ouvre|lache|appelle|transfere) ?/, '$2 $1 ').trim();

/** « le 2 et le trente-sept », « du 2 au 5 », « les trois premiers » : des numéros. Rien si ce n'en est pas. */
export function numeros(t, n = 0) {
  if (/^[ld]es derniere?s? /.test(t)) return null; // « les dernières photos » : une demande, pas un numéro
  const un = x => { const l = numeros(x, n); return l?.length === 1 ? l[0] : null; };
  let m = t.match(/^(?:de |du |les )?(\S+(?: \S+)?) (?:a|au|jusqu'a|jusqu'au) (\S+(?: \S+)?)$/); if (m) { const a = un(m[1]), b = un(m[2]); if (a && b && b > a && b - a < 2000) return Array.from({ length: b - a + 1 }, (_, i) => a + i); }
  m = t.match(/^les (\S+) (premier|dernier)e?s$/); if (m) { const k = un(m[1]); if (k) return Array.from({ length: Math.min(k, n) }, (_, i) => m[2] === 'premier' ? i + 1 : n - Math.min(k, n) + 1 + i); }
  const l = []; let v = null, et = false, mot = false; const finir = () => { if (v !== null) l.push(v); v = null; et = false; };
  for (const x of t.split(/[ ']/)) {
    if (/^(?:le|la|les|l|numeros?|fichiers?|dossiers?|photos?|images?|videos?|disques?|papiers?|documents?|elements?|puis|aussi)$/.test(x)) { finir(); continue; } if (x === 'et') { et = v !== null; continue; }
    if (/^\d+$/.test(x)) { finir(); v = +x; mot = false; continue; } const d = x === 'vingts' ? 20 : x === 'cent' ? 100 : Object.hasOwn(PETITS, x) ? PETITS[x] : null; if (d === null) return null;
    const colle = v !== null && mot && d > 0 && (et ? (d === 1 || d === 11) && v >= 20 && v <= 60 : v === 4 && d === 20 || v === 10 && d >= 7 && d <= 9 || v >= 20 && v <= 50 && d < 10 || (v === 60 || v === 80) && d < 20 || v === 100 && d < 100);
    if (colle) v = v === 4 && d === 20 ? 80 : v + d; else { finir(); v = d < 0 ? n : d; } mot = true; et = false;
  }
  finir(); return l.length && l.every(x => x > 0) ? [...new Set(l)] : null;
}
const LUI = /^(?:le|la|les|l'|ca|cela|tout ca|celui(?: ci| la)?|celle(?: ci| la)?|(?:ce|cet|cette|ces) (?:fichiers?|dossiers?|documents?|papiers?|disques?|photos?|images?|videos?|zip|endroit)(?: ci| la)?)$/;
/** De quoi on parle : des numéros, un nom, ou rien si c'est ce qui est à l'écran. */
function cible(t, phrase, n) {
  t = (t ?? '').trim(); if (!t || LUI.test(t)) return {}; if (/^(?:tout|tous|tous les elements)$/.test(t)) return { places: Array.from({ length: n }, (_, i) => i + 1), tout: true };
  const l = /^une?$/.test(t) ? null : numeros(t, n); if (l) return { places: l }; return { nomme: motsDits(phrase, t.replace(/^(?:(?:le|la|les|mon|ma|mes|ce|cet|cette|un|une|dossier|fichier|disque) |l')+(?=\S)/, '')) };
}
const vers = (t, phrase, n) => { const c = cible(t, phrase, n); return c.places ? { place: c.places[0] } : c.nomme ? { nom: c.nomme } : null; };
const INUTILES = /^(?:fichiers?|dossiers?|documents?|papiers?|qui|que|quoi|ou|est|sont|se|s|c|j|ai|mis|parlent?|appellent?|appelee?s?|nommee?s?|tous|toutes|tout|mots?|quelque|part)$/;
/** Les mots à chercher, avec leurs accents, sans les mots de liaison. */
function motsCherches(phrase, t) { const d = motsDits(phrase, t), l = d.split(/[\s'’]+/).filter(w => { const x = nu(w); return x && !VIDES.has(x) && !INUTILES.test(x); }).map(singulier); return l.join(' ') || d; }

/** Ce qui se dit de n'importe où : les disques, la place, la corbeille, les réglages, chercher sur tout le Mac. */
function partout(p, phrase, n = 0, seul = false) {
  let m;
  if (/^vide(?: moi)? (?:toute )?(?:la |ma )?(?:corbeille|poubelle)$/.test(p)) return { faire: 'vider' };
  if (re(VOIR, '(?:la |ma )?(?:corbeille|poubelle)').test(p) || !seul && /^(?:la|ma) (?:corbeille|poubelle)$/.test(nu(phrase))) return { faire: 'aller', lieu: 'corbeille' };
  if (/^(?:(?:donne|ouvre|active|accorde|autorise)(?: lui| toi| moi)? )?(?:(?:les )?reglages (?:d'|des |de l')acces|(?:tous )?(?:les |tes |ses )?acces|(?:l')?acces (?:complet|total)(?: (?:au|a mon|aux) (?:disques?|mac))?)$/.test(p) && /acces/.test(p)) return { faire: 'reglages', quoi: 'acces' };
  if (re(VOIR, "?(?:les |mes )?(?:reglages|parametres|preferences)(?: (?:du |de |d')?(?:l')?(?:mac|stockage|disque|systeme|ordinateur))?").test(p)) return { faire: 'reglages', quoi: 'stockage' };
  if (STOCKAGE.test(p) && /^(?:combien|quel|quelle|il (?:me )?reste|reste|est ce|j'ai|montre|affiche|voir|donne|la place|l'espace|le stockage|place|espace|stockage)\b/.test(p)) {
    m = p.match(/ (?:sur|dans) (?:le |la |mon |ma |l')?(.+?)(?: branche)?$/); if (m && !/^(?:mac|ordinateur|disques?|disque du mac)$/.test(m[1])) return { faire: 'infos', nomme: motsDits(phrase, m[1]) }; if (m || /\b(?:reste|restante?|libres?|disques?|mac|ssd|stockage|gigas?|ordinateur)\b|^(?:la )?place$|^l'espace$/.test(p)) return { faire: 'disques' };
  }
  if (re(VOIR, "?(?:tous )?(?:les |mes )?(?:disques(?: durs)?(?: et (?:cles|ssd))?|volumes|disques? branches?)").test(p) || re(VOIR, "(?:mon |le |l'|cet )(?:mac|ordinateur|ordi)").test(p) || /^(?:mon (?:mac|ordinateur))$/.test(p)) return { faire: 'disques' };
  if (re(VOIR, '?(?:les |mes )?(?:derniers (?:fichiers|documents|papiers)|(?:fichiers|documents|papiers) (?:recents|ouverts recemment)|recents)(?: ouverts)?').test(p)) return { faire: 'recents' };
  m = p.match(/^(ejecte|debranche|retire|enleve)(?: moi)?(?: (.+))?$/); if (m && (/^[ed]/.test(m[1]) && !/^enleve/.test(m[1]) || /\b(?:disque|ssd|cle|usb)\b/.test(m[2] ?? ''))) return { faire: 'ejecter', ...cible(m[2], phrase, n) };
  m = p.match(/^(?:cherche|recherche|trouve|retrouve)(?: moi)? (.+)$/) ?? p.match(/^ou (?:est|sont|se trouvent?|j'ai mis) (.+)$/);
  if (m) {
    const t = m[1], e = t.match(/^(?:.*\b)?etiquettes? (.+)$/); if (e) { const x = motsDits(phrase, e[1]); return { faire: 'chercher', etiquette: x[0].toUpperCase() + x.slice(1) }; }
    const k = t.replace(/ (?:partout|(?:sur|dans) (?:tout )?(?:mon |le |l'|cet )?(?:mac|ordinateur|ordi)(?: entier)?)$/, ''); if (k !== t) return { faire: 'chercher', mots: motsCherches(phrase, k), partout: true };
    const d = t.match(/^(.+) (?:dans|sur) (?:(?:le|la|les|mon|ma|mes) |l')?(?:dossier )?(.+)$/); return d && d[2] !== 'ici' ? { faire: 'chercher', mots: motsCherches(phrase, d[1]), dans: motsDits(phrase, d[2]) } : { faire: 'chercher', mots: motsCherches(phrase, t.replace(/ ici$/, '')) };
  }
  return null;
}
/** « les infos du 2 », « c'est quoi le 3 », « combien pèse Voiture ». */
function infos(p, phrase, n) {
  const m = p.match(re(VOIR, "?(?:les |des |ses |l')?(?:infos?|informations?|proprietes|details|parametres|caracteristiques)(?: (?:du |de la |de l'|de |des |sur |pour )?(.+))?")) ?? p.match(/^c'est quoi(?: (.+))?$/) ?? p.match(/^combien (?:pese|fait|prend|ca (?:pese|fait|prend))(?: (.+))?$/) ?? p.match(/^(?:quelle est |quel est )?(?:la taille|le poids)(?: (?:du |de la |de l'|de |des )(.+))?$/) ?? p.match(/^quelle taille (?:fait|a)(?: (.+))?$/);
  return m && { faire: 'infos', ...cible(m[1]?.replace(/^(?:du|de la|de l'|de|des) /, ''), phrase, n) };
}
const PAR = [[/date|recent|ancien|modif|jour/, 'date'], [/taille|poids|gros|lourd|petit|leger|place/, 'taille'], [/nom|alphabet|lettre/, 'nom'], [/type|genre|sorte|extension/, 'type']];

const LIA = "(?:l'|une |un |ton |ta |mon |la |cette )?(?:ia|i a|a|lia|intelligence(?: artificielle)?|apple(?: intelligence)?|ana|anna|claude|lea|leah|lya|liya|liah)", SEULE = '(?:tout seul|toute seule|toi meme|automatiquement|comme tu veux|a ton idee|a ta facon)';
/** « Trouve un nom pour ce fichier », « renomme la photo avec l'IA » : c'est à l'IA d'Apple de proposer. Rend { cible, qui }, ou null. */
export function veutUnNom(phrase) {
  const p = nu(phrase).replace(/[,.;:!?…]+/g, ' ').replace(/(?<=\p{L})-(?=\p{L})/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:(?:s'il te plait|stp|bon|alors|et|dis moi|tu peux|peux tu|est ce que tu peux|tu pourrais|je veux que tu|je voudrais que tu|il faut|on peut) )+/, '').replace(/ (?:s'il te plait|stp|merci)$/, ''), re = (t, u = '') => p.match(new RegExp(`^${t}$`, u));
  const m = re(`(?:trouve[rs]?|cherche[rs]?|propose[rs]?|donne[rs]?|invente[rs]?|choisi[rs]?|suggere[rs]?|mets?|mettre)(?: moi| lui)? un (?:(?:bon|meilleur|nouveau|joli|vrai|autre|beau|petit) )?(?:nom|titre)(?: de (?:fichier|photo))?(?: (?:plus )?(?:clair|parlant|simple|correct))?(?: (?:pour|a|au) (?<c>.+?))?(?: (?:avec|par) (?<q>${LIA})| ${SEULE})?`)
    ?? re(`(?:(?:demande|dis) a |laisse |utilise )(?<q>${LIA}) (?:(?:de |pour |me |te )*)(?:(?<l>le |la |l')?(?:renommer?|nommer|rebaptiser)|(?:lui )?trouver un nom)(?: (?:pour |a )?(?<c>.+))?`)
    ?? re(`(?:renomme[rz]?|rebaptise[rz]?|nomme|fais renommer)(?: (?<c>.+?))?(?: (?:avec|par|grace a|via) (?<q>${LIA})| avec| ${SEULE})`)
    ?? re(`(?:comment|quel nom) (?:est ce que )?(?:tu )?(?:l')?(?:appellerais|donnerais|proposes|proposerais|mettrais)(?: tu)?(?: (?:a |pour )?(?<c>.+))?`);
  if (!m || / (?:en|par|pour) /.test(` ${m.groups.c ?? ''} `)) return null; const c = (m.groups.c ?? '').replace(/^(?:le|la|l'|lui|moi)$/, ''), q = m.groups.q ?? '';
  // La dictée écrit « Léa » pour « l'IA ». Mais « renomme la photo anniversaire avec Léa » donne un vrai nom : Léa ne vaut l'IA que si la phrase désigne seulement un fichier.
  if (/^(?:lea|leah|lya|liya|liah)$/.test(q) && c && !numeros(c) && !/^(?:le|la|l'|ce|cet|cette|mon|ma) ?(?:photo|image|fichier|papier|document|video)(?: (?:ci|la))?$/.test(c)) return null;
  return { cible: c, qui: /claude/.test(q) ? 'Claude' : '' };
}

/** Pendant le parcours. Rend { faire, … }, ou null : l'écran rappelle alors quoi dire. « places » : des numéros à l'écran ; « nomme » : un nom à retrouver. */
export function comprendreParcours(phrase, { etape, n = 0, question = false, fort = false, porte = false, noms = [] } = {}) {
  const brut = nu(phrase), p = simple(polir(entendu(phrase))); let m; if (!p) return null; const seul = etape === 'fichier' || etape === 'infos', C = t => cible(t, phrase, n), dit = t => motsDits(phrase, t);
  if (!question && veutUnNom(phrase)) return { faire: 'renommer', nom: '' }; // le moteur relit la phrase et cherche le nom
  // « C'est bon, merci » veut souvent dire non : il faut un vrai oui. Pour effacer, seulement « oui » ou « oui, efface ».
  if (question) { if (fort ? /^(?:oui(?: oui)*|oui (?:efface[rsz]?|vide[rsz]?|supprime[rsz]?)(?: tout| le| la| les| corbeille| pour toujours)*)$/.test(brut) : estOui(phrase, p) || !/\bnon\b|\bmerci\b/.test(brut) && /^(?:vas y|fais le|confirme|oui (?:efface|vide|copie|deplace|jette|mets|renomme|cree|supprime)(?: tout| le| la| les)*)$/.test(p)) return { faire: 'repondre', oui: true }; if (NON.test(p) || STOP.test(p)) return { faire: 'repondre', oui: false }; }
  if (STOP.test(p)) return { faire: 'stop' };
  if (/^(?:annule(?: ca| tout| le dernier geste)?|(?:remets )?(?:tout )?comme avant|defais(?: ca)?)$/.test(p)) return { faire: 'annuler' };
  if (/^(?:(?:j'ai |c'est |on a )?(?:fini|termine)|quitte|(?:quitte|ferme) (?:tout|(?:les|mes) disques|le mac|la fenetre)|sors(?: d'ici)?|(?:reviens|retourne) (?:a l'accueil|au film|au dossier ouvert))$/.test(p)) return { faire: 'finir' };
  m = brut.match(/^(?:tu peux )?(?:donne|ouvre|confie|montre|partage)r?(?: (.+?))? (?:a|avec) (?:l'ia|mon ia|claude)$/); if (m) return { faire: 'donner', ...C(m[1]) };
  const l = partout(p, phrase, n, seul); if (l) return l; const f = infos(p, phrase, n); if (f) return f;

  // se promener
  if (/^(?:(?:rien|revient|reviens)(?: (?:rien|en arriere|arriere|derriere))?|retourne(?: en arriere)?|retour(?: (?:en )?arriere)?|en arriere|ferme(?: le| la| ca| ce (?:fichier|dossier|document))?)$/.test(p)) return { faire: 'reviens' };
  if (/^(?:re)?monte (?:d'un (?:niveau|cran|dossier)|d'un|au dessus|au dossier (?:du |au )?dessus)$|^(?:le |au )?dossier (?:parent|du dessus|au dessus|dessus)$/.test(p) || !seul && /^(?:re)?monte$/.test(p)) return { faire: 'remonte' };
  if (etape === 'fichier') { if (/^(?:(?:le |la |fichier |photo |image |video )*suivante?(?: fichier| photo)?|passe(?: au suivant)?|apres|(?:la )?suite)$/.test(p)) return { faire: 'voisin', d: 1 }; if (/^(?:(?:le |la |fichier |photo |image |video )*precedente?|celui d'avant|celle d'avant)$/.test(p)) return { faire: 'voisin', d: -1 }; }
  if (!seul) {
    if (/^(?:(?:la )?suite|suivante?s?|(?:la )?page (?:suivante|d'apres)|(?:encore )?plus bas|descends?|continue|encore)$/.test(p)) return { faire: 'page', d: 1 }; if (/^(?:precedente?s?|(?:la )?page (?:precedente|d'avant)|(?:encore )?plus haut)$/.test(p)) return { faire: 'page', d: -1 };
    if (/^(?:(?:va )?au debut|(?:le )?debut|(?:la )?premiere page)$/.test(p)) return { faire: 'page', p: 1 }; if (/^(?:(?:va )?a la fin|(?:la )?fin|(?:la )?derniere page)$/.test(p)) return { faire: 'page', p: -1 }; m = p.match(/^(?:(?:va|montre)(?: moi)? (?:a )?)?(?:la )?page (.+)$/); if (m) { const x = numeros(m[1], 1); if (x) return { faire: 'page', p: x[0] }; }
  }
  m = p.match(/^(?:(?:trie|range|classe|ordonne|mets)(?: moi)?(?: les| tout| ca| la liste)* )?par (.+)$/); if (m) { const x = PAR.find(([r]) => r.test(m[1])); if (x) return { faire: 'trier', par: x[1], envers: /envers|(?<!\b(?:au|vers le) )plus (?:petit|leger|ancien|vieux)|\bcroissant/.test(m[1]) }; }
  m = p.match(/^(?:(?:montre|affiche|mets)(?: moi)? )?les plus (recente?s?|gros|grosses?|lourde?s?|ancienn?e?s?|vieux|petite?s?|legere?s?)(?: fichiers| dossiers)?(?: d'abord| en premier)?$/); if (m) return { faire: 'trier', par: /recent|ancien|vieux/.test(m[1]) ? 'date' : 'taille', envers: /ancien|vieux|petit|leger/.test(m[1]) };
  if (/^(?:a l'envers|inverse(?: le tri| l'ordre| tout| la liste)?|dans l'autre sens)$/.test(p)) return { faire: 'trier' };
  m = p.match(/^(montre|affiche|voir|avec|cache|masque|sans)(?: moi)?(?: aussi)? (?:les )?(?:fichiers? |dossiers? |elements? )?cach(?:es?|ets?)$/); if (m) return { faire: 'caches', oui: /^(?:montre|affiche|voir|avec)/.test(m[1]) };

  // les gestes : jamais sur une phrase qui dit non
  const refus = /^(?:ne |n'|surtout |jamais )|\b(?:pas|jamais)\b/.test(p.split(/ (?:en|dans|sur) /)[0]); if (refus) return null;
  if (porte && /^(?:(?:colle|pose|depose|mets|copie|deplace|laisse)(?: le| la| les| ca| tout)?(?: ici| dedans| dans ce dossier| sur ce disque)|(?:colle|pose|depose)(?: le| la| les| ca| tout)?|ici)$/.test(p) || /^colle(?: le| la| les| ca| tout)?(?: ici| dedans)?$/.test(p)) return { faire: 'coller' };
  if (porte && /^(?:(?:lache|repose|oublie)(?: le| la| les| ca| tout)?|laisse tomber)$/.test(p)) return { faire: 'lacher' };
  m = p.match(/^(?:enleve|retire|supprime|efface)(?: lui| moi)? (?:les |l'|ses |son |toutes les )?etiquettes?(?: (?:du |de la |de l'|de |des |sur )(.+))?$/); if (m) return { faire: 'etiqueter', ...C(m[1]) };
  m = p.match(/^(?:mets|ajoute|pose|colle)(?: lui| leur)? (?:une |l'|la )?etiquette (.+?)(?: (?:sur|a|au|aux) (.+))?$/); if (m) return { faire: 'etiqueter', nom: dit(m[1]), ...C(m[2]) };
  m = p.match(/^(?:etiquette|marque) (?:(.+) )?(?:en|comme) (.+)$/) ?? p.match(re('mets (?:(.+) )?en (', COULEURS, ')')); if (m) return { faire: 'etiqueter', nom: dit(m[2]), ...C(m[1]) };
  m = p.match(/^(?:change|modifie) (?:le |son )?nom(?: (?:du |de la |de l'|de |des )(.+?))? (?:en|par|pour) (.+)$/) ?? p.match(/^(?:renomme|appelle|nomme) (?:(.+?) )?(?:en|par) (.+)$/) ?? p.match(/^(?:appelle|nomme) ((?:le|la) (?:\d+|dernier|derniere)) (.+)$/); if (m) return { faire: 'renommer', nom: dit(m[2]), ...C(m[1]) };
  m = seul && p.match(/^(?:appelle|nomme) (?:le |la |l')(.+)$/); if (m) return { faire: 'renommer', nom: dit(m[1]) }; m = p.match(/^renomme(?: (.+))?$/); if (m) return { faire: 'renommer', nom: '', ...C(m[1]) };
  m = p.match(/^(?:(cree|fais|ajoute)(?: moi)? )?(?:un |le )?(nouveau )?dossier(?: (?:qui s'appelle|appele|nomme|au nom de))?(?: (.+))?$/); if (m && (m[1] || m[2])) return { faire: 'creer', nom: m[3] ? dit(m[3]) : '' };
  m = p.match(/^(?:fais|cree)(?: moi)? un (?:raccourci|alias)(?: (?:vers |de |du |pour |des |de la |de l')(.+))?$/); if (m) return { faire: 'alias', ...C(m[1]) };
  m = p.match(/^(?:compresse|zippe)(?: (.+))?$/) ?? p.match(/^(?:fais|cree)(?: moi)? un zip(?: (?:de |du |des |avec |de la |de l')?(.+))?$/); if (m) return { faire: 'compresser', ...C(m[1]) };
  m = p.match(/^(?:deballe|dezippe|decompresse)(?: (.+))?$/); if (m) return { faire: 'deballer', ...C(m[1]) };
  m = p.match(/^(?:(?:montre|ouvre|affiche)(?: moi)? )?(?:(.+) )?(?:dans|avec) le finder$/); if (m) return { faire: 'finder', ...C(m[1]) };
  m = p.match(/^ouvre(?: (.+?))? (?:en vrai|pour de vrai|(?:dans|avec) (?:son|leur|sa) (?:app|application)|(?:dans|avec) l'(?:app|application))$/); if (m) return { faire: 'ouvrir', ...C(m[1]) };
  m = p.match(/^(?:mets|jette|envoie|deplace|bouge)(?: (.+?))? (?:a|dans|vers) la (?:corbeille|poubelle)$/) ?? p.match(/^(?:jette|supprime|efface)(?: (.+))?$/) ?? (/^a la (?:corbeille|poubelle)$/.test(brut) || seul && /^(?:corbeille|poubelle)$/.test(p) ? [] : null); if (m) return { faire: 'corbeille', ...C(m[1]) };
  if (etape === 'corbeille') { m = p.match(/^(?:remets|restaure|recupere|sors)(?: (.+?))?(?: (?:a (?:sa|leur) place|de la corbeille|ou (?:il|elle|ils|elles) (?:etait|etaient)))?$/); if (m) return { faire: 'remettre', ...C(m[1]) }; }
  m = p.match(/^duplique(?: (.+))?$/) ?? p.match(/^fais(?: moi)? une copie(?: (?:de |du |des |de la |de l')(.+))?$/); if (m && !/ (?:dans|sur) /.test(m[1] ?? '')) return { faire: 'dupliquer', ...C(m[1]) };
  m = p.match(/^(copie|recopie|sauvegarde|deplace|bouge|mets|transfere|envoie|range|fais une copie)(?: (?:de |du |des )?(.+))? (?:dans|sur|vers|chez|au) (.+)$/);
  if (m) { const v = vers(m[3], phrase, n), faire = /copie|sauvegarde/.test(m[1]) ? 'copier' : 'deplacer'; if (m[3] === 'ici') return { faire: porte ? 'coller' : faire, ...C(m[2]) }; if (v) return { faire, vers: v, ...C(m[2]) }; }
  m = p.match(/^(copie|recopie|deplace|bouge|coupe)(?: (.+))?$/); if (m) return { faire: /copie/.test(m[1]) ? 'copier' : 'deplacer', ...C(m[2]) };

  // entrer, ouvrir
  m = p.match(re(VOIR, '(.+)')); if (m) { const c = C(m[1]); if (c.places) return { faire: 'entrer', ...c }; if (c.nomme) return { faire: 'aller', vers: c.nomme }; }
  if (!/^une?$/.test(p)) { const x = numeros(p, n); if (x) return { faire: 'entrer', places: x }; }
  const q = motsPleins(p).join(' ') || p; const la = noms.find(x => nu(x) === p || (motsPleins(x).join(' ') || nu(x)) === q); return la ? { faire: 'aller', vers: la } : null;
}

const LIEUX_DITS = /^(?:bureau|documents|telechargements|images|videos|musique|icloud(?: drive)?|google drive|onedrive|dropbox|kdrive|(?:dossier )?personnel)$/, BRANCHE = /^(?:ssd|disque|cle|carte sd|usb|volume)(?: (?:usb|dur|externe|branchee?|ssd|sd))*$/;
/** Depuis le dossier ouvert. « fort » : les ordres sans ambiguïté, à essayer d'abord. Sinon : un disque ou un lieu du Mac, seulement si rien dans le dossier ouvert ne porte ce nom. */
export function versParcours(phrase, { disques = [], fichier = null, fort = true } = {}) {
  const p = simple(polir(entendu(phrase))); if (!p) return null; const connu = t => { const x = nu(t).replace(/^(?:(?:le|la|les|mon|ma|mes|dossier) )+/, ''); return LIEUX_DITS.test(x) || BRANCHE.test(x) || disques.some(d => nu(d) === x || motsPleins(d).join(' ') === motsPleins(x).join(' ')); };
  if (fort) {
    const o = partout(p, phrase, 0, true); if (!o) { const i = fichier && !/^c'est quoi/.test(p) && infos(p, phrase, 0); /* « c’est quoi ce papier » est une question pour l'IA */ return i && !i.nomme && !i.places ? { faire: 'commencer', f: fichier } : null; }
    if (o.faire === 'chercher' && !o.partout && !o.etiquette && !(o.dans && connu(o.dans)) || o.faire === 'infos' && !connu(o.nomme)) return null;
    return o.faire === 'disques' ? { faire: 'commencer' } : o.lieu ? { faire: 'commencer', lieu: o.lieu } : { faire: 'commencer', puis: o };
  }
  const m = p.match(re(VOIR, '(.+)')), c = m && cible(m[1], phrase, 0); return c?.nomme && connu(c.nomme) ? { faire: 'commencer', vers: c.nomme } : null;
}
