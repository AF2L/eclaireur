// Porte en ligne de commande pour une IA qui a un terminal (Claude Code, par exemple).
//   node moteur/ia.mjs [--qui Nom] <outil> '<json>'     ou  … <outil> - < fichier.json
//   node moteur/ia.mjs attendre                         rend la main dès que l'humain parle
//   node moteur/ia.mjs aide                             liste les outils
import { readFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const args = process.argv.slice(2), port = process.env.ECLAIREUR_PORT ?? 4785, base = `http://127.0.0.1:${port}`;
let qui = 'Claude'; if (args[0] === '--qui') [, qui] = args.splice(0, 2);
const [outil, brut] = args;
const appeler = async (nom, a) => { const r = await fetch(base + '/ia/outil', { method: 'POST', headers: { 'content-type': 'application/json', 'x-eclaireur': '1' }, body: JSON.stringify({ nom, args: a, qui }) }); return r.json(); };
try {
  if (!outil || outil === 'aide') for (const d of await (await fetch(base + '/ia/outils')).json()) console.log(`## ${d.name}\n${d.description}\nParamètres : ${JSON.stringify(d.inputSchema)}\n`);
  else if (outil === 'attendre') { for (;;) { const r = await appeler('ecouter', { secondes: 50 }); if (r.erreur) throw new Error(r.erreur); if (!r.texte.startsWith('Rien de nouveau')) { console.log(r.texte); break; } } }
  else {
    const a = brut === '-' ? readFileSync(0, 'utf8') : brut ?? '{}', r = await appeler(outil, JSON.parse(a));
    if (r.erreur) { console.log('ERREUR : ' + r.erreur); process.exitCode = 1; } else { console.log(r.texte); if (r.image) { const c = join(tmpdir(), `eclaireur-${String(JSON.parse(a).fichier).replace(/\W/g, '')}-p${JSON.parse(a).page ?? 1}.jpg`); copyFileSync(r.image, c); console.log('Image à regarder : ' + c); } }
  }
} catch (e) { console.log(/fetch failed/.test(e.message) ? 'ERREUR : Éclaireur n’est pas ouvert. Ouvre l’application Éclaireur.' : 'ERREUR : ' + e.message); process.exitCode = 1; }
