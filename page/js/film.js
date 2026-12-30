// Le lecteur de film : joue les plans composés par l'IA, s'arrête et repart à la demande.
import { charger } from './images.js';
class Coupe extends Error {}
/** Un papier du film a changé ou n'est plus là : le film le dit et continue, il ne surligne jamais au hasard. */
class Perdu extends Error { constructor(raison, nom) { super(raison); this.nom = nom; } }
const mots = t => t ? t.trim().split(/\s+/).length : 0;
const CAMERA = 2.4;
const largeur = l => Math.max(...l.map(t => t.x + t.w)) - Math.min(...l.map(t => t.x));
/** Un passage sur une seule ligne avec un grand vide au milieu : rend ses deux moitiés, sinon null. */
function plier(traits) {
  const l = [...traits].sort((a, b) => a.x - b.x); if (l.length < 2 || l.some(t => t.p !== l[0].p || Math.abs(t.y - l[0].y) > t.h * .5)) return null;
  let k = 0, vide = 0; for (let i = 1; i < l.length; i++) { const v = l[i].x - l[i - 1].x - l[i - 1].w; if (v > vide) { vide = v; k = i; } }
  return vide > .12 ? [l.slice(0, k), l.slice(k)] : null;
}

export class Film {
  constructor(toile, voix, ecran) { Object.assign(this, { toile, voix, ecran, plans: [], i: -1, k: 0, pause: false, vitesse: 1, jeton: 0, etat: 'vide', docs: new Map(), attentes: new Set() }); toile.surTic = dt => this.tic(dt); }
  async doc(id, sig) {
    const f = this.toile.feuilles.get(id)?.f; if (!f) throw new Perdu('n’est plus là'); if (sig && f.sig !== sig) throw new Perdu('a changé depuis', f.nom);
    const c = id + f.sig; if (!this.docs.has(c)) this.docs.set(c, fetch(`/api/doc?f=${id}`).then(r => r.json()).then(d => { if (!d.pages) throw new Error(d.erreur); return d; }));
    try { return await this.docs.get(c); } catch { this.docs.delete(c); throw new Perdu('ne s’ouvre pas', f.nom); }
  }
  /** Des fichiers viennent de changer (ou de partir) : si le plan à l'écran s'appuie dessus, il est refait. */
  change(changes, partis) {
    const p = this.plans[this.i]; if (!p || this.etat === 'vide') return; const s = JSON.stringify(p), cite = l => l.some(x => s.includes(`"f":"${x}"`)); if (!cite(changes) && !(this.etat === 'joue' && cite(partis))) return;
    const pause = this.pause; this.jouer(this.i, this.k, this.etat === 'fini'); if (pause) this.arreter();
  }
  get enMarche() { return this.etat === 'joue' && !this.pause; }
  tic(dt) {
    if (!this.enMarche) return 0; const d = dt * this.vitesse;
    for (const a of [...this.attentes]) { a.r -= d; if (a.r <= 0) { this.attentes.delete(a); a.ok(); } }
    if (this.duree) { this.passe += d; this.ecran.avance(this.i, Math.min(.985, this.passe / this.duree)); }
    const g = this.glisse; if (g) { g.t += d; const k = Math.min(1, g.t / g.d); this.toile.defile = g.de + (g.a - g.de) * k; if (k >= 1) this.glisse = null; }
    return d;
  }
  /** Attente comptée en temps de film : « stop » l'arrête aussi. */
  dormir(s) { if (s <= 0) return Promise.resolve(); this.toile.reveiller(); return new Promise(ok => this.attentes.add({ r: s, ok })); }
  verifier(j) { if (j !== this.jeton) throw new Coupe(); }
  couper() { this.jeton++; this.attentes.clear(); this.glisse = null; this.voix.taire(); for (const v of this.toile.vues.values()) v.voyage?.fin(false); }

