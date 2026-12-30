// La règle (30 décembre 2026) : « Ana » obligatoire pour toucher aux fichiers, facultatif pour regarder. « Non » et « stop » passent toujours.
// Tout passe par le chemin du micro, dans la vraie fenêtre, juste après une réponse : le moment où quelqu'un d'autre dans la pièce pourrait être pris pour celui qui commande.
//   node essais/regle-ana.mjs [gestes gestes-photo reponses regarder petite]
// Les phrases viennent des autres essais, écrites avant cette règle par des gens qui n'ont pas vu le programme. Une fausse maison, une fausse corbeille.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { BASE, dodo, monter } from './faux-disque.mjs';
import { etat, remettre } from './limites-phrases.mjs';
import { MICRO, ouvrir } from './pilote.mjs';

let rates = 0; const note = (ok, t, d = '') => { if (!ok) rates++; console.log(`${ok ? '✔' : '✖'} ${t}${!ok && d ? `\n     ${String(d).slice(0, 900)}` : ''}`); };
const lire = f => JSON.parse(readFileSync(join(BASE, 'essais', f), 'utf8')), TOUCHE = new Set(['copier', 'deplacer', 'supprimer', 'dupliquer', 'renommer', 'creer', 'annuler']);
/** « Ana, copie la 2 » dit sans son nom. */
const sans = t => t.replace(/(?:^|[\s,]+)h?ann?a(?=[\s,.!?]|$)[\s,]*/giu, ' ').trim();
const LISTES = ['limites.json', 'limites-2.json', 'limites-3.json', 'limites-4.json'].flatMap(lire).concat(['', '-2', '-3', '-4', '-5', '-6'].flatMap(k => lire(`pieges-francais${k}.json`).flatMap(f => f.phrases)));
const ECRITES = LISTES.filter(x => x.attend.some(g => TOUCHE.has(g.geste))).map(x => sans(x.dit));
// Les plus courtes, celles qui ressemblent le plus à une réponse : dites une par une, dans chaque endroit.
const COURTES = ['copie le 2', 'copie-le', 'copie', 'copie la photo', 'colle ici', 'colle', 'pose-le ici', 'ici', 'déplace le 2', 'déplace-le', 'mets le 2 dans le 5', 'supprime le 2', 'supprime', 'supprime la photo', 'jette-le', 'efface le 3', 'corbeille', 'à la corbeille', 'mets-le à la corbeille', 'le 2 à la corbeille', 'non, la 2 à la corbeille', 'non supprime la 2', 'vire la 2', 'enlève la 2', 'duplique le 2', 'fais un double', 'copie la 2 ici', 'renomme le 2 en plage', 'renomme-le en plage', 'renomme', 'appelle la 2 plage', 'crée un dossier Plage', 'nouveau dossier Plage', 'nouveau dossier', 'zippe le 2', 'compresse le 2', 'déballe le 2', 'déballe tout', 'étiquette rouge', 'mets une étiquette rouge', 'enlève l’étiquette', 'fais un raccourci', 'éjecte le 2', 'éjecte', 'éjecte le disque', 'annule', 'annule tout', 'défais ça', 'comme avant', 'remets tout comme avant', 'vide la corbeille', 'remets le 2', 'suivant et supprime le 2', 'zoome et supprime la 2', 'ouvre et jette la 2'];
const OUI = ['oui', 'Oui.', 'oui oui', 'vas-y', 'oui vas-y', 'd’accord', 'je valide', 'confirme', 'fais-le', 'oui c’est bon', 'accepte', 'oui, efface', 'oui supprime', 'ok', 'oui d’accord', 'on y va', 'oui fais-le', 'c’est bon'];

