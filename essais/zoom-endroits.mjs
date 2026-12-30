// « Zoome sur la partie gauche », « sur la personne du milieu », « sur le visage du fond », « sur le total » : tout se dit dans la vraie fenêtre, avec « Ana » devant, et on regarde ce qui est à l'écran après.
//   node essais/zoom-endroits.mjs              (une demi-minute)
// Les images (essais/images) montrent un mannequin en 3D : aucune vraie personne. Rien de vrai n'est touché.
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { avec, dodo } from './faux-disque.mjs';
import { ouvrir } from './pilote.mjs';
import { personnes, choisir, designer } from '../page/js/viser.js';

const ICI = dirname(fileURLToPath(import.meta.url)), lignes = []; let rates = 0;
const note = (ok, t, d = '') => { if (!ok) rates++; const l = `${ok ? '✔' : '✖'} ${t}${!ok && d ? `\n     ${String(d).slice(0, 900)}` : ''}`; lignes.push(l); console.log(l); };

// Le choix seul, sur des places données : trois personnes, dont une de dos et une au fond.
const P = { visages: [[.1, .3, .1, .15], [.62, .35, .05, .07]], corps: [[.05, .25, .22, .7], [.35, .2, .24, .8], [.6, .32, .1, .4]], bustes: [[.06, .25, .2, .4], [.36, .2, .22, .45]] }, qui = t => { const x = choisir(designer(t), P); return x.l.length === 1 ? personnes(P).findIndex(p => p.x === x.l[0].x) + 1 : x.l.length ? 'tous' : 0; };
{ const mal = [['la personne de gauche', 1], ['la personne du milieu', 2], ['la personne du fond', 3], ['la personne de devant', 1], ['la dernière personne', 3], ['la première personne en partant de la droite', 3], ['la quatrième personne', 0], ['le visage de droite', 3], ['le deuxième visage', 3], ['tout le monde', 'tous'], ['l’homme', 'tous']].filter(([t, n]) => qui(t) !== n).map(([t, n]) => `« ${t} » : ${qui(t)} au lieu de ${n}`); note(personnes(P).length === 3 && !mal.length, 'choisir la bonne personne, même de dos ou au fond', mal.join(' | ') || JSON.stringify(personnes(P))); }

/** Une fausse maison, une vraie fenêtre, et ce qu’il faut pour parler et regarder. */
const scene = (nom, faire) => avec(async o => {
  const n = await ouvrir({ w: 1200, h: 700 }), p = o.p, E = join(o.D, 'Images'); mkdirSync(E, { recursive: true }); for (const f of ['cinq.jpg', 'trois.jpg', 'seule.jpg', 'papier.png']) cpSync(join(ICI, 'images', f), join(E, f)); cpSync(join(ICI, '../demo/Maison/Photos/Neige.jpg'), join(E, 'neige.jpg'));
  p.patience = 20000; const js = x => n.js(x), dit = t => js(`(() => { const a = eclaireur.appel.lire(${JSON.stringify('Ana, ' + t)}, true); if (a.phrase) eclaireur.entendre(a.phrase); return a.phrase ?? null; })()`), ecran = () => js(`document.getElementById('dit').textContent + ' # ' + document.getElementById('etat').textContent`);
  /** Ce qui est visible, de 0 à 1 dans l'image : gauche, droite, haut, bas ; et le grossissement. */
  const vue = () => js(`(() => { const v = [...eclaireur.toile.vues.values()][0]; if (!v) return null; const c = v.voyage && v.cible || v.cam, r = v.formes[0], w = v.but.w / 2 / c.s, h = v.but.h / 2 / c.s / r, y = c.y / r; return { nom: v.f.nom, k: +(c.s / v.base).toFixed(2), g: +(c.x - w).toFixed(3), d: +(c.x + w).toFixed(3), h: +(y - h).toFixed(3), b: +(y + h).toFixed(3), x: +c.x.toFixed(3), y: +y.toFixed(3) }; })()`);
  const jusqua = async (f, ms = 5000) => { let c; for (const t = Date.now(); Date.now() - t < ms;) { c = await vue(); if (c && f(c)) return c; await dodo(50); } return c; };
  const ouvre = async nom => { await p.aller({ genre: 'dossier', c: E }); await o.fini(); await dodo(250); await o.sur('entrer', nom); const c = await jusqua(c => c.nom === nom && Math.abs(c.k - 1) < .02); await dodo(150); return c; };
  /** Dit chaque phrase sur la photo entière, et compare ce qui est à l'écran. */
  const serie = async (titre, l) => { const mal = []; for (const [t, ok, mots] of l) { await dit('taille normale'); await jusqua(c => Math.abs(c.k - 1) < .02); await dodo(60); await dit(t); let c = await jusqua(c => ok(c), 3500), e = await ecran(); for (const t0 = Date.now(); mots && !mots.test(e) && Date.now() - t0 < (/Je regarde l’image/.test(e) ? 45000 : 750);) { await dodo(60); e = await ecran(); } /* la toute première fois, Vision se prépare : le lecteur vient d'être refait */ if (!ok(c) || mots && !mots.test(e)) mal.push(`« ${t} » : ${JSON.stringify(c)}, écran « ${e} »`); } note(!mal.length, `${titre} : ${l.length - mal.length} sur ${l.length}`, mal.join('\n     ')); };
  try {
    await n.aller(o.s.adresse); await dodo(300); await p.agir({ faire: 'commencer' }); await faire({ o, p, E, dit, ecran, vue, jusqua, ouvre, serie });
    note(!n.erreurs.filter(e => !/introuvable|interrompu|204/.test(e)).length, `aucune erreur dans la fenêtre pendant « ${nom} »`, n.erreurs.join(' | '));
  } finally { await n.fermer(); }
});
const montre = (x, y, k = 1.3) => c => c.k >= k && c.g < x - .02 && c.d > x + .02 && c.h < y && c.b > y, centre = (x, tol = .06, k = 1.3) => c => c.k >= k && Math.abs(c.x - x) < tol;
/** Quelqu'un près du bord : il est à l'écran, et l'image est poussée de son côté autant qu'elle peut l'être. */
const bord = (x, k = 1.7) => c => c.k >= k && (x < .5 ? c.g < .03 && c.d > x + .05 && c.x < .4 : c.d > .97 && c.g < x - .05 && c.x > .6);