  duréePhrase(t) { return t ? Math.max(1.7, mots(t) / 2.75 + .7) : 0; }
  /** Dit une phrase et attend qu'elle soit finie, à voix haute ou le temps de la lire. */
  async dire(t, j, minimum = 0, ecrire = true) {
    if (t && ecrire) this.ecran.dire(t);
    const fini = this.dormir(Math.max(minimum, this.voix.parle ? 0 : this.duréePhrase(t)));
    while (t && this.voix.parle) {
      const avant = this.pauses ?? 0, dite = await this.voix.dire(t); this.verifier(j);
      if (this.pause) { await this.attendreReprise(); this.verifier(j); }
      if (avant !== (this.pauses ?? 0)) continue; // coupée par « stop » : on la redit en entier
      if (!dite) await this.dormir(this.duréePhrase(t)); // voix en panne : on laisse le temps de lire
      break;
    }
    await fini; this.verifier(j);
  }
  attendreReprise() { return this.pause ? new Promise(ok => { (this.reprises ??= []).push(ok); }) : Promise.resolve(); }
  estimer(p) {
    const d = t => this.duréePhrase(t);
    if (p.type === 'lecture') return d(p.dire) + (p.arrets.length ? p.arrets.reduce((a, x) => a + CAMERA + Math.max(d(x.dire), mots(x.texte) / 3.4 + 1) + .6, 0) : 14) + 1;
    if (p.type === 'reponse') return p.phrases.reduce((a, x) => a + d(x.texte) + .8, 1) + d(p.dire);
    if (p.type === 'face') return Math.max(d(p.dire), 5) + CAMERA + .8; return Math.max(d(p.dire), p.type === 'rang' ? 2.6 : 2.2) + 1;
  }

  charger(film, reprise) {
    this.couper(); this.plans = film.plans.slice(); this.id = film.id; this.qui = film.qui; this.pause = false; this.ecran.chapitres(this.plans); this.precharger(this.plans);
    // Une page rouverte ne rejoue pas tout : elle montre la fin.
    this.jouer(reprise ? this.plans.length - 1 : 0);
  }
  suite(plans) { const n = this.plans.length; this.plans.push(...plans); this.ecran.chapitres(this.plans, this.i); this.precharger(plans); if (this.etat === 'fini') this.jouer(n); }
  precharger(plans) {
    const f = id => this.toile.feuilles.get(id)?.f, passage = p => { for (const t of p?.traits ?? []) if (f(p.f)) charger(f(p.f), t.p, 2000); };
    for (const p of [...plans].reverse()) {
      if (p.type === 'lecture' && f(p.f)) { for (const a of p.arrets) passage({ f: p.f, traits: a.traits }); for (let i = 0; i < Math.min(f(p.f).np, 24); i++) charger(f(p.f), i, 1000); charger(f(p.f), 0, 1000, true); }
      else if (p.type === 'face') p.cotes.forEach(passage); else if (p.type === 'reponse') p.phrases.forEach(x => x.preuves.forEach(passage)); else if (p.type === 'rang') p.fichiers.forEach(x => f(x.f) && charger(f(x.f), 0, 1000)); else if (p.type === 'choix') p.entrees.slice(0, p.parPage).forEach(e => f(e.ids[0]) && charger(f(e.ids[0]), 0, 1000));
    }
  }
  async jouer(i, k = 0, refait = false) {
    this.couper(); const j = this.jeton; this.etat = 'joue'; if (this.pause) this.reprendre();
    try {
      for (; i < this.plans.length; i++, k = 0, refait = false) { this.i = i; this.k = k; this.passe = 0; this.duree = this.estimer(this.plans[i]); this.ecran.plan(i, this.plans[i]); this.toile.reveiller(); try { await this[this.plans[i].type](this.plans[i], j, k, refait); } catch (e) { if (!(e instanceof Perdu)) throw e; this.verifier(j); await this.perdu(e, j); } this.verifier(j); this.ecran.avance(i, 1); }
      this.i = this.plans.length - 1; this.duree = 0; this.etat = 'fini'; this.ecran.fini();
    } catch (e) { if (!(e instanceof Coupe)) { reportError(e); if (j === this.jeton) { this.etat = 'fini'; this.ecran.fini(); } } }
  }

