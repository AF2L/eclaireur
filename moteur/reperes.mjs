// Ce qui distingue un papier d'un autre, trouvé sur ce Mac sans IA : un vrai titre, une date, un montant. Et la recherche parmi les papiers à l'écran.
import { nu, motsPleins } from '../page/js/ordres.js';

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'], sansAccent = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(), RANG = new Map(MOIS.map((m, i) => [sansAccent(m), i]));
const ECRITE = /(?<!\d)(\d{1,2})(?:er)? (janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre) ((?:19|20)\d\d)(?!\d)/, CHIFFRES = /(?<!\d)(\d{1,2})[/.](\d{1,2})[/.]((?:19|20)\d\d)(?!\d)/, MOIS_SEUL = /(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre) ((?:19|20)\d\d)(?!\d)/;
const ecrire = (j, m, a) => `${j ? (j === 1 ? '1er ' : j + ' ') : ''}${MOIS[m]} ${a}`;
/** La date du papier : la première écrite dans son en-tête. */
export function dateDe(lignes) {
  for (const l of lignes.slice(0, 14)) { const t = sansAccent(l.t); let m = ECRITE.exec(t); if (m && +m[1] >= 1 && +m[1] <= 31) return ecrire(+m[1], RANG.get(m[2]), m[3]); m = CHIFFRES.exec(t); if (m && +m[1] >= 1 && +m[1] <= 31 && +m[2] >= 1 && +m[2] <= 12) return ecrire(+m[1], m[2] - 1, m[3]); m = MOIS_SEUL.exec(t); if (m) return ecrire(0, RANG.get(m[1]), m[2]); }
  return null;
}
/** Le montant du papier : seulement quand il est annoncé comme un total. */
export function montantDe(lignes) {
  let trouve = null; for (const l of lignes) { const t = sansAccent(l.t); if (!/\b(?:total ttc|net a payer|montant a payer|reste a payer|total a payer|montant total|total general)\b/.test(t)) continue; const m = [...t.matchAll(/(?<![\d.,])(\d{1,3}(?:[  .]\d{3})+|\d+)(?:,(\d\d))?\s?(?:€|eur\b)/g)].at(-1); if (m) trouve = `${m[1].replace(/[  .]/g, ' ')}${m[2] && m[2] !== '00' ? ',' + m[2] : ''} €`; }
  return trouve;
}
/** Un nom donné par une machine ne dit rien à personne : « scan_0007 », « IMG_4471 », « 8841207 », « document (3) ». */
const sansNom = nom => /^(?:(?:scan|img|dsc|image|document|doc|unnamed|sans titre|document sans titre|untitled|capture(?: d.ecran)?|photo|fichier|file|numerisation|pxl)[\s_-]*)?[\d\s()._àa-]*$/i.test(sansAccent(nom).replace(/^capture d.ecran.*$/, '')) || /^[0-9a-f-]{12,}$/i.test(nom);
/** Titre et détail à écrire sous un papier. */
export function reperes(f) {
  if (f.reperes?.sig === f.sig + f.etat) return f.reperes; const nom = f.nom.replace(/\.[^.]{1,8}$/, '').replace(/_/g, ' ').trim(), premiere = f.lignes.find(l => /\p{L}{3}/u.test(l.t))?.t.trim(), date = dateDe(f.lignes), montant = montantDe(f.lignes);
  const titre = sansNom(nom) && premiere ? premiere.slice(0, 60) : nom, m = new Date(f.modif * 1000), detail = [date, montant].filter(Boolean).join(' · ') || `modifié le ${ecrire(m.getDate(), m.getMonth(), m.getFullYear())}`;
  return f.reperes = { sig: f.sig + f.etat, titre, detail };
}

const CREUX = new Set('seulement juste uniquement ceux je j veux voudrais prends choisis montre ouvre affiche moi plutot euro c est il elle y a qui parle parlent concerne marque ecrit mois annee'.split(' '));
/** Parmi ces fichiers, ceux que la phrase désigne : par leur nom, leur date ou leur montant d'abord, par leur texte ensuite. */
export function parmi(terrain, fichiers, phrase) {
  const q = motsPleins(phrase).filter(m => !CREUX.has(m)); if (!q.length) return [];
  const dedans = (f, texte) => { const s = new Set(motsPleins(texte)); return q.every(x => s.has(x)); };
  const pres = fichiers.filter(f => { const r = reperes(f); return dedans(f, [f.nom.replace(/[_.-]/g, ' '), terrain.note(f)?.texte ?? '', f.piece, r.titre, r.detail].join(' ')); }); if (pres.length) return pres;
  return fichiers.filter(f => { f.mots ??= new Set(motsPleins(f.lignes.map(l => l.t).join(' '))); return q.every(x => f.mots.has(x)); });
}

/** Le nom proposé par l'IA d'Apple, mis au propre. Pour un papier : son genre, son sujet s'il est vraiment écrit dedans, et la date lue ici, jamais par l'IA. */
export function nomDit({ nom, genre, sujet }, lignes) {
  const net = s => String(s ?? '').split('\n')[0].replace(/["«»“”*_`#<>]/g, ' ').replace(/\s+/g, ' ').replace(/^ ?(?:nom(?: du fichier)?|titre) ?:/i, '').replace(/\.(?:pdf|jpe?g|png|heic|docx?|txt)$/i, '').replace(/^[\s.,;:-]+|[\s.,;:-]+$/g, '');
  if (nom !== undefined) return net(nom).slice(0, 60); const ecrits = new Set(motsPleins(lignes.map(l => l.t).join(' '))), g = net(genre).slice(0, 30), s = motsPleins(net(sujet)).some(m => ecrits.has(m)) ? net(sujet).slice(0, 40) : '';
  const deja = new Set(motsPleins(s)), mg = motsPleins(g), t = !s ? g : mg.length && mg.every(m => deja.has(m)) ? s : `${g} ${s}`, d = dateDe(lignes); return d && !t.includes(d) ? `${t} ${d}` : t;
}
