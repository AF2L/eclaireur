// Un faux disque et une fausse maison pour les essais. Rien de vrai n'est touché : ni les dossiers de l'humain, ni sa corbeille.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { demarrer } from '../moteur/serveur.mjs';

export const BASE = join(dirname(fileURLToPath(import.meta.url)), '..'), dodo = ms => new Promise(r => setTimeout(r, ms));
/** Le disque où une image est encore attachée, même sans volume visible. */
export function attache(image) { const s = execFileSync('/usr/bin/hdiutil', ['info']).toString().split(/^=+$/m).find(b => b.includes(image)); return s?.match(/^\/dev\/disk\d+(?=\s)/m)?.[0] ?? null; }
/** Branche une image disque comme un vrai SSD. Rend son chemin et de quoi la débrancher. */
export function brancher(nom, { format = 'APFS', taille = '40m', ou = tmpdir() } = {}) {
  const image = join(mkdtempSync(join(ou, 'ecl-dmg-')), nom + '.dmg'); execFileSync('/usr/bin/hdiutil', ['create', '-size', taille, '-fs', format, '-volname', nom, '-quiet', image], { timeout: 60000 });
  const s = execFileSync('/usr/bin/hdiutil', ['attach', '-noautoopen', '-nobrowse', image], { timeout: 60000, stdio: ['ignore', 'pipe', 'ignore'] }).toString(), chemin = s.match(/\/Volumes\/.*/)[0].trim();
  // « -nobrowse » le cacherait à Éclaireur comme au Finder : il est rebranché visible, sans ouvrir de fenêtre.
  // Spotlight lit parfois ce disque tout neuf : « occupé ». On redemande, une fois par seconde.
  for (let i = 0; ; i++) try { execFileSync('/usr/bin/hdiutil', ['detach', chemin, ...(i > 10 ? ['-force'] : []), '-quiet'], { timeout: 60000 }); break; } catch (e) { if (i > 14) throw e; execFileSync('/bin/sleep', ['1']); }
  const t = execFileSync('/usr/bin/hdiutil', ['attach', '-noautoopen', image], { timeout: 60000, stdio: ['ignore', 'pipe', 'ignore'] }).toString(), c = t.match(/\/Volumes\/.*/)[0].trim();
  return { c, image, debrancher: () => { for (let i = 0; i < 5 && existsSync(c); i++) try { execFileSync('/usr/bin/hdiutil', ['detach', c, '-force', '-quiet'], { timeout: 60000 }); } catch {} if (attache(image)) execFileSync('/usr/bin/hdiutil', ['detach', attache(image), '-force', '-quiet'], { timeout: 60000 }); rmSync(dirname(image), { recursive: true, force: true }); } };
}
export async function monter({ port = 0, dossier = false, ou = tmpdir(), accueil = false, programme } = {}) {
  const tmp = realpathSync(mkdtempSync(join(ou, 'ecl-parc-'))), maison = join(tmp, 'claire'), corbeille = join(maison, '.Trash'); for (const d of ['Desktop', 'Documents/Voiture', 'Documents/Maison', 'Downloads', 'Pictures', 'Movies', 'Music', '.Trash']) mkdirSync(join(maison, d), { recursive: true });
  let demo = join(BASE, 'demo/Maison'); if (dossier) { cpSync(demo, join(tmp, 'Maison'), { recursive: true, preserveTimestamps: true }); demo = join(tmp, 'Maison'); } /* un essai qui rate peut jeter un papier : jamais ceux du projet */ cpSync(join(demo, 'Voiture'), join(maison, 'Documents/Voiture'), { recursive: true, preserveTimestamps: true }); writeFileSync(join(maison, 'Documents/note.txt'), 'Appeler le garage lundi.\n'); writeFileSync(join(maison, 'Documents/Rapport 10.txt'), 'dix\n'); writeFileSync(join(maison, 'Documents/Rapport 9.txt'), 'neuf\n'); writeFileSync(join(maison, 'Documents/.secret'), 'caché\n'); mkdirSync(join(maison, 'Documents/Calcul.app/Contents'), { recursive: true });
  const ouverts = [], l = [], s = await demarrer({ port, dossier: dossier ? demo : undefined, donnees: join(tmp, 'donnees'), corbeille, maison, zone: maison, accueil, programme, ouvreur: a => ouverts.push(a) }), e = { write: m => { const x = /^event: (\w+)\ndata: (.*)\n\n$/s.exec(m); if (x) l.push([x[1], JSON.parse(x[2])]); }, end() {} };
  const p = s.scene.parcours, o = { s, p, tmp, maison, corbeille, ouverts, l, e, D: join(maison, 'Documents'), dit: () => p.dit, etape: () => p.etape, noms: () => p.lignes.map(x => x.nom), i: n => (p.lignes.find(x => x.nom === n) ?? [...p.disques, ...p.lieux].find(x => x.nom === n))?.i, faire: (faire, d = {}) => p.agir({ faire, ...d }),
    sur: (faire, noms, d = {}) => p.agir({ faire, ns: [noms].flat().map(n => o.i(n) ?? -1), ...d }), oui: async (oui = true) => { const r = await p.agir({ faire: 'repondre', id: p.question?.id, oui }); await o.fini(); return r; }, fini: async () => { while (p.travail) await p.chantier; await p.tour; }, aller: async c => { await p.agir({ faire: 'commencer' }); await p.aller({ genre: 'dossier', c }); },
    http: (ch, d) => fetch(`http://127.0.0.1:${s.port}${ch}`, d ? { method: 'POST', headers: { 'content-type': 'application/json', 'x-eclaireur': '1', cookie: s.passe }, body: JSON.stringify(d) } : { headers: { cookie: s.passe } }), arreter: async () => { await s.arreter(); rmSync(tmp, { recursive: true, force: true }); } };
  s.scene.ecrans.add(e); return o;
}
export async function avec(faire, choix) { const o = await monter(choix); try { await faire(o); } finally { await o.arreter(); } }
