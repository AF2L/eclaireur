// La toile : pièces, feuilles et documents dessinés sur une seule surface, pour qu'une feuille devienne une page sans coupure.
import { meilleure, charger, surArrivee, taille } from './images.js';

const PAPIER = '#fdfcf8', POLICE = '"Schibsted Grotesk",sans-serif', ECART = .035;
// Une pièce, une couleur : pétrole, terre cuite, prune, sapin, indigo, caramel, lie-de-vin, acier, violet, lagon, mousse, ardoise.
const TEINTES = [[.43, .078, 208], [.48, .118, 33], [.42, .1, 325], [.44, .082, 158], [.43, .105, 266], [.52, .1, 66], [.42, .115, 8], [.48, .06, 238], [.44, .115, 298], [.49, .082, 185], [.48, .08, 132], [.41, .025, 255]];
/** « fond » assombrit la couleur pour laisser la page blanche dominer. */
export const teinte = (i, fond = 1) => { const [l, c, h] = TEINTES[i % 12]; return `oklch(${(l * fond).toFixed(3)} ${(c * (fond < 1 ? .72 : 1)).toFixed(3)} ${h})`; };
export const NUIT = 'oklch(.215 .022 220)';
const borne = (v, a, b) => Math.max(a, Math.min(b, v));
const doux = t => t * t * t * (t * (t * 6 - 15) + 10);

/** Ressort sans rebond : on peut changer de but en route, le mouvement reste continu. */
function ressort(o, k, but, w, dt, eps) {
  const v = 'v' + k, d = o[k] - but, vv = o[v] ?? 0;
  if (d === 0 && vv === 0) return false;
  const e = Math.exp(-w * dt), t = (vv + w * d) * dt;
  o[k] = but + (d + t) * e; o[v] = (vv - w * t) * e;
  if (Math.abs(o[k] - but) < eps && Math.abs(o[v]) < eps * 8) { o[k] = but; o[v] = 0; }
  return true;
}
/** Trajet de caméra qui recule pour aller loin puis se rapproche (van Wijk et Nuij, 2003). */
function trajet([x0, y0, w0], [x1, y1, w1], rho = 1.05) {
  const dx = x1 - x0, dy = y1 - y0, d2 = dx * dx + dy * dy, r2 = rho * rho;
  if (d2 < 1e-7) { const S = Math.log(w1 / w0) / rho; return { S: Math.abs(S), en: t => [x0 + t * dx, y0 + t * dy, w0 * Math.exp(rho * t * S)] }; }
  const d1 = Math.sqrt(d2), b0 = (w1 * w1 - w0 * w0 + r2 * r2 * d2) / (2 * w0 * r2 * d1), b1 = (w1 * w1 - w0 * w0 - r2 * r2 * d2) / (2 * w1 * r2 * d1);
  const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), S = (Math.log(Math.sqrt(b1 * b1 + 1) - b1) - r0) / rho;
  return { S, en: t => { const s = t * S, u = w0 / (r2 * d1) * (Math.cosh(r0) * Math.tanh(rho * s + r0) - Math.sinh(r0)); return [x0 + u * dx, y0 + u * dy, w0 * Math.cosh(r0) / Math.cosh(rho * s + r0)]; } };
}
/** Plan de maison : des rectangles proches du carré qui remplissent tout l'écran. */
function plan(items, x, y, w, h) {
  const total = items.reduce((a, i) => a + i.poids, 0), s = [], l = items.map(i => ({ ...i, s: i.poids / total * w * h })).sort((a, b) => b.s - a.s);
  while (l.length) {
    const c = Math.min(w, h), pire = r => { const t = r.reduce((a, i) => a + i.s, 0); return Math.max(...r.map(i => Math.max(c * c * i.s / (t * t), t * t / (c * c * i.s)))); };
    let r = [l.shift()]; while (l.length && pire([...r, l[0]]) <= pire(r)) r.push(l.shift());
    const e = r.reduce((a, i) => a + i.s, 0) / c; let p = 0;
    for (const i of r) { const q = i.s / e; s.push(w >= h ? { ...i, x, y: y + p, w: e, h: q } : { ...i, x: x + p, y, w: q, h: e }); p += q; }
    if (w >= h) { x += e; w -= e; } else { y += e; h -= e; }
  }
  return s;
}
/** Range n feuilles dans un rectangle, aussi grandes que possible. */
function grille(n, w, h, forme, plafond, plancher = 0) {
  let m = { cw: 0 };
  for (let c = 1; c <= n; c++) { const l = Math.ceil(n / c), cw = Math.min(plafond, w / c, (h / l - forme.b) / forme.k); if (cw > m.cw) m = { cw, c, l }; }
  if (m.cw < plancher || !m.cw) { const c = Math.max(1, Math.floor(w / Math.max(plancher, 14))), cw = Math.min(plafond, w / c); m = { cw, c, l: Math.ceil(n / c), deborde: true }; }
  m.ch = m.cw * forme.k + forme.b; return m;
}

