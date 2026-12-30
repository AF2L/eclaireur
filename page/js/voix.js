// Écouter avec le Mac (app/Oreille.swift), parler avec la voix d'Ana (moteur/voix.py). Un seul bouton allume et coupe les deux ; éteints au départ.
import { nu, sansEcho } from './ordres.js';
import { ECRIT, nomme } from './appel.js';
const demander = (d, signal) => fetch('/api/voix', { method: 'POST', headers: { 'content-type': 'application/json', 'x-eclaireur': '1' }, body: JSON.stringify(d), signal });
/** Le fil vers l'application : elle seule ouvre le micro. */
const porte = window.webkit?.messageHandlers?.oreille;
export class Voix {
  constructor(surPhrase, surEtat) { this.surPhrase = surPhrase; this.surEtat = surEtat; this.active = false; this.sonore = false; this.enCours = ''; this.recent = ''; this.debit = 1; this.volume = 1; this.n = 0; this.mots = [ECRIT]; this.fini = -Infinity; this.dits = []; }
  /** Active ou coupe la voix. Rend null si tout va bien, sinon la raison. */
  async sonner(oui) {
    const essai = this.essai = (this.essai ?? 0) + 1; if (!oui) { this.sonore = false; this.taire(); return null; }
    this.ctx ??= new AudioContext(); this.ctx.resume();
    const r = await demander({}).then(r => r.json()).catch(() => ({ erreur: 'Éclaireur est fermé.' })); if (essai !== this.essai) return null; /* coupée pendant qu'elle se préparait */ if (r.erreur) return r.erreur;
    this.taux = r.taux; this.sonore = true; return null;
  }
  /** Fabrique d'avance les phrases du film : aucune attente quand leur tour vient. */
  preparer(textes) { if (this.sonore) demander({ avance: textes }).catch(() => {}); }
  /** Allume le micro. Il ne s'allume jamais sans un clic, et `couper` l'éteint vraiment. */
  activer() {
    if (this.active) return; if (!porte) { this.surEtat('sourde'); return; }
    this.active = true; const n = ++this.n; let vues = new Map(); // quand chaque phrase a commencé à s'écrire
    const ouvrir = () => porte.postMessage({ faire: 'allumer', n, mots: this.mots });
    window.oreille = ({ n: m, quoi, rang: i, texte: t, fin, pourquoi }) => {
      if (m !== n || !this.active || this.n !== n) return; // une écoute déjà coupée ne compte plus
      if (quoi === 'ecoute') { vues = new Map(); return this.surEtat('ecoute'); }
      if (quoi === 'fin') { setTimeout(() => { if (this.active && this.n === n) ouvrir(); }, 250); return; }
      if (quoi === 'refusee' || quoi === 'sourde') { this.couper(); return this.surEtat(quoi, pourquoi); }
      const ici = performance.now(); if (!vues.has(i)) vues.set(i, { quand: ici, tot: !fin }); const v = vues.get(i);
      // Commencée bien après la fin de sa phrase, c'est l'humain. Sinon, on retire ce que le micro a pu entendre d'elle.
      // La phrase d'avant compte aussi : la dictée l'écrit parfois quand Ana a déjà commencé la suivante.
      const proches = this.dits.filter(d => !d.fin || (v.tot ? v.quand - d.fin <= 1200 && ici - d.fin < 4000 : ici - d.fin < 2500)).reverse(), dit = proches[0]?.t ?? ''; let reste = t; if (!nomme(t) || proches.some(d => nomme(d.t))) for (const d of proches) if (reste) reste = sansEcho(reste, d.t); // « Ana, … » : elle ne s'appelle jamais elle-même
      if (reste) this.surPhrase(reste, fin, i, reste !== t, proches.length > 0);
      else if (fin && nomme(t) && !this.enCours && v.quand > this.fini && nu(t).split(' ').length <= 3 && nu(t).split(' ').at(-1) !== nu(dit).split(' ').at(-1)) this.surEtat('doute');
    };
    ouvrir();
  }
  /** Les mots à attendre (ordres, noms de dossiers) : le Mac les écrit mieux quand il les connaît. */
  apprendre(mots) { this.mots = [ECRIT, ...mots]; if (this.active) porte.postMessage({ faire: 'apprendre', mots: this.mots }); }
  /** La phrase qui vient de finir commençait par « Ana » : l'oreille retient la force de cette voix, pour la suivre dans le bruit. */
  reconnue() { if (this.active) porte.postMessage({ faire: 'reconnue' }); }
  /** Éteint le micro pour de bon : plus rien n'est écouté, et rien ne le relance. */
  couper() { this.active = false; this.n++; porte?.postMessage({ faire: 'couper' }); }
  get parle() { return this.sonore; }
  /** Dit une phrase ; la promesse se termine avec elle : vrai si elle a été dite en entier. */
  async dire(t) {
    t = String(t ?? '').replace(/ ?Dis « .*$/s, ''); /* « Dis « Ana, annule » » est écrit, jamais dit : le micro l'entendrait */ this.taire(); if (!t || !this.parle) return false;
    const ctx = this.ctx, coupe = this.coupe = new AbortController(), arret = new Promise(ok => coupe.signal.addEventListener('abort', () => ok(false))); this.enCours = this.recent = t; this.dits = [...this.dits.slice(-2), { t, fin: 0 }];
    const jouer = async () => {
      const r = await demander({ texte: t }, coupe.signal); if (!r.ok || !r.body) return false;
      const l = r.body.getReader(), sortie = ctx.createGain(); sortie.gain.value = this.volume; sortie.connect(ctx.destination); coupe.signal.addEventListener('abort', () => sortie.disconnect());
      let reste = new Uint8Array(0), quand = 0, dernier = null; const tout = [];
      for (;;) {
        const { done, value } = await l.read(); if (done) break;
        const b = new Uint8Array(reste.length + value.length); b.set(reste); b.set(value, reste.length); const n = b.length >> 1; reste = b.slice(n * 2); if (!n) continue;
        const s = new Int16Array(b.buffer, 0, n), x = ctx.createBuffer(1, n, this.taux), c = x.getChannelData(0); for (let i = 0; i < n; i++) c[i] = s[i] / 32768;
        if (this.debit !== 1) { tout.push(c); continue; }
        dernier = ctx.createBufferSource(); dernier.buffer = x; dernier.connect(sortie); quand = Math.max(quand, ctx.currentTime + .05); dernier.start(quand); quand += x.duration;
      }
      if (tout.length) return this.vite(tout, coupe.signal);
      if (!dernier) return false; await new Promise(ok => { const m = setTimeout(ok, Math.max(0, quand - ctx.currentTime) * 1000 + 1500); dernier.onended = () => { clearTimeout(m); ok(); }; }); return true; // si le son du Mac se bloque, le film continue
    };
    const ok = await Promise.race([jouer().catch(() => false), arret]);
    if (this.coupe === coupe) { this.coupe = null; this.enCours = ''; this.finir(); } return ok;
  }
  /** « Plus vite », « moins vite » : la phrase entière, sans changer le ton de la voix. */
  vite(morceaux, signal) {
    const n = morceaux.reduce((a, x) => a + x.length, 0), v = new DataView(new ArrayBuffer(44 + n * 2)); let o = 44; for (const m of morceaux) for (const x of m) { v.setInt16(o, x * 32767, true); o += 2; }
    [[0, 'RIFF'], [8, 'WAVEfmt '], [36, 'data']].forEach(([p, s]) => [...s].forEach((c, i) => v.setUint8(p + i, c.charCodeAt(0)))); for (const [p, x] of [[4, 36 + n * 2], [16, 16], [24, this.taux], [28, this.taux * 2], [40, n * 2]]) v.setUint32(p, x, true); for (const [p, x] of [[20, 1], [22, 1], [32, 2], [34, 16]]) v.setUint16(p, x, true);
    const u = URL.createObjectURL(new Blob([v.buffer], { type: 'audio/wav' })), a = new Audio(u); a.playbackRate = this.debit; a.volume = this.volume; signal.addEventListener('abort', () => a.pause());
    return new Promise(ok => { a.onended = () => ok(true); a.onerror = () => ok(false); a.play().catch(() => ok(false)); }).finally(() => URL.revokeObjectURL(u));
  }
  taire() { const c = this.coupe; this.coupe = null; this.enCours = ''; this.finir(); c?.abort(); }
  finir() { this.fini = performance.now(); for (const d of this.dits) d.fin ||= this.fini; }
}
