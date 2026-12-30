// Remet à l'écran le travail d'une vraie IA (essais/traces) : mêmes lectures, même film. Sert de démonstration.
//   node essais/rejouer.mjs [fuite|rangement]
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const base = `http://127.0.0.1:${process.env.ECLAIREUR_PORT ?? 4785}`, l = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'traces', (process.argv[2] ?? 'fuite') + '.jsonl'), 'utf8').trim().split('\n').map(x => JSON.parse(x)).filter(x => !x.erreur);
for (const x of l) { const r = await (await fetch(base + '/ia/outil', { method: 'POST', headers: { 'content-type': 'application/json', 'x-eclaireur': '1' }, body: JSON.stringify({ nom: x.nom, args: x.args, qui: x.qui }) })).json(); if (r.erreur) { console.log(`${x.nom} : ${r.erreur}`); process.exitCode = 1; } else if (['montrer', 'proposer'].includes(x.nom)) console.log(r.texte); }
