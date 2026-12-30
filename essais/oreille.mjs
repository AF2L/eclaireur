// L'oreille du Mac : des phrases enregistrées entrent dans la version d'essai comme par un micro, et doivent devenir le bon ordre. Le vrai micro n'est jamais ouvert.
// Trois voix naturelles (Pocket TTS), chacune dans sa fenêtre. « mesure » dit aussi le temps de réponse et ce qui a été mal écrit.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { application, dodo } from './pilote.mjs';
import { son, sons } from './sons.mjs';
import { comprendre, comprendreTri } from '../page/js/ordres.js';
const un = { etape: 'un', idees: [{}, {}, {}], n: 3, fichier: 'f' }, pa = { etape: 'paquets', paquets: [{ n: 1, nom: 'Voiture' }, { n: 2, nom: 'École' }, { n: 3, nom: 'Impôts' }] }, tri = (c, f) => t => comprendreTri(t, c)?.faire === f;
const PHRASES = [
  ['Range mes fichiers', t => comprendre(t)?.ordre === 'trier'], ['Oui', tri(pa, 'tout')], ['Oui sauf le deux', tri(pa, 'tout')], ['Un par un', tri(pa, 'suite')], ['Passe', tri(un, 'passe')], ['À la corbeille', tri(un, 'corbeille')],
  ['Dans Voiture', t => /voiture/i.test(comprendreTri(t, un)?.nom ?? '')], ['Le deux', t => comprendre(t, { numeros: 5 })?.n === 2], ['Annule', t => comprendre(t)?.ordre === 'annuler'], ["J'ai fini", tri(un, 'finir')],
  ['Stop', t => comprendre(t)?.ordre === 'pause'], ['Continue', t => comprendre(t)?.ordre === 'reprise'], ['Reviens', t => comprendre(t)?.ordre === 'precedent'], ['Plus grand', t => comprendre(t)?.ordre === 'grand'], ['La suite', t => comprendre(t)?.ordre === 'suivant'],
  ['Montre la facture du garage', t => /^montre la facture du garage$/i.test(t)], ["Est-ce que l'assurance va payer la fuite de la cuisine", t => /assurance.*fuite.*cuisine/i.test(t) && !comprendre(t)],
];
const VOIX = (process.argv.find(x => x.startsWith('voix='))?.slice(5) ?? 'estelle,jean,charles').split(','), sans = process.argv.includes('sans-mots');
sons(VOIX.flatMap(v => PHRASES.map(([p]) => [v, p])));
async function passer(voix) {
  const d = mkdtempSync(join(tmpdir(), 'ecl-or-')), n = await application({ seule: true, env: { ECLAIREUR_DONNEES: d } }); await n.attendrePret(); await dodo(400); if (sans) await n.js('(eclaireur.voix.mots = [], eclaireur.voix.apprendre = () => {}, 1)');
  await n.js(`(eclaireur.voix.sonner = async () => null, eclaireur.voix.surPhrase = (t, fin) => (window.dits ??= []).push([t, fin, Date.now()]), eclaireur.voix.activer(), 1)`); await dodo(1200); const r = [];
  for (const [i, [p, bon]] of PHRASES.entries()) {
    const f = son(voix, p), duree = +/estimated duration: ([\d.]+)/.exec(execFileSync('/usr/bin/afinfo', [f], { encoding: 'utf8' }))[1] * 1000; await n.js('(window.dits = [], 1)'); await n.son(f); const fin = Date.now() + duree; let l; do { await dodo(60); l = (await n.js('window.dits')).filter(x => x[1]); } while (!l.length && Date.now() < fin + 4000); await dodo(250); l = (await n.js('window.dits')).filter(x => x[1]);
    r.push({ voix, p, dit: l.map(x => x[0]).join(' | '), ok: l.length === 1 && !!bon(l[0][0]), ms: l.length ? l[0][2] - fin : null });
  }
  const e = n.erreurs.slice(); await n.fermer(); rmSync(d, { recursive: true, force: true }); return { r, e };
}
const l = await Promise.all(VOIX.map(passer)), r = l.flatMap(x => x.r), bons = r.filter(x => x.ok).length, t = r.filter(x => x.ms !== null).map(x => x.ms).sort((a, b) => a - b);
for (const x of r) if (!x.ok) console.log(`mal compris (${x.voix}) : « ${x.p} » écrit « ${x.dit} »`);
console.log(`${bons} phrases comprises sur ${r.length}. Réponse après la fin de la phrase : ${(t[t.length >> 1] / 1000).toFixed(1)} s d’habitude, ${(t.at(-1) / 1000).toFixed(1)} s au plus.`);
const erreurs = l.flatMap(x => x.e); if (erreurs.length) console.log(erreurs); process.exit(bons / r.length >= .85 && !erreurs.length ? 0 : 1);
