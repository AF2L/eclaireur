// Le mot d'appel. Le micro entend toute la pièce : Éclaireur n'obéit qu'à ce qui lui est adressé, « Ana, ouvre mes documents ».
// La règle (30 décembre 2026) : « Ana » obligatoire pour toucher aux fichiers, facultatif pour regarder. Juste après une réponse, « suivant », « le deux », « zoome » se disent sans lui ;
// « oui », « copie-le », « annule » jamais : quelqu'un d'autre dans la pièce pourrait les dire. « Non » et « stop » passent toujours, ils ne font qu'arrêter. Tout le reste est oublié aussitôt.
import { nu, polir, tutoyer, sansEcho, comprendre, comprendreTri, estOui, LIRE_TRI, NON } from './ordres.js';
import { comprendreParcours } from './ordres-mac.js';
import { redresser } from './francais.js';
/** La dictée d'Apple écrit « Anna » ; aucun autre mot essayé n'est aussi bien reconnu (essais/mesures/appel.mjs). */
export const APPEL = 'Ana', ECRIT = 'Anna', DUREE = 8000;
const NOM = /^h?an+ah?$/, AVANT = /^(?:dis|moi|ben|bah|hop|allez|donc|comment|dire|ok|okay|he|hey|eh|bon|alors|euh|heu|et|oui|non|allo|salut|bonjour|la|ah|oh|s'il|te|plait|stp)$/;
/** « Anna est arrivée » parle de quelqu'un, pas à Éclaireur. */
const RECIT = /^(?:est (?!ce )|dit (?!moi)|et (?!si )|(?:etait|sera|aura|avait|vient|venait|disait|pense|croit|veut|voulait|aime|arrive|doit|pourra|aussi|lui|nous|vous) |elle (?!est ou .|pese |fait combien|prend combien|date )|(?:n|m|t|d)'|ne |s'(?!il)|a (?!la |l'|t |gauche|droite|fait (?:un (?:double|zip|raccourci|alias)|une copie)\b)|va (?:bien|mal|mieux|venir|etre|arriver)|peut (?!tu)|fait (?!voir|un (?:double|zip|raccourci|alias|dossier|nouveau dossier)|une copie)|qui (?:est|a|va|vient|m|n)\b|c'est (?!quoi|ou\b|bon|quand|combien|trop))|^(?:est|a|et|elle|aussi)$|\b(?:jamais|toujours|chez elle)\b|\bses? (?!etiquettes?)\S+ (?:pour|a|avec) /;
const DEMANDE = /^(?:s'il te plait )?(?:(?:tu peux |peux tu |tu pourrais |je (?:veux|voudrais|cherche)(?: |$))|(?:ouvre|montre|affiche|cherche|recherche|trouve|retrouve|donne|entre|copie|deplace|mets|range|trie|classe|renomme|cree|supprime|jette|efface|vide|ejecte|reviens|remonte|ferme|lance|lis|coupe|compresse|deballe|colle|annule|vire|enleve|retire|garde|prends?|selectionne|duplique|zoome?|dezoome?|agrandis|remets|recupere|passe|retourne|fabrique|recopie|fais voir)[rsz]?\b|va (?:dans|sur|a) |combien |c'est quoi |ou (?:est|sont) |quel(?:le)?s? )/;
/** Le mot d'avant montre qu'on parle d'elle : « dis à Ana », « avec Ana ». */
const PARLE_D = /^(?:a|avec|chez|pour|de|d'|par|que|comme|sans|ma|notre|votre|cette|petite|tante|madame|mme|dit|appelle|vois|vu|voir|et|ou|c'est|cousine|soeur|copine|mere|fille)$/, FAIT = /^(?:est|a|va|dit|etait|sera|aura|avait|vient|venait|disait|pense|croit|veut|voulait|aime|arrive|doit|pourra|peut|fait|ne|n'|m'|s'|lui|nous|vous)(?: |(?<=')|$)/;
/** Une demande dite en passant par « tu », ou une question sur un fichier. */
const VEUT = /\btu (?:(?:me|m'|te|t'|le|la|les|l'|en|y|nous|lui) ?)*(?:(?:peux|pourrais)\b|(?:vas |veux )?(?:ouvr|montr|affich|cherch|trouv|cop|deplac|met|rang|tri|class|renomm|rebaptis|appell|cre|supprim|jet|effac|vid|remont|ferm|compress|coll|annul|vir|enlev|retir|gard|prend|selectionn|dupliqu|zoom|dezoom|agrandi|recuper|bascul|gliss|pos|envo|balanc|fous)\w*|fais (?:moi )?(?:une?|m'en) )|\b(?:pese(?:nt)?|prend|prennent|fait|font) combien\b|\bcombien (?:de place|(?:ca|elles?|ils?) )|\bdate(?:nt)? de quand\b|\bc'etait laquelle\b|^(?:non )?(?:fais|refais)(?: moi| m'en)? (?:une?|le|la) |\bfais voir\b|\b(?:class|tri|rang)\w* par (?:nom|date|taille|poids|ordre)|(?<!\b(?:elle|il|on|je|ca|qui|que|me|se|ne) )\b(?:ouvre|montre|affiche|copie|recopie|deplace|mets|range|renomme|rebaptise|appelle|supprime|jette|efface|vire|enleve|retire|garde|duplique|bascule|balance|glisse|envoie) (?:le|la|les|moi|m'en)\b|^monte(?: moi)? un dossier\b|^(?:rapproche|approche|recule|descends|remonte|grossis|decale|bascule|balance|glisse|envoie|rebaptise)\b|^va (?:un peu )?(?:a |en |vers )|\bremets (?:tout )?comme\b/;
/** Un ordre court que l'écran connaît, jamais un nom ni une recherche. Sert à reconnaître une demande autour du mot d'appel. */
const COURTS = new Set(['pause', 'reprise', 'debut', 'encore', 'precedent', 'suivant', 'grand', 'petit', 'haut', 'bas', 'page', 'page+', 'page-', 'vite', 'lent', 'maison', 'micro', 'muet', 'son', 'annuler', 'numero', 'entier', 'cote', 'avancer', 'aller', 'deballer']), LONGS = new Set(['chercher', 'aller', 'recents', 'gros', 'disques', 'reglages', 'corbeille', 'vider', 'creer', 'donner']);
function bref(phrase) {
  const p = polir(phrase); if (!p || nu(phrase).split(' ').length > 5) return false; if (estOui(phrase, p) || NON.test(p) || /^non (?:pas |plutot )?(?:la|le|les|dans|celle|celui) /.test(nu(phrase))) return true;
  const o = comprendre(phrase, { numeros: 99, media: true, zip: true }); if (o && COURTS.has(o.ordre)) return true;
  const g = comprendreParcours(phrase, { etape: 'dossier', n: 99, porte: true }); return !!g && !LONGS.has(g.faire) && !g.nomme && !g.nom && !g.vers;
}
/** Regarder ne change rien aux fichiers. Ces ordres-là, et eux seuls, se passent du mot d'appel : un ordre ajouté un jour demandera « Ana » tant qu'il n'est pas écrit ici. */
const LIRE = new Set([...COURTS].filter(o => !['annuler', 'deballer'].includes(o))), VOIR = new Set(['reviens', 'remonte', 'voisin', 'page', 'trier', 'caches', 'infos', 'entrer', 'ouvrir', 'finder', 'stop', 'finir', 'lacher', 'aide']), VOIR_TRI = new Set(['voir', 'fermer', 'suite', 'passe', 'sortir', 'finir']);
/** Ceux-là attendent « Ana » parce qu'ils sont longs ou portent un nom, sans rien toucher. */
const CHERCHER = new Set(['chercher', 'aller', 'recents', 'gros', 'disques', 'reglages']), GESTE = /\b(?:supprim|jet(?:te|er)|effac|corbeille|poubelle|copi|coll(?:e|er)\b|deplac|renomm|rebaptis|eject|compress|zipp|deball|dezipp|etiquet|dupliqu|vir(?:e|er)\b|mets?\b|range)/;
/** Ce que vaut une phrase dite sans le mot d'appel. « voir » : elle ne fait que regarder. « non » : elle refuse. « stop » : elle arrête un travail en cours. « oui », « toucher » : elle agirait sur les fichiers, il faut « Ana ». null : rien d'attendu.
 *  « ici » dit où en est l'écran : { tri, parc: { etape, n, question, fort, travail, porte, lequel }, carte, zip }. */
export function valeur(phrase, { tri = null, parc = null, carte = false, zip = false } = {}) {
  const brut = nu(phrase), p = polir(phrase); if (!p || brut.split(' ').length > 5) return null; const oui = estOui(phrase, p), corrige = /^non (?:pas |plutot )?(?:la|le|les|dans|celle|celui) /.test(brut);
  if (tri) { const o = comprendreTri(phrase, tri); if (o && o.faire !== 'aide') return oui || o.faire === 'accord' && o.oui ? 'oui' : o.oui === false ? 'non' : VOIR_TRI.has(o.faire) ? 'voir' : o.faire !== 'dossier' || o.d || o.sur ? 'toucher' : LIRE_TRI.has(comprendre(phrase, { media: true })?.ordre) ? 'voir' : null; } // un nom tout seul rangerait le fichier : il attend « Ana »
  if (parc?.question) { const o = comprendreParcours(phrase, { ...parc, question: true }); if (o?.faire === 'repondre') return o.oui ? 'oui' : 'non'; if (corrige) return 'non'; } // « non, la 3 » ne fait que changer la question
  if (carte) { const o = comprendre(phrase, { proposition: true })?.ordre; if (o === 'preciser') return 'voir'; if (o === 'oui' || o === 'non') return o; } // « preciser » : l'écran rappelle seulement quoi dire
  if (oui) return 'oui'; if (parc?.travail && /^annule/.test(p)) return 'stop'; if (NON.test(p) && !/^annule/.test(p)) return 'non'; if (corrige) return GESTE.test(brut) ? 'toucher' : 'non';
  const dans = etape => comprendreParcours(phrase, { etape, n: 99, porte: true }), g = parc && dans(parc.etape) || dans('dossier'), o = comprendre(phrase, { numeros: 99, media: true, zip }); if (['micro', 'muet', 'son'].includes(o?.ordre)) return 'voir'; if (g && !VOIR.has(g.faire) && !CHERCHER.has(g.faire) || o && ['annuler', 'deballer'].includes(o.ordre) || g?.faire === 'entrer' && parc?.lequel) return 'toucher';
  return o && LIRE.has(o.ordre) || g && VOIR.has(g.faire) && !g.nomme && !g.nom && !g.vers ? 'voir' : null;
}
/** Vrai si cette phrase passe sans le mot d'appel, juste après une réponse. */
export const court = (phrase, ici) => ['voir', 'non', 'stop'].includes(valeur(phrase, ici));
/** « Stop » et « coupe le micro » s'entendent toujours. */
export const toujours = phrase => /^stop(?: stop)*$/.test(polir(phrase)) || comprendre(phrase)?.ordre === 'micro';
/** Vrai si cette phrase contient le mot d'appel. */
export const nomme = phrase => nu(phrase ?? '').split(/[ ']/).some(m => NOM.test(m));
/** Ce qui est demandé à Éclaireur dans cette phrase : « bon, Anna, ouvre Documents » rend « ouvre Documents ». Vide s'il est seulement appelé, null si rien ne lui est dit. */
export const adresse = phrase => { const a = seulement(phrase); return a ? redresser(a) : a; };
function seulement(phrase) {
  // La dictée écrit « Anna a grandi » pour « Ana, agrandis », et « Lana » pour « Ana ».
  phrase = tutoyer(phrase).replace(/^\s*(?:à )?la photo (précédente|suivante|entière)[\s.!]*$/iu, 'Ana photo $1').replace(/^\s*à la (?=(?:copie|déplace|supprime|ouvre|renomme|cherche|affiche|mets|trie) (?:la|le|les|mes|par|du|des) )/iu, 'Ana ').replace(/^(\s*h?ann?a[\s,]+)a grandi[rst]?(?!\p{L})/iu, '$1agrandis').replace(/^\s*[aà] (?=fai[ts] (?:un (?:zip|raccourci|alias|double)|une copie) d)/iu, 'Ana ').replace(/^\s*lana(?=[\s,]+(?:ouvre|montre|copi|déplace|mets|supprime|cherche|trie|renomme|annule|reviens|zoom|plus|photo|fais|nouveau))/iu, 'Ana'); const mots = phrase.trim().split(/\s+/), noms = mots.flatMap((m, i) => NOM.test(nu(m)) ? [i] : []); if (!noms.length) return null; const dire = l => l.join(' ').replace(/^[\s,.:;!?]+/, ''), vaut = t => DEMANDE.test(nu(t)) || bref(t);
  if (mots.slice(0, noms[0]).every(m => AVANT.test(nu(m)))) { let i = noms[0]; while (noms.includes(i + 1)) i++; const r = dire(mots.slice(i + 1)); return RECIT.test(nu(redresser(r))) ? null : r.replace(/[\s,]+h?ann?a[\s.!?]*$/i, ''); }
  // « Vire-moi la prairie, Ana, elle est toute floue », « Badges, Ana, tu le renommes en Médailles » : le mot d'appel vient où il veut, si quelque chose est vraiment demandé.
  for (const i of [...noms].reverse()) {
    const mot = nu(mots[i - 1]), apres = dire(mots.slice(i + 1)).replace(/^(?:s['’]il (?:te|vous) pla[iî]t|stp|merci)[\s,.!]*/i, ''), sans = dire(mots.slice(0, i).filter(m => !NOM.test(nu(m)))).replace(/[\s,]+$/, ''), avant = sans.split(' ').slice(sans.split(' ').findIndex(m => !AVANT.test(nu(m)) || nu(m) === 'la')).join(' '), a = nu(apres), v = nu(avant);
    if (PARLE_D.test(mot) && !(mot === 'que' && /^tu /.test(a))) continue; const la = vaut(apres) || VEUT.test(a), ici = vaut(avant) || VEUT.test(v); if (!la && (FAIT.test(a) || /^et /.test(a) && !VEUT.test(a.replace(/^et (?:puis |apres |ensuite )?/, 'tu ')) && !DEMANDE.test(a.replace(/^et (?:puis |apres |ensuite )?(?:tu )?/, '')))) continue;
    if (la && !ici && !(/^\S+-(?:le|la|les|m['’]en)(?!\p{L})|^(?:elles?|ils?) |\btu (?:me |m'|m’|nous )?(?:le|la|les|l'|l’|en)\b/iu.test(apres) && avant.split(' ').length < 9)) return apres; // ce qui se disait dans la pièce juste avant n'est pas pour lui
    if (la || ici) return apres ? `${avant}, ${apres}` : avant;
  }
  return null;
}
/** « Ana, zoome un peu Ana, à droite » : quelqu'un de pressé, deux ordres d'un trait. Rend chaque ordre avec son « Ana », ou null. */
export function enchaines(phrase) {
  const mots = String(phrase ?? '').trim().split(/\s+/), avant = i => nu(mots[i - 1] ?? ''), noms = mots.flatMap((m, i) => NOM.test(nu(m)) && !(i && (PARLE_D.test(avant(i)) && avant(i) !== 'et' || NOM.test(avant(i)))) ? [i] : []); if (noms.length < 2 || mots.slice(0, noms[0]).some(m => !AVANT.test(nu(m)))) return null;
  const l = noms.map((d, k) => mots.slice(d, noms[k + 1]).join(' ').replace(/[\s,]+(?:et|puis|et puis|ensuite)$/i, '')), ordre = x => { const t = x.replace(/^\S+[\s,]*/, ''); return DEMANDE.test(nu(t)) || /^(?:la )?photo (?:suivante|precedente|entiere)\b/.test(nu(t)) || bref(t); }; return l.every(ordre) ? l : null;
}
export class Appel {
  /** « voix » : quand Ana parle, ou vient de parler, la réponse courte est attendue. « ici » : où en est l'écran (voir « valeur »). */
  constructor(voix, ici = () => ({})) { this.voix = voix; this.ici = ici; this.vers = this.appele = -Infinity; }
  get ouvert() { const t = performance.now(), v = this.voix(); return t < this.vers || !!v?.enCours || t < (v?.fini ?? -Infinity) + DUREE; }
  /** Appelé par son nom, sans rien d'autre : la phrase qui suit est pour lui, quelle qu'elle soit. */
  get attend() { return performance.now() < this.appele; }
  /** Une question sur les fichiers est à l'écran. */
  get question() { const { tri, parc, carte } = this.ici(); return !!(parc?.question || carte || tri && (tri.creer || tri.etape === 'accord')); }
  /** Une réponse courte, dite sans le mot d'appel : rend ce qu'il faut en faire, ou null. Répéter ce qu'Ana vient de dire (« je range tout ») n'en est pas une : sur un Mac chargé, son propre écho peut revenir en retard. */
  repond(phrase) {
    const ici = this.ici(), dit = redresser(tutoyer(phrase)), v = [phrase, dit].map(t => valeur(t, ici)); if (v.some(x => !x || x === 'oui' || x === 'toucher')) return null; // telle quelle et redressée, elle ne touche à rien
    if (!this.ouvert && !(v[1] === 'non' && this.question) || (this.voix()?.dits ?? []).some(d => !sansEcho(phrase, d.t))) return null; return v[1] === 'stop' ? 'stop' : dit;
  }
  fermer() { this.vers = this.appele = -Infinity; }
  /** Rend { phrase } si elle est pour Éclaireur, { appele } s'il est seulement appelé, { oubli } si le mot manquait à ce qui ressemble à une demande (« oui » : à une question ; « toucher » : à un geste sur les fichiers), ou {}. */
  lire(phrase, finale = true) {
    const a = adresse(phrase); if (!finale) return a ? { phrase: a } : a === null && (toujours(phrase) || this.repond(phrase)) ? { phrase } : {};
    if (a === '') { this.appele = this.vers = performance.now() + DUREE; return { appele: true }; }
    const pour = a ?? (this.attend || toujours(phrase) ? redresser(tutoyer(phrase)) : this.repond(phrase)); if (pour === null) { const v = valeur(phrase, this.ici()); return v === 'oui' && (this.question || this.ici().tri) ? { oubli: true, oui: true } : v === 'toucher' ? { oubli: true, toucher: true } : DEMANDE.test(nu(phrase)) || bref(phrase) ? { oubli: true } : {}; }
    this.appele = -Infinity; this.vers = performance.now() + DUREE; return { phrase: pour };
  }
}