const endroits = () => scene('endroits', async ({ dit, ecran, jusqua, ouvre, serie }) => {
  await ouvre('neige.jpg');
  const G = c => c.g < .02 && c.d < .7 && c.k >= 1.5, D = c => c.d > .98 && c.g > .3 && c.k >= 1.5, M = c => Math.abs(c.x - .5) < .03 && c.k >= 1.5, H = c => c.h < .02 && c.b < .75 && c.k >= 1.5, B = c => c.b > .98 && c.h > .25 && c.k >= 1.5, et = (...f) => c => f.every(g => g(c));
  await serie('zoomer sur une partie de l’image', [['zoome sur la partie gauche', G], ['zoome sur la partie du milieu', M], ['zoome sur la partie droite', D], ['zoome sur la partie de droite', D], ['zoome sur la moitié gauche', G], ['zoome sur le côté droit', D], ['zoome tout à gauche', G], ['zoome sur la partie du haut', H], ['agrandis la partie basse', B], ['zoome sur le coin en haut à droite', et(H, D)], ['zoome dans le coin en bas à gauche', et(B, G)], ['fais un zoom sur la partie gauche', G], ['montre-moi la partie droite', D], ['la partie du milieu', M], ['je veux voir la partie gauche de plus près', G], ['zoome sur la partie centrale', M], ['zoome sur le tiers gauche', c => G(c) && c.d < .5], ['zoome à fond sur la partie gauche', c => c.x < .3 && c.k > 3]]);
  await dit('taille normale'); await dodo(150); await dit('zoome sur la partie gauche'); await jusqua(G); await dodo(100); const e = await ecran(); note(!/Je ne sais pas|Dis «/.test(e), 'une partie bien comprise : aucun « je ne sais pas » à l’écran', e);
  await dit('zoome encore'); const c = await jusqua(c => c.k > 3); note(c.k > 3 && c.x < .4, '« zoome encore » continue au même endroit', JSON.stringify(c)); await dit('zoome sur la partie droite'); const d = await jusqua(D); note(D(d), 'd’une partie à l’autre, sans repasser par la photo entière', JSON.stringify(d));
  await serie('une photo sans personne', [['zoome sur la personne du milieu', c => c.k < 1.6, /Je ne vois personne|Je ne reconnais personne/], ['zoome sur le visage', c => c.k < 1.05, /aucun visage/]]);
  await ouvre('papier.png'); await serie('zoomer sur un mot écrit', [['zoome sur le total', montre(.58, .8, 1.5)], ['zoome sur garage du viaduc', montre(.15, .24, 1.5)], ['zoome sur la vidange', montre(.1, .44, 1.5)], ['zoome sur la remise', c => c.k > 1.4, /Je ne sais pas où est « remise »/]]);
});

