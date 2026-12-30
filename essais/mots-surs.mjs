// Les phrases sûres (page/js/mots-surs.js) dites par six voix à la vraie dictée d'Apple, dans la version d'essai, puis lues comme l'application les lit.
// Une action passe si au moins cinq voix sur six sont comprises. Sans micro ni haut-parleurs.
//   node essais/mots-surs.mjs            écouter et juger (environ deux minutes)
//   node essais/mots-surs.mjs juger      rejuger ce qui a déjà été écouté (donnees/essais/dictees-sures.json)
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { L, compris } from './mots-surs-juge.mjs';
const ICI = dirname(fileURLToPath(import.meta.url)), GARDE = join(ICI, '../donnees/essais/dictees-sures.json'), VOIX = (process.env.VOIX_SURES ?? 'michael,charles,rafael,mary,lola,giovanni').split(',');
if (process.argv[2] !== 'juger') { const f = join(tmpdir(), `ecl-surs-${process.pid}.json`); writeFileSync(f, JSON.stringify(L)); rmSync(GARDE, { force: true }); try { execFileSync(process.execPath, ['--no-warnings', join(ICI, 'mesures/dictees.mjs'), f, GARDE, VOIX.join(',')], { stdio: ['ignore', 'ignore', 'inherit'] }); } finally { rmSync(f, { force: true }); } }
if (!existsSync(GARDE)) { console.log('✖ rien n’a été écouté'); process.exit(1); } const D = JSON.parse(readFileSync(GARDE, 'utf8')); let rates = 0;
for (const x of L) { const l = D.filter(d => d.dit === x.dit && d.lieu === x.lieu), mal = l.filter(d => !compris(x, d.ecrit)), ok = l.length === VOIX.length && mal.length <= Math.floor(VOIX.length / 6); if (!ok) rates++; console.log(`${ok ? '✔' : '✖'} ${x.titre} : « ${x.dit} », ${l.length - mal.length} voix sur ${VOIX.length}${mal.map(d => `\n     ${d.voix} : « ${d.ecrit.join(' | ')} »`).join('')}`); }
console.log(`\n${L.length - rates} phrases sûres sur ${L.length}`); process.exit(rates ? 1 : 0);
