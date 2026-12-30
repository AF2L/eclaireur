// Les pièges du français parlé, famille par famille : quatre séries (essais/pieges-francais*.json), chacune écrite par quelqu'un qui n'a pas vu le programme, et jouée la première fois avant toute correction (81 sur 145, 64 sur 97, 32 sur 70, 45 sur 70). La cinquième, ce sont mes contre-exemples : ce qui ressemble à un ordre et n'en est pas un. La sixième, ce que la vraie dictée a écrit des ordres rares. Chaque phrase est dite dans la vraie fenêtre, puis « oui » ; les fichiers sont comparés après.
//   node essais/pieges-francais.mjs            toutes les familles, quatre fenêtres à la fois
//   node essais/pieges-francais.mjs nombres    celles dont le nom contient ce mot
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { monter } from './faux-disque.mjs';
import { ouvrir } from './pilote.mjs';
import { jouer } from './limites-phrases.mjs';
const ICI = dirname(fileURLToPath(import.meta.url)), FICHIERS = process.env.PIEGES ? [process.env.PIEGES] : ['', '-2', '-3', '-4', '-5', '-6'].map(n => join(ICI, `pieges-francais${n}.json`)), mot = process.argv[2], F = FICHIERS.flatMap(f => JSON.parse(readFileSync(f, 'utf8'))).filter(f => !mot || f.famille.toLowerCase().includes(mot.toLowerCase())), file = [...F], t0 = Date.now(); let bons = 0, n = 0, erreurs = [];
await Promise.all([0, 1, 2, 3].map(async () => {
  const o = await monter(), w = await ouvrir({ w: 1200, h: 700 }), E = join(o.maison, 'Documents/Essai Éclaireur'); mkdirSync(E, { recursive: true }); o.p.patience = 20000;
  try { await w.aller(o.s.adresse); await new Promise(r => setTimeout(r, 300)); for (let f; (f = file.shift());) { const mal = []; for (const x of f.phrases) { let d; try { d = await Promise.race([jouer(o, w, E, x), new Promise(ok => setTimeout(ok, 20000, 'bloqué'))]); } catch (e) { d = e.message; } n++; if (d) mal.push(`« ${x.dit} » [${x.lieu}] : ${d}`); else bons++; } console.log(`${mal.length ? '✖' : '✔'} ${f.famille} : ${f.phrases.length - mal.length} sur ${f.phrases.length}${mal.map(m => `\n     ${m}`).join('')}`); } erreurs.push(...w.erreurs.filter(e => !/introuvable|interrompu|204/.test(e))); } finally { await w.fermer(); await o.arreter(); }
}));
if (erreurs.length) console.log('✖ erreurs dans la fenêtre : ' + erreurs.slice(0, 3).join(' | ')); console.log(`\n${bons} phrases sur ${n}, ${F.length} familles, en ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(bons === n && !erreurs.length ? 0 : 1);
