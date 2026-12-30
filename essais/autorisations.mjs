// L'écran des autorisations, dans la vraie fenêtre, avec un faux Mac (app/Pilote.swift, Factice) : aucune vraie fenêtre d'autorisation, ni les vrais réglages, ne s'ouvre pendant ces essais.
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { demandeAccords } from '../page/js/accords.js';
import { application, dodo } from './pilote.mjs';

const BASE = join(dirname(fileURLToPath(import.meta.url)), '..'), lignes = []; let rates = 0; const note = t => { lignes.push(t); console.log(t); };
const essai = async (nom, f) => { try { const r = await f(); note(`✔ ${nom}${r ?? ''}`); } catch (e) { rates++; note(`✖ ${nom}\n   ${String(e.stack).split('\n').slice(0, 5).join('\n   ')}`); } };
const atelier = realpathSync(mkdtempSync(join(tmpdir(), 'ecl-accords-'))), M = join(atelier, 'maison'); for (const d of ['Documents', 'Desktop', 'Downloads']) mkdirSync(join(M, d), { recursive: true }); process.on('exit', () => rmSync(atelier, { recursive: true, force: true }));
const VU = `({ la: !document.getElementById('accords').hidden, titre: document.querySelector('#accords h2')?.textContent ?? '', texte: document.getElementById('accords').innerText, boutons: [...document.querySelectorAll('#accords button')].map(b => b.textContent), ok: [...document.querySelectorAll('#accords li')].map(l => l.className === 'ok'), micro: eclaireur.voix.active, dit: document.getElementById('dit').textContent })`;
async function ouvrir(d, met, env = {}) {
  const n = await application({ seule: true, env: { ECLAIREUR_DONNEES: join(atelier, d), ECLAIREUR_MAISON: M, ECLAIREUR_ACCORDS: JSON.stringify(met), ...env } }); await n.taille(1400, 860); await n.attendrePret();
  const vu = () => n.js(VU), voir = async (c, quoi, ms = 8000) => { const t = Date.now(); for (let e; ;) { e = await vu(); if (await c(e)) return e; if (Date.now() - t > ms) throw new Error(`jamais vu : ${quoi}\n${JSON.stringify(e)}`); await dodo(60); } };
  // Un vrai clic de souris sur le bouton qui porte ce texte, visible à l'écran et non recouvert.
  const cliquer = async t => { const p = await n.js(`(() => { const b = [...document.querySelectorAll('#accords button')].find(b => b.textContent === ${JSON.stringify(t)}); if (!b) return null; const r = b.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return document.elementFromPoint(x, y) === b ? [x, y] : null; })()`); assert.ok(p, `le bouton « ${t} » se clique`); await n.clic(...p); };
  return { ...n, vu, voir, cliquer, met: m => n.faire('accords', { met: m }), journal: () => n.faire('accords'), dire: p => n.js(`(eclaireur.entendre(${JSON.stringify(p)}), 1)`) };
}
const RIEN = { micro: 'demander', disque: false }, TOUT = { micro: 'oui', disque: true };