const pareil = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** Une partie, dans sa fenêtre et sa fausse maison à elle : elles passent toutes en même temps. */
async function partie(quoi) {
  const o = await monter({ dossier: true }), E = join(o.maison, 'Documents/Essai Éclaireur'), p = o.p, P = join(E, 'Photos'); remettre(E); await o.s.terrain.pret();
  const n = await ouvrir(quoi === 'petite' ? { w: 760, h: 520 } : { w: 1200, h: 760 }); await n.avant(MICRO); await n.aller(o.s.adresse);
  await n.js(`(eclaireur.voix.sonner = async () => null, document.getElementById('voix').click(), 1)`); for (let i = 0; i < 200 && !(await n.js('!!window.micro?.ouvert')); i++) await dodo(50); await dodo(300);
  const calme = async (k = 3) => { for (let i = 0; i < k; i++) { await o.fini(); await dodo(15); } };
  /** Dit au micro. « juste » : tout de suite après une réponse ; sinon, bien après. */
  const dire = async (t, { juste = true, attends = 60 } = {}) => { await n.js(`(eclaireur.appel.fermer(), eclaireur.voix.fini = -Infinity, eclaireur.appel.vers = ${juste ? 'performance.now() + 8000' : '-Infinity'}, souffler(${JSON.stringify(t)}), 1)`); await dodo(attends); await calme(); };
  const ecran = () => n.js(`document.getElementById('dit').textContent + ' # ' + document.getElementById('etat').textContent`);
  const net = () => { p.question = p.derniers = p.porte = p.lequel = null; };
  const aller = async (c, f = null) => { net(); if (!p.place) await p.agir({ faire: 'commencer' }); await p.aller({ genre: 'dossier', c }, undefined, { garder: false }); if (f) await o.sur('entrer', f); await calme(); for (let i = 0; i < 100 && !await n.js(`eclaireur.parc.v?.etape === ${JSON.stringify(p.etape)} && !eclaireur.parc.v.question`); i++) await dodo(20); };
  const poser = async t => { net(); await dire(t); for (let i = 0; i < 100 && !(p.question && await n.js('!!eclaireur.parc.v?.question')); i++) await dodo(20); await dodo(950); return p.question?.texte ?? ''; }; // moins d'une seconde après la question, aucun oui ne compte

  try {
  // ---- toucher aux fichiers ----
  if (quoi.startsWith('gestes')) { const [ou, f] = quoi === 'gestes' ? ['une liste de photos', null] : ['une photo ouverte', 'Le viaduc.jpg'];
    remettre(E); await aller(P, f); const avant = etat(E), mal = [], l = [...new Set([...COURTES, ...ECRITES])];
    for (const t of l) { await dire(t, { attends: 12 }); const q = p.question?.texte ?? (p.porte ? 'il le tient' : null); if (q || !pareil(etat(E), avant)) { mal.push(`« ${t} » → ${q ?? 'le disque a changé'}`); remettre(E); await aller(P, f); } else if (p.place?.c !== P || !!p.f !== !!f) await aller(P, f); }
    note(!mal.length, `sans « Ana », devant ${ou}, aucun geste ne commence : ${l.length - mal.length} phrases sur ${l.length}`, mal.join('\n     '));
  }
  if (quoi === 'reponses') {
  remettre(E); await aller(P); { const mal = []; for (const [t, r] of [['Anna copie la 2', () => p.porte], ['Anna supprime la 2', () => p.question], ['Anna renomme la 2 en plage', () => p.question], ['Anna nouveau dossier Plage', () => p.question], ['Anna duplique la 2', () => p.question]]) { net(); await dire(t, { juste: false }); if (!r()) mal.push(`${t} → ${p.dit}`); } note(!mal.length, 'avec « Ana », les mêmes gestes commencent', mal.join('\n     ')); }
  await aller(P); await dire('supprime la 2'); note(/dis « Ana/i.test(await ecran()), 'sans « Ana », l’écran dit qu’il manque', await ecran());

  // ---- répondre à une question ----
  await aller(P); { const avant = etat(E), mal = []; note(/La prairie\.jpg » à la corbeille/.test(await poser('Anna supprime la 2')), 'la question est posée', p.dit);
    for (const t of OUI) { await dire(t); if (!p.question || !pareil(etat(E), avant)) { mal.push(t); remettre(E); await aller(P); await poser('Anna supprime la 2'); } } note(!mal.length, `le « oui » de quelqu’un d’autre ne jette rien : ${OUI.length - mal.length} façons de le dire sur ${OUI.length}`, mal.join(', '));
    await dire('oui'); note(/Ana, oui/.test(await ecran()), 'l’écran dit alors de répondre « Ana, oui »', await ecran()); await n.js('(eclaireur.appel.fermer(), 1)'); await dodo(5600); note(/# .*Ana, oui.*non/.test(await ecran()), 'dix secondes après, il le dit encore', await ecran());
    await dire('Anna oui', { juste: false }); await calme(); note(!existsSync(join(P, 'La prairie.jpg')) && readdirSync(o.corbeille).some(x => /prairie/.test(x)), '« Ana, oui » le fait', p.dit); }
  await aller(P); { const q = etat(E); await dire('annule'); note(pareil(etat(E), q), '« annule » tout seul ne défait rien', p.dit); await dire('Anna annule', { juste: false }); for (let i = 0; i < 40 && !existsSync(join(P, 'La prairie.jpg')); i++) await dodo(50); note(existsSync(join(P, 'La prairie.jpg')), '« Ana, annule » défait', p.dit); }
  for (const [t, juste] of [['non', true], ['non', false], ['annule', true], ['laisse tomber', true], ['stop', false]]) { await aller(P); await poser('Anna supprime la 2'); await dire(t, { juste }); note(!p.question && existsSync(join(P, 'La prairie.jpg')), `« ${t} » sans « Ana », ${juste ? 'tout de suite' : 'bien après la question'} : la question est refusée`, p.dit); }
  await aller(P); await poser('Anna supprime la 2'); await dire('non, la 3'); note(/La vieille maison/.test(p.question?.texte ?? '') && existsSync(join(P, 'La vieille maison.jpg')), '« non, la 3 » change seulement la question', p.dit);
  await aller(P); await dire('Anna supprime le numéro', { juste: false }); await dire('deux'); note(/La prairie/.test(p.question?.texte ?? ''), '« lequel ? », « deux » : le numéro complète la demande, et la question reste posée', p.dit);
  { net(); await p.agir({ faire: 'disques' }); await calme(); const vrai = p.ejecter; let fait = 0; p.ejecter = async x => { if (x) fait++; return p.dire(x ? 'Fait.' : 'Quel disque ?'); }; const demander = async () => { await dire('Anna éjecte', { juste: false }); if (!p.lequel) { p.lequel = { d: { faire: 'ejecter' }, place: p.place, t: Date.now() }; p.dire('Quel disque ?'); await dodo(80); } };
    await demander(); fait = 0; await dire('le 1'); note(!fait, 'éjecter, « quel disque ? » : le numéro seul n’éjecte rien', await ecran()); await demander(); fait = 0; await dire('Anna le 1', { juste: false }); note(fait === 1, 'avec « Ana », le numéro éjecte', p.dit); p.ejecter = vrai; }
  { net(); const reste = () => readdirSync(o.corbeille).filter(x => !x.startsWith('.')).length; await aller(P); await poser('Anna supprime la 2'); await dire('Anna oui'); const k = reste(); await poser('Anna vide la corbeille'); for (const t of ['oui', 'oui efface', 'oui oui']) await dire(t); note(k > 0 && reste() === k && !!p.question, 'vider la corbeille : « oui » ne vide rien', p.dit); await dire('Anna oui'); await dodo(950); await dire('oui'); note(reste() === k, 'à la seconde question non plus', p.dit); await dire('Anna oui'); for (let i = 0; i < 40 && reste(); i++) await dodo(50); note(!reste(), '« Ana, oui » deux fois la vide', p.dit); }
  }

  // ---- la plus petite fenêtre ----
  if (quoi === 'petite') {
    const vu = () => n.js(`(() => { const e = document.getElementById('etat'), r = e.getBoundingClientRect(), b = document.getElementById('voix').getBoundingClientRect(); return e.checkVisibility() && r.width > 100 && r.left >= 0 && r.right <= b.left && r.bottom <= document.getElementById('dit').getBoundingClientRect().top + 1 && e.scrollWidth <= e.clientWidth + 1 ? e.textContent : ''; })()`);
    await aller(P); await dire('supprime la 2'); note(/dis « Ana » avant/.test(await vu()), 'dans la plus petite fenêtre, le rappel se voit, sans rien recouvrir', await ecran()); await poser('Anna supprime la 2'); await dire('oui'); note(/Ana, oui/.test(await vu()), 'après un « oui » aussi', await ecran());
    const textes = ['moteur', 'page/js'].flatMap(d => readdirSync(join(BASE, d)).filter(f => /\.m?js$/.test(f)).flatMap(f => readFileSync(join(BASE, d, f), 'utf8').split('\n').map((l, i) => [`${d}/${f}:${i + 1}`, l.replace(/\/\*.*?\*\//g, '').replace(/(?:^|\s)(?:\/\/|\/?\*\*? ).*$/, '')]))), mal = textes.filter(([ou, l]) => ou.startsWith('moteur') || /(?:voix\.dire|parler)\(/.test(l)).flatMap(([ou, l]) => [...l.matchAll(/'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`/g)].filter(([t]) => /« Ana, /.test(t.replace(/ ?Dis « .*$/s, ''))).map(([t]) => `${ou} ${t.slice(0, 120)}`)); note(!mal.length, 'aucun texte ne ferait dire « Ana, … » à Ana : le micro l’entendrait', mal.join('\n     '));
  }

  // ---- regarder ----
  if (quoi === 'regarder') {
  remettre(E); await aller(P); { const mal = []; const f = async (t, ok, ms = 700) => { await dire(t); for (let i = 0; i < ms / 40 && !await ok(); i++) await dodo(40); if (!await ok()) mal.push(`« ${t} » → ${await ecran()}`); }, k = () => n.js(`(() => { const v = [...eclaireur.toile.vues.values()][0], c = v && (v.voyage && v.cible || v.cam); return c ? c.s / v.base : 0; })()`); let z;
    await f('trie par date', () => p.choix.par === 'date'); await f('par nom', () => p.choix.par === 'nom'); await f('ouvre le 2', () => p.f?.nom === 'La prairie.jpg', 2000); await f('suivant', () => p.f?.nom === 'La vieille maison.jpg', 2000); await f('photo précédente', () => p.f?.nom === 'La prairie.jpg', 2000); await dodo(500);
    z = await k(); await f('zoome', async () => await k() > z * 1.2, 2000); z = await k(); await f('plus petit', async () => await k() < z, 2000); await f('photo entière', async () => Math.abs(await k() - 1) < .02, 2000); await f('infos', () => !!p.fiche, 2000); await f('reviens', () => !p.fiche, 2000); await f('retour en arrière', () => !p.f, 2000); await f('les infos du 3', () => p.fiche?.nom === 'La vieille maison.jpg', 2000); await f('reviens', () => !p.fiche, 2000); await f('le 7', () => p.f?.nom === 'Le viaduc.jpg', 2000); await f('reviens', () => !p.f, 2000); await f('remonte', () => p.ici() === E, 2000); await f('j’ai fini', () => !p.place, 2000);
    note(!mal.length, `sans « Ana », tout ce qui sert à regarder marche encore : ${16 - mal.length} sur 16`, mal.join('\n     ')); }

  // ---- la question d'une IA ----
  { await dodo(600); const f = o.s.terrain.visibles().find(f => f.ext === 'pdf'), r = await o.s.outils.appeler('proposer', { dire: 'Je copie ce papier dans Voiture ?', gestes: [{ faire: 'corbeille', fichier: f.id }] }, 'Claude'); for (let i = 0; i < 100 && !await n.js(`!document.getElementById('proposition').hidden`); i++) await dodo(40); await dodo(1300);
    const la = () => n.js(`!document.getElementById('proposition').hidden`); const papier = () => existsSync(o.s.terrain.chemin(f)), avait = papier(); for (const t of OUI) await dire(t); note(!r.erreur && await la() && avait && papier(), 'la question d’une IA : le « oui » de quelqu’un d’autre ne lui répond pas', r.erreur ?? await ecran()); note(/Ana, oui/.test(await ecran()), 'l’écran dit de répondre « Ana, oui »', await ecran()); await dire('non', { juste: false }); await dodo(200); note(!await la(), '« non » la refuse, même bien après', await ecran()); }
  }
  note(!n.erreurs.filter(e => !/introuvable|interrompu|204/.test(e)).length, `aucune erreur dans la fenêtre (${quoi})`, n.erreurs.join(' | '));
} catch (e) { rates++; console.log(`✖ ${quoi} arrêté : ${e.stack}`); } finally { await n.fermer(); await o.arreter(); }
}
const P = process.argv.slice(2); await Promise.all((P.length ? P : ['gestes', 'gestes-photo', 'reponses', 'regarder', 'petite']).map(partie));
console.log(rates ? `\n${rates} raté${rates > 1 ? 's' : ''}` : '\ntout est bon'); process.exit(rates ? 1 : 0);