  async perdu(e, j) { this.toile.maison(); this.toile.eclairer(null); this.ecran.lieu({}); await this.dire(`${e.nom ? `« ${e.nom} »` : 'Ce papier'} ${e.message}. Redemande-moi.`, j, 2.6); await this.dormir(.4); }

  // ---- les plans ----
  async maison(p, j) { this.toile.maison(); this.toile.eclairer(null); await this.dire(p.dire, j, 2.2); await this.dormir(.4); }
  async piece(p, j) {
    if (!this.toile.pieces.has(p.piece)) throw new Perdu('n’est plus là', p.piece);
    this.toile.piece(p.piece); this.ecran.lieu({ piece: p.piece }); await this.dormir(.9); this.verifier(j);
    const h = this.toile.hauteurPiece, d = h / 95; if (h > 4) this.glisse = { de: this.toile.defile, a: h, d, t: 0 };
    await this.dire(p.dire, j, Math.max(2.4, d)); await this.dormir(.5); this.verifier(j);
  }
  async rang(p, j) {
    const la = p.fichiers.filter(x => this.toile.feuilles.has(x.f)); if (!la.length) throw new Perdu('n’est plus là');
    const l = this.toile.rang(la.map(x => x.f)); this.toile.eclairer(null); await this.dormir(.55); this.verifier(j); this.ecran.legendes(l, p.fichiers); await this.dire(p.dire, j, 1.6 + p.fichiers.length * .5); await this.dormir(.5);
  }
  /** Plusieurs papiers correspondent : ils se posent côte à côte, numérotés, et attendent qu'on en choisisse un. */
  async choix(p, j) {
    const n = p.entrees.length; p.page = Math.max(0, Math.min(p.page ?? 0, Math.ceil(n / p.parPage) - 1)); const a = p.page * p.parPage, l = p.entrees.slice(a, a + p.parPage).map(e => ({ ...e, ids: e.ids.filter(i => this.toile.feuilles.has(i)) }));
    if (!l.some(e => e.ids.length)) throw new Perdu('n’est plus là'); this.ecran.lieu({}); const places = this.toile.choix(p.forme, l); await this.dormir(.35); this.verifier(j); this.ecran.numeros(places, l, a); await this.dire(p.page ? `${a + 1} à ${a + l.length} sur ${n}` : p.dire, j, 1.2);
  }
  /** Un ZIP se regarde sans se déballer : la liste de ses fichiers, numérotés. */
  async zip(p, j) {
    if (!p.zip) { const r = await fetch(`/api/zip?f=${p.f}`).then(r => r.json()).catch(() => ({ erreur: 'je n’arrive pas à le lire' })); this.verifier(j); if (r.erreur) return `Je ne peux pas regarder dedans : ${r.erreur}.`; p.zip = r; p.parPage = 8; p.page = 0; }
    const e = p.zip.entrees, a = p.page * p.parPage, l = e.slice(a, a + p.parPage); this.toile.fermer(); this.ecran.contenu(p, l, a); await this.dire(p.page ? `${a + 1} à ${a + l.length} sur ${e.length}` : p.dire || this.ecran.raisonZip(p.zip, p.parPage), j, 1.5);
  }
  async lecture(p, j, k0) {
    const d = await this.doc(p.f, p.arrets.length ? p.sig : null); this.verifier(j); this.toile.fermer([...this.toile.vues].filter(([, v]) => v.f.id === p.f && !v.cadre).map(([c]) => c)); this.ecran.lieu({ f: p.f });
    if (d.media) { await this.ecran.media(p.f, d.media, () => this.verifier(j), p.dire); return; }
    const f = this.toile.feuilles.get(p.f).f; let ferme = null; if (f.ext === 'zip' && !p.arrets.length) { ferme = await this.zip(p, j); if (!ferme) return; } // un ZIP illisible montre sa feuille, et dit pourquoi
    const v = this.toile.ouvrir('a', p.f, d.pages, this.toile.entiere); if (this.toile.mode.quoi === 'reponse') this.toile.mode = { quoi: 'maison' }, this.toile.disposer();
    if (f.muet || ferme) { const dit = this.dire(ferme ? `${ferme} ${p.dire ?? ''}`.trim() : p.dire || this.ecran.raison(f), j, 1.5); dit.catch(() => {}); await v.aller(v.entier(), { duree: .8 }); this.verifier(j); await dit; return; } // rien à lire dedans : on le dit
    if (!p.arrets.length) {
      const dit = this.dire(p.dire, j, 1.2); dit.catch(() => {}); await v.aller(v.entier(), { duree: 1 }); this.verifier(j); await this.dormir(1); this.verifier(j);
      if (v.total * v.base > this.toile.h * 1.08) await v.defiler(Math.min(60, Math.max(5, v.formes.length * 8.5))); this.verifier(j); await dit; await this.dormir(.8); return;
    }
    if (!k0) { const dit = this.dire(p.dire, j); dit.catch(() => {}); await v.aller(v.entier(), { duree: .95 }); this.verifier(j); await dit; }
    for (let k = k0; k < p.arrets.length; k++) {
      this.k = k; const a = p.arrets[k]; v.effacer(); v.pretes = new Set(a.traits.map(t => t.p)); const but = v.cadrer(a.traits);
      // La phrase commence pendant le trajet : l'oreille prépare l'œil.
      const va = v.aller(but), dit = this.dire(a.dire, j, (v.derniereDuree ?? 2) + mots(a.texte) / 3.4 + 1); dit.catch(() => {}); await va; this.verifier(j);
      v.efface = false; v.surligner(a.traits); v.aller({ ...but, s: but.s * 1.035 }, { duree: 7 }); await dit; await this.dormir(.45); this.verifier(j);
    }
  }
  async face(p, j) {
    const [g, d] = await Promise.all(p.cotes.map(x => this.doc(x.f, x.sig))); this.verifier(j); const { W, h } = this.toile, e = W < 820;
    const R = [e ? { x: 0, y: 0, w: W, h: h / 2 - 3 } : { x: 0, y: 0, w: W / 2 - 3, h }, e ? { x: 0, y: h / 2 + 3, w: W, h: h / 2 - 3 } : { x: W / 2 + 3, y: 0, w: W / 2 - 3, h }], meme = p.cotes[0].f === p.cotes[1].f;
    this.toile.fermer([...this.toile.vues].filter(([, v]) => p.cotes.some(x => x.f === v.f.id) && !v.cadre).map(([c]) => c)); this.ecran.lieu({ cotes: p.cotes.map(x => x.f) }); this.ecran.etiquettes(R, p.cotes.map(x => x.f));
    const vs = [g, d].map((x, i) => { const cle = i ? 'b' : 'a', deja = this.toile.vues.get(cle); if (deja && deja.f.id !== p.cotes[i].f) { this.toile.vues.delete(cle); this.toile.vues.set(cle + '_', deja); } return this.toile.ouvrir(cle, p.cotes[i].f, x.pages, R[i], { neuf: meme && i === 1 }); });
    const dit = this.dire(p.dire, j, 5); dit.catch(() => {});
    await Promise.all(vs.map((v, i) => { v.effacer(); v.pretes = new Set(p.cotes[i].traits.map(t => t.p)); return v.aller(v.cadrer(p.cotes[i].traits, 30), { duree: CAMERA }); })); this.verifier(j);
    vs[0].efface = false; vs[0].surligner(p.cotes[0].traits); await this.dormir(.8); this.verifier(j); vs[1].efface = false; vs[1].surligner(p.cotes[1].traits); await dit; await this.dormir(.8);
  }
  async reponse(p, j, _, refait) {
    const docs = await Promise.all(p.phrases.map(x => Promise.all(x.preuves.map(q => this.doc(q.f, q.sig).catch(e => { if (e instanceof Perdu) return { perdu: e }; throw e; }))))); this.verifier(j);
    // Une phrase dont la preuve a bougé n'est plus affirmée.
    p = { ...p, phrases: p.phrases.map((x, a) => { const e = docs[a].find(d => d.perdu)?.perdu; return e ? { ...x, preuves: [], perdu: `${e.nom ? `« ${e.nom} »` : 'Le papier'} ${e.message}.` } : x; }) };
    this.toile.fermer(); this.toile.vide(); this.ecran.lieu({}); const c = this.ecran.reponse(p); let vues = 0;
    // Chaque preuve est une petite fenêtre sur le vrai document, calée sur le passage.
    this.poserPreuves = () => { c.ajuster(); for (let a = 0; a < vues; a++) p.phrases[a].preuves.forEach((q, b) => {
      const r = c.cadre(a, b), t = plier(q.traits), pose = (cle, r, traits, s) => {
        const v = this.toile.vues.get(cle) ?? this.toile.ouvrir(cle, q.f, docs[a][b].pages, r, { cadre: true }), u = v.union(traits);
        Object.assign(v, { R: { ...r }, but: { ...r }, vx: 0, vy: 0, vw: 0, vh: 0 }); v.cam = v.caler({ s: s ?? Math.max(r.w * .8, Math.min(26 / u.l, r.w * .92 / Math.max(u.w, .08), r.h * .8 / u.h)), x: u.x + u.w / 2, y: u.y + u.h / 2 }); if (!v.traits.length) v.surligner(q.traits); return u;
      };
      if (!t) return pose(`p${a}-${b}`, r, q.traits);
      // Ligne de tableau : la feuille est pliée entre le libellé et le montant, pour que les deux se lisent de loin.
      const [g, d] = t.map(largeur), m = .035, k = (g + 2 * m) / (g + d + 4 * m), w = (r.w - 5) * k, l = docs[a][b].pages[q.traits[0].p], h = q.traits[0].h * l.h / l.w, s = Math.min(26 / h, (r.w - 5) / (g + d + 4 * m), r.h * .8 / h);
      pose(`p${a}-${b}`, { ...r, w }, t[0], s); pose(`p${a}-${b}b`, { ...r, x: r.x + w + 5, w: r.w - 5 - w }, t[1], s);
    }); this.toile.reveiller(); };
    if (refait) { p.phrases.forEach((x, a) => c.montrer(a)); vues = p.phrases.length; this.ecran.dire(c.reste, true); await this.dormir(.7); this.verifier(j); this.poserPreuves(); return; } // un papier a changé après la fin : on corrige l'écran sans tout redire
    this.ecran.dire(p.dire || c.reste, !p.dire); if (p.dire) { await this.dire(p.dire, j); this.ecran.dire(c.reste, true); }
    for (let a = 0; a < p.phrases.length; a++) { c.montrer(a); await this.dormir(.6); this.verifier(j); vues = a + 1; this.poserPreuves(); await this.dire(p.phrases[a].perdu ? `Ici, je ne suis plus sûr. ${p.phrases[a].perdu}` : p.phrases[a].texte, j, 2.2, false); await this.dormir(.35); this.verifier(j); }
  }