const gens = () => scene('trois personnes', async ({ dit, vue, jusqua, ouvre, serie }) => {
  await ouvre('trois.jpg');
  await serie('zoomer sur une personne, trois sur la photo', [['zoome sur le personnage du milieu', centre(.5, .06, 1.7), /deuxième personne sur 3/], ['zoom sur la personne de gauche', bord(.17), /première personne sur 3/], ['zoome sur la personne à droite', bord(.83), /troisième personne sur 3/], ['zoome sur la deuxième personne', centre(.5)], ['zoome sur le deuxième personnage en partant de la droite', centre(.5)], ['zoome sur la dernière personne', bord(.83)], ['zoome sur le mec du milieu', centre(.5)], ['la personne de gauche', bord(.17)], ['montre-moi le personnage de droite', bord(.83)], ['je veux voir la personne du milieu de plus près', centre(.5)], ['rapproche-toi du personnage du milieu', centre(.5)], ['zoome sur la personne de gauche, non pardon, de droite', bord(.83)]]);
  await serie('zoomer sur le visage d’une personne', [['zoome sur le visage du milieu', centre(.555, .06, 2.2), /deuxième visage sur 3/], ['zoome sur la tête de la personne de gauche', bord(.12, 2.2)], ['zoome sur le visage de droite', bord(.88, 2.2)]]);
  await serie('dire le doute au lieu de deviner une personne', [['zoome sur la quatrième personne', c => c.k < 1.05, /que 3 ici/], ['zoome sur la femme', c => c.d - c.g > .8, /J’en vois 3, sans savoir qui est qui/], ['zoome sur l’homme en rouge', c => c.k > 1.4, /Je vois les gens, mais pas « homme en rouge »/], ['zoome sur le chien', c => c.k < 1.05, /pas de chien/]]);
  await dit('taille normale'); await dodo(150); await dit('zoome sur la personne du milieu'); const a = await jusqua(centre(.5, .06, 1.7)); await dit('zoome encore'); const b = await jusqua(c => c.k > a.k * 1.3); note(b.k > a.k * 1.3 && Math.abs(b.x - a.x) < .05, '« zoome encore » se rapproche de la même personne', JSON.stringify([a, b]));
  await dit('photo entière'); const c = await jusqua(c => c.k === 1); note(c.k === 1, '« photo entière » ramène toute l’image', JSON.stringify(c)); await dit('zoome sur la personne de droite'); await dit('zoome sur la personne de gauche'); await jusqua(bord(.17)); await dodo(500); const d = await vue(); note(bord(.17)(d), 'deux demandes coup sur coup : la dernière personne demandée gagne', JSON.stringify(d));
});

const foule = () => scene('plusieurs personnes', async ({ o, p, E, dit, ecran, jusqua, ouvre, serie }) => {
  await ouvre('cinq.jpg'); await serie('zoomer sur la personne du fond, cinq sur la photo', [['zoome sur le personnage de fond', c => centre(.7, .06, 3)(c) && montre(.7, .48, 3)(c), /quatrième personne sur 5/], ['zoome sur la personne au fond', centre(.7, .06, 3)], ['zoome sur la personne derrière', centre(.7, .06, 3)], ['zoome sur le personnage au fond à droite', centre(.7, .06, 3)], ['zoome sur le visage du fond', centre(.715, .05, 3.5)], ['zoome sur la personne du milieu', centre(.52, .08), /troisième personne sur 5/], ['zoome sur tout le monde', c => c.g < .05 && c.d > .95]]);
  await ouvre('seule.jpg'); await serie('une seule personne, pas besoin de dire laquelle', [['zoome sur la personne', centre(.74, .08)], ['zoome sur le personnage', centre(.74, .08)], ['zoome sur le visage', centre(.69, .06, 2)], ['zoome sur la femme', centre(.74, .08)], ['zoome sur la personne du fond', centre(.74, .08)]]);
  // Ces mots ne doivent rien changer ailleurs : dans une liste, ou pour un vrai geste.
  await p.aller({ genre: 'dossier', c: E }); await o.fini(); await dodo(300); await dit('zoome sur la personne du milieu'); await dodo(400); const e = await ecran(); note(/Ouvre d’abord une photo/.test(e) && p.etape === 'dossier', 'sans photo ouverte : il dit d’en ouvrir une, sans rien chercher', e);
  const l = o.noms(), i = l.indexOf('trois.jpg'), j = l.indexOf('cinq.jpg'); await dit(`ouvre la ${i + 1} et zoome sur la personne du milieu`); const c = await jusqua(c => c.nom === 'trois.jpg' && centre(.5)(c)); note(c?.nom === 'trois.jpg' && centre(.5)(c), '« ouvre la 6 et zoome sur la personne du milieu » : les deux, dans l’ordre', JSON.stringify(c));
  await ouvre('cinq.jpg'); await dit('la photo suivante'); await dodo(900); note(p.f?.nom === l[j + 1] && p.etape === 'fichier', '« la photo suivante » passe toujours à la suivante', p.f?.nom);
});

await Promise.all([endroits(), gens(), foule()]);
mkdirSync(join(ICI, '../donnees/essais'), { recursive: true }); writeFileSync(join(ICI, '../donnees/essais/zoom-endroits.txt'), lignes.join('\n') + '\n');
console.log(rates ? `\n${rates} à revoir sur ${lignes.length}` : `\nTout est bon : ${lignes.length} contrôles`); process.exit(rates ? 1 : 0);
