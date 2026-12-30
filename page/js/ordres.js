// Les réflexes : une poignée d'ordres compris tout de suite, sans attendre l'IA. Dans le doute, la phrase part à l'IA.
import { designer } from './viser.js';
export const nu = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/œ/g, 'oe').replace(/[’']/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
const POLI = /^(?:euh|heu|bon|alors|ok|okay|hop|dis|dis moi|claude|non mais|et|s'il te plait|stp|eclaireur|la|ah|oh)\s+|\s+(?:s'il te plait|stp|merci|claude|la|un peu|voir|hein|maintenant)$/;
const ORDRES = [
  ['pause', /^(?:stop(?: stop)*|arrete(?:s|z)?(?: toi)?|attends?|pause|mets? (?:en |sur )?pause|une seconde|deux secondes|une minute|attends? (?:une|deux) (?:seconde|minute)s?)$/],
  ['reprise', /^(?:continue[sz]?|vas y|reprends?|c'est bon(?: continue)?|go|on y va|lecture|joue|play|tu peux continuer|c'est bon tu peux continuer)$/],
  ['debut', /^(?:(?:reprends?|recommence|remets?)(?: tout| le film)? (?:depuis le|au|du) debut|recommence tout|depuis le debut|remontre tout le film)$/],
  ['encore', /^(?:encore(?: une fois)?|repete(?:s|z)?|redis(?: le| ca)?|refais(?: le| ca)?|recommence|remontre(?: le| ca| moi ca)?)$/],
  ['precedent', /^(?:reviens(?: en arriere)?|retour(?: (?:en )?arriere)?|en arriere|precedent|precedente|celui d'avant|celle d'avant|le precedent|juste avant|avant)$/],
  ['suivant', /^(?:suivante?|le suivant|la suivante|(?:la )?suite|passe(?: a la suite| au suivant)?|ensuite|apres)$/],
  ['grand', /^(?:(?:encore )?plus (?:grand|gros|pres)(?: encore)?|zoome?(?: encore)?|agrandis|approche(?: toi)?|je (?:ne )?vois (?:rien|pas)|c'est (?:trop )?petit)$/],
  ['petit', /^(?:(?:encore )?(?:plus petit|moins (?:grand|gros|pres)|plus loin)(?: encore)?|dezoome?|recule|c'est trop (?:gros|grand))$/],
  ['haut', /^(?:(?:re)?monte(?: encore)?|(?:encore )?plus haut|vers le haut)$/],
  ['bas', /^(?:descends?(?: encore)?|(?:encore )?plus bas|vers le bas|defile|fais defiler)$/],
  ['page+', /^(?:la )?page (?:suivante|d'apres)$/], ['page-', /^(?:la )?page (?:precedente|d'avant)$/],
  ['page', /^(?:(?:va|vas|montre|affiche|passe)(?: moi)? (?:a )?)?(?:la )?page (\d+|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix)$/],
  ['vite', /^(?:(?:un peu )?plus vite|accelere|va plus vite|c'est (?:trop )?lent)$/], ['lent', /^(?:(?:un peu )?(?:plus lentement|moins vite)|doucement|ralentis|trop vite|c'est trop rapide|va moins vite)$/],
  ['maison', /^(?:montre(?: moi)? tout|tout voir|(?:montre(?: moi)? )?tous les (?:fichiers|dossiers)|(?:montre(?: moi)? )?la maison|ferme(?: ca| le| le document| le fichier| tout)?|vue d'ensemble)$/],
  ['micro', /^(?:(?:coupe|eteins|arrete|ferme|desactive)(?: moi)? (?:le |ton )?micro|(?:arrete|cesse) de m'ecouter|(?:ne )?m'ecoute plus)$/],
  ['muet', /^(?:silence|chut|tais toi|coupe le son|sans le son)$/], ['son', /^(?:(?:re)?mets? le son|avec le son|parle(?: moi)?)$/],
  ['app', /^ouvre(?: le| la)? (?:en vrai|dans (?:son|l')\s?app(?:lication)?|pour de vrai)$/], ['finder', /^(?:montre(?: le| la)? |ouvre(?: le| la)? )?dans le finder$/],
  ['annuler', /^(?:annule(?: ca| tout)?|remets(?: tout)? comme avant)$/],
];
/** Les ordres les plus dits, tels qu'on les dit : ils aident le Mac à bien les écrire. */
export const PHRASES = ['stop', 'continue', 'reviens', 'la suite', 'passe', 'annule', 'oui', 'non', 'oui sauf le deux', 'plus grand', 'plus petit', 'plus haut', 'plus bas', 'le un', 'le deux', 'le trois', 'le dernier', 'range mes fichiers', 'range tout', 'un par un', 'à la corbeille', 'corbeille', 'j\'ai fini', 'tout voir', 'ouvre en vrai', 'dans le Finder', 'déballe tout', 'avance', 'recule', 'silence', 'parle', 'coupe le micro'];
const NOMBRES = { dernier: -1, derniere: -1, un: 1, une: 1, premier: 1, premiere: 1, deux: 2, deuxieme: 2, second: 2, seconde: 2, trois: 3, troisieme: 3, quatre: 4, quatrieme: 4, cinq: 5, cinquieme: 5, six: 6, sixieme: 6, sept: 7, septieme: 7, huit: 8, huitieme: 8, neuf: 9, neuvieme: 9, dix: 10, dixieme: 10 };
const nombre = s => /^\d+$/.test(s) ? +s : NOMBRES[s];
export const PETITS = { ...NOMBRES, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, vingt: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60 };
/** « deux minutes trente », « 10 secondes », « 1 30 » : un temps, en secondes. Rien si ce n'en est pas un. */
export function secondes(t, horloge = false) {
  let m = null, s = null, n = null, chiffres = []; for (const x of t.split(' ')) {
    if (x === 'et' || x === 'de') continue; if (/^demi[e]?$/.test(x)) { if (m === null || n !== null) return null; s = 30; continue; } if (/^(?:minutes?|min|mn)$/.test(x)) { if (n === null || m !== null) return null; m = n; n = null; continue; } if (/^(?:secondes?|sec|s)$/.test(x)) { if (n === null) return null; s = n; n = null; continue; }
    const v = /^\d+$/.test(x) ? +x : PETITS[x] > 0 ? PETITS[x] : null; if (v === null) return null; if (n !== null && /^\d+$/.test(x)) chiffres.push(n), n = v; else n = (n ?? 0) + v;
  }
  if (chiffres.length === 1 && m === null && s === null && horloge) return chiffres[0] * 60 + n; if (chiffres.length) return null; if (n !== null) { if (m === null) return null; s = n; } return m === null && s === null ? null : (m ?? 0) * 60 + (s ?? 0);
}
export const VIDES = new Set('le la les l un une des du de d mon ma mes ton ta tes ce cet cette au aux a sur dans et moi dossier piece fichier document papier plan chapitre partie numero celui celle avec'.split(' '));
export const motsPleins = s => nu(s).split(/[' ]+/).filter(m => m && !VIDES.has(m) && !(m.length > 5 && VIDES.has(m.replace(/s$/, '')))).map(m => m.length > 4 ? m.replace(/s$/, '') : m);

export const OUI = /^(?:oui(?: oui)*|oui (?:vas y|fais le|d'accord|c'est bon|parfait)|d'accord|je valide|accepte)$/, NON = /^(?:non(?: non)*|annule(?: ca| tout)?|non (?:laisse|touche a rien)|laisse(?: tomber| comme ca)?|refuse|surtout pas|touche a rien)$/;
/** « Non mais d'accord », « c'est bon, merci » : un oui ne se devine pas. */
export const estOui = (phrase, p) => OUI.test(p) && !/\bnon\b/.test(nu(phrase));
export const polir = phrase => { let p = nu(phrase); for (let a; a !== p;) { a = p; p = p.replace(POLI, '').trim(); } return p; };
/** « Pourriez-vous m'ouvrir la 2 », « jetez-moi le troisième » : le même ordre, dit à « tu ». Seuls les verbes d'ici changent, jamais un nom comme « Rodez » ou « rendez-vous ». */
const EZ = { mett: 'mets', remett: 'remets', pren: 'prends', reven: 'reviens', all: 'va', jet: 'jette', appel: 'appelle', descend: 'descends', attend: 'attends', voy: 'vois', envoy: 'envoie', agrandiss: 'agrandis' };
export function tutoyer(phrase) {
  if (!/(?:ez|vous|faites|dites)(?!\p{L})/iu.test(phrase)) return phrase; const V = "(?:pourriez|pouvez|voulez bien|voudriez bien|auriez (?:l['’]amabilité|l['’]obligeance|la gentillesse|la bonté) de)";
  return phrase.replace(/s['’]il vous pla[iî]t/gi, "s'il te plaît").replace(/je vous (prie|remercie)/gi, 'je te $1').replace(new RegExp(`(?:est[- ]ce que )?vous (?:me )?${V}|(?:pourriez|pouvez|voulez|voudriez)[- ]vous(?: bien)?`, 'giu'), 'tu peux').replace(/(?<!\p{L})(ouvr|montr|affich|cherch|trouv|retrouv|copi|recopi|deplac|déplac|mett|remett|rang|tri|class|renomm|rebaptis|appel|cré|supprim|effac|jet|vid|remont|ferm|compress|coll|annul|vir|enlev|retir|gard|pren|sélectionn|dupliqu|zoom|dézoom|agrandiss|recul|rapproch|approch|descend|mont|pass|reven|retourn|donn|envoy|gliss|bascul|balanc|laiss|attend|excus|all|entr|stopp|arrêt|continu|voy)ez(?!\p{L})/giu, (m, r) => EZ[r.toLowerCase()] ?? r + 'e').replace(/(?<!\p{L})faites(?!\p{L})/giu, 'fais').replace(/(?<!\p{L})dites(?!\p{L})/giu, 'dis').replace(/(?<!rendez[- ]|chez |pour |avec |à )(?<!\p{L})vous(?= )/giu, 'tu');
}
/** « Tu peux le ranger », « il faut jeter ça » : ramené à l'ordre simple. */
export const souple = p => p.replace(/^(?:(?:est ce que )?tu (?:peux|pourrais) |peux tu |(?:je veux|j'aimerais|il faut) (?:que tu )?|on (?:peut|va) )/, '').replace(/^((?:le |la |les )?)(range|trie|classe|montre|passe|enleve|retire|laisse|garde|supprime|efface|cree|annule|termine|arrete)r\b/, '$1$2').replace(/^((?:le |la |les )?)jeter\b/, '$1jette').replace(/^((?:le |la |les )?)mettre\b/, '$1mets').replace(/^faire\b/, 'fais');
/** Lancer le tri : « range mes fichiers » pour le dossier ouvert, « trie mes téléchargements » pour les vrais dossiers du Mac. La dictée écrit souvent « tri » ou « tris ». */
function lancerTri(p) {
  p = souple(p);
  if (/^(?:range|trie?|classe)[rstz]?(?: moi)? (?:mes |mon |les |le |tous mes |tout mon )?(?:vrais? )?(?:telechargements?|bureau|mac|ordinateur)(?: et .+)?$/.test(p)) return { ordre: 'trier', ou: 'maison' };
  if (/^(?:(?:range|trie?|classe)[rstz]?(?: moi)? (?:tout|ca|(?:ce|le) dossier|(?:mes|les|tous mes|tous les|ces) (?:fichiers|papiers|documents|dossiers))|(?:fais|faire|lance|commence)[rsz]?(?: moi)? (?:le |un |du )?(?:tri|rangement|menage)|mets de l'ordre)$/.test(p)) return { ordre: 'trier', ou: 'ici' };
  return null;
}
/** Une suite de numéros : « le 1 », « le 1 et le 3 », « le dernier ». Rien si ce n'en est pas une. */
function suiteDe(t, n) { const l = t.split(' ').filter(x => !/^(?:le|la|les|et|paquets?|numeros?|fichiers?|papiers?|photos?|aussi|puis)$/.test(x)).map(nombre); return l.length && l.every(x => x) ? [...new Set(l.map(x => x < 0 ? n : x))] : null; }
/** Les mots tels que l'humain les a dits, avec leurs accents : ils peuvent devenir un nom de dossier. */
export function motsDits(phrase, t) { const l = phrase.replace(/[«»"“”.,!?…]/g, ' ').trim().split(/\s+/), k = t.split(' ').length; for (let i = 0; i + k <= l.length; i++) { const x = l.slice(i, i + k).join(' '); if (nu(x) === t || nu(x.replace(/^[ld]['’]/i, '')) === t) return x.replace(/^[ld]['’]/i, ''); } return t; }

/** Deux ordres du tri que l'oreille du Mac écrit souvent de travers (essais/oreille.mjs). */
export const entendu = t => { const p = nu(t); return /^(?:un|1) (?:parrain|part|par|parain)$/.test(p) ? 'un par un' : /^(?:a |dans |a la |dans la )?corbeil$/.test(p) ? 'à la corbeille' : t; };

/** Les ordres de lecture qui restent permis pendant le tri : ils passent avant un dossier qui porterait ce nom. */
export const LIRE_TRI = new Set(['pause', 'reprise', 'encore', 'grand', 'petit', 'haut', 'bas', 'page', 'page+', 'page-', 'vite', 'lent', 'micro', 'muet', 'son', 'bascule', 'avancer', 'aller', 'numero', 'app', 'finder']);

/** Pendant le tri. Rend { faire, … }, ou null : rien ne part jamais à une IA, l'écran rappelle seulement quoi dire. */
export function comprendreTri(phrase, { etape, paquets = [], ouvert = null, fichier = null, n = 0, idees = [], creer = null } = {}) {
  let p = souple(polir(entendu(phrase))), m; if (!p) return null; if (etape === 'un') p = p.replace(/^(?:celui(?: la| ci)?|celle(?: la| ci)?|ce (?:fichier|papier|document)(?: la)?|ca) (?:tu (?:peux )?)?(?:(?:le|la) (?=jette|supprime|efface|mets|range|passe|laisse|garde))?/, '');
  if (/^(?:(?:j'ai |c'est |on a )?(?:fini|termine)|(?:arrete|stop|stoppe|termine|finis|quitte|ferme)[sz]? (?:le |de )?(?:tri|trier|ranger|rangement)|(?:on |j')arrete)$/.test(p) || (etape === 'lecture' && /^(?:stop|arrete|annule|non)$/.test(p))) return { faire: 'finir' };
  if (etape === 'accord') return estOui(phrase, p) || p === 'vas y' ? { faire: 'accord', oui: true } : NON.test(p) ? { faire: 'accord', oui: false } : null;
  if (etape === 'paquets') {
    const cible = t => { const l = suiteDe(t, paquets.length); if (l) return l; const q = motsPleins(t), x = q.length ? paquets.filter(p => q.every(w => motsPleins(p.nom).includes(w))) : []; return x.length === 1 ? [x[0].n] : null; };
    if (/^annule(?: ca| tout)?$/.test(p)) return { faire: 'annuler' };
    if (ouvert) {
      if (/^(?:reviens(?: en arriere)?|retour|en arriere|(?:montre |reviens aux )?(?:les |tous les )?paquets)$/.test(p)) return { faire: 'fermer' };
      if (fichier && /^(?:pas celui(?: ci)?|(?:enleve|retire|laisse|sors)[sz]?(?: le| la| celui(?: ci)?| ca)?)$/.test(p)) return { faire: 'sortir', n: ouvert, f: fichier };
      m = p.match(/^(?:non )?(?:pas|enleve|retire|sauf|sans|laisse|sors)[sz]? (.+)$/); if (m && n) { const l = suiteDe(m[1], n); if (l) return { faire: 'sortir', n: ouvert, places: l }; }
      if (estOui(phrase, p) || /^(?:oui )?range[sz]?(?: les| tout| le paquet| ce paquet| le)*$/.test(p)) return fichier ? { faire: 'aide' } : { faire: 'paquet', ns: [ouvert], oui: true };
      if (NON.test(p) || p === 'pas ce paquet') return fichier ? { faire: 'aide' } : { faire: 'paquet', ns: [ouvert], oui: false }; return null;
    }
    m = p.match(/^(?:oui |non )?(?:range[sz]?(?: les)?|oui)?(?: ?(?:tout|tous))?(?: les paquets)? ?sauf (.+)$/); if (m) { const l = cible(m[1]); return l ? { faire: 'tout', sauf: l } : { faire: 'aide' }; }
    if (estOui(phrase, p) || /^(?:oui )?range[sz]?(?: moi)?(?: les)?(?: tout| tous)?(?: les paquets)?$/.test(p)) return { faire: 'tout' };
    m = p.match(/^(?:non )?(?:pas|laisse|enleve|retire|ignore)[sz]? (.+)$/) ?? p.match(/^(.+) non$/); if (m) { const l = cible(m[1]); return l ? { faire: 'paquet', ns: l, oui: false } : null; }
    m = p.match(/^(?:oui |ok )?(?:range[sz]?(?: moi)?|valide|accepte|oui(?: pour)?) (.+)$/) ?? p.match(/^(.+) (?:oui|c'est bon|d'accord|ok)$/); if (m) { const l = cible(m[1]); return l ? { faire: 'paquet', ns: l, oui: true } : null; }
    if (/^(?:(?:un|1) (?:par|a) (?:un|1)|le reste|(?:on )?passe au reste|la suite un par un)$/.test(p)) return { faire: 'suite' };
    m = p.match(/^(?:(?:montre|ouvre|affiche|regarde|fais voir|voir)[sz]?(?: moi)? )?(.+)$/); if (!/^une?$/.test(p)) { const l = cible(m[1]); if (l?.length === 1) return { faire: 'voir', n: l[0] }; }
    return NON.test(p) ? { faire: 'aide' } : null;
  }
  if (etape === 'un') {
    if (creer) { if (estOui(phrase, p) || /^cree(?: le)?$/.test(p)) return { faire: 'reponse', oui: true }; if (NON.test(p)) return { faire: 'reponse', oui: false }; }
    if (/^(?:annule(?: ca)?|reviens(?: en arriere)?|retour|en arriere|(?:le )?precedent|celui d'avant)$/.test(p)) return { faire: 'annuler' };
    if (/^(?:(?:mets|jette|envoie)[sz]?(?: le| la| ca| celui(?: ci)?)? )?(?:(?:a|dans) )?(?:la )?(?:corbeille|poubelle)$|^(?:(?:le|la) )?(?:jette|supprime|efface)[rsz]?(?: le| la| ca| celui(?: ci)?| ce (?:fichier|papier))?$|^a (?:jeter|supprimer)$/.test(p)) return { faire: 'corbeille' };
    if (OUI.test(p) || /^non(?: non)*$/.test(p)) return { faire: 'aide' };
    if (/^(?:passe(?: au suivant| a la suite)?|(?:garde|laisse)(?: le| la| ca)?(?: (?:ici|tomber|comme ca))?|suivante?|le suivant|(?:la )?suite|apres|plus tard|je (?:ne )?sais pas)$/.test(p)) return { faire: 'passe' };
    m = p.match(/^(?:(?:(?:le|la) )?(?:mets|met|range|va|c'est|plutot)[sz]?(?: le| la| ca)? )?(?:dans )?(.+)$/); const l = m && !/^une?$/.test(p) ? suiteDe(m[1], idees.length) : null; if (l) return l.length === 1 && l[0] > 0 && l[0] <= idees.length ? { faire: 'dossier', d: idees[l[0] - 1].d } : { faire: 'aide' };
    m = p.match(/^(?:(?:mets|met|range)[sz]?(?: le| la| ca)? dans )?(?:(?:cree|fais)[sz]?(?: moi)? )?(?:un |le )?(nouveau )?dossier (?:qui s'appelle |appele |nomme )?(.+)$/); if (m && (m[1] || /^(?:cree|fais)/.test(p)) && m[2].split(' ').length <= 6) return { faire: 'nouveau', nom: motsDits(phrase, m[2]) };
    m = p.match(/^((?:(?:le|la) )?(?:mets|met|range|pose|classe|envoie|deplace)[sz]?(?: le| la| ca| celui(?: ci)?)? )?(?:(dans|avec|chez) )?(?:(?:le|la|les|mes|mon|ma|au|aux|en) |l')?(?:dossier )?(?:(?:des|du|de la|de) )?(.+)$/); if (!m || m[3].split(' ').length > 6) return null;
    return { faire: 'dossier', nom: motsDits(phrase, m[3]), sur: !!m[2] };
  }
  return null;
}

/** « zoome trois fois », « dézoome à fond », « zoome en haut à gauche », « en entier », « à droite ». Rend un ordre, ou null. « fois » : le nombre de crans, 99 pour aller au bout. */
export function zoom(phrase) {
  // « zoome à gauche, ah non pardon, à droite » : le dernier mot compte, et garde le geste d'avant.
  const c = phrase.split(/[,;.]?\s+(?:(?:ah|enfin|euh|oh|mais)[,\s]+)*\b(?:non|pardon)\b[,\s]*(?:(?:pardon|attends|plut[oô]t|finalement|en fait|non)[,\s]*)*/i).filter(Boolean); if (c.length > 1) { const a = unZoom(c.at(-2)), b = unZoom(c.at(-1)) ?? (a ? unZoom((a.ordre === 'petit' ? 'dézoome ' : 'zoome ') + c.at(-1)) : null); return a && b ? a.vise && !b.vise && !b.partie && (b.ordre === 'cote' || b.v !== undefined) ? { ...a, vise: { ...a.vise, milieu: !b.d && !b.h && !b.v || undefined, fond: undefined, h: b.d ?? b.h, v: b.v } } : a.v !== undefined && ['cote', 'haut', 'bas'].includes(b.ordre) ? { ...a, h: b.ordre === 'cote' ? b.d : 0, v: b.ordre === 'haut' ? -1 : b.ordre === 'bas' ? 1 : 0 } : b : null; }
  const net = phrase.replace(/[,\s]+(?:s['’]il te pla[iî]t|je te prie|excuse[- ]moi|merci)(?!\p{L})/giu, ''), k = net.search(/[,\s]+(?:je (?:ne )?(?:vois|veux|voudrais)|parce|pour que|que je)(?!\p{L})/iu); if (net !== phrase) return zoom(net); if (k > 0) { const x = unZoom(phrase.slice(0, k)); if (x && !unZoom(phrase)) return /\ben entier\b|toute la (?:photo|page)|toute l.image/i.test(phrase.slice(k)) ? { ordre: 'entier' } : x; }
  const z = unZoom(phrase) ?? (phrase.includes(',') ? unZoom(phrase.replace(/,/g, '')) : null); if (z) return z;
  // « c'est trop près là, je veux revoir toute l'image » : l'ordre est dans l'un des deux bouts, l'autre explique.
  const l = phrase.split(/,\s*/); if (l.length < 2) return null; const r = l.map(unZoom), dit = t => /^(?:c'est|je (?:veux|voudrais|vois)|j'aimerais|parce|pour|elle|on|la)\b/.test(nu(t)); return r.at(-1) && l.slice(0, -1).every((t, i) => r[i] || dit(t)) ? r.at(-1) : r[0] && l.slice(1).every(dit) ? r[0] : null;
}
/** « ouvre la 2 et zoome à fond », « remets-la normale et passe à la suivante » : ce qui est du zoom, et le reste. */
export function avecZoom(phrase) {
  for (const m of phrase.matchAll(/[,\s]+(?:et(?: puis| apr[eè]s| ensuite)?|puis|apr[eè]s|ensuite)\s+/gi)) { const a = phrase.slice(0, m.index), b = phrase.slice(m.index + m[0].length), za = zoom(a), zb = zoom(b); if (za) return { zoom: za, apres: b }; if (zb) return { avant: a, zoom: zb }; } return null;
}
/** « La partie gauche », « le coin en haut à droite », « le milieu » : un endroit de l'image, si toute la phrase le dit. « partie » : ce qu'on en montre, quand il nomme une partie. */
function placer(t) {
  const m = t.replace(/ +/g, ' ').replace(/ (?:de|dans|sur) (?:la photo|l'image|la page|le papier)(?= )/g, ' ').match(/^ (?:(?:sur|dans|vers|a|du|de) )?(?:toute |tout )?(?:la |le |l'|cette |ce )?(?:(partie|moitie|zone|portion|cote|coin|bord|bout|tiers|quart|angle|morceau|endroit) )?(?:qui est |tout )?(.*)$/); if (!m) return null; let r = ` ${m[2]}`, x, vu = false; const o = { v: 0, h: 0 };
  while (x = r.match(/^ (?:tout )?(?:(?:en|au|du|de|d'en|a|sur|vers|dans|et|la|le|l'extreme) )*(haute?|bas(?:se)?|superieure?|inferieure?|milieu|centre|centrale?|gauche|droite?)(?= )/)) { vu = true; const w = x[1]; if (/^(?:haut|sup)/.test(w)) o.v = -1; else if (/^(?:bas|inf)/.test(w)) o.v = 1; else if (w === 'gauche') o.h = -1; else if (/^droit/.test(w)) o.h = 1; r = r.slice(x[0].length); }
  if (!vu || r.trim()) return null; if (m[1]) o.partie = m[1] === 'tiers' ? .38 : .55; if (/^(?:bord|bout)$/.test(m[1]) || / tout (?:a |en )/.test(t)) o.bord = true; return o;
}
/** Une photo est ouverte : « la personne du milieu », « montre-moi la partie gauche », « je veux voir le visage de gauche de plus près » se passent du mot « zoome ». */
function sansVerbe(p) {
  const m = p.match(/^(?:(?:(?:tu (?:peux |pourrais )|peux tu |je (?:veux|voudrais) |j'aimerais )(?:bien )?(?:que tu )?)?(?:me |m')?(?:montre[rsz]?|affiche[rsz]?|ouvre|regarde[rsz]?|fais voir|voir|revoir|va|vas|aller?|passe|cadre[rsz]?|centre[rsz]?|focus|reviens|retourne)(?: toi| moi| voir| plutot)* )?(.+)$/), t = ` ${m[1]} `, pres = t.replace(/ (?:de (?:plus |tres )?pres|en (?:tres )?gros plan|en gros|en grand)(?= )/, ' ');
  // Sans « zoome », « celle d'avant » ou « celle de gauche » parle d'une photo, pas de quelqu'un dessus.
  const g = / (?:celles?|celui|ceux) /.test(t) ? null : designer(pres); if (g && (pres !== t || g.quoi === 'visage' && !g.tous || ['personne', 'visage'].includes(g.quoi) && (g.h || g.v || g.milieu || g.fond || g.devant || g.rang || g.taille))) return { ordre: 'grand', fois: 1, vise: g };
  const l = placer(pres); return l?.partie ? { ordre: 'grand', fois: 1, ...l } : null;
}
function unZoom(phrase) {
  const p = polir(phrase.replace(/un (?:petit )?chou[iï]a/i, 'un peu')).replace(/^zoo(?:me)? c'est (?=la |le )/, 'zoome sur ').replace(/\bla patis?(?= (?:gauche|droite|du |en |d'en ))/, 'la partie').replace(/^(?:mets|pousse|augmente|monte) le zoom\b/, 'zoome').replace(/^(?:diminue|baisse|reduis) le zoom\b/, 'dezoome').replace(/^(?:enleve|retire|arrete|annule) le zoom$/, 'en entier').replace(/^(?:(?:re)?fai[st]|mets)(?: moi)? (?:un |le )?(?:petit |gros |grand )?zoom\b/, 'zoome').replace(/\ble cote (droit|gauche)\b/, (_, d) => d === 'droit' ? 'a droite' : 'a gauche').replace(/^(?:des? (?:zones?|hommes|ohms)|dezones?|deo)\b(?= (?:a fond|encore|\S+ fois|un peu|completement)|$)/, 'dezoome').replace(/^(?:zones?|zoo|zoum|sonne)\b(?= (?:a fond|encore|\S+ fois|un peu|en |sur |a )|$)/, 'zoome') /* ce que la dictée écrit parfois */.replace(/^(?:(?:est ce que )?tu (?:peux |pourrais |vas (?=vers|a )|(?=\w))|peux tu |je (?:veux|voudrais) (?:que tu )?|et |vas y |allez |t'|te |c'est (?:bien |plutot )?(?=(?:a|en) ))+/, '').replace(/ que je veux(?: aller| voir)?$/, '').replace(/ (?:dans|sur) (?:la photo|l'image|la page)$/, '').replace(/\b(?:des?|d'|dit|the) ?zoom(?:e[rsz]?|s)?\b|\bdezoom(?:e[rsz]?|s)?\b/, 'dezoome').replace(/\bzoom(?:e[rsz]?|s)?\b/, 'zoome'); if (!p) return null;
  if (/^(?:(?:remets?|reviens|retourne|repasse|mets|montre|affiche|fais voir|je veux voir|revoir|voir)(?: moi)?(?: la| le| ca)? ?)?(?:(?:a |en )?(?:la |sa )?(?:taille|vue) (?:normale|d'origine|d'ensemble|de depart|reelle)|a la normale?|normale?|comme (?:avant|au debut)|(?:la |l'|toute la )?(?:photo|image|page)?(?: en)? ?entiere?|en entier|toute (?:la photo|l'image|la page)|(?:la photo |l'image )?(?:en )?plein ecran|(?:la photo )?en grand|ajuste(?: a l'ecran)?)$/.test(p)) return { ordre: 'entier' };
  if (/^(?:a fond|au max(?:imum)?|le plus (?:pres|grand|gros) possible)(?: dessus)?$/.test(p)) return { ordre: 'grand', fois: 99 };
  if (/^(?:(?:re)?monte[rz]? ?)+$|^(?:descend(?:s|re)? ?)+$/.test(p)) return { ordre: /monte/.test(p) ? 'haut' : 'bas', fois: 1 };
  let m = p.match(/^(?:(?:va|vas|deplace|bouge|glisse|decale|pousse|montre|regarde|et)(?: toi| la| moi| voir)? )?(?:(?:un peu |encore |tout |plus |complètement )*)(?:a |vers la |sur la |plus a |du cote )?(gauche|droite)(?: encore)?$/); if (m) return { ordre: 'cote', d: m[1] === 'gauche' ? -1 : 1, fois: /\btout\b/.test(p) ? 99 : 1 };
  m = p.match(/^(?:(?:va|vas|remonte|monte|descends?|montre|regarde|glisse|decale|bouge)(?: toi| moi| voir)? )?(?:tout )?(?:un peu )?(?:en |vers le |plus )(haut|bas)$/); if (m) return { ordre: m[1], fois: /\btout\b/.test(p) ? 99 : 1 };
  m = p.match(/^((?:encore |beaucoup |bien |un (?:tout petit )?peu |vachement )*)(zoome|agrandi[srt]*|rapproche[rsz]?|approche[rsz]?|grossi[srt]*|plus (?:grand|gros|pres)|(?:fais la |mets la )plus grande?|dezoome|retreci[srt]*|redui(?:s|re|t)|eloigne[rsz]?|recule[rsz]?|plus petite?|(?:fais la |mets la )plus petite?|moins (?:grand|gros|pres|zoome)|plus loin)(?: toi)?(?= |$)(.*)$/); if (!m) return null;
  const petit = /^(?:dezoome|retreci|redui|eloigne|recule|moins|plus (?:petit|loin)|(?:fais|mets) la plus petit)/.test(m[2]); let r = ` ${m[3]} `, fois = 1; const mange = x => { const y = r.match(x); if (y) r = r.replace(x, ' ').replace(/ +/g, ' '); return y; };
  if (/beaucoup|bien|vachement/.test(m[1])) fois = 3; mange(/ (?:encore |un peu )?plus(?= (?:sur|vers) )/); let v; if (mange(/ (?:a fond|a bloc|a mort|au max(?:imum)?|le plus (?:possible|que tu peux|grand possible)|completement|entierement|totalement|jusqu'au (?:bout|max(?:imum)?))(?: (?:la|le|sur la photo))?(?= )/)) fois = 99;
  else if (v = mange(/ (?:de |encore )?(\d+|(?!petit|grand|bon)[a-z]+) (?:fois|crans?|coups?)(?: (?:de suite|d'affilee))?(?= )/)) { const n = /^(?:plusieurs|quelques)$/.test(v[1]) ? 3 : PETITS[v[1]] ?? nombre(v[1]); if (!n || n < 0) return null; fois = Math.min(n, 99); } else if (mange(/ (?:beaucoup|fort|tres fort|bien|vachement|encore plus|un grand coup)(?= )/)) fois = 3; else if (mange(/ (?:un tout petit peu|un petit peu|un petit coup|un peu|legerement|un poil)(?= )/) || /un (?:tout petit )?peu/.test(m[1])) fois = .5;
  while (mange(/ (?:bien|fort|vraiment|encore|un peu)(?= )/));
  if (!petit) { const g = designer(r); if (g) return { ordre: 'grand', fois, vise: g }; } const ici = placer(r); if (ici) return { ordre: petit ? 'petit' : 'grand', fois, ...ici };
  const V = mange(/ (?:(?:sur|dans|vers|a) (?:le |la |l')?|(?:tout )?en |au |du )?(haut|bas)(?: de (?:la photo|l'image|la page))?(?= )/), H = mange(/ (?:(?:a|sur|vers) (?:la )?|de |du cote )?(gauche|droite)(?: de (?:la photo|l'image|la page))?(?= )/), C = mange(/ (?:au|sur le|dans le) (?:milieu|centre)(?: de (?:la photo|l'image|la page))?(?= )/);
  mange(/ (?:sur |dans )?(?:la |le |l'|cette |ce |ma )?(?:photo|image|page|papier|document|dessus|dedans)(?= )/); while (mange(/ (?:encore|la|le|les|ca|moi|dessus|plus|une fois|s'il te plait|stp|et)(?= )/)); const x = r.trim(), quoi = x.match(/^(?:sur|vers|dans) (?:le |la |les |l'|un |une |mon |ma )?(.{2,40})$/); if (x && (!quoi || petit)) return null;
  return { ordre: petit ? 'petit' : 'grand', fois, ...(V || H || C ? { v: V ? V[1] === 'haut' ? -1 : 1 : 0, h: H ? H[1] === 'gauche' ? -1 : 1 : 0 } : {}), ...(quoi ? { quoi: quoi[1] } : {}) };
}

/** Renvoie { ordre, … } ou null si c'est à l'IA de répondre. */
export function comprendre(phrase, { chapitres = [], proposition = false, pieces = [], fichiers = [], numeros = 0, media = false, zip = false, photo = false } = {}) {
  const p = polir(phrase);
  if (!p) return nu(phrase) === 'ok' ? { ordre: 'reprise' } : null;
  if (proposition) {
    if (OUI.test(p)) return { ordre: estOui(phrase, p) ? 'oui' : 'preciser' };
    if (NON.test(p)) return { ordre: 'non' };
    if (/^(?:vas y|continue|c'est bon|go|on y va)$/.test(p)) return { ordre: 'preciser' };
  }
  const t = lancerTri(p); if (t) return t;
  if (zip && /^(?:deballe|dezippe|decompresse|extrais|sors|ouvre)[sz]?(?: moi)?(?: (?:tout|ca|tous les fichiers|tous|le zip|le|les))+(?: (?:le )?(?:zip|dedans|contenu))?$|^(?:deballe|dezippe|decompresse)[sz]?$/.test(p)) return { ordre: 'deballer' };
  if (media) {
    let m = p.match(/^(?:avance[sz]?|plus loin)(?: encore)?(?: (?:de |d')?(.+))?$/), s = m && (m[1] ? secondes(m[1]) : 10); if (s) return { ordre: 'avancer', s };
    m = p.match(/^(?:recule[sz]?|(?:reviens|retourne)(?: en arriere)?(?= (?:de|d'))|(?:reviens|retourne) en arriere)(?: encore)?(?: (?:de |d')?(.+))?$/); s = m && (m[1] ? secondes(m[1]) : 10); if (s) return { ordre: 'avancer', s: -s };
    if (/^(?:(?:reviens|retourne|reprends|recommence|remets|va) )?(?:au|du|depuis le) debut$|^recommence$/.test(p)) return { ordre: 'aller', s: 0 };
    m = p.match(/^(?:va|vas|avance|recule|mets toi|saute|reviens|retourne)? ?(?:jusqu'a|a|au) (.+)$/); s = m && secondes(m[1], true); if (s) return { ordre: 'aller', s };
  }
  const z = zoom(phrase) ?? (photo ? sansVerbe(p) : null); if (z) return z;
  // Des numéros sont à l'écran : « le 2 », « la photo 7 », « ouvre le dernier ». Un chapitre se demande par son nom : « chapitre 2 ».
  if (numeros) { const m = p.match(/^(?:(?:ouvre|montre|affiche|prends?|choisis|va|c'est|plutot|je veux|je prends|donne)(?: moi)? )?((?:(?:sur|a|au|le|la|numero|fichier|photo|image|papier|document|dossier|pile) )*)(\d+|[a-z]+)$/), n = m && nombre(m[2]); if (n && (m[1] || !/^une?$/.test(m[2]))) return { ordre: 'numero', n: n < 0 ? numeros : n }; }
  for (const [ordre, r] of ORDRES) { const m = p.match(r); if (m) return ordre === 'page' ? { ordre, n: nombre(m[1]) } : { ordre }; }
  // « reviens au contrat », « le 3 »
  let m = p.match(/^(?:reviens|retourne|va|vas|remontre|montre|repasse)(?: moi)? (?:a |au |aux |sur )?(.+)$/), c = (m ? m[1] : p).match(/^(?:le |la |au |a la |numero |plan |chapitre )*(\d+|[a-z]+?)(?: plan| chapitre)?$/);
  const n = c && nombre(c[1]); if (n > 0 && chapitres.length && n <= chapitres.length && (m || /^(?:le|la|numero|plan|chapitre)\b/.test(p))) return { ordre: 'chapitre', n: n - 1 };
  if (m) { const q = motsPleins(m[1]); if (q.length) { const l = chapitres.map((t, i) => [i, motsPleins(t)]).filter(([, t]) => q.every(x => t.includes(x))); if (l.length) return { ordre: 'chapitre', n: l.at(-1)[0] }; } }
  // « ouvre le dossier Voiture », « montre la facture du garage »
  m = p.match(/^(?:ouvre|montre|affiche|va dans|va voir|entre dans)(?: moi)? (.+)$/);
  if (m) {
    const q = motsPleins(m[1]);
    // « montre papiers » : que des mots passe-partout, sauf si un fichier s'appelle exactement comme ça.
    if (!q.length) { const dit = m[1].replace(/^(?:(?:le|la|les|mon|ma|mes|un|une|fichier|dossier|zip) )+/, ''), l = fichiers.filter(f => nu(f.nom.replace(/\.[^.]{1,8}$/, '').replace(/[_.-]/g, ' ')) === dit); return l.length === 1 ? { ordre: 'fichier', id: l[0].id } : l.length ? { ordre: 'choix', ids: l.map(f => f.id), mots: m[1] } : null; }
    const pc = pieces.filter(x => { const t = motsPleins(x); return t.length && t.length === q.length && t.every(y => q.includes(y)); }); if (pc.length === 1) return { ordre: 'piece', piece: pc[0] };
    if (/\bdossier\b/.test(m[1])) { const l = pieces.filter(x => q.every(y => motsPleins(x).includes(y))); return l.length === 1 ? { ordre: 'piece', piece: l[0] } : null; }
    const l = fichiers.map(f => { const nom = motsPleins(f.nom.replace(/[_.-]/g, ' ')), t = [...nom, ...motsPleins(f.note ?? ''), ...motsPleins(f.piece)]; return { f, ok: q.every(x => t.includes(x)), reste: nom.length }; }).filter(x => x.ok);
    if (l.length === 1) return { ordre: 'fichier', id: l[0].f.id }; const juste = l.filter(x => { const t = motsPleins(x.f.nom.replace(/\.[^.]{1,8}$/, '').replace(/[_.-]/g, ' ')); return t.length === q.length; }); if (juste.length === 1 && q.length > 1) return { ordre: 'fichier', id: juste[0].f.id };
    // Plusieurs papiers correspondent : on ne choisit pas à sa place, on les lui montre.
    if (l.length) return { ordre: 'choix', ids: l.map(x => x.f.id), mots: m[1] };
  }
  return null;
}
/** Le même mot, à une lettre près quand il est assez long : le micro écrit « tous » pour « tout ». */
function pareil(x, y) {
  if (x === y) return true; const n = x.length, m = y.length; if (Math.min(n, m) < 4 || Math.abs(n - m) > 1) return false;
  let i = 0; while (i < n && i < m && x[i] === y[i]) i++; return n === m ? x.slice(i + 1) === y.slice(i + 1) : n > m ? x.slice(i + 1) === y.slice(i) : x.slice(i) === y.slice(i + 1);
}
const CHIFFRES = 'zero un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dixsept dixhuit dixneuf vingt'.split(' ');
/** Une phrase réduite à ses sons, sans espaces : la dictée écrit parfois autre chose que ce qui a été dit (« 7 dossiers » devient « ce dossier »). */
const sons = t => nu(t.replace(/ç/gi, 's')).replace(/\d+/g, d => CHIFFRES[+d] ?? d).replace(/'/g, ' ').split(' ').map(w => w === 'sept' ? 'set' : w.replace(/(?<=.{3})s$/, '').replace(/ph/g, 'f').replace(/ch/g, 'S').replace(/qu/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/g(?=[eiy])/g, 'j').replace(/c/g, 'k').replace(/eau|au/g, 'o').replace(/(?:ai[st]?|ei|er|ez|es|ent|et|ait|aient)$/, 'e').replace(/ai|ei/g, 'e').replace(/([a-zA-Z])\1/g, '$1').replace(/h/g, '').replace(/(?<=.{2})[stdxpz]+$/, '')).join('');
/** Vrai si ces deux phrases sonnent pareil, à une lettre sur sept près. « dedans » : la première se retrouve dans la seconde. */
function sonnePareil(entendu, dit) {
  const a = sons(entendu), b = sons(dit); if (a.length < 6) return false; let l = new Array(b.length + 1).fill(0); // elle peut commencer n'importe où dans ce qui a été dit
  for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n.push(Math.min(l[j] + 1, n[j - 1] + 1, l[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))); l = n; } return Math.min(...l) / a.length <= 1 / 7;
}
/** Ana dit « gigaoctets » et la dictée écrit « Go » ; l'écran écrit « 2 075 » et la dictée « 2075 » : une seule écriture pour comparer. */
const ECRITURES = [[/(\d)[\s\u00a0\u202f](?=\d{3}(?!\d))/g, '$1'], ...[['intelligences? artificielles?|i\\.? ?a', 'IA'], ['kilo[ -]?octets?', 'ko'], ['m[ée]gas?(?:[ -]?octets?)?', 'Mo'], ['gigas?(?:[ -]?octets?)?', 'Go'], ['t[ée]ras?(?:[ -]?octets?)?', 'To'], ['s\\.? ?s\\.? ?d', 'SSD']].map(([r, m]) => [new RegExp(`(?<![\\p{L}\\p{N}])(?:${r})(?![\\p{L}\\p{N}])`, 'giu'), m])];
export const uneEcriture = t => ECRITURES.reduce((s, [r, m]) => s.replace(r, m), t.normalize('NFC'));
/** Le micro entend aussi la voix de l'explorateur. Rend ce que l'humain a dit, sans ce que l'explorateur venait de dire :
 *  « je range tout, oui » devient « oui », et une phrase qui n'est que son écho devient vide. « Stop » passe toujours. */
export function sansEcho(entendu, dit) {
  const mots = uneEcriture(entendu).trim().split(/\s+/), a = [], ou = []; dit = uneEcriture(dit ?? ''); mots.forEach((w, i) => { for (const t of nu(w).split(' ')) if (t) { a.push(t); ou.push(i); } });
  const b = nu(dit).split(' ').filter(Boolean); if (!b.length || !a.length || a.length === 1 && a[0] === 'stop') return entendu;
  // « … sur 494 gigaoctets » : la dictée n'attrape parfois que la fin du nombre, « 94 gigas ».
  if (a.length > 1 && /^\d+$/.test(a[0])) a[0] = b.find((w, j) => /^\d+$/.test(w) && w.length > a[0].length && w.endsWith(a[0]) && pareil(a[1], b[j + 1] ?? '')) ?? a[0];
  let avant = new Array(b.length + 1).fill(0), fin = 0; // les mots retrouvés dans le même ordre, comptés de proche en proche
  for (let i = 0; i < a.length; i++) {
    const ici = [0]; let suite = 0; for (let j = 0; j < b.length; j++) { const n = pareil(a[i], b[j]) ? avant[j] + 1 : 0; suite = Math.max(suite, n); ici.push(Math.max(n, avant[j + 1], ici[j])); } avant = ici;
    const dernier = i === a.length - 1; if (suite / (i + 1) >= .7 && (dernier || i >= 2 && ou[i + 1] !== ou[i])) fin = i + 1;
  }
  // « Rien avec « vie rose » » revient écrit « rien avec Birraux » : le début de sa phrase, puis un nom mal entendu.
  const debut = !fin && a.length >= 2 && a.length <= 4 && dit.split(/[.!?…:]\s/).some(s => { const c = nu(s).split(' '); return c.length > 2 && pareil(a[0], c[0]) && pareil(a[1], c[1]); });
  return fin === a.length || debut || !fin && sonnePareil(entendu, dit) ? '' : fin ? mots.slice(ou[fin]).join(' ') : entendu;
}
