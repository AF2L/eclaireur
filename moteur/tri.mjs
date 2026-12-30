// Le tri : reconnaître où va un papier d'après les mots des dossiers déjà rangés. Tout se passe sur ce Mac, sans aucune IA.
// Étape 1 : ce qui est sûr, en paquets, rangés après un « oui ». Étape 2 : le reste, un fichier à la fois, c'est l'humain qui dit où.
import { existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, extname, join } from 'node:path';
import { nu, motsPleins } from '../page/js/ordres.js';

// Réglés sur demo/Bazar, vérifiés sur demo/Rangement (essais/mesures/tri.mjs) : dans le doute, le papier passe à l'étape 2.
export const REGLAGE = { seuil: .32, ecart: .12, inconnu: .7, numero: .12 };
const VAGUE = /^(?:a (?:trier|ranger|classer|voir)|(?:en )?vrac|divers|autres?|bazar|fourre tout|(?:nouveau dossier|dossier sans titre|sans titre|untitled folder)(?: \d+)?|te?mp|temporaire|inbox|downloads?|telechargements?|desktop|(?:vieux |ancien )?bureau)$/;
const PHOTO = /^(?:img|dsc[nf]?|pxl|p\d{3}|mvimg|gopr|photo)[\s_-]*\d/i, IMAGES = new Set(['jpg', 'jpeg', 'heic', 'heif', 'png']), PARTIEL = new Set(['crdownload', 'download', 'part', 'partial', 'tmp']);
// Ces mots disent quelle sorte de papier c'est, ou servent partout : ils ne disent pas de quoi il parle. Une facture de vélo n'est pas une facture de garage.
const FORME = new Set(('facture factures devis total montant montants prestation prestations somme tarif prix euro euros date numero reference client cliente adresse madame monsieur page document papier attestation certificat contrat avis releve courrier lettre signature signe cordialement bonjour bonsoir merci objet '
  + 'votre notre vous nous pour avec dans cette sont plus sans sous leur leurs etre avoir fait faire elle elles tout tous toute toutes mais donc entre depuis avant apres chaque votre vos ainsi comme aussi peut sera doit '
  + 'janvier fevrier mars avril juin juillet aout septembre octobre novembre decembre lundi mardi mercredi jeudi vendredi samedi dimanche jour jours semaine mois annee heure heures '
  + 'paye payer payable carte paiement reglement virement prelevement valable garantie reception demande service information informations exemple').split(' ')), LEGER = .25;
/** Des mots trop vides pour servir d'explication à l'écran. Ils ne changent rien au classement. */
const VIDES = new Set('puis alors selon tres bien encore aucun aucune autre autres certain certains certaines moins toujours deja quand lorsque pendant jusqu afin vers chez dont'.split(' '));
const sa = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(), parent = r => dirname(r) === '.' ? '' : dirname(r);
/** Les mots d'un papier, et ses numéros (contrat, client, plaque), qui comptent triple. */
export function mots(f) {
  if (f.sac?.sig === f.sig + f.etat) return f.sac.m; const t = sa(f.nom.replace(/\.[^.]{1,8}$/, '').replace(/[_.-]/g, ' ') + ' ' + f.lignes.slice(0, 1500).map(l => l.t).join('\n')), m = new Map();
  for (const w of [...(t.match(/[a-z]{4,}/g) ?? []), ...(t.match(/\b[a-z]{2}-\d{3}-[a-z]{2}\b|\b[a-z]{1,3}-\d{4,}\b/g) ?? []).flatMap(x => [x, x, x])]) m.set(w, (m.get(w) ?? 0) + 1);
  f.sac = { sig: f.sig + f.etat, m }; return m;
}

