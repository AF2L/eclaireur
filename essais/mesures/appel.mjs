// Quel mot d'appel la dictée d'Apple écrit-elle le mieux ? Voix fabriquées, micro jamais ouvert.
import { execFileSync } from 'node:child_process'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
const B = process.argv[2], { application, dodo } = await import(B + '/essais/pilote.mjs'), { son, sons } = await import(B + '/essais/sons.mjs');
const APPELS = ['Éclaireur', 'Ana', 'Dis Ana', 'Ok Éclaireur', 'Radar'], SUITES = [', ouvre mes documents', ', suivant', ', combien de place il reste', ''];
const VOIX = ['estelle', 'jean', 'charles'], P = APPELS.flatMap(a => SUITES.map(s => [a, a + s])); sons(VOIX.flatMap(v => P.map(([, p]) => [v, p])));
async function passer(voix) {
  const d = mkdtempSync(join(tmpdir(), 'ecl-ap-')), n = await application({ seule: true, env: { ECLAIREUR_DONNEES: d } }); await n.attendrePret(); await dodo(400);
  await n.js(`(eclaireur.voix.mots = ['Éclaireur', 'Ana', 'Radar', ...eclaireur.voix.mots], eclaireur.voix.sonner = async () => null, eclaireur.voix.surPhrase = (t, fin) => (window.dits ??= []).push([t, fin, Date.now()]), eclaireur.voix.activer(), 1)`); await dodo(1200); const r = [];
  for (const [a, p] of P) { const f = son(voix, p), duree = +/estimated duration: ([\d.]+)/.exec(execFileSync('/usr/bin/afinfo', [f], { encoding: 'utf8' }))[1] * 1000; await n.js('(window.dits = [], 1)'); await n.son(f); const fin = Date.now() + duree; let l; do { await dodo(60); l = (await n.js('window.dits')).filter(x => x[1]); } while (!l.length && Date.now() < fin + 3000); await dodo(200); r.push([voix, a, p, (await n.js('window.dits')).filter(x => x[1]).map(x => x[0]).join(' | ')]); }
  await n.fermer(); rmSync(d, { recursive: true, force: true }); return r;
}
for (const [v, a, p, t] of (await Promise.all(VOIX.map(passer))).flat().sort((x, y) => APPELS.indexOf(x[1]) - APPELS.indexOf(y[1]))) console.log(`${a.padEnd(13)} ${v.padEnd(8)} ${p.padEnd(42)} → ${t}`);
