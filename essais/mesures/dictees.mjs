// Ce que la dictée d'Apple écrit vraiment quand on dit une phrase, avec plusieurs voix, sans micro ni haut-parleurs. Sert à choisir les phrases sûres (page/js/mots-surs.js).
//   node essais/mesures/dictees.mjs candidates.json sortie.json voix,voix   (une fenêtre par voix ; la version d'essai doit être fabriquée)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { application, dodo } from '../pilote.mjs';
import { son, sons } from '../sons.mjs';
import { LIEUX } from '../limites-juge.mjs';
import { PHRASES_MAC, PHRASES_FICHIER } from '../../page/js/ordres-mac.js';
const [entree, sortie, v] = process.argv.slice(2), L = JSON.parse(readFileSync(entree, 'utf8')), VOIX = v.split(','); sons(VOIX.flatMap(x => L.map(l => [x, l.dit])));
if (sortie === '-') process.exit(); // seulement fabriquer les sons
/** Ce que l'application fait attendre à la dictée, selon l'endroit : comme `mots` dans page/js/parcours.js. */
const NOMS = { fichier: LIEUX.Photos, media: ['La fête.mp4', 'Le discours.m4a'], disques: ['Macintosh HD', 'ESSAI SSD', 'Documents', 'Bureau', 'Téléchargements', 'Images', 'Corbeille'] };
const mots = l => [...(['fichier', 'media'].includes(l) ? PHRASES_FICHIER : []), ...PHRASES_MAC, ...(NOMS[l] ?? LIEUX[l]).map(x => x.replace('/', ''))];
async function passer(voix) {
  const d = mkdtempSync(join(tmpdir(), 'ecl-di-')), n = await application({ seule: true, env: { ECLAIREUR_DONNEES: d } }), r = []; let ou = null; await n.attendrePret(); await dodo(400);
  await n.js(`(eclaireur.voix.sonner = async () => null, eclaireur.voix.surPhrase = (t, fin) => (window.dits ??= []).push([t, fin]), eclaireur.voix.activer(), 1)`); await dodo(1200);
  for (const l of [...L].sort((a, b) => a.lieu.localeCompare(b.lieu))) {
    if (l.lieu !== ou) { ou = l.lieu; await n.js(`(eclaireur.voix.apprendre(${JSON.stringify(mots(ou))}), 1)`); await dodo(500); }
    const f = son(voix, l.dit), ms = +/estimated duration: ([\d.]+)/.exec(execFileSync('/usr/bin/afinfo', [f], { encoding: 'utf8' }))[1] * 1000; await n.js('(window.dits = [], 1)'); await n.son(f);
    const fin = Date.now() + ms; let e, vu = 0, calme = 0; do { await dodo(60); e = await n.js('window.dits'); if (e.length !== vu) { vu = e.length; calme = Date.now(); } } while (Date.now() < fin + 3500 && !(e.at(-1)?.[1] && Date.now() > fin + 700 && Date.now() - calme > 800)); // une voix lente fait deux phrases de « Ana » et du reste : on attend le silence
    e = (await n.js('window.dits')).filter(x => x[1]).map(x => x[0]); r.push({ voix, lieu: l.lieu, dit: l.dit, attend: l.attend, ecrit: e });
  }
  await n.fermer(); rmSync(d, { recursive: true, force: true }); return r;
}
/* trois voix à la fois : à six, sur un Mac déjà occupé, la dictée d'Apple coupe des phrases ou n'écrit plus rien */ const tour = []; for (let i = 0; i < VOIX.length; i += 3) tour.push(...await Promise.all(VOIX.slice(i, i + 3).map(passer)));
const r = tour.flat(), avant = existsSync(sortie) ? JSON.parse(readFileSync(sortie, 'utf8')) : [], cle = x => x.voix + '|' + x.lieu + '|' + x.dit, neufs = new Set(r.map(cle));
writeFileSync(sortie, '[\n' + [...avant.filter(x => !neufs.has(cle(x))), ...r].map(x => JSON.stringify(x)).join(',\n') + '\n]\n'); console.log(`${r.length} phrases écoutées`); process.exit();
