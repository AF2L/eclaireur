// Comprendre un geste dit comme il vient : « crée un dossier Nature et mets dedans la prairie et les chênes », « tout sauf la trois », « la 2, euh non, la 3 ».
// Aucune IA : des verbes, des noms de fichiers reconnus dans la phrase, des numéros. Rien ne bouge ici : le résultat devient une question à l'écran.
import { extname } from 'node:path';
import { nu, motsPleins } from '../page/js/ordres.js';
import { numeros, veutUnNom } from '../page/js/ordres-mac.js';
import { singulier, libre } from '../page/js/libre.js';
import { redresser } from '../page/js/francais.js';

// ---- les mots ----
const INUTILES = [['tu', 'vois'], ['du', 'coup'], ['vas', 'y'], ['s', 'il', 'te', 'plait'], ["s'", 'il', 'te', 'plait'], ['si', 'te', 'plait'], ['en', 'fait'], ['ou', 'quoi'], ['euh'], ['heu'], ['hein'], ['bah'], ['ben'], ['donc'], ['alors'], ['voila'], ['allez'], ['oups'], ['hop'], ['stp'], ['ok'], ['bon'], ['merci'], ['juste'], ['je', 'voulais', 'dire'], ['je', 'veux', 'dire'], ['comment', 'dire'], ['je', 'te', 'prie'], ['excuse', 'moi'], ['par', 'pitie']];
/** Les mots de la phrase, avec leur écriture d'origine. « mets-la » fait deux mots ; une virgule se retient. */
export function decouper(phrase) {
  const l = []; for (const m of phrase.normalize('NFC').replace(/[’`]/g, "'").matchAll(/[\p{L}\p{N}]+'?|[,.;:!?…]/gu)) { if (/[,.;:!?…]/.test(m[0])) { if (l.length) l.at(-1).v = true; continue; } l.push({ r: m[0], n: nu(m[0]), a: m.index, b: m.index + m[0].length, h: phrase.normalize('NFC')[m.index - 1] === '-' }); }
  const r = []; for (let i = 0; i < l.length;) { const x = INUTILES.find(x => x.every((w, k) => l[i + k]?.n === w)); if (x && !(x[0] === 'bon' && l[i - 1]?.n === 'c\'est')) { if (r.length && x.some((_, k) => l[i + k].v)) r.at(-1).v = true; i += x.length; } else r.push(l[i++]); }
  for (let i = 0; i < r.length - 1; i++) if (r[i].n === 'fais' && r[i + 1].n === 'voir') r.splice(i, 2, { ...r[i], r: 'montre', n: 'montre', b: r[i + 1].b, v: r[i + 1].v }); // « fais voir la quatrième »
  for (let i = 1; i < r.length; i++) if (r[i].n === 'entre' && /^(?:celles?|celui|photo|image|fichier|dossier|papier|juste|trouve|est)$/.test(r[i - 1].n)) r[i].n = 'parmi'; // « celle entre la 2 et la 4 » : pas le verbe entrer
  return r;
}
const texte = l => l.map(t => t.n).join(' ').replace(/' /g, "'"), brut = (phrase, l) => l.length ? phrase.normalize('NFC').slice(l[0].a, l.at(-1).b) : '';
/** Deux mots qui sonnent pareil s'écrivent parfois autrement : la dictée met « chaînes » pour « chênes ». */
const son = w => nu(w).replace(/ph/g, 'f').replace(/ch/g, 'S').replace(/qu|k/g, 'c').replace(/c(?=[eiy])/g, 's').replace(/eau|au/g, 'o').replace(/ai|ei/g, 'e').replace(/y/g, 'i').replace(/h/g, '').replace(/(.)\1/g, '$1').replace(/(?<=.{2})er$/, 'e').replace(/(?<=.{2})[estdxz]+$/, '');
/** Le nombre de lettres à changer pour passer d'un mot à l'autre. */
function ecart(a, b) { let l = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const m = [i]; for (let j = 1; j <= b.length; j++) m[j] = Math.min(l[j] + 1, m[j - 1] + 1, l[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); l = m; } return l[b.length]; }
const cle = s => motsPleins(s.replace(/[_.-]/g, ' ')).map(singulier);

const VERBES = [['copier', /^(?:re)?copi(?:e|es|er|ez)$|^sauvegard(?:e|er|es)$/], ['mettre', /^(?:mets?|mettre|mettes|deplac(?:e|er|es)|boug(?:e|er|es)|transfer(?:e|er|es)|envo(?:ie|ies|yer)|gliss(?:e|er|es)|pos(?:e|er|es)|depos(?:e|er|es)|balanc(?:e|er|es)|fous|bascul(?:e|er|es))$/], ['coller', /^coll(?:e|er|es)$/], ['supprimer', /^(?:supprim(?:e|er|es)|effac(?:e|er|es)|jet(?:te|er|tes)|vir(?:e|er|es)|enlev(?:e|er|es)|retir(?:e|er|es)|degag(?:e|er|es)|debarrass(?:e|er|es)|bazard(?:e|er|es)|zigouill(?:e|er|es)|degomm(?:e|er|es)|liquid(?:e|er|es)|benn(?:e|er|es))$/], ['dupliquer', /^dupliqu(?:e|er|es)$/], ['renommer', /^(?:renomm(?:e|er|es)|rebaptis(?:e|er|es)|appell(?:e|es)|appeler|nomme)$/], ['creer', /^(?:cre(?:e|er|es)|fai(?:s|re)|ajout(?:e|er|es)|mont(?:e|er|es)|fabriqu(?:e|er|es))$/], ['prendre', /^(?:prends?|prendre|selectionn(?:e|er|es)|choisis)$/], ['garder', /^gard(?:e|er|es)$/], ['ouvrir', /^(?:ouvr(?:e|es|ir)|montr(?:e|er|es)|affich(?:e|er|es)|rentr(?:e|er|es)|entr(?:e|er|es))$/], ['fermer', /^ferm(?:e|er|es)$/], ['passer', /^pass(?:e|er|es)$/], ['trier', /^(?:tri(?:e|er|es)|class(?:e|er|es)|ordonn(?:e|er))$/], ['ranger', /^rang(?:e|er|es)$/], ['remettre', /^(?:remets|remettre|recuper(?:e|er|es)|restaur(?:e|er|es))$/], ['annuler', /^annul(?:e|er|es)$/], ['laisser', /^laiss(?:e|es|er)$/], ['revenir', /^(?:reviens|retournes?|retourner|revenir)$/]];
const verbeDe = t => !t || /[éÉ](?:e?s?)$/.test(t.r) && !/^cr[ée]{2}s?$/i.test(t.r) ? null : VERBES.find(([, r]) => r.test(t.n))?.[0] ?? null;
const CLITIQUE = /^(?:moi|me|m'|le|la|les|l'|lui|leur|en|tout|tous|toutes)$/, IL = /^(?:le|la|les|l')$/;
/** Avant un verbe qui commande : rien, une liaison, « tu », « tu peux », « il faut »… Après « je », « j'ai » ou « une », ce n'est pas un ordre. */
const LIAISON = /^(?:et|puis|apres|ensuite|tu|peux|pourrais|vas|va|faut|faudrait|veux|voudrais|aimerais|que|non|plutot|mais|enfin)$/, BARRE = /^(?:je|j'|s'|qu'|ai|as|a|ont|avons|avez|n'|ne|si|pour|de|d'|une?|des|ma|mes|mon|ce|cet|cette|ces|il|elle|on|ils|elles|qui|dans|sur|en|par|du|au|deja|pas|jamais|dois|doit|doivent|devais|devait|vais|devrais|devrait|allais|allait|voulais|voulait|veut|veulent|la|le|les|l'|ta|ton|sa|son|premiere|deuxieme|derniere)$/;
const PAS_UN_ORDRE = /\b(?:pourquoi|il parait|personne|je refuse|si seulement|aurais|aurait|auraient|pu|failli|pouvais|pouvait|pourrait|risque|peur (?:de|que)|tu (?:crois|penses|trouves|imagines|preferes|preferais)|imagine|a ton avis|d'apres toi|je (?:devrais|dois|vais|voulais|allais|compte|pensais|hesite)|tu ferais quoi|ca fait quoi|il se passe quoi|comment|c'est normal|un jour|plus tard|ce week end|demain|hier|on pourrait|je pourrais|je (?:me )?demand\w*|je crois|je pense|j'espere|je sais pas|on verra|tu saurais|tu sais|faudra|t'as|tu as|tu avais|j'ai (?!fini)|j'avais|(?:il|elle) a (?!rien a faire|pas sa place)|on a (?!fini)|je l'ai|je les ai|je l'avais|je (?:le|la|les) \w+(?:ai|ais|rai|rais))\b|\b(?:si|quand) (?:je|tu|on|un)\b|\bnormalement\b/;
const NEGATION = /(?:^| )(?:ne|n')(?: |(?<='))(?!importe)|\b(?:faut (?:surtout |vraiment |absolument )?(?:pas|jamais|plus)|(?:veux|voudrais|voulais|aimerais) (?:surtout |vraiment )?(?:pas|plus)(?: que)?|hors de question|(?:pas|aucun) (?:question|besoin|la peine|envie)|(?:interdis|interdit|defends|evite|arrete|cesse) (?:de|d')|(?:interdit|dommage|bete|idiot) de|surtout pas|touche a rien|rien touche\w*|touche pas|laisse tomber)\b/;
const FAMILLES = [['photo', /^(?:photos?|images?|cliches?|photographies?)$/, e => /^(?:jpe?g|png|heic|heif|webp|gif|tiff?|bmp)$/.test(e)], ['video', /^(?:videos?|films?)$/, e => /^(?:mov|mp4|m4v|avi|mkv|webm)$/.test(e)], ['jpg', /^jpe?gs?$/, e => /^jpe?g$/.test(e)], ['png', /^pngs?$/, e => e === 'png'], ['pdf', /^pdfs?$/, e => e === 'pdf'], ['word', /^words?$/, e => /^docx?$/.test(e)], ['excel', /^excels?$/, e => /^xls[xm]?$/.test(e)], ['zip', /^zips?$/, e => e === 'zip'], ['son', /^(?:sons?|musiques?|chansons?)$/, e => /^(?:mp3|m4a|wav|aac|flac|aiff?)$/.test(e)], ['fichier', /^(?:fichiers?|papiers?|documents?|elements?|trucs?|choses?|machins?)$/, () => true]];
const GENERIQUE = /^(?:photos?|photographies?|images?|fichiers?|papiers?|documents?|dossiers?|videos?|films?|celles?|ceux|celui|la|ci|ca|machins?|trucs?|bidules?|appelee?s?|nommee?s?)$/;

/** Une phrase qui parle des fichiers sans rien demander. */
const RECIT = /\b(?:c'est (?:mon|ma|mes|ton|ta|pas|normal|important|dommage|super|joli|beau|fou)|(?:elles?|ils?|ca) (?:est|sont|etait|etaient|m'|me|nous|te|a deja|ont deja)|(?:je|j'|on|tu) ?(?:l'|les |la |le )?(?:ai|a|as) deja|je (?:l'|les |la |le )?\w+erai|me coute|me rappelle|me l'avait|y a (?:rien|pas)|touche a rien|quand meme)\b/, DEMANDE = /\b(?:ou|cherch\w*|trouv\w*|retrouv\w*|perdu|quels?|quelles?|combien|quoi|besoin|veux|voudrais|aimerais|faut|faudrait|peux|date|pese|taille|poids)\b/;
const ext = n => extname(n).slice(1).toLowerCase(), uniques = l => [...new Set(l)];
class Doute extends Error {}

/** Lit la phrase. « ctx » : { lignes, ici, courant, derniers, dossiers, vides }. Rend { etapes }, { rien: true } si elle demande de ne rien faire, { doute } si un nom manque, ou null si ce n'est pas un geste. */
/** « Mon frère copie la 2 dans Vacances en ce moment », « tout le monde supprime la 2 » : quelqu'un d'autre le fait. */
const QUELQU_UN = /^(?:(?:mon|ma|mes|notre|nos|ton|ta|tes) (?:petite? |grande? )?(?:frere|soeur|mere|pere|maman|papa|fils|fille|femme|mari|chefs?|patronn?e?|collegues?|copine|copain|potes?|amie?s?|voisine?|cousine?|tante|oncle|neveu|niece|mamie|papi|enfants?|parents)|tout le monde|quelqu'un|n'importe qui) (?:(?:me|m'|nous|y|toujours|souvent|la|le|les) ?)*(?:copie|supprime|efface|jette|deplace|renomme|range|ouvre|duplique|vire|enleve|trie|classe|bouge|glisse|cree)(?:nt)?\b(?! (?:la|le|les)(?: (?:dans|vers|a)\b|$))/;
export function demandes(phrase, ctx) { if (QUELQU_UN.test(texte(decouper(phrase)))) return { rien: true }; const r = entiere(phrase, ctx); return r?.etapes ? r : parmiLeReste(phrase, ctx) ?? r ?? (raconte(phrase) || parleDeGeste(phrase) ? { rien: true } : null); }
/** « Attention à pas supprimer la 2 », « dis à Julie de copier la 3 » : un geste est nommé, mais rien n'est demandé. Ce n'est pas non plus une recherche. */
/** « Il se passe rien », « c'est quoi qui prend toute la place » : aucun geste n'est nommé, il n'y a donc rien à refuser. */
export function sansGeste(phrase) {
  const t = decouper(phrase), p = texte(t); if (/^(?:(?:mais|et|euh|bon|dis|dis moi) )*comment\b/.test(p)) return true; if (/\bsurtout pas\b|\bpas (?:la|le|les) \d|\b(?:touch\w*|laiss\w*|gard\w*|annul\w*|oubli\w*|(?:supprim|effac|copi|deplac|renomm|dupliqu|jet|rang)\w+)\b/.test(p)) return false;
  if (/\b(?:prend\w*|prenne\w*|faire|liber\w+|gagner|manque|recupere\w*)\b.*\bplace\b/.test(p) && !/\b(?:pas|jamais|numero|(?:la|le|les) \d)\b/.test(p)) return true;
  return !t.some((x, i) => GESTES.has(verbeDe(x)) && !(/^fai/.test(x.n) && !/\b(?:dossier|copie|double)\b/.test(p)) && !(x.n.startsWith('pass') && /^(?:se|s'est|s'etait)$/.test(t[i - 1]?.n ?? '')));
}
function parleDeGeste(phrase) { const p = texte(decouper(phrase)); return /\b(?:supprim|effac|copi|deplac|renomm|dupliqu|jet)(?:er|e|es|ez)\b|\bgarder\b/.test(p) && !/\b(?:ou (?:est|sont)|cherche|trouve|retrouve|montre|ouvre|affiche|une? copie|la copie|les copies)\b/.test(p); }

// ---- l'ordre au milieu du reste ----
// « Bon, je t'explique, on a fait trois randonnées cet été, enfin bref, supprime les chênes, elle est floue. » Seul un ordre clair compte : il doit se comprendre en entier, et montrer un fichier qui existe.
const CLAIR = /^(?:supprime|efface|jette|vire|degage|enleve|retire|copie|recopie|duplique|mets|deplace|bouge|glisse|range|renomme|rebaptise|ouvre|rouvre|montre|affiche|trie|classe|cree|fais|fabrique|annule|remets|balance|bazarde|bascule|envoie)$/, PAS_A_LUI = /^(?:personne|dit|disait|disent|dire|demande|repete|repetait|crie|criait|ecrit|repond|repondu|raconte|qui|que|qu'|comment|pourquoi|si|quand|lorsque|ne|n'|je|j'|il|elle|on|ils|elles|pas|jamais|une?|la|le|les|l'|ma|mon|mes|sa|son|ta|ton|de|d'|des|du|ce|cette|cet|ces|en|par|sans|pour|a|au|dans|dossiers?)$/;
const POLI = /^(?:tu (?:vas|peux|pourrais|veux|voudrais|sais|saurais)(?: bien| donc| pas)* (?:me |m'|nous )?[a-z]+(?:er|re|ir)\b|(?:tu )?(?:me |m')?(?:le |la |les |l')?[a-z]+(?:es|ts)\b(?<=^tu .+)|(?:il (?:me |nous )?(?:faut|faudrait)|je (?:veux|voudrais)|j'aimerais)(?: bien)? \S|je te prie de|(?:aurais|peux|pourrais|voudrais|veux) tu )/, SUITE = /^(?:il|elle|ils|elles|je|j'|c'|c'est|ca|on|comme|parce|car|puisque|que|qu'|pour|sinon|histoire|vu|y|mon|ma|garde|tiens|regarde|attends|ecoute|non|oui)$/, RENONCE = /\b(?:gard\w*|laiss\w*|non|oubli\w*|annul\w*|avis|finalement|touch\w*|jamais|attends|pas (?:la|le|les) (?:supprimer|jeter|effacer|bouger|toucher|copier))\b/;
/** Il raconte sa journée : « je suis à la bourre, j'ai encore deux clients », « tu vas rire, j'ai passé deux heures… ». */
function raconte(phrase) { const p = texte(decouper(phrase)); return /^(?:tu vas (?:rire|pas (?:me )?croire|halluciner)|je suis (?!pas sure? d)|(?:.{0,40} )?j'(?:avais|ai (?:passe|pris|fait|vu|eu|mis|mange|dormi|oublie|retrouve|appele|encore)) )/.test(p) && !/\b(?:ou (?:est|sont)|cherche|trouve|retrouve(?:r|s)?|perdu|quels?|quelles?|combien|besoin|veux|voudrais|aimerais|peux)\b/.test(p.replace(/^tu vas \S+/, '')); }
function parmiLeReste(phrase, ctx) {
  if (/^(?:ben voyons|mais bien sur|c'est ca|et puis quoi encore|bravo|genial|super|ah bah bravo|manquerait plus)\b/.test(nu(phrase))) return null; phrase = phrase.normalize('NFC'); const t = decouper(phrase); if (t.length < 4 || t.length > 90) return null; const essai = s => { if (!s) return null; let r; try { r = entiere(redresser(s), ctx); } catch { return null; } return r?.etapes?.length && r.etapes.every(e => e.l?.length || ['creer', 'trier', 'annuler', 'chercher'].includes(e.faire) && e.faire !== 'chercher') && r.etapes.every(e => !e.vers?.inconnu) ? r : null; };
  for (let i = 0; i < t.length; i++) {
    // « ma fille veut voir la vieille maison, copie-la » : « la », c'est le seul fichier nommé avant.
    const nommes = i > 1 && /^(?:la|le|les)$/.test(t[i + 1]?.n) && estPronom(t, i + 1) ? parmi(t.slice(0, i), { ctx }) : null, designe = s => nommes?.length === 1 ? s.replace(/^(\p{L}+(?:[- ]moi)?)[- ](?:la|le|les)(?= |$)/u, `$1 le numéro ${ctx.lignes.indexOf(nommes[0]) + 1}`) : '';
    const avant = t[i - 1], reste = texte(t.slice(i, i + 9)), libre = !avant || avant.v || !PAS_A_LUI.test(avant.n); if (!libre || /^(?:si|quand|comment|pourquoi)$/.test(t[i - 2]?.n ?? '') && !avant.v) continue; if (!(CLAIR.test(t[i].n) && verbeDe(t[i]) || POLI.test(reste) || !i && verbeDe(t[0]))) continue;
    // Le geste seul, puis avec de moins en moins de ce qui le suit : « … supprime les chênes | elle est floue ».
    for (let b = t.length; b > i + 1; b--) { if (b < t.length) { if (!SUITE.test(t[b].n) || /^(?:si|quand|lorsque|tant|des|qui)$/.test(t[b - 1].n)) continue; } const brute = phrase.slice(t[i].a, t[b - 1].b).replace(/[\s,]+(?:alors|donc|et|puis|mais|enfin|bon|car|parce)$/iu, ''), r = essai(brute) ?? essai(designe(brute)); if (r && (b === t.length || !RENONCE.test(texte(t.slice(b))) || r.etapes.every(e => ['entrer', 'ouvrir'].includes(e.faire)) && !/^(?:ah |euh |oh )?non(?: |$)(?!mais \S+ (?:je|tu|on|il|elle) )|\b(?:laiss\w*|annul\w*|oubli\w*|finalement|jamais)\b/.test(texte(t.slice(b))))) return r; }
  }
  return null;
}
function entiere(phrase, ctx) {
  let t = decouper(phrase); if (!t.length) return null; const p = texte(t);
  // Il raconte, il s'interroge : rien à chercher, rien à faire.
  if (RECIT.test(p) && !DEMANDE.test(p) && !t.some((x, i) => verbeDe(x) && !BARRE.test(t[i - 1]?.n ?? ''))) return { rien: true };
  // « il m'a dit supprime la 2 », « ma femme voulait que je copie tout » : les mots de quelqu'un d'autre. « super, encore une photo supprimée » : un constat.
  if (/^(?:(?:hier|l'autre jour|ce matin|tout a l'heure) )?(?:(?:il|elle|on|ils|elles|quelqu'un) (?:m'|nous |lui |t')(?:a|ont|avait|avaient) (?:dit|demande|repondu|repete|ecrit|conseille)|(?:il|elle|on|ils|elles) (?:disait|disaient|voulait|voulaient|repete|raconte)|(?:mon|ma|mes) \S+(?: \S+)? (?:voulait|voulaient|disait|disaient|(?:m'|nous )?(?:a|ont|avait) (?:dit|demande|repondu|conseille|supprime|efface|copie|jete|renomme|deplace)))\b/.test(p) && !/\b(?:copie|mets|deplace|supprime|jette|range|ouvre|renomme|enleve|vire|efface|glisse) (?:la|le|les)(?: (?:dans|vers|a la|en)\b|$)/.test(p)) return { rien: true };
  // « est-ce que la prairie est déjà dans Vacances ? » : il ne sait pas répondre, il dit où regarder.
  { const m = p.match(/^(?:est ce que |dis moi si )?(?:la|le|les|l') ?.+ (?:est|sont) (?:deja |bien |encore |toujours )*dans (?:le dossier )?(.+)$/); if (m && /^(?:est ce|dis moi)/.test(p)) { const d = ctx.dossiers.find(d => nu(d.nom) === m[1]); return { doute: `Je ne sais pas répondre à ça. Dis « Ana, ouvre ${d?.nom ?? 'le dossier'} » pour regarder.` }; } }
  // « ce serait plus pratique par ordre alphabétique », « trille les photos par date »
  { const m = p.match(/\balphabetique$|\bpar (?:date|taille|poids|nom|ordre (?:alphabetique|de (?:date|taille|poids|nom)))$/); if (m && !NEGATION.test(' ' + p) && !PAS_UN_ORDRE.test(p) && !t.some(x => GESTES.has(verbeDe(x)) && verbeDe(x) !== 'ranger') && !/\b(?:cherch|trouv)/.test(p) && ctx.lignes?.length) return { etapes: [{ faire: 'trier', ...ordreDe(m[0]) }] }; }
  if (t.some(x => /[éÉ](?:e?s?)$/.test(x.r) && /^(?:supprim|effac|cop|deplac|jet|renomm|rang|tri|perd|cre)i?ee?s?$/.test(x.n)) && !t.some((x, i) => verbeDe(x) && !BARRE.test(t[i - 1]?.n ?? '')) && !DEMANDE.test(p) && !/\b(?:montre|voir|liste)\b/.test(p)) return { rien: true };
  // « il me faudrait un nouveau dossier Nature »
  const veut = p.match(/^(?:il (?:me |nous )?(?:faut|faudrait)|je (?:veux|voudrais)|j'aimerais|on (?:veut|voudrait))(?: bien)? (?=(?:un|le) (?:nouveau |autre )?dossier )/); if (veut) t = [{ ...t[0], r: 'crée', n: 'cree' }, ...t.slice(texteEnMots(t, veut[0].trim()))];

  // ---- annuler, revenir ----
  if (/^(?:non )?(?:annule|defais|efface) (?:ce que tu viens de (?:faire|supprimer|deplacer|copier)|(?:la|le) derniere? (?:chose|action|geste|truc)|ton dernier geste|tout ca)$/.test(p) || /^(?:non )?(?:remets|recupere|restaure|rends moi|ramene)\b.* (?:que (?:je viens|tu viens|j'ai|on vient) .*|(?:la )?ou (?:elle|il|elles|ils) (?:etait|etaient)|a (?:sa|leur) place|comme (?:avant|c'etait(?: avant)?))$/.test(p) || /\bc'etait pas (?:la|le) bon(?:ne)?\b.*\b(?:remets|annule|reviens)\b/.test(p)) return { etapes: [{ faire: 'annuler' }] };
  if (/^(?:c'est )?(?:bon )?(?:c'est bon )?ferme (?:la |le |ca|cette |ce )?(?:photo|image|fichier|papier|document|video)?(?: et (?:retourne|reviens)(?: (?:au|a la|dans le) .+)?)?$/.test(p) && ctx.courant) return { etapes: [{ faire: 'reviens' }] };
  if (/^(?:(?:non|mince|zut|oh|ah|aie|merde|oula) )*(?:(?:j'ai fait|j'ai fais) une (?:grosse |petite )?(?:betise|erreur|connerie|boulette|couillonnade|gaffe|bourde|anerie|fausse manip\w*)|je me suis trompee?)\b.*\b(?:remets|annule|reviens|defais)\b/.test(p)) return { etapes: [{ faire: 'annuler' }] };
  if (ctx.courant && /\b(?:avant celle la|celle d'avant|celle de avant|la photo d'avant)\b/.test(p) && !t.some(x => GESTES.has(verbeDe(x)))) return { etapes: [{ faire: 'voisin', d: -1 }] };
  // « trouve un nom pour ce fichier », « renomme la photo avec l'IA » : le nom viendra de l'IA d'Apple, sur ce Mac.
  const nom = veutUnNom(phrase); if (nom) {
    if (nom.qui) return { doute: `${nom.qui} ne voit pas ces fichiers. Dis « Ana, cherche un nom » : l’IA d’Apple cherche sur ce Mac, rien n’est envoyé.` };
    const r = demandes(`renomme ${nom.cible || 'le'} en Nouveau nom`, ctx), e = r?.etapes?.[0]; if (!e) return r ?? { doute: 'Un nom pour quel fichier ? Dis son numéro.' }; return r.etapes.length === 1 && e.faire === 'renommer' ? { etapes: [{ faire: 'renommer', l: e.l, trouver: true }] } : { doute: 'Un nom à la fois. Lequel ?' };
  }
  // « je voudrais que le dossier Badges s'appelle désormais Médailles »
  const devient = p.match(/^(?:(?:je (?:veux|voudrais)|j'aimerais|il faudrait|il faut|faut|faudrait) que )(.+?) (?:s'appelle|se nomme|devienne|soit renommee?(?: en)?)(?: (?:desormais|maintenant|plutot))? /); if (devient) { const k = texteEnMots(t, devient[0].trim()), a = t.slice(t.findIndex(x => x.n === 'que') + 1), l = essayer(() => cibles(a.slice(0, texteEnMots(a, devient[1])), { ctx, avant: [] })); if (l?.length === 1 && k < t.length) return finir([{ faire: 'renommer', l, nom: brut(phrase, t.slice(k)) }]); }
  // « attends, je retrouve pas mes lunettes », « tu sais que mon petit-fils fait de la photo » : il parle, il ne demande rien.
  if (/^(?:attends|minute|une minute|deux secondes|une seconde) \S/.test(p) && !t.some(x => verbeDe(x)) || /^tu (?:sais|te rappelles|te souviens|imagines|vois) (?:que|pas|quoi)\b/.test(p)) return { rien: true };
  // « … puis dis-moi ce que pèse l'assurance » : la question est à la fin, le geste devant.
  const fin = t.findIndex((x, i) => i > 1 && /^(?:puis|apres|ensuite|et)$/.test(x.n) && t.slice(0, i).some(y => GESTES.has(verbeDe(y)) || y.n === 'double') && !t.slice(i).some(y => verbeDe(y) && !BARRE.test(y.n) && GESTES.has(verbeDe(y))) && info(texte(t.slice(i + 1)), t.slice(i + 1), ctx)); if (fin > 0) { const a = demandes(brut(phrase, t.slice(0, fin)), ctx), b = info(texte(t.slice(fin + 1)), t.slice(fin + 1), ctx); if (a?.etapes) return { etapes: [...a.etapes, ...b.etapes] }; }
  // « les plus grosses, je voudrais les voir classées par taille »
  const classe = p.match(/\b(?:classe|trie|range)(?:e?s|r|e)? par (?:ordre )?(?:de )?(?:nom|date|taille|poids|type|alphabetique)\b/); if (classe && /\bvoir\b/.test(p) && !t.some(x => GESTES.has(verbeDe(x)))) return { etapes: [{ faire: 'trier', ...ordreDe(classe[0]) }] };
  const questions = info(p, t, ctx); if (questions) return questions;
  // « le quatrième, non pardon, le troisième, ouvre-le » : corrigé avant même le verbe.
  { const i = t.findIndex((x, i) => i > 0 && i < 7 && /^(?:non|pardon)$/.test(x.n)); if (i > 0 && !t.slice(0, i).some(x => verbeDe(x)) && t.slice(i + 1).some(x => verbeDe(x))) { let k = i + 1; while (/^(?:non|pardon|plutot|attends)$/.test(t[k]?.n)) k++; t = t.slice(k); } }

  // ---- il se corrige en parlant : « la 2, euh non, la 3 » ----
  let base = null; for (let i = t.length - 1; i > 0; i--) if ((t[i].n === 'non' || t[i].n === 'pardon' && t[i - 1].n !== 'non' || t[i].n === 'enfin' && verbeDe(t[i + 1]) && t[i - 1].v) && t.slice(0, i).some(x => verbeDe(x))) {
    const avant = t.slice(0, i); while (/^(?:ah|enfin|oh|mais|attends|euh)$/.test(avant.at(-1)?.n)) avant.pop(); { const k = avant.findIndex((x, j) => j > 1 && x.n === 'non'); if (k > 0 && avant.slice(0, k).some(x => verbeDe(x)) && !avant.slice(k).some(x => verbeDe(x))) avant.length = k; } /* « la 2, non, la 3, non, la 4 » */ let apres = t.slice(i + 1); const saute = texte(apres).match(/^(?:(?:attends|une seconde|deux secondes|une minute|minute)(?: (?:attends|une seconde|deux secondes))?|pardon|je dis (?:n'importe quoi|une betise)|je me trompe|pas ca)(?: |$)/); if (saute) apres = apres.slice(texteEnMots(apres, saute[0].trim()));
    if (!apres.length || /^(?:laisse(?: tomber| ca)?|rien|oublie|annule|touche a rien|c'est bon|finalement (?:non|rien)|(?:en fait |finalement |et puis )?(?:je (?:la|le|les) (?:garde|laisse)|je (?:veux|vais|prefere|voudrais|dois) (?:la|le|les) (?:garder|laisser)|(?:elles?|ils?) (?:est|sont) (?:tres |trop |plutot |encore )?(?:bien|bons?|bonnes?|belles?|beaux?|jolie?s?|utiles?|importante?s?|sympas?)|j'en ai (?:encore )?besoin)|gardes? (?:la|le|les|ca)$)(?: |$)/.test(texte(apres))) return { rien: true }; base = avant; t = apres; break;
  }
  // « ouvre le contrôle technique que je regarde la date », « jette la prairie, elle est floue » : la raison ne se lit pas comme un nom.
  if (!base) { const k = t.findIndex((x, i) => i > 1 && (t[i - 1].v && /^(?:elles?|ils?|c'|c'est|ca|je|j'|parce|car|comme)$/.test(x.n) || /^(?:que|pour que) (?:je|j'|on)\b|^(?:parce que|parce qu'|vu que|vu qu'|puisque|puisqu'|etant donne|car)(?:\b|(?<='))/.test(texte(t.slice(i, i + 3))) || x.n === 'je' && t[i + 1] && !/^(?:veux|voudrais)$/.test(t[i + 1].n)) && t.slice(0, i).some(y => GESTES.has(verbeDe(y)) || verbeDe(y) === 'ouvrir') && !t.slice(i).some((y, j) => j && verbeDe(y) && !BARRE.test(t[i + j - 1].n))); if (k > 0 && !PAS_UN_ORDRE.test(p)) t = t.slice(0, k); }
  const net = texte(base ? [...base, ...t] : t); if (!(base ?? t).some(x => verbeDe(x)) && !t.some(x => verbeDe(x))) return null;
  // Ouvrir ne risque rien : « ouvre le papier que j'ai reçu hier » n'est pas à refuser, c'est une recherche.
  if (PAS_UN_ORDRE.test(net) && !(base ?? t).some(x => GESTES.has(verbeDe(x)))) return null; if (PAS_UN_ORDRE.test(net) || NEGATION.test(' ' + net) || nie(base ?? t) || !base && nie(t) || /\b(?:est ce que|c'est quoi)\b/.test(net) && !/\best ce que tu (?:peux|pourrais)\b/.test(net)) return { rien: true };
  try {
    const dit = base && essayer(() => lire(base, ctx, phrase, true)), etapes = dit?.length ? corriger(dit, t, ctx, phrase) : lire(t, ctx, phrase); if (!etapes?.length) return null; return finir(etapes);
  } catch (e) { if (!(e instanceof Doute)) throw e; return (base ?? t).some(x => GESTES.has(verbeDe(x))) ? { doute: e.message } : null; } // rien de ce nom ici : ouvrir devient une recherche
}
/** Il corrige la question posée : « non, la 3 », « non, dans Badges », « pas le blason ». Rend la même chose que demandes(), ou null. */
export function reprendre(phrase, etapes, ctx) {
  let t = decouper(phrase); while (/^(?:non|attends|pardon|ah|oh|mais|enfin|plutot)$/.test(t[0]?.n ?? '')) t = t.slice(1); if (!t.length) return null; if (/^(?:laisse(?: tomber| ca)?|rien|oublie|annule|touche a rien)\b/.test(texte(t))) return { rien: true };
  try { const r = corriger(etapes.map(e => ({ ...e })), t, ctx, phrase); return r?.length ? finir(r) : null; } catch (e) { if (e instanceof Doute) return { doute: e.message }; throw e; }
}
const GESTES = new Set(['copier', 'mettre', 'coller', 'supprimer', 'dupliquer', 'renommer', 'creer', 'ranger', 'remettre']);
/** « supprime pas la facture » : le verbe est nié. « pas la 2 », après un ordre, écarte seulement la 2. */
function nie(t) { return t.some((x, i) => { if (!verbeDe(x) && !/^touche$/.test(x.n)) return false; let k = i + 1; while (CLITIQUE.test(t[k]?.n ?? '')) k++; return /^(?:pas|rien|jamais|plus)$/.test(t[k]?.n ?? '') && !(t[k].n === 'plus' && t[k + 1]); }) || /^(?:surtout |non )?(?:pas|jamais)\b/.test(texte(t)); }
function texteEnMots(l, s) { let k = 0; while (k < l.length && texte(l.slice(0, k)).length < s.length) k++; return k; }

// ---- découper en gestes ----
function lire(t, ctx, phrase, souple = false) {
  const debuts = []; for (let i = 0; i < t.length; i++) {
    const v = verbeDe(t[i]); if (!v || /^dossiers?$/.test(t[i - 1]?.n) && !t[i - 1].v && !t[i + 1]?.h) continue; /* « un dossier Sauvegarde » : un nom, pas un ordre */ let k = i - 1; const cl = [], ici = x => /^l[àÀ]$/i.test(x?.r ?? ''); /* « celui de l'assurance là, renomme-le » : « là », pas « la » */ while (k >= 0 && !ici(t[k]) && /^(?:me|m'|t'|moi|le|la|les|l'|lui|en|y)$/.test(t[k].n) && !t[k].v) cl.unshift(t[k--]); const avant = t[k]?.n;
    const suivi = t[i + 1] && IL.test(t[i + 1].n), commande = ici(t[k]) || k < 0 && (!cl.length || cl.every(x => /^(?:me|m'|moi)$/.test(x.n))) || k >= 0 && (LIAISON.test(avant) || cl.length === 0 && (t[k].v || !BARRE.test(avant)) || t[k].v && cl.length > 0); if (!commande) continue;
    if (v === 'creer' && !/^(?:(?:moi|nous|en) |m' ?)*(?:(?:un|le|deux|trois|quatre|cinq|six|\d+) )?(?:(?:nouveau|petit|autre)x? )?(?:dossiers?|double|copie|zip|raccourci)\b|^(?:moi )?une (?:copie|(?:deuxieme|seconde|autre) (?:version|copie))\b/.test(texte(t.slice(i + 1, i + 6)))) continue; if (cl.length && !IL.test(cl.at(-1)?.n) && !/^(?:me|m'|moi|lui|en|y)$/.test(cl.at(-1).n)) continue;
    let d = k; while (d >= 0 && /^(?:tu|peux|pourrais|vas|va|faut|faudrait|veux|voudrais|aimerais|que|il|je|j'|est|ce|et|puis|apres|ensuite|plutot|enfin|non|mais)$/.test(t[d].n)) { if (/^(?:et|puis|apres|ensuite)$/.test(t[d].n) && !/^(?:et|puis|apres|ensuite)$/.test(t[d - 1]?.n ?? '')) { d--; break; } d--; }
    debuts.push({ v: v === 'garder' && /^(?:une? )?(?:double|copie|autre exemplaire)\b/.test(texte(t.slice(i + 1, i + 4)).replace(/^(?:moi|m') ?/, '')) ? 'creer' : v, mot: t[i].n, i, d: d + 1, y: cl.some(x => x.n === 'y'), il: cl.some(x => IL.test(x.n)) || !!suivi && estPronom(t, i + 1) });
  }
  if (!debuts.length) return null; const r = []; let sujet = debuts[0].d > 0 ? t.slice(0, debuts[0].d) : null, eux = null;
  for (const [n, x] of debuts.entries()) {
    let args = t.slice(x.i + 1, debuts[n + 1]?.d ?? t.length); if (args[0]?.n === 'y') { x.y = true; args = args.slice(1); } if (x.y) args = [...args, { r: 'dedans', n: 'dedans', a: 0, b: 0 }]; while (/^(?:moi|me|m')$/.test(args[0]?.n)) args = args.slice(1); if (x.il && IL.test(args[0]?.n) && estPronom(args, 0)) args = args.slice(1); while (/^(?:et|puis|apres|ensuite|tu)$/.test(args.at(-1)?.n)) args = args.slice(0, -1);
    // « garde le viaduc, le reste tu le mets dans À trier » : le sujet du geste suivant est resté accroché à celui-ci.
    let dela = null; const s = debuts[n + 1]; if (s?.il) { const ceux = texte(args).match(/ (?:et )?(?:celles?|ceux|celui)(?: (?:la|ci))?$/); if (ceux) args = args.slice(0, texteEnMots(args, texte(args).slice(0, ceux.index))); const m = args.findIndex((w, k) => k > 0 && /^(?:reste|autres)$/.test(w.n)); if (m > 0) { dela = args.slice(m - 1); args = args.slice(0, m - 1); } }
    const e = un(x, args, { ctx, phrase, sujet, eux, avant: r, souple }); if (e) { for (const y of [e].flat()) { r.push(y); if (y.l?.length) eux = y.l; } } sujet = dela;
  }
  return r;
}
/** « mets-la dans », « copie-les » : un pronom, et non « la 3 » ou « la prairie ». */
function estPronom(t, i) { const s = t[i + 1]; return !s || t[i].h || t[i].v || /^(?:dans|sur|vers|a|au|aux|et|puis|apres|plutot|ici|tous|toutes|dedans|en|ou|enfin|non|moi)$/.test(s.n) || !!verbeDe(s) && LIAISON.test(s.n); }

/** Un geste : son verbe, et tout ce qui le suit. */
function un({ v, il, mot }, args, c) {
  const { ctx, phrase, sujet, eux, avant } = c, s = texte(args), vises = l => cibles(l, c), pronom = () => (sujet?.length && (essayer(() => cibles(chose(sujet), c)) || essayer(() => cibles(devant(sujet), c)) || parmi(sujet, c))) || eux || (ctx.courant ? [ctx.courant] : ctx.derniers?.length ? ctx.derniers : null);
  const sur = l => { l = elaguer(l); if (il && /^(?:tous|toutes)$/.test(texte(l))) return pronom() ?? vises(l); return l.length && !/^(?:ca|cela|celle|celui|celles|ceux)(?: (?:la|ci))?$/.test(texte(l)) ? vises(l) : pronom(); };
  switch (v) {
    case 'creer': {
      if (/\b(?:double|copie|version)\b/.test(s)) { args = couper(args, /^dans (?:le meme dossier|ce dossier)\b/); const k = args.findIndex(x => /^(?:double|copie|version)$/.test(x.n)), q = args.slice(k + 1), r = q[0]?.n === 'de' ? q.slice(1) : q, d = destinations(r, c); if (d.length) return poser('copier', r, c, sur); const l = sur(/^(?:de|du|des|d')$/.test(r[0]?.n) ? r.slice(r[0].n === 'du' || r[0].n === 'des' ? 0 : 1) : r); return l ? { faire: 'dupliquer', l } : manque(); }
      if (/\b(?:zip|raccourci)\b/.test(s)) return null; const k = args.findIndex(x => /^dossiers?$/.test(x.n)), nb = args.slice(0, k).map(x => numeros(x.n, 9)?.[0]).find(Boolean) ?? 1; let r = args.slice(k + 1); const m = texte(r).match(/^(?:qui (?:s'appelle|s'appellera)|qu'on appelle|que tu appelles|appele|nomme|au nom de|avec le nom)(?: |$)/); if (m) r = r.slice(texteEnMots(r, m[0].trim()));
      if (args[k].n === 'dossiers' || nb > 1) { let l = morceaux(r, true); if (l.length < nb && r.length === nb) l = r.map(x => [x]); return l.map(x => ({ faire: 'creer', nom: brut(phrase, x) })); } return { faire: 'creer', nom: brut(phrase, r) };
    }
    case 'copier': case 'mettre': case 'coller': case 'ranger': {
      if (v === 'ranger' && /\bpar (?:date|taille|poids|nom|type|genre|ordre)\b/.test(s)) { const o = ordreDe(s); return o ? { faire: 'trier', ...o } : null; }
      if (v !== 'copier' && /^(?:.* )?(?:a|dans) la (?:corbeille|poubelle)\b/.test(s)) { const k = args.findIndex(x => /^(?:corbeille|poubelle)$/.test(x.n)), l = sur([...args.slice(0, k - 2), ...args.slice(k + 1)]); return l ? { faire: 'corbeille', l } : manque(); }
      const precedent = avant.at(-1); if (v === 'coller' && precedent?.faire === 'copier' && !precedent.vers) { const d = destinations(args, c); if (d.length) precedent.vers = d[0].vers; return null; } // « copie la 2 et colle-la dans Vacances »
      const uneCopie = s.match(/^une copie (?:de |du |des |d')/); if (uneCopie) return poser('copier', args.slice(texteEnMots(args, uneCopie[0].trim())), c, sur);
      if (v === 'coller') { const d = destinations(args, c); return d.length && d[0].a > 0 ? poser('deplacer', args, c, sur) : null; }
      if (/^balanc/.test(mot) && !destinations(args, c).length) { const l = sur(args); return l ? { faire: 'corbeille', l } : manque(); } // « il sert à rien, balance-le »
      return poser(v === 'copier' ? 'copier' : 'deplacer', args, c, sur);
    }
    case 'supprimer': { if (/^(?:les |l'|ses |son |toutes les )?etiquettes?\b/.test(s)) return null; const l = /^(?:l'|les )?origin(?:al|aux)$/.test(s) ? eux : args.length || il || ctx.courant || sujet?.length ? sur(args) : null; /* « supprime » tout seul ne choisit rien à sa place */ return l ? { faire: 'corbeille', l } : manque(); }
    case 'dupliquer': { const l = sur(args); return l ? { faire: 'dupliquer', l } : manque(); }
    case 'renommer': {
      let k = args.findIndex((x, i) => /^(?:en|par|pour)$/.test(x.n) && args[i + 1]), l, r; if (k >= 0 && (k === 0 || essayer(() => vises(args.slice(0, k)))?.length)) { l = k ? vises(args.slice(0, k)) : pronom(); r = args.slice(k + 1); }
      else { k = args.findIndex(x => x.n === 'plutot'); if (k > 0) { l = vises(args.slice(0, k)); r = args.slice(k + 1); } else { r = k === 0 ? args.slice(1) : args; const p = /^(?:le|la) numero$/.test(texte(r.slice(0, 2))) ? 3 : 2, m = !il && r.length >= p && /^(?:le|la|numero)$/.test(r[0].n) && numeros(texte(r.slice(0, p)), l0(ctx)); /* « renomme le numéro deux plage » */ if (m) { l = vises(r.slice(0, p)); r = r.slice(p); } else l = pronom(); } }
      // « renomme la photo » : « la photo » désigne ce qui est à l'écran, ce n'est pas le nouveau nom.
      const CELLE = /^(?:le|la|l'|ce|cet|cette|mon|ma) (?:photo|image|fichier|papier|document|dossier|video|truc)(?: (?:ci|la))?(?: |$)/, gros = texte(r).replace(/^l' /, "l'").match(CELLE); if (gros) { r = r.slice(texteEnMots(r, gros[0].trim())); if (/^(?:en|par|pour)$/.test(r[0]?.n)) r = r.slice(1); }
      if (!l?.length) return manque(); if (l.length > 1) throw doute('Un nom à la fois. Lequel ?'); if (/^(?:en|par|pour)?$/.test(texte(r))) throw doute(`Quel nom ? Dis « Ana, renomme le numéro ${(ctx.lignes ?? []).findIndex(x => x.c === l[0].c) + 1 || 1} en … ».`); if (veutUnNom(`renomme ${texte(r)}`)) return { faire: 'renommer', l, trouver: true }; return { faire: 'renommer', l, nom: brut(phrase, r) };
    }
    case 'prendre': { const l = vises(args); c.avant.pris = l; return { faire: 'prendre', l }; }
    case 'garder': { const l = vises(args[0]?.n === 'que' ? args.slice(1) : args); return { faire: 'garder', l }; }
    case 'ouvrir': { if (/^(?:la |le )?(?:suivante?|prochaine?)(?: photo| image)?$/.test(s)) return { faire: 'voisin', d: 1 }; if (/^(?:la |le )?precedente?(?: photo| image)?$/.test(s)) return { faire: 'voisin', d: -1 }; const r = /^(?:en grand|en entier|en plein ecran|pour voir)$/.test(s) ? [] : couper(args, /^(?:en grand|en entier|en plein ecran|pour voir)$/); const neuf = il && !r.length && avant.find(e => e.faire === 'creer'); if (neuf) return { faire: 'ouvrir', neuf: neuf.nom }; const la = avant.length && r.length && !essayer(() => sur(r)) && nomJuste(texte(r).replace(/^dans /, ''), ctx.dossiers); if (la?.length === 1) return { faire: 'ouvrir', la: la[0] }; /* « reviens et ouvre Photos » : un dossier d'à côté */ const l = r.length && !/^dans\b/.test(texte(r)) ? sur(r) : r.length ? sur(r.slice(1)) : pronom(); if (!l) return manque(); if (l.length > 1) throw doute('Un seul à la fois. Lequel ?'); return { faire: 'ouvrir', l }; }
    case 'passer': return /^(?:(?:a |au )?(?:la )?suivante?|a la suite|apres)$/.test(s) ? { faire: 'voisin', d: 1 } : /^(?:(?:a |au )?(?:la )?precedente?|a celle d'avant)$/.test(s) ? { faire: 'voisin', d: -1 } : null;
    case 'revenir': return ctx.courant && /^(?:a |au )?(?:la |le )?(?:precedente?|celle d'avant|celui d'avant|photo d'avant)$/.test(s) ? { faire: 'voisin', d: -1 } : /^(?:au dossier|a la liste|en arriere)?$/.test(s) ? { faire: 'reviens' } : null;
    case 'fermer': return ctx.courant ? { faire: 'reviens' } : null;
    case 'trier': { const o = ordreDe(s); return o ? { faire: 'trier', ...o } : null; }
    case 'annuler': return { faire: 'annuler' };
    default: return null;
  }
}
/** « la photo de la prairie elle est ratée, tu peux la jeter » : la chose d'abord, ce qu'on en pense ensuite. */
const chose = l => { const k = l.findIndex((x, i) => i > 0 && /^(?:elles?|ils?|c'|est|sont)$/.test(x.n)); return k > 0 ? l.slice(0, k) : l; };
/** « la 6 a rien à faire ici, mets-la… », « la 3 j'en veux plus, supprime-la » : ce qui est nommé, avant ce qu'on en dit. */
const devant = l => { const k = l.findIndex((x, i) => i > 1 && /^(?:a|ont|j'|je|on|n'|ne|qui|que|qu'|va|vont|doit|fait|font|sert|servent|prend|me|m'|pas|plus|franchement|vraiment|trop)$/.test(x.n)); return k > 0 ? l.slice(0, k) : l; };
/** « Julie m'a réclamé la prairie, alors copie-la » : le seul fichier nommé dans ce qui précède. */
function parmi(l, c) { const r = []; for (let i = 0; i < l.length; i++) if (/^(?:la|le|les|l'|mon|ma|mes)$/.test(l[i].n)) for (let n = Math.min(l.length - i, 6); n > 1; n--) { const x = essayer(() => cibles(l.slice(i, i + n), { ...c, eux: null, avant: [] })); if (x?.length) { r.push(x); i += n - 1; break; } } return r.length === 1 ? r[0] : null; }
const l0 = ctx => ctx.lignes?.length ?? 0, doute = (m, d = {}) => Object.assign(new Doute(m), d), manque = () => { throw doute('Dis lequel, par son numéro ou par son nom.'); }, essayer = f => { try { return f(); } catch (e) { if (e instanceof Doute) return null; throw e; } };
const elaguer = l => { while (l.length > 1 && /^(?:et|puis|aussi|tous|toutes|plutot|dedans|ici|ensuite|apres)$/.test(l.at(-1)?.n ?? '')) l = l.slice(0, -1); while (/^(?:et|aussi|plutot|que)$/.test(l[0]?.n ?? '')) l = l.slice(1); return l; };
const couper = (l, r) => { for (let k = 1; k < l.length; k++) if (r.test(texte(l.slice(k)))) return l.slice(0, k); return l; };
function ordreDe(s) {
  const par = /date|recent|ancien|vieu/.test(s) ? 'date' : /taille|poids|lourd|gros|leger|petit/.test(s) ? 'taille' : /nom|alphabet/.test(s) ? 'nom' : /type|genre|sorte/.test(s) ? 'type' : null; if (!par) return null;
  const m = s.match(/\b(?:recent|ancien|vieu|vieille|lourd|gros|leger|petit)/); return { par, envers: !!m && /ancien|vieu|vieille|leger|petit/.test(m[0]) };
}

// ---- où ----
/** Les endroits dits dans ces mots : « dans Vacances », « dans un nouveau dossier Été », « dedans ». */
function destinations(l, { ctx, phrase, avant }) {
  const r = []; for (let i = 0; i < l.length; i++) {
    if (l[i].n === 'dedans' || l[i].n === 'la' && l[i + 1]?.n === 'dedans') { const x = [...(avant ?? [])].reverse().find(e => e.faire === 'creer' || e.vers); if (x) r.push({ a: i, b: l[i].n === 'dedans' ? i + 1 : i + 2, vers: x.faire === 'creer' ? { neuf: x.nom } : x.vers }); continue; }
    if (i && /^(?:vert|verre|ver|dent|temps|dont|d')$/.test(l[i].n)) { const j = l[i].n === "d'" ? i + 2 : i + 1, d = ctx.dossiers.find(d => nu(d.nom) === texte(l.slice(j, j + cle(d.nom).length || j + 1))); if (d) { r.push({ a: i, b: j + nu(d.nom).split(' ').length, vers: d }); i = r.at(-1).b - 1; } continue; } // « le blason vert Badges » : la dictée, pour « vers Badges »
    if (!/^(?:dans|sur|vers|chez|a|au|aux|en)$/.test(l[i].n)) continue; /* « en » : la dictée écrit « en Vacances » pour « dans Vacances » */ let k = i + 1; while (/^(?:le|la|les|l'|mon|ma|mes)$/.test(l[k]?.n)) k++;
    if (l[i + 1]?.n !== 'un' && /^(?:dans|sur|vers)$/.test(l[i].n) && /^(?:autre(?: dossier)?|dossier)(?: la(?: bas)?)?$/.test(texte(l.slice(k))) && !/^dossier$/.test(texte(l.slice(k)))) throw doute(`Dans quel dossier ? Dis « dans le dossier ${ctx.dossiers.find(d => nu(d.nom) !== nu(ctx.ici ?? ''))?.nom ?? 'Documents'} ».`); // « dans l'autre dossier, là »
    const neuf = texte(l.slice(k)).match(/^(?:un )?(?:nouveau |autre )?dossier (?:qui s'appelle |appele |nomme )?/), nouveau = neuf && /nouveau|autre|^un /.test(neuf[0]); if (nouveau) { const d = k + texteEnMots(l.slice(k), neuf[0].trim()); let b = l.length; r.push({ a: i, b, vers: { neuf: brut(phrase, l.slice(d, b)) }, cree: true }); i = b; continue; }
    if (l[k]?.n === 'dossier') k++; let m = null; for (let n = Math.min(l.length - k, 8); n > 0 && !m; n--) { const s = texte(l.slice(k, k + n)), d = ctx.dossiers.filter(d => nu(d.nom) === s || nu(d.nom.replace(/[_.-]/g, ' ')) === s); if (d.length) m = { n, vers: d[0] }; }
    if (!m && /^(?:dans|sur|vers)$/.test(l[i].n)) { const n = numeros(texte(l.slice(i + 1, k + 1)), l0(ctx)), x = n?.length === 1 && ctx.lignes[n[0] - 1]; if (x?.d) m = { n: 1, vers: { c: x.c, nom: x.nom } }; }
    if (!m && /^(?:dans|sur|vers)$/.test(l[i].n)) { // un nom presque pareil : « dans vacance », « dans le dossier badge »
      const q = cle(texte(l.slice(k, k + 4))), d = q.length ? ctx.dossiers.filter(d => { const t = cle(d.nom); return t.length && t.every((w, j) => q[j] && son(w) === son(q[j])); }) : []; if (d.length === 1 || d.length && new Set(d.map(x => nu(x.nom))).size === 1) { let n = 1; while (n < l.length - k && cle(texte(l.slice(k, k + n))).length < cle(d[0].nom).length) n++; m = { n, vers: d[0] }; } }
    if (m) { r.push({ a: i, b: k + m.n, vers: m.vers }); i = k + m.n - 1; }
    else if (/^(?:dans|sur|vers)$/.test(l[i].n) && l[k] && !/^(?:ce|cet|cette|ici)$/.test(l[k].n)) { let b = k + 1; while (b < l.length && !/^(?:et|puis|apres|ensuite)$/.test(l[b].n) && !l[b - 1].v) b++; r.push({ a: i, b, vers: { inconnu: brut(phrase, l.slice(k, b)) } }); i = b - 1; }
  }
  return r;
}
/** « mets la croix dans Vacances et le blason dans Badges » : autant de gestes que d'endroits. */
function poser(faire, args, c, sur) {
  // « tout ce qu'il y a dans Photos » : l'endroit d'où l'on prend, pas celui où l'on pose.
  const m = texte(args).match(/^(?:tout |toutes? les photos |tous les fichiers )(ce qu'il y a |ce qui est |ce qui se trouve |qui sont )?(?:dans|sur) /); if (m && (m[1] || destinations(args, c).length > 1)) { const k = texteEnMots(args, m[0].trim()) - 1, d = destinations(args.slice(k), c); if (d.length && d[0].vers.c && (d.length > 1 || /^(?:et|puis)$/.test(args[k + d[0].b]?.n ?? '') || k + d[0].b === args.length)) { const v = d[1]?.vers; return { faire, de: d[0].vers, vers: v }; } }
  const d = destinations(args, c), r = []; if (!d.length) { const l = sur(args); return l ? { faire, l } : manque(); }
  let a = 0; for (const [i, x] of d.entries()) {
    let mots = elaguer(args.slice(a, x.a)); a = x.b; if (/^(?:sauf|excepte|hormis)$/.test(args[x.b]?.n) || args[x.b]?.n === 'a' && args[x.b + 1]?.n === 'part') { mots = [...(mots.length ? mots : [{ r: 'tous', n: 'tous' }]), ...args.slice(x.b, d[i + 1]?.a)]; a = d[i + 1]?.a ?? args.length; } if (!mots.length && i === 0 && d.length === 1 && x.b < args.length) { const l = essayer(() => sur(args.slice(x.b))); if (l && args[x.b].n !== 'enfin') { r.push({ faire, l, vers: x.vers, cree: x.cree }); break; } }
    if (i > 0 && !mots.length) { r.at(-1).vers = x.vers; continue; } const l = sur(mots); if (!l) manque(); r.push({ faire, l, vers: x.vers, cree: x.cree });
  }
  return r;
}

// ---- quoi ----
/** « la vieille maison et les chênes », « la 1, la 4 et la 7 » : un morceau par chose. */
function morceaux(l, tout = false) {
  const r = [[]]; for (const [i, x] of l.entries()) { if (/^(?:et|puis|plus|ainsi)$/.test(x.n) || tout && l[i - 1]?.v) { if (r.at(-1).length) r.push([]); if (/^(?:et|puis|plus|ainsi)$/.test(x.n)) continue; } else if (r.at(-1).length && (l[i - 1]?.v || /^(?:le|la|les|l')$/.test(x.n) && !/^(?:de|a|sous|sur|dans|avec|chez|toutes?|tous|tout|sauf|pas)$/.test(l[i - 1].n))) r.push([]); r.at(-1).push(x); }
  return r.filter(x => x.length);
}
function cibles(l, c) {
  const { ctx, eux, avant } = c, t = ctx.lignes ?? []; l = elaguer(l.filter(x => x.n !== 'aussi')); if (/^(?:du|des)$/.test(l[0]?.n) && l.length > 1) l = [{ ...l[0], r: 'le', n: l[0].n === 'des' ? 'les' : 'le' }, ...l.slice(1)]; while (/^(?:tu|est|ce|c'est|ou|enfin|non|il|elle)$/.test(l[0]?.n ?? '') || l.length > 1 && /^(?:de|d')$/.test(l[0].n) && !/^(?:la|le)$/.test(l[1].n)) l = l.slice(1); let s = texte(l); if (!s) throw doute('Dis lequel, par son numéro ou par son nom.');
  // Tout, sauf…
  const k = l.findIndex((x, i) => i > 0 && (/^(?:sauf|excepte|hormis|sans)$/.test(x.n) || x.n === 'part' && l[i - 1].n === 'a')); if (k > 0) { const pas = cibles(l.slice(k + 1), c), tous = cibles(l.slice(0, l[k].n === 'part' ? k - 1 : k), c); return tous.filter(x => !pas.includes(x)); }
  if (/^tout (?:ca|cela)$/.test(s) && (eux || avant.pris)) return eux ?? avant.pris; if (ctx.partiel && /^(?:tout|tous|toutes|les|le reste)\b|\bderni|\b(?:sauf|excepte|hormis)\b/.test(s)) throw doute(`Il y a ${ctx.partiel.toLocaleString('fr-FR')} éléments ici, trop pour les prendre un par un. Dis « remonte », et prends le dossier entier.`);
  if (/^(?:tout|tous|toutes|tout ce qu(?:'il y a|i est|i se trouve)(?: ici| la| dedans| dans ce dossier)?|l'ensemble|tout ca|tous les elements|tout le dossier|toutes celles ci)$/.test(s)) return [...t];
  const combien = s.match(/^(?:les|tous les|toutes les) (deux|trois|quatre|cinq|six|sept|huit|neuf|dix|\d+)$/); if (combien && numeros(combien[1], 99)?.[0] === t.length) return [...t]; // « les trois », quand il y en a trois
  // « les 3 » : la troisième, ou trois fichiers ? Il demande, sauf si l'on vient d'en nommer autant.
  if (combien) { const n = numeros(combien[1], 99)?.[0]; if (eux?.length === n) return eux; if (avant.pris?.length === n) return avant.pris; if (n) throw doute(`« ${s} » : lesquels ? Dis « le numéro ${combien[1]} », ou « les ${combien[1]} premiers ».`); }
  if (/^les (?:im)?paire?s$/.test(s)) return t.filter((_, i) => i % 2 === (/^les im/.test(s) ? 0 : 1)); // « une photo sur deux »
  // Les rangs : « l'avant-dernière », « la troisième en partant de la fin », « celle juste après le belvédère », « celle entre la 2 et la 4 », « celle du milieu ».
  if (/^(?:l'|la |le )?(?:photo |image |fichier |dossier )?avant derniere?(?: (?:photo|image|fichier|dossier|papier|document))?$/.test(s) && t.length > 1) return [t.at(-2)];
  { const m = s.match(/^(.+?) (?:en (?:partant|commencant) (?:de|par) la fin|(?:avant|a partir de|depuis) la fin|en partant du bas)$/), n = m && numeros(m[1], t.length); if (n?.length === 1 && t.length >= n[0]) return [t[t.length - n[0]]]; }
  { const m = s.match(/^(?:(?:celles?|celui|la photo|l'image|le fichier|le dossier|le papier|la|le) )?(?:(?:qui|qu') ?(?:est|vient|se trouve) )?(?:juste )?(?:d')?(apres|avant) (?=\S)/) ?? s.match(/^(?:celles?|celui|la photo|l'image|le fichier|le dossier|le papier) qui (suit|precede) (?=\S)/); if (m && /^(?:cel|la photo|l'image|le (?:f|d|p)|(?:la |le )?juste|d'|apres|avant)/.test(s)) { const x = cibles(l.slice(texteEnMots(l, m[0].trim())), c); if (x.length === 1) { const y = t[t.indexOf(x[0]) + (/^(?:apres|suit)$/.test(m[1]) ? 1 : -1)]; if (y) return [y]; throw doute(/^(?:apres|suit)$/.test(m[1]) ? 'Il n’y a rien après.' : 'Il n’y a rien avant.'); } } }
  { const m = s.match(/^(?:cel\S+|la photo|l'image|le fichier|le dossier|le papier)(?: qui (?:est|se trouve))? (?:juste )?parmi (?=.+ et )/); if (m) { const x = cibles(l.slice(texteEnMots(l, m[0].trim())), c).map(y => t.indexOf(y)).sort((a, b) => a - b); if (x.length === 2 && x[1] - x[0] === 2) return [t[x[0] + 1]]; } }
  if (/^(?:celle|celui|la photo|l'image|le fichier|le dossier) (?:du|au) milieu$/.test(s) && t.length % 2) return [t[(t.length - 1) / 2]];
  if (/^(?:tout )?(?:le reste|les autres|toutes les autres|tous les autres)\b/.test(s)) { const deja = new Set(avant.flatMap(e => e.l ?? [])); return t.filter(x => !deja.has(x)); }
  if (/\bces? (?:deux|trois|quatre|cinq|\d+)(?: la| ci)?$|^(?:celles?|ceux|celui)(?: la| ci)?$|^(?:la|les|ma) copies?$|^le double$/.test(s)) { const m = l.findIndex(x => /^ces?$/.test(x.n)); if (m > 0) return cibles(l.slice(0, m), c); if (eux) return eux; if (avant.pris) return avant.pris; if (ctx.courant) return [ctx.courant]; }
  if (/^(?:cette|ce|cet|la|le) (?:photo|image|fichier|papier|document|video|dossier)(?: la| ci)?$|^(?:ca|celle la|celui la)$/.test(s) && ctx.courant) return [ctx.courant]; if (/^ces (?:photos|images|fichiers|papiers|documents)(?: la)?$/.test(s) && ctx.derniers?.length > 1) return ctx.derniers;
  const exact = nomJuste(s, t), place = /\d|^(?:le |la |numero )/.test(s) ? numeros(s, t.length) : null; /* « la 2 » : le numéro écrit à l'écran, même si un fichier s'appelle « 2.jpg » */ if (exact.length === 1 && !place?.every(i => t[i - 1])) return exact;
  // Une famille : « toutes les photos », « les jpg », « les deux dossiers vides », « les trois papiers ».
  const f = s.match(/^(?:(?:toutes?|tous) )?(?:ces |mes |les |le |la )?(?:(deux|trois|quatre|cinq|six|sept|huit|neuf|dix|\d+) )?(\w+?)(?: (vides?|la))?$/), g = f && (/^dossiers?$/.test(f[2]) ? x => x.d : (([, , q]) => x => !x.d && q(ext(x.nom)))(FAMILLES.find(([, r]) => r.test(f[2])) ?? [])), pluriel = f && /s$|^jpg$|^png$|^pdf$/.test(f[2]);
  if (f && FAMILLES.some(([, r]) => r.test(f[2])) || f && /^dossiers?$/.test(f[2])) if (pluriel && /^(?:les|mes|ces|tou)/.test(s)) { let r = t.filter(g); if (/^vide/.test(f[3] ?? '')) r = r.filter(x => ctx.vides?.has(x.c)); if (!r.length) throw doute(`Je n’en vois pas ici.`); const n = f[1] ? numeros(f[1], 99)[0] : null; if (n && r.length !== n) throw doute(`J’en vois ${r.length}, pas ${n}. Dis leurs numéros.`); return r; }
  // Des numéros : « la 2 et la 6 », « les trois premières photos », « de la deux à la cinq ».
  if (/^(?:sa|son|ses|votre|vos|leurs?) /.test(s)) { const x = essayer(() => cibles(l.slice(1), c)); if (x) return x; }
  const sansNom = s.replace(/\bnumeros? /g, '').replace(/ (?:photos?|images?|fichiers?|papiers?|documents?|dossiers?|elements?)$/, '').replace(/^(?:la |le )?(?:photo|image|fichier|papier|document|dossier) (?=(?:numero )?(?:\d|un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix))/, 'le '), n = numeros(sansNom.replace(/^de (?=la |le |\d)/, ''), t.length) ?? (/^(?:deux|trois|quatre|cinq|\d+) (?:premier|dernier)/.test(sansNom) ? numeros('les ' + sansNom, t.length) : null);
  if (n && !/^une?$/.test(s)) { const r = n.map(i => t[i - 1]); if (r.some(x => !x)) throw doute(`Il n’y en a que ${t.length}.`); return uniques(r); }
  // Un nom entier d'abord, puis des morceaux : « pain et beurre » est peut-être un seul fichier.
  const m = morceaux(l), chacun = m.length > 1 && !m.some(x => /^(?:pas|sauf)$/.test(x[0].n)) ? m.map(x => essayer(() => cibles(x, c))) : null; if (chacun?.every(x => x?.length)) return uniques(chacun.flat()); const seul = nomme(l, ctx); if (seul.length === 1) return seul; if (m.length > 1) { const r = [], pas = []; for (const x of m) { if (x[0].n === 'pas' || x[0].n === 'sauf') { pas.push(...cibles(x.slice(1), c)); continue; } r.push(...cibles(x, c)); } if (r.length) return uniques(r).filter(x => !pas.includes(x)); }
  const autre = s.match(/^(?:la |numero |le numero )(scie|cil|scies|cite|set|sept|cette|cet|oui|huitre|dit|dis|hein|troie|saint|sain|sein|cadre|quart|neuve|de|deux)$/), H = { scie: 6, scies: 6, cil: 6, cite: 6, set: 7, cette: 7, cet: 7, oui: 8, huitre: 8, dit: 10, dis: 10, hein: 1, troie: 3, saint: 5, sain: 5, sein: 5, cadre: 4, quart: 4, neuve: 9, de: 2 }; if (autre && !seul.length && t[H[autre[1]] - 1]) return [t[H[autre[1]] - 1]]; // « la scie » pour « la six », si aucun fichier ne s'appelle ainsi
  if (seul.length > 1) throw doute(`J’en vois ${seul.length} : ${seul.slice(0, 4).map(x => `« ${x.nom} »`).join(', ')}. Dis un numéro.`, { plusieurs: seul }); throw doute(`Je ne vois pas « ${l.map(x => x.r).join(' ').replace(/' /g, '’').replace(/^(?:le|la|les|l’) ?/i, '')} » ici.`, { mots: s });
}
/** Le nom entier, avec ou sans article, avec ou sans « le dossier » devant. */
function nomJuste(s, t) {
  const formes = x => { const n = x.nom.replace(/\.[^. ]{1,8}$/, ''); return [nu(x.nom), nu(n), nu(n.replace(/[_.-]/g, ' '))]; }, sans = s.replace(/^(?:le |la |les |l'|mon |ma |mes )/, ''), nu2 = sans.replace(/^(?:dossiers?|fichier|papier|document|photo|image|video) (?:de |du |des |d')?/, '');
  const un = x => nu(x).split(' ').map(singulier).join(' '); if (/^dossiers? /.test(sans)) { const r = t.filter(x => x.d && un(x.nom) === un(nu2)); if (r.length === 1) return r; } // « le dossier papier » : Papiers
  for (const d of new Set([s, sans, nu2])) { let r = t.filter(x => formes(x).includes(d)); if (r.length > 1 && /^dossier /.test(sans)) r = r.filter(x => x.d); if (r.length) return r; } return [];
}
/** Les éléments dont le nom porte ces mots. Le nom juste gagne ; à défaut, un nom qui sonne pareil. */
function nomme(l, ctx) {
  const t = ctx.lignes ?? [], s = texte(l), exact = nomJuste(s, t); if (exact.length === 1) return exact;
  let q = cle(s).filter(w => !GENERIQUE.test(w)); if (!q.length) return []; const noms = t.map(x => [x, cle(x.nom.replace(/\.[^. ]{1,8}$/, ''))]), avec = (q, egal) => noms.filter(([, m]) => q.every(w => m.some(y => egal(y, w)))), pareil = (a, b) => a === b, sonne = (a, b) => son(a) === son(b) || a.length > 5 && b.length > 5 && (a.startsWith(b) || b.startsWith(a));
  const ailleurs = new Set(cle(ctx.ici ?? '')); for (const e of [pareil, sonne]) for (const mots of [q, q.filter(w => !ailleurs.has(w))]) { if (!mots.length) continue; const r = avec(mots, e); if (r.length === 1) return [r[0][0]]; if (r.length > 1) { const x = r.filter(([, m]) => m.length === mots.length); if (x.length === 1) return [x[0][0]]; const d = /\bdossier\b/.test(s) ? r.filter(([x]) => x.d) : /\b(?:photo|image|fichier|papier)\b/.test(s) ? r.filter(([x]) => !x.d) : []; return d.length ? d.map(x => x[0]) : r.map(x => x[0]); } }
  // « le pont d'entrain » pour « le pont du train » : presque les mêmes sons, et un seul nom qui s'en approche.
  const dit = q.map(son).join(''); if (dit.length > 4) { const d = noms.map(([x, m]) => [ecart(dit, m.map(son).join('')), x]).sort((a, b) => a[0] - b[0]); if (d[0]?.[0] <= Math.floor(dit.length / 4) && !(d[1]?.[0] <= d[0][0] + 1)) return [d[0][1]]; } return [];
}

// ---- se corriger ----
function corriger(etapes, t, ctx, phrase) {
  if (etapes?.at(-1)?.faire === 'trier' && ordreDe(texte(t))) return [...etapes.slice(0, -1), { faire: 'trier', ...ordreDe(texte(t)) }];
  if (!etapes?.length) return null; const e = etapes.at(-1), c = { ctx, phrase, sujet: null, eux: e.l, avant: [], souple: true }; if (verbeDe(t.find(x => verbeDe(x)) ?? null)) { c.eux = e.l; const r = lire([...t], { ...ctx, derniers: e.l }, phrase, true); if (r?.length) { for (const x of r) { if (!x.vers && !x.nom && ['copier', 'deplacer'].includes(x.faire)) x.vers = e.vers; x.l ??= e.l; } return [...etapes.slice(0, -1), ...r]; } }
  t = elaguer(t); const d = destinations(t, c); if (d.length && d[0].a === 0) return [...etapes.slice(0, -1), { ...e, vers: d[0].vers }]; if (d.length) t = [...t.slice(0, d[0].a), ...t.slice(d[0].b)]; const m = morceaux(t), oui = m.filter(x => x[0].n !== 'pas'), pas = m.filter(x => x[0].n === 'pas').flatMap(x => cibles(x.slice(1), c)); const l = oui.length ? uniques(oui.flatMap(x => cibles(x, c))) : (e.l ?? []).filter(x => !pas.includes(x)); return [...etapes.slice(0, -1), { ...e, l, ...(d.length && { vers: d[0].vers }) }];
}

/** Retire ce qui n'était que des repères (« prends la 3 »), et « garde que … ». Une suite qui n'a pas de geste n'est pas une demande. */
function finir(etapes) {
  const r = []; for (const [i, e] of etapes.entries()) { if (e.faire === 'prendre' || e.faire === 'garder') { if (i === etapes.length - 1) return null; continue; } if (e.cree) r.push({ faire: 'creer', nom: e.vers.neuf }); delete e.cree; r.push(e); }
  for (const e of r) { if (e.faire === 'creer') e.nom = net(e.nom); if (e.faire === 'renommer' && !e.trouver) e.nom = net(e.nom); if (e.vers?.neuf !== undefined) e.vers = { neuf: net(e.vers.neuf) }; if (e.neuf) e.neuf = net(e.neuf); if (e.l && !e.l.length) throw doute('Il ne resterait rien à prendre.'); }
  return r.length ? { etapes: r } : null;
}
const ANNEE = /\bdeux mille(?:[ -](vingt|trente))?(?:[ -](?:et[ -])?(un|deux|trois|quatre|cinq|six|sept|huit|neuf))?\b/gi; // « deux mille vingt-six »
const net = s => (s ?? '').replace(ANNEE, (_, d, u) => 2000 + (d ? /vingt/i.test(d) ? 20 : 30 : 0) + (u ? numeros(u.toLowerCase(), 99)[0] : 0)).replace(/^(?:plut[oô]t|euh|heu)\s+/i, '').replace(/[\s,]+(?:euh|heu|hein|quoi|voil[aà]|stp|merci|s['’]il te pla[iî]t)\s*$/i, '').trim();

// ---- « elle pèse combien, la photo du viaduc » ----
function info(p, t, ctx) {
  { const m = p.match(/^(?:les |l')?(?:infos?|informations?|details?) (?:de |du |des |d'|sur )(?=\S)/); if (m) { let l = t.slice(texteEnMots(t, m[0].trim())); if (/ (?:du|des) $/.test(m[0])) l = [{ r: 'le', n: 'le', a: 0, b: 0 }, ...l]; const r = essayer(() => cibles(l, { ctx, avant: [] })); if (r?.length) return { etapes: [r.length > 1 ? { faire: 'peser', l: r } : { faire: 'infos', l: r }] }; } }
  // « elle est où déjà, la photo de la croix » : une recherche, comme « où est la photo de la croix ».
  const ou = p.match(/^(?:elles?|ils?|c')? ?(?:est|sont) ou (?:deja )?(.+)$/); if (ou) { const o = libre('où est ' + ou[1]); return o.faire === 'chercher' ? { etapes: [o] } : null; }
  const POIDS = /\b(?:pese(?:nt)?|poids|taille)\b|\b(?:fait|font|prend|prennent) combien\b|\bcombien (?:ca |elle |il |elles |ils )?(?:pese(?:nt)?|font|fait|prend|prennent)\b/, DATE = /\b(?:date de quand|c'est quand|quand (?:est ce )?que j'ai pris|de quand (?:date|est))\b/; if (!POIDS.test(p) && !DATE.test(p) || t.some(x => /^(?:trie|classe|range|disque|ssd|mac)$/.test(x.n))) return null;
  const reste = t.filter((x, i) => !(x.n === 'tout' && t[i - 1]?.n === 'en') && !/^(?:elles?|ils?|on|ca|c'est|c'|est|ce|quoi|quand|que|qu'|j'ai|j'|ai|pris|prise|combien|pese|pesent|poids|taille|fait|font|prend|prennent|place|tu|peux|pourrais|me|moi|dire|dis|sais|donne|en|date|deja|a|quelle|quel|megas?|gigas?|octets?|kilos?|mo|go|ko|indique)$/.test(x.n) || /^(?:du|des)$/.test(x.n)); let l = reste; while (/^de$/.test(l[0]?.n ?? '')) l = l.slice(1); while (/^(?:de|du|des|le|la|les|l')$/.test(l[0]?.n ?? '') && /^(?:de|du|des|le|la|les|l'|cette|ce|ces|tou.*)$/.test(l[1]?.n ?? '')) l = l.slice(1);
  const s = texte(l); if (!s || /^(?:tout|toutes?|tous)?(?: ?(?:ces|les|ca|tout))?(?: (?:photos?|images?|fichiers?))?$/.test(s) && /\btou|\bces\b/.test(s)) return ctx.lignes?.length && /\btou|\bces\b/.test(s) ? { etapes: [{ faire: 'peser', l: ctx.lignes.filter(x => !/photo|image/.test(s) || FAMILLES[0][2](ext(x.nom))) }] } : null;
  const r = essayer(() => cibles(l[0].n === 'du' || l[0].n === 'des' ? l.slice(1) : l, { ctx, avant: [] })); return r?.length ? { etapes: [r.length > 1 ? { faire: 'peser', l: r } : { faire: 'infos', l: r }] } : null;
}