/** Compare les papiers en vrac aux dossiers rangés. Rend des paquets sûrs, et le reste avec trois idées. */
export function classer(t, { seuil, ecart, inconnu, numero } = REGLAGE) {
  const lieux = new Set(['', ...t.lieux]), tous = [...t.fichiers.values()].filter(f => !f.dedans && !f.enLigne && !PARTIEL.has(f.ext) && !t.projetDe(f.r)), vague = d => VAGUE.test(nu(basename(d)));
  const enVrac = f => { const d = parent(f.r); return lieux.has(d) || vague(d); }, telecharge = r => { const l = t.lieux.length ? t.pieceDe(r) : ''; return /^(?:telechargements|downloads)$/.test(nu(l)); };
  const vrac = tous.filter(enVrac), ranges = tous.filter(f => !enVrac(f) && !telecharge(f.r) && !/(?:^|\/)(?:\.|Library\/)/.test(f.r)), papiers = ranges.filter(f => f.lignes.length), dossiers = new Map();
  for (const f of ranges) { const d = parent(f.r), x = dossiers.get(d) ?? { d, n: 0, photos: 0, sortes: new Map() }; x.n++; if (IMAGES.has(f.ext) && f.lignes.length < 4) x.photos++; x.sortes.set(f.ext, (x.sortes.get(f.ext) ?? 0) + 1); dossiers.set(d, x); }
  for (const d of t.dossiers) if (!dossiers.has(d) && !lieux.has(d) && !vague(d) && !telecharge(d) && !t.projetDe(d + '/') && !t.projets.includes(d) && !tous.some(f => f.r.startsWith(d + '/'))) dossiers.set(d, { d, n: 0, photos: 0, sortes: new Map() }); // un dossier vide peut servir d'arrivée
  // Un mot présent partout ne dit rien ; un mot présent dans un seul dossier dit beaucoup.
  const df = new Map(); for (const f of papiers) for (const w of mots(f).keys()) df.set(w, (df.get(w) ?? 0) + 1);
  // Un mot qu'aucun dossier ne connaît est un doute : un bail de garage parle de loyer et de meubles, pas de voiture.
  const neuf = inconnu * Math.log(1 + papiers.length), peser = m => { const v = [...m].filter(([w]) => df.has(w)).map(([w, n]) => [w, (1 + Math.log(n)) * Math.log(1 + papiers.length / df.get(w)) * (FORME.has(w) ? LEGER : 1)]), n = Math.hypot(...v.map(x => x[1]), ...[...m].filter(([w]) => !df.has(w) && !FORME.has(w)).map(([, k]) => (1 + Math.log(k)) * neuf)) || 1; return v.map(([w, x]) => [w, x / n]); };
  const index = new Map(); papiers.forEach((f, i) => { for (const [w, x] of peser(mots(f))) index.has(w) ? index.get(w).push([i, x]) : index.set(w, [[i, x]]); });
  const chez = papiers.map(f => parent(f.r)), notes = new Float64Array(papiers.length); // une seule table de notes, réutilisée : 4 000 papiers restent rapides
  const noter = f => {
    const m = peser(mots(f)); notes.fill(0); for (const [w, x] of m) for (const [i, y] of index.get(w)) notes[i] += x * y;
    const s = new Map(); for (let i = 0; i < notes.length; i++) if (notes[i]) s.has(chez[i]) ? s.get(chez[i]).push(notes[i]) : s.set(chez[i], [notes[i]]);
    // Une plaque, un contrat ou un client connus d'un seul dossier : c'est presque une adresse.
    const preuve = new Set(); for (const w of mots(f).keys()) if (/\d/.test(w) && index.has(w)) { const ou = new Set(index.get(w).map(([i]) => chez[i])); if (ou.size === 1) preuve.add([...ou][0]); }
    const l = [...s].map(([d, a]) => { a.sort((x, y) => y - x); return { d, s: a[0] + .3 * (a[1] ?? 0) + (preuve.size === 1 && preuve.has(d) ? numero : 0) }; }).sort((a, b) => b.s - a.s); return { l, mots: () => m.map(([w, x]) => [w, index.get(w).reduce((a, [i, y]) => chez[i] === l[0].d ? a + x * y : a, 0)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 6).map(x => x[0]) };
  };
  const albums = [...dossiers.values()].filter(x => x.n >= 3 && x.photos / x.n >= .8), sans = new Map(), sur = new Map(), doute = [];
  for (const f of papiers) { const k = f.taille + '|' + f.lignes.map(l => l.t).join('\n'); sans.set(k, f); }
  for (const f of vrac.sort((a, b) => a.nom.length - b.nom.length || b.modif - a.modif)) {
    const x = f.lignes.length ? noter(f) : null, l = x?.l ?? [], cle = f.lignes.length ? f.taille + '|' + f.lignes.map(x => x.t).join('\n') : null, copie = cle ? sans.get(cle) ?? null : null, [a, b] = l; if (cle && !copie) sans.set(cle, f); // deux fois le même en vrac : le premier se range, le second est une copie
    if (copie) { doute.push({ f, copie, notes: l }); continue; }
    if (a && a.s >= seuil && a.s - (b?.s ?? 0) >= ecart) { const p = sur.get(a.d) ?? { vers: a.d, fichiers: [], mots: new Map(), photos: false }; p.fichiers.push(f); for (const w of x.mots()) p.mots.set(w, (p.mots.get(w) ?? 0) + 1); sur.set(a.d, p); continue; }
    // Une photo de l'appareil, sans texte, et un seul dossier de photos : sa place est là.
    if (albums.length === 1 && IMAGES.has(f.ext) && PHOTO.test(f.nom) && f.lignes.length < 4) { const p = sur.get(albums[0].d) ?? { vers: albums[0].d, fichiers: [], mots: new Map(), photos: true }; p.fichiers.push(f); sur.set(albums[0].d, p); continue; }
    doute.push({ f, copie: null, notes: l });
  }
  for (const p of sur.values()) p.fichiers.sort((a, b) => b.modif - a.modif); doute.sort((a, b) => !a.f.lignes.length - !b.f.lignes.length || b.f.modif - a.f.modif); // les papiers d'abord, les plus récents d'abord
  return { paquets: [...sur.values()].sort((a, b) => b.fichiers.length - a.fichiers.length), doute, dossiers: [...dossiers.values()], vrac: vrac.length, enLigne: [...t.fichiers.values()].filter(f => f.enLigne && !f.dedans && enVrac(f)).length };
}

const pluriel = (n, un, des) => `${n} ${n > 1 ? des : un}`;
/** Deux mots presque pareils : le micro écrit parfois « impot » ou « assurances ». */
const presque = (a, b) => { if (a === b) return true; if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, e = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++e > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } } return e + (a.length - i) + (b.length - j) <= 1; };