export class Vue {
  constructor(toile, f, pages, region, fond) {
    Object.assign(this, { toile, f, fond, a: 0, R: { ...region }, but: { ...region }, traits: [], avance: 0, spot: 0, butSpot: 0, voyage: null, cadre: false });
    this.formes = pages.map(p => p.h / p.w); this.hauts = []; let y = 0; for (const r of this.formes) { this.hauts.push(y); y += r + ECART; } this.total = y - ECART;
    this.cam = { x: .5, y: this.formes[0] / 2, s: 300 };
  }
  /** Largeur confortable pour lire une page entière. */
  get base() { const b = this.but, r = this.formes[0]; return Math.min(b.w * .92, r > 1.05 ? b.h * 1.06 : b.h * .94 / r); }
  union(traits) { let a = 1, b = 0, c = 1e9, d = 0; for (const t of traits) { const y = this.hauts[t.p] + t.y * this.formes[t.p], h = t.h * this.formes[t.p]; a = Math.min(a, t.x); b = Math.max(b, t.x + t.w); c = Math.min(c, y); d = Math.max(d, y + h); } return { x: a, y: c, w: b - a, h: d - c, l: Math.max(.004, ...traits.map(t => t.h * this.formes[t.p])) }; }
  caler(c) {
    const b = this.but, s = borne(c.s, Math.min(this.base, 240), b.w * (this.cadre ? 40 : 4)), dx = b.w / 2 / s, x = dx >= .5 ? .5 : borne(c.x, dx - .03, 1.03 - dx), dy = b.h / 2 / s, m = .03;
    return { s, x, y: 2 * dy >= this.total + 2 * m ? this.total / 2 : borne(c.y, dy - m, this.total + m - dy) };
  }
  /** Où se placer pour lire un passage de loin : lettres hautes, passage entier à l'écran. */
  cadrer(traits, hauteur = 35) {
    const u = this.union(traits), b = this.but, s = borne(hauteur / u.l, this.base * (this.cadre ? .3 : 1), Math.max(this.base, Math.min(b.w * .9 / Math.max(u.w, .25), b.h * .62 / u.h, b.w * 2.6)));
    return this.caler({ s, x: u.x + u.w / 2, y: u.y + u.h / 2 + b.h * (this.cadre ? 0 : .05) / s });
  }
  entier() { return this.caler({ s: this.base, x: .5, y: 0 }); }
  aller(c, { duree, libre = false, droit = false } = {}) {
    c = this.caler(c); this.voyage?.fin(false); this.cible = c;
    const b = this.but, t = trajet([this.cam.x, this.cam.y, b.w / this.cam.s], [c.x, c.y, b.w / c.s], droit ? .35 : 1.05), d = this.toile.calme ? 0 : duree ?? borne(t.S * .62, .75, 3.8);
    this.derniereDuree = d;
    return new Promise(ok => { this.voyage = { t: 0, d, en: k => { const [x, y, w] = t.en(k); this.cam = { x, y, s: this.but.w / w }; }, libre, fin: v => { this.voyage = null; ok(v); } }; if (!d) { this.cam = { ...c }; this.voyage.fin(true); } this.toile.reveiller(); });
  }
  /** Défilement régulier jusqu'à la fin du document. */
  defiler(secondes) { const s = this.base, c0 = this.caler({ ...this.cam, s, x: .5 }), fin = this.caler({ s, x: .5, y: 1e9 }); this.voyage?.fin(false); this.cible = null; return new Promise(ok => { this.voyage = { t: 0, d: Math.max(.01, secondes), lineaire: true, en: k => { this.cam = { s, x: .5, y: c0.y + (fin.y - c0.y) * k }; }, fin: v => { this.voyage = null; ok(v); } }; this.toile.reveiller(); }); }
  surligner(traits) { this.traits = traits; this.avance = this.toile.calme ? 1 : 0; this.butSpot = 1; this.toile.reveiller(); }
  effacer() { this.butSpot = 0; this.avance = Math.min(this.avance, 1); this.efface = true; this.toile.reveiller(); }
  /** Rectangle d'une page à l'écran. */
  rect(p) { const { x, y, s } = this.cam, R = this.R; return { x: R.x + R.w / 2 + (0 - x) * s, y: R.y + R.h / 2 + (this.hauts[p] - y) * s, w: s, h: this.formes[p] * s }; }
  pageAuCentre() { let p = 0; while (p < this.hauts.length - 1 && this.hauts[p + 1] <= this.cam.y) p++; return p; }
  visible() { const p = this.pageAuCentre(), r = this.formes[p], m = this.but.h / 2 / this.cam.s; return { p, y0: borne((this.cam.y - m - this.hauts[p]) / r, 0, 1), y1: borne((this.cam.y + m - this.hauts[p]) / r, 0, 1) }; }
  bouger(dt, dtFilm) {
    let b = false; for (const k of 'xywh') b = ressort(this.R, k, this.but[k], 7.5, dt, .1) || b;
    b = ressort(this, 'a', 1, 9, dt, .003) || b; b = ressort(this, 'spot', this.butSpot, 7, dt, .003) || b;
    if (this.efface && this.spot < .02) { this.traits = []; this.efface = false; }
    if (this.traits.length && this.avance < 1) { this.avance = Math.min(1, this.avance + dt / borne(this.traits.length * .32, .35, 1.1)); b = true; }
    const v = this.voyage; if (v) { b = true; v.t += v.libre ? dt : dtFilm; const k = Math.min(1, v.t / v.d); v.en(v.lineaire ? k : doux(k)); if (k >= 1) v.fin(true); }
    return b;
  }
  dessiner(c, dpr) {
    const R = this.R, vite = !!this.voyage; c.save(); c.beginPath(); this.cadre ? c.roundRect(R.x, R.y, R.w, R.h, 5) : c.rect(R.x, R.y, R.w, R.h); c.clip();
    if (!this.cadre) { c.globalAlpha = this.a; c.fillStyle = this.fond; c.fillRect(R.x, R.y, R.w, R.h); c.globalAlpha = 1; } else c.globalAlpha = this.a;
    for (let p = 0; p < this.formes.length; p++) {
      const r = this.rect(p); if (r.y + r.h < R.y - 1) continue; if (r.y > R.y + R.h) { if (!vite || r.y > R.y + R.h * 2.5) break; meilleure(this.f, p, Math.min(r.w * dpr, 1000)); continue; }
      const i = meilleure(this.f, p, vite && r.w * dpr > 1000 && !this.pretes?.has(p) ? 1000 : r.w * dpr);
      c.fillStyle = PAPIER; if (!this.f.photo) c.fillRect(r.x, r.y, r.w, r.h); if (i) c.drawImage(i, r.x, r.y, r.w, r.h);
    }
    if (this.traits.length && this.avance > 0) {
      const tout = this.traits.reduce((a, t) => a + t.w, 0); let reste = this.avance * tout;
      c.save(); c.globalCompositeOperation = 'multiply'; c.fillStyle = '#ffe04d'; c.globalAlpha = (this.efface ? this.spot : 1) * this.a;
      for (const t of this.traits) { if (reste <= 0) break; const r = this.rect(t.p), k = Math.min(1, reste / t.w), h = t.h * r.h, m = h * .12; c.beginPath(); c.roundRect(r.x + t.x * r.w - m * 1.6, r.y + t.y * r.h - m, t.w * k * r.w + m * 3.2, h + 2 * m, m * 1.4); c.fill(); reste -= t.w; }
      c.restore();
    }
    if (this.spot > .003 && this.traits.length && !this.cadre) {
      const u = this.union(this.traits), r = this.rect(0), s = r.w, m = u.l * s * .9, n = u.l * s * .3; // s'arrête entre deux lignes
      c.fillStyle = `rgba(9,20,25,${(.46 * this.spot).toFixed(3)})`; c.beginPath(); c.rect(R.x, R.y, R.w, R.h); c.roundRect(r.x + u.x * s - m, r.y + u.y * s - n, u.w * s + 2 * m, u.h * s + 2 * n, 12); c.fill('evenodd');
    }
    c.restore();
  }
}