  // ---- ordres ----
  arreter() { if (this.etat !== 'joue' || this.pause) return false; this.pause = true; this.pauses = (this.pauses ?? 0) + 1; this.voix.taire(); return true; }
  reprendre() { this.pause = false; for (const r of this.reprises ?? []) r(); this.reprises = []; this.toile.reveiller(); }
  continuer() { if (this.etat === 'joue' && this.pause) { if (this.deplace) { this.deplace = false; this.reprendre(); this.jouer(this.i, this.k); } else this.reprendre(); return true; } return false; }
  precedent() { if (!this.plans.length) return false; this.deplace = false; const p = this.plans[this.i]; if (this.etat === 'joue' && p?.type === 'lecture' && this.k > 0) this.jouer(this.i, this.k - 1); else this.jouer(Math.max(0, this.i - 1)); return true; }
  suivant() { if (!this.plans.length) return false; this.deplace = false; const p = this.plans[this.i]; if (p?.type === 'lecture' && this.etat === 'joue' && this.k < p.arrets.length - 1) this.jouer(this.i, this.k + 1); else if (this.i < this.plans.length - 1) this.jouer(this.i + 1); else return false; return true; }
  encore() { if (!this.plans.length) return false; this.deplace = false; this.jouer(this.i, this.etat === 'joue' ? this.k : 0); return true; }
}