/** Le déroulé du tri. Tant qu'il est ouvert, le terrain est privé : aucune IA ne lit, ne voit ni n'entend rien. */
export class Tri {
  constructor(scene) { this.s = scene; this.t = scene.t; this.etape = null; this.tour = Promise.resolve(); }
  vue(dit = this.dit) {
    this.dit = dit; const nom = d => ({ d, nom: basename(d) || this.t.nom, dans: d.includes('/') ? basename(parent(d)) : '' });
    const v = { etape: this.etape, dit }; if (this.etape === 'lecture') Object.assign(v, this.lus);
    if (this.etape === 'paquets') v.paquets = this.paquets.map(p => ({ n: p.n, ...nom(p.vers), ids: p.ids, pourquoi: p.pourquoi, photos: p.photos, etat: p.etat }));
    if (this.etape === 'un') { const x = this.reste[this.i]; Object.assign(v, { f: x.id, rang: this.i + 1, total: this.reste.length, idees: this.idees.map(nom), copie: x.copie, creer: this.creer ?? null }); }
    return v;
  }
  dire(dit) { this.s.envoyer('tri', this.vue(dit)); }
  /** Une chose à la fois : deux ordres dits d'affilée ne se marchent jamais dessus. */
  agir(d) { const r = this.tour.then(() => this.faire(d)); this.tour = r.catch(() => {}); return r; }
  async faire(d) {
    if (d.faire === 'commencer') return this.commencer(d.ou); if (!this.etape) return { dit: 'Aucun tri n’est en cours.' };
    if (d.faire === 'finir') return this.finir(); if (d.faire === 'annuler') return this.annuler();
    if (this.etape === 'accord' && d.faire === 'accord') return d.oui ? this.lire(this.maison) : this.finir('D’accord, je ne regarde rien.');
    if (this.etape === 'paquets') {
      const attente = this.paquets.filter(p => p.etat === 'attente'), vises = d.faire === 'tout' ? attente.filter(p => !(d.sauf ?? []).includes(p.n)) : d.faire === 'paquet' ? attente.filter(p => d.ns.includes(p.n)) : [];
      if (d.faire === 'sortir') { const p = this.paquets.find(p => p.n === d.n), f = p?.ids.includes(d.f) && d.f; if (f) { p.ids = p.ids.filter(i => i !== f); if (!p.ids.length) p.etat = 'laisse'; this.dire(p.ids.length ? 'Enlevé du paquet. On le verra après.' : `Paquet vide. On le verra après.${this.autres()}`); } return this.avancer(); }
      if (d.faire === 'suite') { for (const p of attente) p.etat = 'laisse'; return this.avancer(); }
      if (d.faire === 'paquet' && !vises.length) return { dit: 'Ce paquet est déjà réglé.' };
      if (d.faire === 'paquet' && !d.oui) { for (const p of vises) p.etat = 'laisse'; this.dire(`D’accord, pas ${vises.length > 1 ? 'ceux-là' : 'celui-là'}. On le${vises.length > 1 ? 's' : ''} verra après.${this.autres()}`); return this.avancer(); }
      if (vises.length) { for (const p of d.faire === 'tout' ? attente : []) if (!vises.includes(p)) p.etat = 'laisse'; return this.ranger(vises); }
    }
    if (this.etape === 'un') {
      // L'ordre doit viser le fichier que l'humain a sous les yeux, pas le suivant.
      const x = this.reste[this.i]; if (d.f !== x.id) return {}; const f = this.t.fichiers.get(x.id);
      if (d.faire === 'creer') { const n = this.propre(d.nom); if (!n) return { dit: 'Je n’ai pas compris le nom du dossier.' }; if (d.oui === undefined && !this.creer) { this.creer = n; this.dire(`Je n’ai pas de dossier « ${n} ». Je le crée ?`); return {}; } }
      if (d.faire === 'reponse') { const n = this.creer; this.creer = null; if (!d.oui || !n) { this.dire('D’accord. Où je le mets ?'); return {}; } return this.nouveau(f, n); }
      if (d.faire === 'nouveau') { const n = this.propre(d.nom); return n ? this.nouveau(f, n) : { dit: 'Je n’ai pas compris le nom du dossier.' }; }
      if (d.faire === 'passe') { this.pile.push({ genre: 'un', i: this.i, k: 0 }); this.bilan.laisses++; this.i++; return this.montrer('Je le laisse où il est.'); }
      if (!f) { this.i++; return this.montrer('Ce fichier n’est plus là.'); }
      if (d.faire === 'corbeille') return this.poser(f, { faire: 'corbeille' }, 'C’est jeté.');
      if (d.faire === 'dossier') { const l = d.d !== undefined ? [d.d].filter(x => this.dossiers.includes(x)) : this.chercher(d.nom); if (l.length === 1) return this.vers(f, l[0]); if (l.length) { this.idees = l.slice(0, 3); this.dire(`J’en ai ${l.length === 2 ? 'deux' : 'plusieurs'} qui s’appellent comme ça. Lequel ?`); return {}; } return d.sur ? this.faire({ faire: 'creer', f: d.f, nom: d.nom }) : { inconnu: true }; } // un mot dit au hasard ne crée rien : il faut « dans … »
    }
    return {};
  }