let a = await ouvrir('un', RIEN);
await essai('premier lancement : l’écran s’ouvre seul, et rien n’est demandé au Mac avant un clic', async () => { const e = await a.voir(e => e.la, 'l’écran'); assert.match(e.titre, /^Deux accords/); assert.deepEqual(e.ok, [false, false]); await dodo(2200); assert.deepEqual(await a.journal(), []); assert.equal((await a.vu()).micro, false); });
await essai('« Tout autoriser » : le micro d’abord, les réglages du disque seulement après la réponse', async () => { await a.cliquer('Tout autoriser'); await a.voir(async () => (await a.journal()).length >= 3, 'les deux demandes'); assert.deepEqual(await a.journal(), ['micro ?', 'micro : oui', 'réglages Privacy_AllFiles']); const e = await a.voir(e => e.ok[0], 'le micro accordé'); assert.match(e.titre, /^Encore un accord/); });
await essai('donner l’accord au micro ne l’allume pas', async () => { await dodo(500); const e = await a.vu(); assert.equal(e.micro, false); assert.equal(await a.js(`document.getElementById('voix').textContent`), 'Allumer micro et voix'); });
await essai('l’accès allumé dans les réglages : l’écran le voit seul, puis « Commencer » montre les disques', async () => { await a.met({ disque: true }); const e = await a.voir(e => /^Tout est accordé/.test(e.titre), 'tout est accordé'); assert.deepEqual(e.ok, [true, true]); assert.deepEqual(e.boutons, ['Commencer']); await a.cliquer('Commencer'); const f = await a.voir(e => !e.la, 'l’écran fermé'); assert.match(f.dit, /^Il te reste/); });
await a.fermer(); a = await ouvrir('un', TOUT);
await essai('au lancement suivant, tout accordé : rien ne s’affiche', async () => { await a.voir(e => /^Il te reste/.test(e.dit), 'les disques'); await dodo(600); assert.equal((await a.vu()).la, false); });
await a.fermer();

a = await ouvrir('deux', { ...RIEN, reponse: 'non' });
await essai('micro refusé : c’est écrit, et le bouton mène à la bonne page des réglages', async () => { await a.voir(e => e.la, 'l’écran'); await a.cliquer('Autoriser'); const e = await a.voir(e => /Refusé/.test(e.texte), 'le refus'); assert.equal(e.ok[0], false); await a.cliquer('Ouvrir les réglages'); await a.voir(async () => (await a.journal()).includes('réglages Privacy_Microphone'), 'la page Micro'); await a.met({ micro: 'oui' }); await a.voir(e => e.ok[0], 'le micro rallumé'); });
await essai('seulement les trois dossiers : ceux qui restent fermés sont nommés, puis « En partie »', async () => { await a.met({ fermes: ['Documents'] }); await a.cliquer('Seulement Bureau, Documents et Téléchargements'); await a.voir(e => /Fermé : Documents/.test(e.texte), 'le dossier fermé'); await a.met({ fermes: [] }); const e = await a.voir(e => /En partie/.test(e.texte), 'les trois dossiers'); assert.equal(e.ok[1], false); });
await essai('« Continuer comme ça » ferme l’écran', async () => { await a.cliquer('Continuer comme ça'); await a.voir(e => !e.la, 'l’écran fermé'); });
await a.fermer(); a = await ouvrir('deux', { micro: 'oui', disque: false });
await essai('au lancement suivant, il ne revient pas tout seul', async () => { await a.voir(e => /^Il te reste/.test(e.dit), 'les disques'); await dodo(600); assert.equal((await a.vu()).la, false); });
await essai('« autorisations », dit à la voix, le rouvre ; « ferme » le referme ; une autre demande passe', async () => {
  for (const p of ['autorisations', 'ouvre les autorisations', 'montre-moi les autorisations', 'donne toutes les autorisations', 'l’écran des autorisations']) assert.equal(demandeAccords(p), true, p); for (const p of ['cherche autorisation de sortie', 'ouvre autorisation parentale', 'mes disques', 'je n’ai pas d’autorisation']) assert.equal(demandeAccords(p), false, p);
  await a.dire('ouvre les autorisations'); await a.voir(e => e.la, 'l’écran rouvert'); await a.dire('ferme'); await a.voir(e => !e.la, 'l’écran refermé'); await a.dire('autorisations'); await a.voir(e => e.la, 'l’écran rouvert'); await a.dire('va dans Documents'); await a.voir(async e => !e.la && /Documents/.test(await a.js(`document.getElementById('bande').textContent`)), 'Documents'); });
