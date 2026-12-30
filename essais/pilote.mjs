// Conduit la version d'essai de l'application (app/Pilote.swift) avec de vrais gestes de souris et de clavier, dans sa vraie fenêtre posée hors de vue.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
/** Un micro de théâtre : « souffler('stop') » dans la page vaut une phrase dite. Il tient la place de l'application (app/Oreille.swift), tout le reste du chemin est le vrai. */
export const MICRO = `(() => { const vrai = window.webkit?.messageHandlers?.oreille, porte = { postMessage(d) { if (d.faire === 'allumer') { window.micro = { n: d.n, mots: d.mots, ouvert: true, silence() { if (this.ouvert) { this.ouvert = false; window.oreille({ n: this.n, quoi: 'fin' }); } }, refuser() { this.ouvert = false; window.oreille({ n: this.n, quoi: 'refusee' }); } }; const m = window.micro; setTimeout(() => { if (m.ouvert) { window.allumages = (window.allumages ?? 0) + 1; window.oreille({ n: m.n, quoi: 'ecoute' }); } }, 10); } else if (d.faire === 'couper') { if (window.micro) window.micro.ouvert = false; } else if (window.micro) window.micro.mots = d.mots; } }; if (vrai) { vrai.postMessage = porte.postMessage; window.garde = vrai; /* sans cela, le ménage de la mémoire oubliait le faux micro */ } else window.webkit = { messageHandlers: { oreille: porte } }; window.souffler = (t, fin = true, i = window.rang = (window.rang ?? -1) + 1) => window.oreille({ n: window.micro.n, quoi: 'phrase', rang: i, texte: t, fin }); })();`;
export const dodo = ms => new Promise(r => setTimeout(r, ms));
/** Un écran relié au moteur de l'essai, à la taille voulue. */
export async function ouvrir({ w = 1512, h = 900, reduit = false } = {}) {
  const n = await application(); await n.taille(w, h);
  if (reduit) await n.avant(`(() => { const m = matchMedia.bind(window); window.matchMedia = q => /reduced-motion/.test(q) ? { matches: true, addEventListener() {} } : m(q); })()`); return n;
}

// ---- la vraie fenêtre ----
export const APPLICATION = process.env.ECLAIREUR_ESSAI ?? '';
const TOUCHES = { Escape: ['\u001b', 53], Enter: ['\r', 36], ' ': [' ', 49], Backspace: ['\u007f', 51], ArrowLeft: ['\uf702', 123], ArrowRight: ['\uf703', 124], ArrowDown: ['\uf701', 125], ArrowUp: ['\uf700', 126], '+': ['+', 24], '=': ['=', 24], '-': ['-', 27], Tab: ['\t', 48] };
/** Ouvre la version d'essai, loin de l'écran. `seule` : elle lance son propre moteur, comme chez l'humain ; sinon l'essai donne l'adresse. */
export async function application({ seule = false, env = {} } = {}) {
  if (!existsSync(APPLICATION)) throw new Error('fabrique d’abord la version d’essai : ./essais/lancer.sh application');
  // Jamais les vraies données de l'humain : sans dossier donné, un dossier jetable, où l'écran des autorisations est déjà passé.
  if (!env.ECLAIREUR_DONNEES) { const d = mkdtempSync(join(tmpdir(), 'ecl-fen-')); writeFileSync(join(d, 'autorisations.json'), '{"vu":true,"dossiers":false}'); env = { ...env, ECLAIREUR_DONNEES: d }; process.on('exit', () => rmSync(d, { recursive: true, force: true })); }
  const p = spawn(join(APPLICATION, 'Contents/MacOS/Eclaireur'), [], { stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, ...(seule ? {} : { ECLAIREUR_SANS_MOTEUR: '1' }), ...env } }); process.on('exit', () => { try { p.kill(); } catch {} });
  const attente = new Map(), erreurs = [], moteur = [], suites = []; let n = 0, pret; const la = new Promise(ok => { pret = ok; }), sortie = new Promise(ok => p.on('exit', ok)); p.stdin.on('error', () => {});
  createInterface({ input: p.stdout }).on('line', l => { const m = JSON.parse(l); if (m.pilote) return pret(); if (m.moteur) { moteur.push(m.moteur); return suites.forEach(f => f(m.moteur)); } if (m.probleme) return erreurs.push(m.probleme); if (m.arret) return erreurs.push('arrêt : ' + m.arret); const a = attente.get(m.id); attente.delete(m.id); m.erreur ? a?.ko(new Error(m.erreur)) : a?.ok(m.r); });
  const faire = (faire, d = {}) => new Promise((ok, ko) => { const id = ++n; attente.set(id, { ok, ko }); setTimeout(() => { if (attente.delete(id)) ko(new Error(faire + ' : pas de réponse en 20 s')); }, 20000).unref(); p.stdin.write(JSON.stringify({ id, faire, ...d }) + '\n'); });
  await Promise.race([la, sortie.then(() => { throw new Error('l’application s’est fermée'); })]);
  const js = async e => JSON.parse(await faire('js', { js: e })), souris = (k, x, y) => faire(k, { x, y }), attendrePret = async () => { for (let i = 0; i < 250; i++) { await dodo(80); if (await js('document.documentElement?.dataset.pret || 0').catch(() => 0)) return; } throw new Error('page jamais prête'); };
  return {
    js, erreurs, moteur, p, sortie, faire, attendrePret, surMoteur: f => suites.push(f), taille: (w, h) => faire('taille', { w, h }), son: f => faire('son', { fichier: f }),
    /** Un morceau de code posé avant le chargement de la page. */
    avant: js => faire('avant', { js }),
    aller: async url => { await js('delete document.documentElement.dataset.pret').catch(() => {}); await faire('aller', { url }); // sans quoi l'ancienne page passerait pour la nouvelle
      await dodo(150); await attendrePret(); }, bouger: (x, y) => souris('mouseMoved', x, y),
    clic: async (x, y) => { await souris('mouseMoved', x, y); await souris('mousePressed', x, y); await dodo(40); await souris('mouseReleased', x, y); },
    glisser: async (pts, pause = 16, avantLacher = null) => { await souris('mouseMoved', ...pts[0]); await souris('mousePressed', ...pts[0]); for (let i = 1; i < pts.length; i++) for (let k = 1; k <= 14; k++) { await souris('mouseTenu', pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k / 14, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k / 14); await dodo(pause); } await dodo(220); if (avantLacher) await avantLacher(); await souris('mouseReleased', ...pts.at(-1)); },
    molette: (x, y, dy) => faire('molette', { x, y, dy }), touche: k => { const [lettre, code] = TOUCHES[k] ?? [k, 0]; return faire('touche', { lettre, code }); }, photo: f => faire('photo', { ou: f }),
    fermer: async () => { await faire('fermer').catch(() => {}); await Promise.race([sortie, dodo(6000)]); p.kill(); },
  };
}