export class Toile {
  constructor(canvas) {
    this.c = canvas; this.x = canvas.getContext('2d', { alpha: false }); this.pieces = new Map(); this.feuilles = new Map(); this.vues = new Map();
    this.mode = { quoi: 'maison' }; this.voile = 0; this.butVoile = 0; this.leg = 0; this.defile = 0; this.calme = matchMedia('(prefers-reduced-motion:reduce)').matches; this.actif = new Map(); this.mesures = []; this.surTic = () => 0;
    surArrivee(() => this.reveiller()); matchMedia('(prefers-reduced-motion:reduce)').addEventListener('change', e => { this.calme = e.matches; });
    new ResizeObserver(() => this.taille()).observe(document.documentElement); this.taille();
  }
  taille() {
    this.dpr = Math.min(2, devicePixelRatio || 1); this.W = innerWidth; this.H = innerHeight; this.h = this.H - document.getElementById('bande').offsetHeight;
    this.c.width = Math.round(this.W * this.dpr); this.c.height = Math.round(this.H * this.dpr); this.disposer(true); this.surTaille?.(); this.reveiller();
  }
  get entiere() { return { x: 0, y: 0, w: this.W, h: this.h }; }
  /** Nouvelle photo du dossier : on garde les feuilles déjà en place. */
  garnir(vue) {
    const noms = [...new Set(vue.fichiers.map(f => f.piece))], ordre = [...noms].sort((a, b) => (a === '') - (b === '') || a.localeCompare(b, 'fr')), change = vue.racine !== this.racine;
    if (change) { this.pieces.clear(); this.feuilles.clear(); this.vues.clear(); this.mode = { quoi: 'maison' }; this.actif.clear(); this.racine = vue.racine; }
    this.nom = vue.nom;
    for (const k of [...this.pieces.keys()]) if (!noms.includes(k)) this.pieces.delete(k);
    ordre.forEach((n, i) => { if (!this.pieces.has(n)) { const pris = new Set([...this.pieces.values()].map(p => p.i)); let j = i; while (pris.has(j)) j++; this.pieces.set(n, { nom: n, titre: n || vue.nom, i: j, a: 0, x: this.W / 2, y: this.h / 2, w: 10, h: 10, neuve: true }); } });
    const la = new Set(vue.fichiers.map(f => f.id)); for (const k of [...this.feuilles.keys()]) if (!la.has(k)) this.feuilles.delete(k);
    for (const f of vue.fichiers) this.fichier(f, true);
    this.disposer(change);
  }
  fichier(f, muet) { const v = this.feuilles.get(f.id); if (v) { const formeChange = v.f.w !== f.w || v.f.h !== f.h || v.f.piece !== f.piece; v.f = f; if (formeChange && !muet) this.disposer(); } else this.feuilles.set(f.id, { f, x: this.W / 2, y: this.h / 2, w: 1, a: 0, lum: 1, g: 1, z: 0, but: {}, neuve: true }); f.photo = /^(jpe?g|png|heic|heif|webp|gif|tiff?|bmp)$/.test(f.ext); this.reveiller(); }
  forme(s) { return borne(s.f.h / s.f.w, .4, 2.4); }

