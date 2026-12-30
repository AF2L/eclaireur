// La vraie dictée d'Apple avec du bruit derrière la voix : rien, une conversation ou de la musique, au fond de la pièce ou tout près. Sans micro ni haut-parleurs.
// Trois voix, chacune dans sa fenêtre. Une mesure, pas une note : elle ne rate que si, sans bruit, c'est mal compris, ou si une conversation seule déclenche quelque chose.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PHRASES_FICHIER, PHRASES_MAC } from '../page/js/ordres-mac.js';
import { Appel } from '../page/js/appel.js';
import { LIEUX } from './limites-juge.mjs';
import { L, compris } from './mots-surs-juge.mjs';
import { application, dodo } from './pilote.mjs';
import { son, sons } from './sons.mjs';
const BASE = join(dirname(fileURLToPath(import.meta.url)), '..'), SONS = join(BASE, 'donnees/sons.noindex'), VOIX = (process.env.VOIX_BRUIT ?? 'michael,charles,lola').split(',');
const DITES = ['Ana, ouvre le numéro deux', 'Ana, copie le numéro deux dans le dossier Vacances', 'Ana, supprime le numéro deux', 'Ana, renomme le numéro deux en plage', 'Ana, les plus récents d’abord', 'Ana, zoome sur la personne du milieu', 'Ana, retour en arrière', 'Ana, annule'], P = DITES.map(d => { const x = L.find(l => l.dit === d); if (!x) throw new Error('phrase inconnue : ' + d); return x; });
// En décibels : de combien la voix dépasse le bruit. 15, c'est une télé au fond de la pièce ; 5, quelqu'un qui parle à côté.
const FONDS = [['sans bruit', null], ['conversation au fond de la pièce', 'fond-conversation.wav', 15], ['conversation tout près', 'fond-conversation.wav', 5], ['musique au fond de la pièce', 'fond-musique.wav', 15], ['musique forte', 'fond-musique.wav', 5]].filter((f, i) => !i || !process.env.BRUIT_SEUL || f[0].includes(process.env.BRUIT_SEUL));
if (!FONDS.slice(1).every(f => existsSync(join(SONS, f[1])))) execFileSync(process.env.ECLAIREUR_VOIX || join(homedir(), '.local/share/eclaireur/voix/bin/python'), ['-I', join(BASE, 'essais/fonds.py'), SONS], { stdio: ['ignore', 'ignore', 'inherit'] }); sons(VOIX.flatMap(v => P.map(x => [v, x.dit])));
/** La force d'un son quand il y a vraiment du son : les silences ne comptent pas. */
const force = f => { const b = readFileSync(f), s = new Int16Array(b.buffer.slice(b.byteOffset + 44, b.byteOffset + b.length - (b.length - 44) % 2)), l = []; for (let i = 0; i + 480 <= s.length; i += 480) { let e = 0; for (let k = i; k < i + 480; k++) e += (s[k] / 32768) ** 2; l.push(e / 480); } const h = Math.max(...l), v = l.filter(x => x > h / 1000); return Math.sqrt(v.reduce((a, x) => a + x, 0) / v.length); };
const duree = f => +/estimated duration: ([\d.]+)/.exec(execFileSync('/usr/bin/afinfo', [f], { encoding: 'utf8' }))[1] * 1000, mots = [...PHRASES_FICHIER, ...PHRASES_MAC, ...LIEUX.Photos, ...LIEUX.Essai.map(x => x.replace('/', ''))].slice(0, 100);
async function passer(voix, seul) {
  const d = mkdtempSync(join(tmpdir(), 'ecl-br-')), n = await application({ seule: true, env: { ECLAIREUR_DONNEES: d } }), r = []; await n.attendrePret(); await dodo(400);
  await n.js(`(eclaireur.voix.sonner = async () => null, eclaireur.voix.surPhrase = (t, fin) => { (window.dits ??= []).push([t, fin]); if (fin && /\\bann?a\\b/i.test(t)) eclaireur.voix.reconnue(); }, /* comme auMicro dans page/js/app.js */ eclaireur.voix.activer(), eclaireur.voix.apprendre(${JSON.stringify(mots)}), 1)`); await dodo(1200);
  for (const [nom, fond, db] of FONDS) for (const x of P) {
    const f = son(voix, x.dit); if (x === P[0]) { await n.faire('fond', { fichier: null }); await dodo(900); } if (fond) await n.faire('fond', { fichier: join(SONS, fond), force: force(f) / force(join(SONS, fond)) * 10 ** (-db / 20) }); await dodo(fond ? 700 : 0); await n.js('(window.dits = [], 1)'); await n.son(f);
    const fin = Date.now() + duree(f); let e; do { await dodo(60); e = await n.js('window.dits'); } while (Date.now() < fin + 3000 && !(!fond && e.at(-1)?.[1] && Date.now() > fin + 900)); r.push({ voix, nom, dit: x.dit, ecrit: e.filter(y => y[1]).map(y => y[0]), encours: e.at(-1)?.[1] ? '' : e.at(-1)?.[0] ?? '' });
  }
  if (seul) for (const [nom, fond] of [['conversation seule', 'fond-conversation.wav']]) { await n.faire('fond', { fichier: join(SONS, fond), force: .35 }); await n.js('(window.dits = [], 1)'); await dodo(duree(join(SONS, fond))); r.push({ voix, nom, ecrit: (await n.js('window.dits')).filter(y => y[1]).map(y => y[0]) }); }
  await n.fermer(); rmSync(d, { recursive: true, force: true }); return r;
}
if (process.env.BRUIT_SEUL) console.log('(une partie seulement)');
const R = (await Promise.all(VOIX.map((v, i) => passer(v, i === 0)))).flat(), sortie = []; let rates = 0; const dire = t => { sortie.push(t); console.log(t); }; writeFileSync(join(BASE, 'donnees/essais/bruit.json'), JSON.stringify(R, null, 1));
for (const [nom] of FONDS) { const l = R.filter(x => x.nom === nom), mal = l.filter(x => !compris(P.find(p => p.dit === x.dit), x.ecrit)); if (nom === 'sans bruit' && mal.length > l.length * .15) rates++; dire(`${nom} : ${l.length - mal.length} phrases comprises sur ${l.length}${mal.map(x => `\n     ${x.voix}, « ${x.dit} » : « ${x.ecrit.join(' | ')} »${x.encours ? ` puis « ${x.encours} »` : ''}`).join('')}`); }
const seul = R.find(x => x.nom === 'conversation seule'), a = new Appel(() => null), pris = seul.ecrit.map(t => a.lire(t, true).phrase).filter(Boolean); if (!seul.ecrit.length || pris.length) rates++; dire(`conversation seule : ${seul.ecrit.length} bouts de phrase entendus, ${pris.length} pris pour un ordre${pris.length ? ` : ${pris.join(' | ')}` : ''}`);
if (!process.env.BRUIT_SEUL) writeFileSync(join(BASE, 'donnees/essais/bruit.txt'), sortie.join('\n') + '\n'); process.exit(rates ? 1 : 0);
