// « Zoome sur la personne du milieu », « sur le visage de gauche », « sur le personnage du fond » : qui est visé, et où regarder.
// Les places viennent de Vision, l'outil d'Apple, sur le Mac (moteur/lecteur/reperes.swift). Ici, seulement du calcul : aucun nom, aucune image, rien n'est envoyé.
// Quand il y a un doute, il le dit et donne la phrase qui tranche : il ne fait jamais semblant de savoir.
import { nu } from './ordres.js';

const RANGS = { premier: 1, premiere: 1, deuxieme: 2, second: 2, seconde: 2, troisieme: 3, quatrieme: 4, cinquieme: 5, sixieme: 6, septieme: 7, huitieme: 8, neuvieme: 9, dixieme: 10, dernier: -1, derniere: -1, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10 };
const ORDINAUX = ['', 'première', 'deuxième', 'troisième', 'quatrième', 'cinquième', 'sixième', 'septième', 'huitième', 'neuvième', 'dixième'];
const RANG = Object.keys(RANGS).filter(r => !/^une?$/.test(r)).join('|');
const GENS = 'personnages?|personnes?|persos?|gens|hommes?|femmes?|filles?|garcons?|enfants?|bebes?|gamine?s?|messieurs|monsieur|madame|dames?|mecs?|types?|gars|nanas?|meufs?|bonhommes?|silhouettes?|figurants?', SEXE = /^(?:hommes?|femmes?|filles?|garcons?|messieurs|monsieur|madame|dames?|mecs?|gars|nanas?|meufs?|enfants?|bebes?|gamine?s?)$/;
const VISAGES = 'visages?|tetes?|figures?|bouilles?|yeux|sourires?|regards?', BETES = 'chiens?|chiots?|toutous?|chats?|chatons?|animal|animaux|betes?';
const NOM = new RegExp(` (${GENS}|${VISAGES}|${BETES}|celle|celui|ceux|celles)(?= )`);