  disposer(sec = false) {
    const W = this.W, h = this.h, M = 6, l = [...this.pieces.values()].map(p => { p.feuilles = [...this.feuilles.values()].filter(s => s.f.piece === p.nom && !s.f.dedans); return { p, poids: Math.pow(Math.max(1, p.feuilles.length), .72) + 1.6 }; });
    if (!l.length) { for (const s of this.feuilles.values()) Object.assign(s.but, { x: W / 2, y: h / 2, w: 20, a: 0 }); return this.reveiller(); }
    const poser = (s, x, y, w, a = 1) => Object.assign(s.but, { x, y, w, a });
    for (const r of plan(l, M / 2, M / 2, W - M, h - M)) {
      const p = r.p, b = p.maison = { x: r.x + M / 2, y: r.y + M / 2, w: r.w - M, h: r.h - M }, tt = p.corps = borne(Math.sqrt(b.w * b.h) * .075, 17, 31), n = Math.min(p.feuilles.length, 80);
      const g = grille(n, b.w - 24, b.h - tt * 1.25 - 28, { k: 1.3, b: 0 }, 210), ox = b.x + 14 + g.cw * .04, oy = b.y + tt * 1.25 + 18;
      p.feuilles.forEach((s, i) => { const k = Math.min(i, n - 1), fw = Math.min(g.cw * .86, g.ch * .9 / this.forme(s)); poser(s, ox + (k % g.c) * g.cw + fw / 2, oy + (Math.floor(k / g.c) + 1) * g.ch - g.ch * .05 - fw * this.forme(s) / 2, fw, i < n ? 1 : 0); });
      Object.assign(p, { but: { ...b, a: 1 } });
    }
    // Un fichier sorti d'un ZIP n'a pas de place à lui : il part de celle du ZIP.
    for (const s of this.feuilles.values()) if (s.f.dedans) { const z = this.feuilles.get(s.f.dedans)?.but; poser(s, z?.x ?? W / 2, z?.y ?? h / 2, z?.w ?? 20, 0); }
    this.hauteurPiece = 0;
    if (this.mode.quoi === 'piece') {
      const p = this.pieces.get(this.mode.piece); if (!p) { this.mode = { quoi: 'maison' }; return this.disposer(sec); }
      // La caméra plonge : tout le plan de la maison grandit autour de la pièce visée.
      const b = p.maison, kx = W / b.w, ky = h / b.h;
      for (const q of this.pieces.values()) if (q !== p) { q.but = { x: (q.maison.x - b.x) * kx, y: (q.maison.y - b.y) * ky, w: q.maison.w * kx, h: q.maison.h * ky, a: 1 }; for (const s of q.feuilles) poser(s, (s.but.x - b.x) * kx, (s.but.y - b.y) * ky, s.but.w * Math.min(kx, ky), s.but.a); }
      p.but = { x: 0, y: 0, w: W, h, a: 1 }; p.corps = borne(W * .026, 26, 42);
      const x0 = W > 820 ? 40 : 20, y0 = p.corps * 1.3 + 40, g = grille(p.feuilles.length, W - 2 * x0, h - y0 - 14, { k: 1.18, b: 62 }, 400, 150);
      p.feuilles.forEach((s, i) => { const dh = g.ch - 62 - 14, fw = Math.min(g.cw * .84, dh / this.forme(s)); s.gauche = x0 + (i % g.c) * g.cw; poser(s, s.gauche + fw / 2, y0 + Math.floor(i / g.c) * g.ch + dh - fw * this.forme(s) / 2, fw); s.cw = g.cw * .88; s.bas = y0 + Math.floor(i / g.c) * g.ch + dh; });
      this.hauteurPiece = Math.max(0, y0 + g.l * g.ch + 10 - h); this.defile = borne(this.defile, 0, this.hauteurPiece);
    } else this.defile = 0;
    for (const s of this.feuilles.values()) s.z = 0;
    if (this.mode.quoi === 'rang') {
      const ids = this.mode.ids.filter(i => this.feuilles.has(i)), n = ids.length, pas = Math.min(W * .9 / n, h * .74), x0 = W / 2 - pas * n / 2; this.places = [];
      ids.forEach((id, i) => { const s = this.feuilles.get(id), hm = h * .64, fw = Math.min(pas * .82, hm / this.forme(s)), cx = x0 + pas * (i + .5); poser(s, cx, h * .055 + hm - fw * this.forme(s) / 2, fw); s.z = 1; this.places.push({ id, x: x0 + pas * i, w: pas, y: h * .055 + hm + 16 }); });
    }
    if (this.mode.quoi === 'choix') this.placer(poser);
    this.surMode?.(); this.butVoile = this.mode.quoi === 'rang' ? .9 : this.mode.quoi === 'choix' ? .96 : this.mode.quoi === 'reponse' ? 1 : 0;
    const t = this.temps ?? 0; let i = 0;
    for (const s of this.feuilles.values()) { if (sec || s.neuve || this.calme) { Object.assign(s, { x: s.but.x, y: s.but.y, w: s.but.w, a: s.neuve && !sec ? 0 : s.but.a, vx: 0, vy: 0, vw: 0 }); s.neuve = false; } else s.des = t + (s.z ? (this.mode.quoi === 'choix' ? 22 : 90) * this.mode.ids.indexOf(s.f.id) : Math.min(180, i++ * 3)); }
    for (const p of this.pieces.values()) if (sec || p.neuve || this.calme) { Object.assign(p, p.but, { vx: 0, vy: 0, vw: 0, vh: 0 }); p.neuve = false; }
    this.reveiller();
  }
  /** Des papiers à départager : en rang (5 au plus), en mur (photos ou papiers), ou en piles par dossier. Chaque place dit où écrire son numéro. */
  placer(poser) {
    const { forme, entrees } = this.mode, W = this.W, h = this.h, n = entrees.length, etroit = W < 820; this.places = [];
    const mur = forme === 'mur' && entrees.every(e => this.feuilles.get(e.ids[0])?.f.photo), c = forme === 'rang' ? n : Math.min(n, etroit ? 2 : 4), l = Math.ceil(n / c), marge = W * (forme === 'rang' ? .05 : .03), pas = forme === 'rang' ? Math.min((W - 2 * marge) / n, h * .8) : (W - 2 * marge) / c, x0 = W / 2 - pas * c / 2, y0 = h * .045, H = (h - y0 - 10) / l, legende = mur ? 14 : forme === 'rang' ? Math.max(84, h * .15) : Math.min(76, H * .36);
    entrees.forEach((e, i) => {
      const cx = x0 + pas * (i % c + .5), haut = y0 + Math.floor(i / c) * H, hm = H - legende, l3 = e.ids.map(id => this.feuilles.get(id)).filter(Boolean).slice(0, 3); let bord = null;
      l3.forEach((s, k) => { const fw = Math.min(pas * (forme === 'piles' ? .66 : mur ? .95 : .84), hm * (forme === 'piles' ? .88 : 1) / this.forme(s)), fh = fw * this.forme(s), d = k === 0 ? 0 : k === 1 ? -1 : 1, X = cx + d * pas * .06, Y = haut + (mur ? hm / 2 : hm - fh / 2) - Math.abs(d) * hm * .05; poser(s, X, Y, fw); s.z = 3 - k; if (!k) bord = { x: X - fw / 2, y: Y - fh / 2 }; });
      this.places.push({ i, x: x0 + pas * (i % c), w: pas, y: haut + hm + 12, haut, h: H, coin: mur ? bord : null });
    });
  }
  choix(forme, entrees) { this.mode = { quoi: 'choix', forme, entrees, ids: entrees.flatMap(e => e.ids.slice(0, 3)) }; this.fermer(); this.eclairer(null); this.disposer(); for (const i of this.mode.ids) { const s = this.feuilles.get(i); if (s) charger(s.f, 0, taille(s.but.w * this.dpr)); } return this.places; }
  maison() { this.mode = { quoi: 'maison' }; this.fermer(); this.disposer(); }
  piece(nom) { if (this.mode.piece !== nom) this.defile = 0; this.mode = { quoi: 'piece', piece: nom }; this.fermer(); this.disposer(); for (const s of this.pieces.get(nom)?.feuilles ?? []) charger(s.f, 0, taille(s.but.w * this.dpr)); }
  rang(ids) { this.mode = { quoi: 'rang', ids }; this.fermer(); this.disposer(); return this.places; }
  vide() { this.mode = { quoi: 'reponse' }; this.disposer(); }
  /** Une feuille devient un document : il part de la place exacte de la feuille. */
  ouvrir(cle, id, pages, region, { cadre = false, neuf = false } = {}) {
    let v = neuf || cadre ? null : [...this.vues.values()].find(v => v.f.id === id && !v.cadre);
    const s = this.feuilles.get(id), fond = teinte(this.pieces.get(s.f.piece)?.i ?? 0, .66);
    if (v) { for (const [k, x] of this.vues) if (x === v) this.vues.delete(k); v.but = { ...region }; v.traits = []; v.spot = v.butSpot = 0; }
    else {
      v = new Vue(this, s.f, pages, region, fond); v.cadre = cadre;
      if (!cadre && this.nue) { // un fichier du Mac part de sa vignette à l'écran ; sans vignette, presque à sa taille
        const d = this.depart ?? { x: region.x + region.w / 2, y: region.y + region.h / 2, w: v.base * .86 }; this.depart = null; v.a = 1; v.cam = { s: d.w, x: .5 + (region.x + region.w / 2 - d.x) / d.w, y: v.formes[0] / 2 + (region.y + region.h / 2 - d.y) / d.w };
      } else if (!cadre) { const w = Math.max(20, s.w), y = s.y - (this.mode.quoi === 'piece' ? this.defile : 0); v.cam = { s: w, x: .5 + (region.x + region.w / 2 - s.x) / w, y: v.formes[0] / 2 + (region.y + region.h / 2 - y) / w }; if (this.calme) v.a = 1; }
    }
    this.vues.set(cle, v); this.reveiller(); return v;
  }
  /** Le document se referme : la feuille repart de l'écran vers sa place. */
  fermer(garder = []) {
    for (const [k, v] of this.vues) { if (garder.includes(k)) continue; v.voyage?.fin(false); this.vues.delete(k); const s = this.feuilles.get(v.f.id); if (s && !v.cadre) { const r = v.rect(v.pageAuCentre()), w = Math.min(r.w, this.W * .6); Object.assign(s, { x: borne(r.x + r.w / 2, 0, this.W), y: borne(r.y + r.h / 2, 0, this.h), w, a: 1, vx: 0, vy: 0, vw: 0, vient: 1 }); } }
    this.reveiller();
  }
  /** Montre ce que l'IA est en train de faire. */
  signaler(ids, ms = 900) { for (const i of ids) this.actif.set(i, (this.temps ?? performance.now()) + ms); this.reveiller(); }
  eclairer(ids) { this.eclaires = ids && new Set(ids); this.reveiller(); }
  sous(x, y) {
    if (this.vues.size) { for (const [k, v] of this.vues) if (x >= v.R.x && x <= v.R.x + v.R.w && y >= v.R.y && y <= v.R.y + v.R.h) return { vue: v, cle: k }; return null; }
    if (this.nue) return null;
    const dy = this.mode.quoi === 'piece' ? this.defile : 0;
    if (this.mode.quoi === 'choix') { const p = this.places.find(p => x >= p.x && x <= p.x + p.w && y >= p.haut && y <= p.haut + p.h); return p ? { place: p.i } : null; }
    for (const s of [...this.feuilles.values()].sort((a, b) => b.z - a.z)) { const h = s.w * this.forme(s), yy = y + (s.z ? 0 : dy); if (s.a > .3 && Math.abs(x - s.x) < s.w / 2 && Math.abs(yy - s.y) < h / 2) return { feuille: s }; }
    if (this.mode.quoi === 'maison') for (const p of this.pieces.values()) if (x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) return { piece: p };
    return null;
  }