  // ---- préparer ----
  async commencer(ou) {
    if (this.etape) return { dit: 'Le tri est déjà ouvert.' }; const ici = ou !== 'maison'; if (ici && !this.t.racine) return { dit: 'Aucun dossier n’est ouvert. Dis « trie mes téléchargements ».' };
    // Une question d'une IA ne reste pas ouverte pendant le tri : un « oui » pourrait lui répondre.
    if (this.s.proposition) { this.s.proposition = null; this.s.envoyer('proposition', null); this.s.recevoir('L’humain a mis ta proposition de côté. Rien n’a bougé.'); } this.s.acces?.fin(null);
    this.avant = this.t.etat.dernier; this.ailleurs = !ici; this.pile = []; this.bilan = { ranges: 0, jetes: 0, laisses: 0 }; this.entree = null; this.creer = null; this.recents = []; this.t.prive = true; this.t.prives = (this.t.prives ?? 0) + 1;
    if (ici) return this.lire(null);
    this.maison = ['Downloads', 'Desktop', 'Documents'].map(x => join(homedir(), x)).filter(existsSync); this.etape = 'accord'; this.dire('Je vais lire tes Téléchargements, ton Bureau et tes Documents. Ils restent sur ce Mac, aucune IA ne les voit. Tu veux bien ?'); return {};
  }
  async lire(dossiers) {
    this.etape = 'lecture'; this.lus = { lus: 0, total: 0 }; this.dire('Je lis tes fichiers, sur ce Mac.'); this.lecture = this.preparer(dossiers).catch(e => this.finir(`Je n’ai pas pu lire ces dossiers : ${e.message}`)); return {};
  }
  /** La lecture peut être longue : elle avance à l'écran, et « stop » l'arrête. */
  async preparer(dossiers) {
    const moi = this.jeton = {}; if (dossiers) { this.entre = true; await this.t.ouvrir(dossiers, { prive: true }); }
    for (;;) { const l = [...this.t.fichiers.values()], n = l.filter(f => f.etat === 'attente').length; if (this.jeton !== moi) return; if (!n || !this.t.encours) break; this.lus = { lus: l.length - n, total: l.length }; this.dire('Je lis tes fichiers, sur ce Mac.'); await Promise.race([this.t.pret(), new Promise(r => setTimeout(r, 400))]); }
    if (this.jeton !== moi) return; const c = classer(this.t); if (!c.vrac) return this.finir(this.ailleurs ? 'Rien ne traîne : tout est déjà rangé.' : 'Ici, rien ne traîne. Pour tes vrais dossiers, dis « trie mes téléchargements ».');
    this.dossiers = c.dossiers.map(x => x.d); this.paquets = c.paquets.map((p, i) => ({ n: i + 1, vers: p.vers, ids: p.fichiers.map(f => f.id), photos: p.photos && !p.mots.size, pourquoi: this.ecrire(p), etat: 'attente' })); this.sigs = new Map(c.paquets.flatMap(p => p.fichiers.map(f => [f.id, f.sig]))); // ce qui change après l'annonce ne bougera pas
    this.etape = 'paquets'; const n = this.paquets.reduce((a, p) => a + p.ids.length, 0); if (!n) return this.unParUn('Je ne suis sûr de rien, alors c’est toi qui dis.');
    this.dire(`${pluriel(n, 'fichier a trouvé sa place', 'fichiers ont trouvé leur place')}. Je range tout ?`);
  }
  /** Les mots qui ont fait reconnaître un paquet, écrits comme dans les papiers. */
  ecrire(p) { const l = []; for (const [w] of [...p.mots].sort((a, b) => b[1] - a[1])) { if (l.length === 3) break; if (FORME.has(w) || VIDES.has(w)) continue; for (const f of p.fichiers) { const m = f.lignes.flatMap(x => x.t.match(/[\p{L}\d][\p{L}\d-]*/gu) ?? []).find(x => sa(x) === w); if (m) { l.push(/\d/.test(m) ? m : m.toLowerCase()); break; } } } return l; }