/** Lit « le personnage du milieu », déjà sans accents. Rend { quoi, h, v, milieu, fond, devant, rang, depuis, taille, tous, sexe }, ou null si un mot reste incompris. */
export function designer(t) {
  let r = ` ${nu(t)} `.replace(/ (?:l|d|qu)'/g, ' ').replace(/ (?:tout le monde|(?:le|tout le) groupe|toute la (?:bande|famille|troupe))(?= )/, ' tous les personnages'); const d = {}, mange = (x, f) => { const m = r.match(x); if (m) { r = r.replace(x, ' ').replace(/ +/g, ' '); f?.(m); } return m; };
  const m = r.match(NOM); if (!m) return null; const n = m[1];
  d.quoi = new RegExp(`^(?:${VISAGES})$`).test(n) ? 'visage' : /^ch(?:ien|iot)|^toutou/.test(n) ? 'chien' : /^chat/.test(n) ? 'chat' : new RegExp(`^(?:${BETES})$`).test(n) ? 'bete' : 'personne'; if (SEXE.test(n)) d.sexe = true;
  if (/s$|^(?:gens|animaux|ceux|yeux)$/.test(n) && !/^(?:gars|yeux)$/.test(n) || /^ (?:sur )?(?:tous|toutes) /.test(r)) d.tous = true; mange(NOM);
  if (d.quoi === 'visage') mange(new RegExp(` (?:de la |de |du |des )?(${GENS}|celle|celui)(?= )`), x => { if (SEXE.test(x[1])) d.sexe = true; }); // « le visage de la personne de gauche »
  mange(/ (?:en )?partant (?:de la |de |du cote )?(gauche|droite)(?= )/, x => { d.depuis = x[1]; }) || mange(/ (?:depuis|a partir de|a compter de) (?:la )?(gauche|droite)(?= )/, x => { d.depuis = x[1]; });
  mange(/ (?:au|du|de) (?:fonds|font|fois|fon)(?= )/, () => { d.fond = true; }); // ce que la dictée écrit parfois pour « de fond »
  mange(/ (?:tout )?(?:au |du |de |dans le |en |a |le )?(?:fond|arriere plan|second plan|deuxieme plan|arriere|derriere|(?:plus )?loin)(?= )/, () => { d.fond = true; });
  mange(/ (?:tout )?(?:au |du |de |en |le )?(?:devant|premier plan|avant plan|avant|plus (?:proche|pres))(?= )/, () => { d.devant = true; });
  mange(/ (?:au |du |le )?(?:plein )?(?:milieu|centre)(?= )| centrale?s?(?= )/, () => { d.milieu = true; });
  mange(/ (?:tout )?(?:(?:a|de|sur|vers|du cote|cote) )?(?:la )?(gauche|droite)(?= )/, x => { d.h = x[1] === 'gauche' ? -1 : 1; });
  mange(/ (?:tout )?(?:en |du |d'en )(haut|bas)(?= )/, x => { d.v = x[1] === 'haut' ? -1 : 1; });
  mange(/ (?:la |le |l )?plus (petite?|grande?|grosse?|gros)(?= )/, x => { d.taille = /^petit/.test(x[1]) ? -1 : 1; });
  mange(new RegExp(` (?:numero )?(${RANG}|\\d+)(?: numero)?(?= )`), x => { const k = RANGS[x[1]] ?? +x[1]; if (d.tous && k > 1 && !/eme$/.test(x[1])) d.nombre = k; else d.rang = k; });
  while (mange(/ (?:sur|vers|dans|de|du|des|a|au|en|et|le|la|les|l|un|une|ce|cet|cette|mon|ma|mes|tous|toutes|seule?|petite?|jeune|qui|est|sont|se|trouve|trouvent|debout|assise?|la bas|photo|image|page|gros plan|plus pres|grand|moi)(?= )/));
  return r.trim() ? null : d;
}
/** Le nom de personne, de visage ou de bête d'une phrase, même si le reste est incompris (« l'homme en rouge »). */
export const parleDeGens = t => { const m = ` ${nu(t)} `.replace(/ (?:l|d)'/g, ' ').match(NOM); return !!m && new RegExp(`^(?:${GENS}|${VISAGES})$`).test(m[1]); };

const cx = b => b[0] + b[2] / 2, cy = b => b[1] + b[3] / 2;
const aire = b => b[2] * b[3], commun = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));
/** Un visage et un corps au même endroit sont la même personne ; un corps sans visage (de dos, à moitié caché) compte aussi. Rangées de gauche à droite. « r » : hauteur de la page pour une largeur de 1. */
export function personnes({ visages = [], corps = [], bustes = [] }, r = 1) {
  const l = visages.map(v => ({ v })), seuls = [];
  for (const [cle, boites] of [['c', corps], ['b', bustes]]) {
    const paires = l.flatMap((p, i) => boites.flatMap((b, j) => { const dx = Math.abs(cx(p.v) - cx(b)) / b[2], dy = (cy(p.v) - b[1]) / b[3]; return dx < .5 && dy > -.05 && dy < .5 ? [[dx + Math.abs(dy - .15), i, j]] : []; })).sort((a, b) => a[0] - b[0]), pris = new Set();
    for (const [, i, j] of paires) if (!l[i][cle] && !pris.has(j)) { l[i][cle] = boites[j]; pris.add(j); } boites.forEach((b, j) => { if (!pris.has(j)) seuls.push([cle, b]); });
  }
  for (const [cle, b] of seuls) {
    const meme = l.find(p => [p.c, p.b].some(x => x && commun(x, b) / Math.min(aire(x), aire(b)) > .72 && Math.abs(cx(x) - cx(b)) < .3 * Math.max(x[2], b[2]) && Math.abs(x[1] - b[1]) < .25 * Math.max(x[3], b[3]))); if (meme) { meme[cle] ??= b; continue; }
    if (!l.some(p => p.v && commun(p.v, b) / aire(p.v) > .8 && commun(p.b ?? p.c ?? p.v, b) / aire(b) > .6)) l.push({ [cle]: b });
  }
  // La taille d'une tête dit qui est loin : mesurée sur le visage, estimée sur la largeur du corps quand il est de dos.
  for (const p of l) { const x = p.c ?? p.b; p.x = cx(p.v ?? x); p.y = p.v ? cy(p.v) : x[1]; p.t = p.v ? p.v[3] * r : x[2] * .45; } return l.sort((a, b) => a.x - b.x);
}

/** Choisit qui est visé. Rend { l: [ceux à cadrer], n, sur, dit }, « l » vide quand il n'y a rien à montrer. « dit » : ce que l'écran explique. */
export function choisir(d, reperes, r = 1) {
  const visage = d.quoi === 'visage', bete = ['chien', 'chat', 'bete'].includes(d.quoi); let l, nom = 'personne', objets = false;
  if (bete) { l = (reperes.betes ?? []).filter(b => d.quoi === 'bete' || b.quoi === d.quoi).map(b => ({ c: b.b, x: cx(b.b), y: cy(b.b), t: b.b[3] * r })).sort((a, b) => a.x - b.x); nom = d.quoi === 'bete' ? 'bête' : d.quoi; if (!l.length) return { l, dit: d.quoi === 'bete' ? 'Je ne vois ni chien ni chat ici' : `Je ne vois pas de ${d.quoi} ici` }; }
  else {
    l = personnes(reperes, r); if (visage) { const v = l.filter(p => p.v); if (!v.length) return { l: [], dit: l.length ? 'Je vois du monde, mais aucun visage. Dis « zoome sur la personne du milieu »' : 'Je ne vois aucun visage ici. Dis plutôt « zoome en haut à gauche »' }; l = v; nom = 'visage'; }
    if (!l.length) { l = (reperes.objets ?? []).filter(o => aire(o) < .92).map(o => ({ c: o, x: cx(o), y: cy(o), t: o[3] * r })).sort((a, b) => a.x - b.x); objets = true; nom = 'forme'; if (!l.length) return { l, dit: 'Je ne vois personne ici. Dis plutôt « zoome au milieu »' }; }
  }
  const n = l.length, masc = ['visage', 'chien', 'chat'].includes(nom), rangDit = i => `${masc ? 'le' : 'la'} ${masc ? ORDINAUX[i].replace('première', 'premier') : ORDINAUX[i]} ${nom}`, dis = i => i >= 1 && i <= n && ORDINAUX[i] ? `« zoome sur ${rangDit(i)} »` : '« zoome à droite »';
  const fini = (p, doute) => { const i = l.indexOf(p) + 1; return { l: [p], n, i, sur: !doute && !objets, dit: objets ? `Je ne reconnais personne ici : voilà ce qui se détache${n > 1 ? `, ${rangDit(i)} sur ${n}` : ''}` : n === 1 ? '' : `${ORDINAUX[i] ? rangDit(i)[0].toUpperCase() + rangDit(i).slice(1) : nom} sur ${n}, en partant de la gauche${doute ? `. Sinon, dis ${dis(doute)}` : ''}` }; };
  if (n === 1 && !(d.rang > 1)) return fini(l[0]); if (d.nombre && d.nombre !== n && !d.fond && !d.devant && !d.h) return { l, n, dit: `J’en vois ${n}, pas ${d.nombre}` };
  if (d.tous && !d.h && !d.fond && !d.devant && !d.milieu && !d.taille) return { l, n, sur: true, dit: '' };
  if (d.rang) { const k = d.rang < 0 ? n : d.rang; if (k > n) return { l: [], n, dit: `Je n’en vois que ${n} ici` }; return fini(l[d.depuis === 'droite' ? n - k : k - 1]); }
  let c = l; const T = l.map(p => p.t), gros = Math.max(...T), petit = Math.min(...T);
  if (d.fond) { const f = l.filter(p => p.t < gros * .8); if (f.length) c = f; else if (!d.h && !d.milieu) { const p = l.reduce((a, b) => b.t < a.t ? b : a), q = l.filter(x => x !== p).reduce((a, b) => b.t < a.t ? b : a); return fini(p, l.indexOf(q) + 1); } } else if (d.devant) c = l.filter(p => p.t >= gros * .8);
  if (d.tous && c.length > 1 && (d.fond || d.devant) && !d.h) return { l: c, n, sur: true, dit: '' };
  if (d.h && d.v) return fini(c.reduce((a, b) => d.h * (b.x - a.x) + d.v * (b.y - a.y) > 0 ? b : a)); if (d.h) return fini(d.h < 0 ? c[0] : c.at(-1)); if (d.v) return fini(c.reduce((a, b) => d.v * (b.y - a.y) > 0 ? b : a));
  if (d.milieu) { const k = c.length; if (k % 2) return fini(c[(k - 1) / 2]); const a = c[k / 2 - 1], b = c[k / 2], p = Math.abs(a.x - .5) <= Math.abs(b.x - .5) ? a : b; return fini(p, l.indexOf(p === a ? b : a) + 1); }
  if (d.fond || d.taille < 0) { const s = [...c].sort((a, b) => a.t - b.t); return fini(s[0], s[1] && s[1].t < s[0].t * 1.15 ? l.indexOf(s[1]) + 1 : 0); }
  if (d.devant || d.taille > 0) { const s = [...c].sort((a, b) => b.t - a.t); return fini(s[0], s[1] && s[1].t > s[0].t / 1.15 ? l.indexOf(s[1]) + 1 : 0); }
  // « Zoome sur la femme » quand il y en a quatre : tout le monde à l'écran, et la phrase qui choisit.
  return { l, n, dit: `J’en vois ${n}${d.sexe ? ', sans savoir qui est qui' : ''}. Dis ${dis(Math.min(2, n))}` };
}

/** Où placer la vue : { s, x, y }, en largeurs de page, depuis le haut de la page. « ecran » : { w, h, base }. */
export function cadrage(d, l, r, { w, h, base }, fois = 1) {
  const u = l.map(p => p.c ?? p.b ?? p.v), x0 = Math.min(...u.map(b => b[0])), x1 = Math.max(...u.map(b => b[0] + b[2])), y0 = Math.min(...u.map(b => b[1])) * r, y1 = Math.max(...u.map(b => b[1] + b[3])) * r, plein = Math.min(w * .9 / (x1 - x0), h * .92 / (y1 - y0)), k = fois === 99 ? 1e3 : 1.45 ** (Math.max(1, fois) - 1);
  if (l.length > 1) return { s: Math.max(base, plein) * k, x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  const { v } = l[0]; if (d.quoi === 'visage' && v) return { s: Math.max(base * 1.2, Math.min(h * .52 / (v[3] * r), w * .5 / v[2])) * k, x: cx(v), y: cy(v) * r };
  // En entier si elle est loin ; si son corps remplit déjà l'écran, de la tête à la taille.
  const s = Math.max(plein, Math.min(base * 2.8, v ? h * .46 / (v[3] * r) : h * .92 / ((y1 - y0) * .5)), base) * k; return { s, x: v && s > plein * 1.05 ? cx(v) : (x0 + x1) / 2, y: s <= plein * 1.05 ? (y0 + y1) / 2 : v ? cy(v) * r + h * .16 / s : y0 + h * .44 / s };
}

/** « Zoome sur le total » : le mot écrit sur la page. Rend { b: [x, y, w, h], n }, ou null. */
export function mot(quoi, lignes = []) {
  const q = nu(quoi).split(' ').filter(Boolean); if (!q.length || q.join('').length < 2) return null; const vus = [], egal = (a, b) => a === b || b.length > 3 && (a === b + 's' || a + 's' === b);
  for (const l of lignes) { const m = l.m?.length ? l.m.map(([a, z, x0, x1]) => ({ t: nu(l.t.slice(a, z)), x0, x1 })) : [], t = m.length ? m : [{ t: nu(l.t), x0: l.b[0], x1: l.b[0] + l.b[2] }]; for (let i = 0; i + q.length <= t.length; i++) if (q.every((w, k) => egal(t[i + k].t.replace(/^(?:l|d)'/, ''), w))) vus.push([t[i].x0, l.b[1], t[i + q.length - 1].x1 - t[i].x0, l.b[3]]); }
  return vus.length ? { b: vus[0], n: vus.length } : null;
}