  reveiller() { if (!this.boucle) { this.temps = performance.now(); this.boucle = requestAnimationFrame(t => this.tourner(t)); } }
  /** Une erreur dans une image ne fige pas l'écran : elle est signalée, et la prochaine image repart. */
  tourner(t) { try { this.image(t); } catch (e) { this.boucle = null; reportError(e); } }
  image(t) {
    const dt = Math.min(.05, Math.max(0, (t - this.temps) / 1000)); if (this.mesures.length < 20000) this.mesures.push(t - this.temps); this.temps = t; const d0 = performance.now();
    const dtFilm = this.surTic(dt); let b = dtFilm > 0;
    for (const s of this.feuilles.values()) {
      const on = this.actif.get(s.f.id); if (on !== undefined && on < t) this.actif.delete(s.f.id);
      const w = s.z ? 6.2 : 8, lum = s.f.ferme ? .16 : this.eclaires ? (this.eclaires.has(s.f.id) || s.f.lu > 0 || on > t ? 1 : .34) : 1;
      if (!(s.des > t)) for (const [k, e] of [['x', .06], ['y', .06], ['w', .06], ['a', .003]]) b = ressort(s, k, s.but[k], w, dt, e) || b; else b = true;
      b = ressort(s, 'lum', lum, 7, dt, .003) || b; b = ressort(s, 'g', on > t ? 1.45 : 1, 11, dt, .002) || b; if (on > t) b = true;
      if (s.vient) { s.vient -= dt * 1.6; if (s.vient <= 0) s.vient = 0; b = true; }
    }
    for (const p of this.pieces.values()) for (const [k, e] of [['x', .06], ['y', .06], ['w', .06], ['h', .06], ['a', .003]]) b = ressort(p, k, p.but[k], 8, dt, e) || b;
    b = ressort(this, 'voile', this.butVoile, 7, dt, .003) || b; b = ressort(this, 'leg', this.mode.quoi === 'piece' ? 1 : 0, 6, dt, .003) || b;
    for (const v of this.vues.values()) b = v.bouger(dt, dtFilm) || b;
    this.dessiner(); this.cout = performance.now() - d0;
    this.boucle = b ? requestAnimationFrame(t => this.tourner(t)) : null;
  }
  texte(s, x, y, police, max) {
    const c = this.x; c.font = police; const k = police + '|' + max + '|' + s; let r = (this.coupes ??= new Map()).get(k);
    if (r === undefined) { r = s; if (c.measureText(s).width > max) { let a = 0, b = s.length; while (a < b) { const m = (a + b + 1) >> 1; c.measureText(s.slice(0, m).trimEnd() + '…').width <= max ? a = m : b = m - 1; } r = s.slice(0, a).trimEnd() + '…'; } if (this.coupes.size > 4000) this.coupes.clear(); this.coupes.set(k, r); }
    c.fillText(r, x, y);
  }
  /** Le numéro à dire pour choisir. Rend la place qu'il prend. */
  pastille(n, x, y, a) {
    if (y > this.h || y < -40) return 0; const c = this.x, t = String(n), w = Math.max(24, 12 + t.length * 9); c.globalAlpha = a; c.fillStyle = '#f5f4ee'; c.beginPath(); c.roundRect(x, y - 3, w, 24, 12); c.fill();
    c.fillStyle = '#12201f'; c.font = `800 15px ${POLICE}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x + w / 2, y + 10); c.textAlign = 'left'; c.textBaseline = 'top'; return w + 9;
  }
  feuille(s, dy) {
    const c = this.x, w = s.w * s.g, f = this.forme(s), h = w * f, x = s.x - w / 2, y = s.y - h / 2 - dy; if (s.a < .01 || x > this.W || y > this.H || x + w < 0 || y + h < 0) return;
    c.globalAlpha = Math.min(1, s.a); c.fillStyle = PAPIER; if (!s.f.photo) c.fillRect(x, y, w, h);
    const i = s.f.etat !== 'attente' && !s.f.ferme && meilleure(s.f, 0, Math.min(1000, w * this.dpr)); if (i) c.drawImage(i, x, y, w, h); else if (s.f.photo) { c.fillStyle = 'oklch(.75 .01 220)'; c.fillRect(x, y, w, h); }
    if (s.lum < .995) { c.globalAlpha = (1 - s.lum) * .82 * s.a; c.fillStyle = teinte(this.pieces.get(s.f.piece)?.i ?? 0); c.fillRect(x, y, w, h); }
    if (s.f.ferme && w > 14) { const u = Math.min(w * .3, 26), cx = s.x, cy = s.y - dy; c.globalAlpha = .9 * s.a; c.fillStyle = c.strokeStyle = '#eef2f1'; c.lineWidth = u * .13; c.fillRect(cx - u / 2, cy - u * .08, u, u * .72); c.beginPath(); c.arc(cx, cy - u * .1, u * .3, Math.PI, 0); c.stroke(); }
    c.globalAlpha = 1;
  }
  dessiner() {
    const c = this.x, W = this.W, h = this.h; c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.imageSmoothingQuality = 'high'; c.fillStyle = NUIT; c.fillRect(0, 0, W, this.H);
    const couvert = this.nue /* pendant le parcours du Mac, le dossier de départ ne passe jamais derrière un fichier */ || [...this.vues.values()].some(v => !v.cadre && v.a > .995 && v.R.w > W - 1 && v.R.h > h - 1) || this.voile > .995;
    if (!couvert) {
      c.save(); c.beginPath(); c.rect(0, 0, W, h); c.clip(); const dy = this.mode.quoi === 'piece' ? this.defile : 0;
      for (const p of this.pieces.values()) {
        if (p.a < .01 || p.x > W || p.y > h || p.x + p.w < 0 || p.y + p.h < 0) continue; c.globalAlpha = p.a; c.fillStyle = teinte(p.i); c.fillRect(p.x, p.y, p.w, p.h);
        const la = this.mode.quoi !== 'piece' || this.mode.piece === p.nom; if (!la) { c.globalAlpha = 1; continue; }
        c.fillStyle = '#f5f4ee'; c.textBaseline = 'top'; c.textAlign = 'left'; const m = this.mode.quoi === 'piece' ? (W > 820 ? 40 : 20) : 14;
        this.texte(p.titre, p.x + m, p.y + (m > 14 ? 24 : 12) - dy, `700 ${p.corps}px ${POLICE}`, Math.max(20, p.w - m - 8)); c.globalAlpha = 1;
      }
      const devant = []; for (const s of this.feuilles.values()) { const pris = [...this.vues.values()].some(v => v.f.id === s.f.id && !v.cadre); if (pris) continue; if (s.z || s.vient || s.g > 1.02) devant.push(s); else this.feuille(s, dy); } devant.sort((a, b) => a.z - b.z);
      if (this.leg > .02 && this.mode.quoi === 'piece') { c.textAlign = 'left'; let no = 0; for (const s of this.pieces.get(this.mode.piece)?.feuilles ?? []) { no++; if (s.f.ferme && !s.cw) continue; const dx = this.pastille(no, s.gauche, s.bas - dy + 10, this.leg), x = s.gauche + dx, y = s.bas - dy + 10; if (y > h || y < -60) continue; c.globalAlpha = this.leg; c.fillStyle = '#f5f4ee'; this.texte(s.f.note ?? s.f.nom, x, y, `600 17px ${POLICE}`, s.cw - dx); if (s.f.note) { c.globalAlpha = this.leg * .74; this.texte(s.f.nom, x, y + 23, `500 15px ${POLICE}`, s.cw - dx); } } c.globalAlpha = 1; }
      if (this.voile > .003) { c.globalAlpha = this.voile; c.fillStyle = NUIT; c.fillRect(0, 0, W, h); c.globalAlpha = 1; }
      for (const s of devant) if (this.mode.quoi !== 'reponse') this.feuille(s, s.z ? 0 : dy);
      c.restore();
    }
    for (const v of this.vues.values()) v.dessiner(c, this.dpr);
  }
}