  // ---- étape 1 : les paquets ----
  async ranger(vises) {
    const pris = new Set(), gestes = vises.flatMap(p => p.ids.map(i => this.t.fichiers.get(i)).filter(Boolean).map(f => ({ faire: 'deplacer', f: f.id, de: f.r, sig: this.sigs.get(f.id), vers: this.libre(p.vers, f.nom, pris) })));
    const { faits, rates } = await this.executer(gestes), partis = new Set(faits.map(g => g.f)); for (const p of vises) { p.etat = 'range'; p.partis = p.ids; p.ids = p.ids.filter(i => partis.has(i)); } // un fichier qui n'a pas pu bouger revient à l'étape 2
    this.bilan.ranges += faits.length; this.pile.push({ genre: 'paquets', ns: vises.map(p => p.n), k: faits.length, ranges: faits.length });
    this.dire(rates.length ? `${pluriel(faits.length, 'fichier rangé', 'fichiers rangés')}, ${rates.length} impossible${rates.length > 1 ? 's' : ''}.` : `${pluriel(faits.length, 'fichier rangé', 'fichiers rangés')}${vises.length === 1 ? ` dans « ${basename(vises[0].vers)} »` : ''}.${this.autres()}`); return this.avancer();
  }
  /** Tant qu'il reste des paquets, la question reste posée. */
  autres() { const n = this.paquets.filter(p => p.etat === 'attente').length; return !n ? '' : n > 1 ? ' Je range les autres ?' : ' Et le dernier, je le range ?'; }
  avancer() { if (this.paquets.some(p => p.etat === 'attente')) { this.dire(this.dit); return {}; } return this.unParUn(this.bilan.ranges ? `${pluriel(this.bilan.ranges, 'fichier rangé', 'fichiers rangés')}. Pour le reste, c’est toi qui dis.` : 'Alors un par un. C’est toi qui dis.'); }