await essai('« tout autoriser », dit à la voix, ouvre les réglages', async () => { await a.dire('autorisations'); await a.voir(e => e.la, 'l’écran'); const avant = (await a.journal()).length; await a.dire('tout autoriser'); await a.voir(async () => (await a.journal()).slice(avant).includes('réglages Privacy_AllFiles'), 'les réglages'); await a.touche('Escape'); await a.voir(e => !e.la, 'Échap le ferme'); });
await essai('le menu « Autorisations… » du Mac le rouvre', async () => { assert.equal(await a.faire('menu', { titre: 'Autorisations…' }), true); await a.voir(e => e.la, 'l’écran'); });
await essai('micro allumé : son bouton reste visible sur cet écran, et se clique', async () => { await a.js(`(document.getElementById('voix').click(), 1)`); await a.voir(e => e.micro, 'le micro'); await dodo(300); assert.equal(await a.js(`(() => { const b = document.getElementById('voix'), r = b.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b; })()`), true); await a.js(`(document.getElementById('voix').click(), 1)`); await a.voir(e => !e.micro, 'le micro coupé'); });
await essai('petite fenêtre : tout tient, rien ne se chevauche, chaque bouton se clique', async () => { for (const met of [{ ...RIEN, fermes: [] }, { micro: 'non', disque: false, fermes: ['Bureau', 'Documents', 'Téléchargements'] }, TOUT]) for (const [w, h] of [[760, 520], [1000, 640], [1728, 1050]]) { await a.met(met); await a.taille(w, h); await dodo(1100);
  assert.deepEqual(await a.js(`(() => { const z = document.getElementById('accords'), pb = []; if (z.scrollHeight > z.clientHeight + 1) pb.push('déborde de ' + (z.scrollHeight - z.clientHeight)); const l = [...z.querySelectorAll('h2, header p, h3, li p, .faire b, button')].filter(e => e.textContent && e.getBoundingClientRect().height); for (const e of l) { const r = e.getBoundingClientRect(); if (r.x < 0 || r.right > innerWidth + 1 || r.y < 0 || r.bottom > innerHeight + 1) pb.push('sort : ' + e.textContent); for (const f of l) { const s = f.getBoundingClientRect(); if (e !== f && r.x < s.right - 1 && s.x < r.right - 1 && r.y < s.bottom - 1 && s.y < r.bottom - 1) pb.push(e.textContent + ' / ' + f.textContent); } } return pb; })()`), [], `${w}×${h} ${JSON.stringify(met)}`); } });
assert.deepEqual(a.erreurs, []); await a.fermer();

const temoin = join(atelier, 'rouvert.txt'), ouvreur = join(atelier, 'ouvreur.sh'); writeFileSync(ouvreur, `#!/bin/sh\necho "$1" > "${temoin}"\n`); chmodSync(ouvreur, 0o755);
a = await ouvrir('trois', { micro: 'oui', disque: false }, { ECLAIREUR_OUVRIR: ouvreur });
await essai('« Relancer Éclaireur » attend la vraie fermeture, puis rouvre la même application', async () => { const e = await a.voir(e => e.la, 'l’écran'); assert.ok(!e.boutons.includes('Relancer Éclaireur'), 'pas avant d’avoir ouvert les réglages'); await a.cliquer('Ouvrir les réglages'); await a.voir(e => e.boutons.includes('Relancer Éclaireur'), 'le bouton'); await dodo(300); assert.equal(existsSync(temoin), false); await a.cliquer('Relancer Éclaireur').catch(() => {}); await Promise.race([a.sortie, dodo(8000).then(() => { throw new Error('elle ne s’est pas fermée'); })]); for (let i = 0; i < 60 && !existsSync(temoin); i++) await dodo(50); assert.match(readFileSync(temoin, 'utf8'), /claireur essai\.app\n$/); });
a.p.kill();

writeFileSync(join(BASE, 'donnees/essais/autorisations.txt'), lignes.join('\n') + '\n'); console.log(rates ? `${rates} raté${rates > 1 ? 's' : ''}` : 'Tout est bon'); process.exit(rates ? 1 : 0);