  // ---- étape 2 : un fichier à la fois ----
  unParUn(dit) {
    const c = classer(this.t), l = [...c.paquets.flatMap(p => p.fichiers.map(f => ({ f, notes: [{ d: p.vers }] }))), ...c.doute]; this.dossiers = [...new Set([...this.dossiers, ...c.dossiers.map(x => x.d)])];
    this.reste = l.map(x => ({ id: x.f.id, copie: x.copie ? { nom: x.copie.nom, dans: basename(parent(x.copie.r)) || this.t.nom } : null, notes: x.notes.filter(n => n.s === undefined || n.s > .05).slice(0, 3).map(n => n.d) })); this.gros = [...c.dossiers].sort((a, b) => b.n - a.n).map(x => x.d); this.i = 0; this.etape = 'un'; return this.montrer(dit);
  }
  montrer(dit = '') {
    while (this.i < this.reste.length && !this.t.fichiers.has(this.reste[this.i].id)) this.i++; if (this.i >= this.reste.length) return this.finir();
    const x = this.reste[this.i]; this.creer = null; this.sig = this.t.fichiers.get(x.id).sig; this.idees = [...new Set([...x.notes, ...this.recents, ...this.gros])].slice(0, 3); this.dire(`${dit ? dit + ' ' : ''}${x.copie ? `Celui-ci est une copie de « ${x.copie.nom} », déjà dans « ${x.copie.dans} ».` : this.i && dit ? 'Et celui-ci ?' : 'Où je mets celui-ci ?'}`); return {};
  }
  async poser(f, g, dit) {
    const { faits, rates } = await this.executer([{ ...g, f: f.id, de: f.r, sig: this.sig }]); if (!faits.length) { this.sig = this.t.fichiers.get(f.id)?.sig; this.dire(`Impossible : ${rates[0]}. Où je le mets ?`); return {}; }
    this.bilan[g.faire === 'corbeille' ? 'jetes' : 'ranges']++; this.pile.push({ genre: 'un', i: this.i, k: 1 + (this.cree ? 1 : 0), [g.faire === 'corbeille' ? 'jetes' : 'ranges']: 1 }); this.cree = false; this.i++; return this.montrer(dit);
  }
  vers(f, d) { this.recents = [d, ...this.recents.filter(x => x !== d)].slice(0, 3); return this.poser(f, { faire: 'deplacer', vers: this.libre(d, f.nom, new Set()) }, `Rangé dans « ${basename(d) || this.t.nom} ».`); }
  nouveau(f, nom) {
    // Un nouveau dossier naît à côté des dossiers déjà rangés.
    const n = new Map(); for (const d of this.dossiers) n.set(parent(d), (n.get(parent(d)) ?? 0) + 1); const chez = [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? this.t.lieux.find(l => /documents$/i.test(l)) ?? '', d = chez ? `${chez}/${nom}` : nom, la = join(this.t.racine, d);
    if (!this.t.arriveeSure(d, true)) { this.dire('Je ne peux pas créer de dossier ici. Où je le mets ?'); return {}; } if (!existsSync(la)) { mkdirSync(la, { recursive: true }); this.noter([{ faire: 'dossier', vers: d }]); this.cree = true; } if (!this.dossiers.includes(d)) this.dossiers.push(d); return this.vers(f, d);
  }
  propre(nom) { const n = String(nom ?? '').normalize('NFC').replace(/[/\\:\0\n]/g, ' ').replace(/^[\s.]+|[\s.?!]+$/g, '').replace(/\s+/g, ' ').slice(0, 60); return n && n[0].toUpperCase() + n.slice(1); }
  /** « Voiture », « le dossier des impôts », « Dupré » : le nom exact d'abord, puis les noms qui contiennent ces mots. */
  chercher(nom) { const q = motsPleins(nom ?? ''); if (!q.length) return []; const l = this.dossiers.map(d => ({ d, m: motsPleins(basename(d)) })).filter(x => q.every(w => x.m.some(y => presque(w, y)))), juste = l.filter(x => x.m.length === q.length); return (juste.length ? juste : l).map(x => x.d); }

  // ---- les gestes, et leur retour ----
  libre(d, nom, pris) { const e = extname(nom), b = nom.slice(0, nom.length - e.length), r = x => (d ? d + '/' : '') + x; let x = nom; for (let i = 2; existsSync(join(this.t.racine, r(x))) || pris.has(r(x).toLowerCase()); i++) x = `${b} ${i}${e}`; pris.add(r(x).toLowerCase()); return r(x); }
  /** Tout le tri tient dans une seule annulation : après la fin, « annule » remet tout comme avant. */
  noter(faits) { if (!faits.length) return; const l = this.s.annulables; if (!this.entree || !l.includes(this.entree)) l.push(this.entree = { racine: this.t.racine, faits: [], tri: true }); this.entree.faits.push(...faits); this.entree.quand = Date.now(); l.splice(0, l.length - 20); this.t.garderVite(); }
  async executer(gestes) { const r = await this.s.executer(gestes, true, f => this.noter([f])); await this.t.rafraichir(); await this.t.pret(4000); return r; }
  async annuler() {
    const a = this.pile.pop(); if (!a) return { dit: 'Il n’y a rien à annuler dans ce tri.' };
    if (a.k) { const { rates, restes } = await this.s.defaire(this.entree.racine, this.entree.faits.splice(-a.k)); this.entree.faits.unshift(...restes); if (!this.entree.faits.length) { this.s.annulables.splice(this.s.annulables.indexOf(this.entree), 1); this.entree = null; } this.t.garderVite(); await this.t.rafraichir(); this.bilan.ranges -= a.ranges ?? 0; this.bilan.jetes -= a.jetes ?? 0; if (rates.length) { this.dire(`Pas tout remis : ${rates[0]}.`); return {}; } } else this.bilan.laisses--;
    if (a.genre === 'paquets') { for (const p of this.paquets) if (a.ns.includes(p.n)) { p.etat = 'attente'; p.ids = p.partis; } this.etape = 'paquets'; this.dire('C’est remis comme avant. Je range tout ?'); return {}; }
    this.i = a.i; this.etape = 'un'; this.montrer(); this.dire(a.k ? 'C’est remis comme avant. Où je le mets ?' : 'On y revient. Où je le mets ?'); return {};
  }
  async finir(dit) {
    const b = this.bilan, laisses = this.etape === 'un' ? b.laisses + this.reste.slice(this.i).filter(x => this.t.fichiers.has(x.id)).length : this.etape === 'paquets' ? this.paquets.filter(p => p.etat !== 'range').reduce((a, p) => a + p.ids.length, 0) : 0, bouge = b.ranges + b.jetes; this.jeton = null; this.etape = null;
    dit ??= !bouge ? 'J’arrête le tri. Rien n’a bougé.' : `C’est fini. ${[b.ranges && pluriel(b.ranges, 'rangé', 'rangés'), b.jetes && `${b.jetes} à la corbeille`, laisses && pluriel(laisses, 'laissé en place', 'laissés en place')].filter(Boolean).join(', ')}. Dis « Ana, annule » pour tout remettre comme avant.`;
    // Les vrais dossiers se referment avant que l'IA puisse de nouveau regarder.
    if (this.entre && this.t.racine) { const l = [this.avant].flat().filter(d => d && existsSync(d)); if (l.length) await this.t.ouvrir(l.length > 1 ? l : l[0], { prive: true }); else this.t.fermerTout(); }
    this.ailleurs = this.entre = false; this.t.prive = false; this.t.emit('terrain'); this.s.envoyer('tri', { etape: null, dit }); return { fini: true };
  }
}
