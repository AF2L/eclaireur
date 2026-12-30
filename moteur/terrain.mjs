// Le terrain : le dossier ouvert, ses fichiers, leurs pages, ce que l'IA en a lu et noté.
import { createHash } from 'node:crypto';
import { watch, existsSync, linkSync, mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync, realpathSync, rmSync, statSync, utimesSync } from 'node:fs';
import { readFile, rm } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { homedir } from 'node:os';
import { execFile } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { lireExcel, lireCSV, decoder } from './lecteur.mjs';
import { reperes } from './reperes.mjs';
import { lireZip, tirer } from './zip.mjs';

const VERSION = 4; export const MAX = 4000;
const pareil = s => s.normalize('NFC').toLowerCase(), empreinte = s => createHash('sha1').update(s).digest('hex');
export const dedans = (chemin, dossier) => { const c = pareil(chemin), d = pareil(dossier); return c === d || c.startsWith(d + '/'); };
const IMAGES = new Set(['jpg', 'jpeg', 'png', 'heic', 'heif', 'webp', 'gif', 'tif', 'tiff', 'bmp']);
const MUETS = {
  'vidéo': ['mov', 'mp4', 'm4v', 'avi', 'mkv', 'webm'], 'son': ['mp3', 'm4a', 'wav', 'aiff', 'aif', 'caf', 'amr', 'aac', 'flac', 'ogg', 'opus'],
  'archive': ['zip', 'rar', '7z', 'gz', 'tar', 'dmg', 'iso', 'pkg', 'xz', 'bz2'],
  'fichier de création': ['sketch', 'psd', 'ai', 'fig', 'blend', 'glb', 'fbx', 'key', 'pages', 'numbers', 'pptx', 'ppt', 'xls', 'indd', 'svg'],
  'programme': ['app', 'exe', 'dll', 'dylib', 'so', 'bin', 'o', 'a', 'wasm'], 'police': ['ttf', 'otf', 'woff', 'woff2'], 'base de données': ['sqlite', 'db', 'store'],
};
const muet = new Map(Object.entries(MUETS).flatMap(([n, l]) => l.map(e => [e, n])));
const poids = f => f.motif || IMAGES.has(f.ext) ? 2 : f.ext === 'pdf' ? 1 : 0;
const TABLEAUX = new Set(['xlsx', 'xlsm', 'csv', 'tsv']);
/** Les dossiers du Mac ont un nom anglais sur le disque : on montre celui que l'humain connaît. */
const NOMS = { Downloads: 'Téléchargements', Desktop: 'Bureau', Documents: 'Documents', Pictures: 'Images', Movies: 'Vidéos', Music: 'Musique' };
export const nomDossier = c => (dirname(c) === homedir() && NOMS[basename(c)]) || basename(c);
export const sansAccent = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Texte comparable, avec pour chaque lettre sa place d'origine : guillemets, espaces, accents et ligatures ne comptent pas. */
function comparable(morceaux) {
  let t = ''; const ou = [];
  const poser = (c, l, i) => { if (c === ' ' && (t === '' || t.endsWith(' '))) return; t += c; ou.push([l, i]); };
  morceaux.forEach((s, l) => {
    for (let i = 0; i < s.length; i++) {
      for (const c of s[i].normalize('NFKD').replace(/\p{M}|\u00ad|\u200b/gu, '').toLowerCase()) poser(/\s/.test(c) ? ' ' : c === '’' || c === '‘' ? "'" : c === '“' || c === '”' || c === '«' || c === '»' ? '"' : c === '–' || c === '—' ? '-' : c, l, i);
    }
    poser(' ', l, s.length);
  });
  return { t, ou };
}

/** Le passage coupe-t-il un nombre ? « 290 € » dans « 1 290 € », « 50 € » dans « 1,50 € », « 400 € » dans « -400 € ». Rend le nombre entier. */
function nombreCoupe({ t, ou }, i, q) {
  const f = i + q.length, avant = t.slice(Math.max(0, i - 14), i), apres = t.slice(f, f + 14), debut = /^\d/.test(q), fin = /\d$/.test(q), meme = ou[i - 2]?.[0] === ou[i]?.[0];
  const g = debut && (/(?:^|[^\d.,])(\d[\d.,]*[.,])$/.exec(avant) ?? (/^\d{3}(?!\d)/.test(q) && meme && /(?:^|[^\d.,])(\d{1,3}(?: \d{3})* )$/.exec(avant)) ?? null) || (debut && /(?:^|[\s(])(-)$/.exec(avant));
  const d = fin && (/^([.,]\d+)/.exec(apres) || (/(?:^|\D)\d{1,3}$/.test(q) && ou[f - 1]?.[0] === ou[f + 1]?.[0] && /^((?: \d{3})+(?:[.,]\d+)?)(?!\d)/.exec(apres)));
  return g || d ? `${g ? g[1] : ''}${q}${d ? d[1] : ''}`.trim().slice(0, 60) : null;
}

export class Terrain extends EventEmitter {
  constructor(lecteur, donnees) {
    super(); this.setMaxListeners(50);
    this.lecteur = lecteur; this.copies = join(donnees, 'cache'); mkdirSync(this.copies, { recursive: true, mode: 0o700 }); this.donnees = realpathSync.native(donnees);
    // Cette marque dit au lecteur de ne jamais entrer ici : sinon Éclaireur lirait ses propres copies, sans fin.
    writeFileSync(join(donnees, '.eclaireur-donnees'), '');
    for (const n of readdirSync(this.copies)) if (/^[0-9a-f]{24}[.-]/.test(n)) rmSync(join(this.copies, n), { force: true }); // copies de l'ancien rangement
    for (const n of readdirSync(this.copies)) if (/^[0-9a-f]{16}$/.test(n) && Date.now() - statSync(join(this.copies, n)).mtimeMs > 14 * 864e5) rmSync(join(this.copies, n), { recursive: true, force: true }); // dossier plus ouvert depuis deux semaines
    this.cacheHors = join(this.copies, 'parcours'); for (const n of readdirSync(this.copies)) if (n.startsWith('parcours')) rmSync(join(this.copies, n), { recursive: true, force: true, maxRetries: 5, retryDelay: 20 });
    this.fEtat = join(donnees, 'etat.json');
    try { this.etat = JSON.parse(readFileSync(this.fEtat, 'utf8')); } catch { this.etat = {}; }
    this.etat.terrains ??= {}; this.etat.approuves ??= []; this.etat.fermes ??= []; this.etat.annulables ??= [];
    for (const [r, t] of Object.entries(this.etat.terrains)) { for (const f of t.fermes ?? []) this.etat.fermes.push({ chemin: join(r, f) }); delete t.fermes; }
    this.fichiers = new Map(); this.dossiers = []; this.lu = new Map();
  }
  garder() {
    clearTimeout(this.minuterie);
    this.minuterie = setTimeout(() => this.garderVite(), 250);
  }
  garderVite() { const t = this.fEtat + '.tmp'; writeFileSync(t, JSON.stringify(this.etat), { mode: 0o600 }); renameSync(t, this.fEtat); }
  get memoire() { return this.etat.terrains[this.racine] ??= { ids: {}, suivant: 1, notes: {} }; }

  /** Ouvre un dossier, ou plusieurs à la fois : Téléchargements, Bureau et Documents, posés côte à côte. */
  async ouvrir(demandes, { prive = false } = {}) {
    const l = [demandes].flat().map(c => realpathSync.native(c.replace(/(?!^)\/+$/, ''))), uniques = l.filter((c, i) => !l.some((d, j) => j !== i && dedans(c, d) && (pareil(c) !== pareil(d) || j < i)));
    let racine = uniques[0], lieux = []; if (uniques.length > 1) { racine = dirname(racine); while (!uniques.every(c => dedans(c, racine))) racine = dirname(racine); lieux = uniques.map(c => c.slice(racine.length + 1)); }
    const t0 = Date.now(), r = await this.lecteur.demander('parcourir', { racine, max: MAX, lieux }); this.duree = Date.now() - t0; this.lieux = lieux; this.pieces = new Map(lieux.map(l => [l, nomDossier(join(racine, l))]));
    for (const [l, n] of this.pieces) if ([...this.pieces.values()].filter(x => x === n).length > 1) this.pieces.set(l, l);
    if (this.prive && !prive) throw new Error('L’humain range ses fichiers. Attends la fin du tri.');
    this.oublierVeilles(); this.racine = racine; this.nom = lieux.length ? [...this.pieces.values()].join(', ').replace(/, ([^,]*)$/, ' et $1') : nomDossier(racine); this.fichiers = new Map(); this.lu.clear(); this.question = null; this.cherche = false;
    this.cache = join(this.copies, empreinte([racine, ...lieux].join('|')).slice(0, 16)); mkdirSync(this.cache, { recursive: true, mode: 0o700 }); const ici = new Date(); utimesSync(this.cache, ici, ici); this.emit('ouvert');
    // Ouvert pour le tri de l'humain : cela n'autorise aucune IA à y revenir.
    if (!prive) this.etat.dernier = uniques.length > 1 ? uniques : racine; if (!prive) for (const c of uniques) if (!this.etat.approuves.includes(c)) this.etat.approuves.push(c);
    this.poser(r); this.garder();
    // Un grand dossier bouge sans arrêt : plus il est long à relire, moins on le relit souvent.
    for (const c of uniques) try {
      const v = watch(c, { recursive: true }, (_, f) => { if (f && (/(^|\/)\./.test(f) || dedans(join(c, f), this.donnees))) return; clearTimeout(this.relire); this.relire = setTimeout(() => this.rafraichir().catch(() => {}), Math.max(400, this.duree * 6)); });
      v.on('error', () => {}); this.veilles.push(v);
    } catch {}
    this.emit('terrain');
  }
  /** Plus aucun dossier ouvert. */
  fermerTout() { this.oublierVeilles(); this.racine = null; this.nom = ''; this.lieux = []; this.pieces = new Map(); this.dossiers = []; this.projets = []; this.fichiers = new Map(); this.lu.clear(); this.question = null; this.emit('ouvert'); }
  oublierVeilles() { clearTimeout(this.relire); for (const v of this.veilles ?? []) v.close(); this.veilles = []; }
  async rafraichir() {
    const { racine, lieux } = this, t0 = Date.now(), r = await this.lecteur.demander('parcourir', { racine, max: MAX, lieux }); this.duree = Date.now() - t0;
    if (racine !== this.racine || lieux !== this.lieux) return;
    if (this.poser(r)) this.emit('terrain');
  }
  /** Le dossier de programme qui contient ce fichier, s'il y en a un : du code n'est pas un papier. */
  projetDe(r) { return this.projets.find(p => r.startsWith(p + '/')) ?? null; }
  /** Le premier fichier de même taille et de même texte : « devis (1).pdf » n'est qu'une copie. */
  copieDe(f) {
    if (!f.lignes.length) return null; const n = [...this.fichiers.values()].filter(x => x.lignes.length).length;
    if (this.jumeaux?.n !== n) { const m = new Map(); for (const x of [...this.fichiers.values()].sort((a, b) => a.nom.length - b.nom.length)) if (x.lignes.length && !x.dedans && !x.hors && !this.ferme(x)) { const c = x.taille + '|' + empreinte(x.lignes.map(l => l.t).join('\n')); if (!m.has(c)) m.set(c, x); x.cle = c; } this.jumeaux = { n, m }; }
    const j = this.jumeaux.m.get(f.cle); return j && j !== f ? j : null;
  }
  /** Le bloc où se range un fichier : son endroit s'il y en a plusieurs, sinon son premier dossier. */
  pieceDe(r) { if (!this.lieux.length) return r.includes('/') ? r.split('/')[0] : ''; const c = join(this.racine, r); for (const [l, n] of this.pieces) if (dedans(c, join(this.racine, l))) return n; return ''; }
  poser({ elements, coupe, total, projets }) {
    this.total = total; this.projets = projets ?? [];
    const m = this.memoire, avant = this.fichiers, apres = new Map(); let change = coupe !== this.coupe;
    this.coupe = coupe; this.numeros = new Map(elements.map(e => [e.r, e.i]));
    // Un élément fermé qui change de nom ou de place reste fermé : on le reconnaît à son numéro sur le disque.
    for (const x of [...this.etat.fermes]) {
      const r = this.relatif(x.chemin), i = r === null ? undefined : this.numeros.get(r); if (r === null && existsSync(x.chemin)) continue;
      const parti = x.i && i !== x.i && elements.find(e => e.i === x.i); if (parti) { if (i) this.etat.fermes.push({ chemin: x.chemin, i }); x.chemin = join(this.racine, parti.r); change = true; this.garder(); } else if (i && x.i !== i) { x.i = i; this.garder(); }
    }
    const dossiers = elements.filter(e => e.d).map(e => e.r);
    if (dossiers.join('\n') !== this.dossiers.join('\n')) change = true;
    this.dossiers = dossiers;
    for (const e of elements) {
      if (e.d) continue;
      const id = m.ids[e.r] ??= 'f' + m.suivant++, sig = e.t + '-' + e.m, vieux = avant.get(id);
      if (vieux && vieux.sig === sig && vieux.r === e.r) { apres.set(id, vieux); continue; }
      change = true;
      const ext = extname(e.r).slice(1).toLowerCase(), nom = basename(e.r);
      const f = { id, r: e.r, nom, ext, piece: this.pieceDe(e.r), taille: e.t, modif: e.m, sig, etat: 'attente', pages: [], lignes: [], total: 0 };
      f.motif = e.enLigne ? 'resté en ligne' : e.paquet ? 'paquet du Mac' : muet.get(ext) ?? (e.t > 150e6 ? 'trop gros' : null);
      f.enLigne = e.enLigne;
      if (vieux && vieux.sig !== sig) { this.lu.delete(id); this.emit('change', f); }
      apres.set(id, f);
    }
    for (const [id, f] of avant) if (f.hors || f.dedans && apres.get(f.dedans)?.sig === f.sigZip) apres.set(id, f); // ce qu'on regarde dans un ZIP reste ouvert tant que le ZIP ne change pas
    if (apres.size !== avant.size) change = true;
    this.fichiers = apres; this.jumeaux = null;
    this.preparer();
    return change;
  }
  chemin(f) { return f.ou ?? join(this.racine, f.r); }
  /** Où vont les copies de travail de ce fichier. Ce que l'humain regarde en parcourant son Mac a sa place à part, effacée dès qu'il a fini. */
  coin(f) { return f.hors ? this.cacheHors : this.cache; }
  /** Un fichier regardé en parcourant le Mac, hors du dossier ouvert. Aucune IA ne sait qu'il est là. */
  async regarderHors(e) {
    const id = 'h' + (this.nHors = (this.nHors ?? 0) + 1), ext = extname(e.n).slice(1).toLowerCase(), f = { id, r: e.ou, nom: e.n, ext, piece: '', taille: e.t, modif: e.m, sig: e.t + '-' + e.m, hors: true, ou: e.ou, etat: 'attente', pages: [], lignes: [], total: 0, enLigne: !!e.l };
    f.motif = e.l ? 'resté en ligne' : e.p ? 'paquet du Mac' : muet.get(ext) ?? (e.t > 150e6 ? 'trop gros' : null); mkdirSync(this.cacheHors, { recursive: true, mode: 0o700 }); this.fichiers.set(id, f); await this.extraire(f, true); return f;
  }
  preparerHors() { mkdirSync(this.cacheHors, { recursive: true, mode: 0o700 }); }
  oublierHors() { for (const [i, f] of this.fichiers) if (f.hors) this.fichiers.delete(i);
    // Une image peut être en train de s'écrire : on écarte le dossier d'un coup, puis on l'efface, sans jamais retenir l'humain.
    const vieux = `${this.cacheHors}-${Date.now()}-${this.ecartes = (this.ecartes ?? 0) + 1}`; try { renameSync(this.cacheHors, vieux); } catch { return; }
    const effacer = n => rm(vieux, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }).catch(() => n && setTimeout(() => effacer(n - 1), 500).unref()); effacer(5); }
  cle(f) { return createHash('sha1').update([VERSION, this.chemin(f), f.sig].join('|')).digest('hex').slice(0, 24); }
  relatif(chemin) { return pareil(chemin).startsWith(pareil(this.racine) + '/') ? chemin.slice(this.racine.length + 1) : null; }
  /** Une fermeture vaut pour le chemin complet, quel que soit le dossier ouvert. */
  fermeChemin(c) { return this.etat.fermes.some(x => dedans(c, x.chemin)); }
  ferme(f) { return !f.hors && this.etat.fermes.length > 0 && this.fermeChemin(join(this.racine, f.r)); }
  fermesIci() { return this.etat.fermes.map(x => this.relatif(x.chemin)).filter(r => r !== null && (!this.lieux.length || this.pieceDe(r))); }
  /** Une arrivée doit rester dans le dossier ouvert, même à travers un raccourci, et hors de ce qui est fermé. */
  arriveeSure(r, humain = false) { if (this.lieux.length && !this.lieux.some(l => dedans(join(this.racine, r), join(this.racine, l)))) return false; let d = join(this.racine, r); while (!existsSync(d)) d = dirname(d); try { const v = realpathSync.native(d); return dedans(v, realpathSync.native(this.racine)) && (humain || !this.fermeChemin(v) && !this.fermeChemin(join(this.racine, r))); } catch { return false; } }
  /** Ce que l'IA a le droit de connaître. */
  visibles() { return [...this.fichiers.values()].filter(f => !f.dedans && !f.hors && !this.ferme(f)); }
  fermer(r, oui) {
    const chemin = join(this.racine, r); this.etat.fermes = this.etat.fermes.filter(x => pareil(x.chemin) !== pareil(chemin)); if (oui) this.etat.fermes.push({ chemin, i: this.numeros.get(r) });
    this.garder(); this.emit('terrain');
  }

  preparer() {
    if (this.encours) { this.encore = true; return; }
    this.encours = (async () => {
      do {
        this.encore = false;
        const file = [...this.fichiers.values()].filter(f => f.etat === 'attente').sort((a, b) => poids(a) - poids(b) || b.modif - a.modif); // les textes d'abord, les photos à lire à la fin ; les récents avant les vieux
        const ouvrier = async () => { for (let f; (f = file.shift());) if (this.fichiers.get(f.id) === f) await this.extraire(f); };
        await Promise.all(Array.from({ length: 6 }, ouvrier));
      } while (this.encore);
      this.encours = null; this.menage(); this.emit('pret');
    })();
  }
  /** Efface les copies de travail des fichiers jetés, changés ou partis. */
  menage() { const bons = new Set([...this.fichiers.values()].map(f => this.cle(f))); try { for (const n of readdirSync(this.cache)) if (!bons.has(n.slice(0, 24))) rmSync(join(this.cache, n), { force: true }); } catch {} }
  /** Attend que tout soit préparé, ou « ms » au plus. Rend le nombre de fichiers encore en préparation. */
  async pret(ms) {
    if (ms === undefined) { while (this.encours) await this.encours; return 0; }
    let m; await Promise.race([this.pret(), new Promise(r => { m = setTimeout(r, ms); })]); clearTimeout(m); return this.visibles().filter(f => f.etat === 'attente').length;
  }
  /** Prépare tout de suite les fichiers demandés, sans attendre le reste du dossier. */
  async pretPour(ids) { await Promise.all([...new Set(ids)].map(i => this.fichiers.get(String(i ?? '').trim())).filter(f => f?.etat === 'attente' && !this.ferme(f)).map(f => this.extraire(f, true))); }
  extraire(f, presse) { return f.travail ??= this.preparerUn(f, presse).then(() => { if (this.fichiers.get(f.id) === f) this.emit('fichier', f); }); }
  async preparerUn(f, presse) {
    const cle = this.cle(f), cache = this.coin(f), chemin = this.chemin(f), json = join(cache, cle + '.json');
    try {
      let r;
      if (existsSync(json)) r = JSON.parse(await readFile(json, 'utf8'));
      else if (f.motif) {
        r = { muet: f.motif, pages: [{ w: 3, h: 4, l: [] }], total: 0 };
        if (!f.enLigne) try { const v = await this.lecteur.demander('image', { f: chemin, l: 480, sortie: join(cache, cle + '-0-480.jpg') }); r.pages[0] = { w: v.w, h: v.h, l: [] }; } catch {}
      } else {
        const d = { f: chemin, pdf: join(cache, cle + '.pdf'), presse }; let avis;
        if (TABLEAUX.has(f.ext)) { const x = f.ext.startsWith('xls') ? await lireExcel(d.f) : lireCSV(decoder(await readFile(d.f))); d.tableaux = x.feuilles; avis = x.avis; }
        r = await this.lecteur.demander('ouvrir', d); r.avis = [avis, r.avis].filter(Boolean).join(' ; ');
      }
      if (!existsSync(json)) { const t = json + '.' + process.pid + f.id; writeFileSync(t, JSON.stringify(r), { mode: 0o600 }); renameSync(t, json); }
      f.pages = r.pages.map(p => ({ w: p.w, h: p.h })); f.total = r.total;
      f.lignes = r.pages.flatMap((p, i) => p.l.map(l => ({ p: i, t: l.t, b: l.b, m: l.m })));
      f.avis = r.avis ?? null; f.source = r.pdf ? join(cache, cle + '.pdf') : null; f.image = !!r.image; f.muet = r.muet ?? null; f.etat = 'pret'; f.txt = f.mots = null;
    } catch (e) { f.etat = 'illisible'; f.muet = f.motif = e.message; f.pages = [{ w: 3, h: 4 }]; f.lignes = []; }
  }
  /** Un fichier qui change de place garde ses copies de travail : rien n'est relu. */
  bougerCopies(de, vers) {
    const f = [...this.fichiers.values()].find(f => f.r === de); if (!f) return; const a = this.cle(f), b = this.cle({ ...f, r: vers });
    try { for (const n of readdirSync(this.cache)) if (n.startsWith(a)) { const v = join(this.cache, b + n.slice(24)); if (!existsSync(v)) linkSync(join(this.cache, n), v); } } catch {} // l'ancienne reste lisible le temps qu'une image en route finisse ; le ménage l'enlève ensuite
  }
  /** Image d'une page, fabriquée à la demande puis gardée. */
  async image(f, p, l) {
    for (let n = 0; ; n++) {
      const g = this.fichiers.get(f.id) ?? f; try { return await this.uneImage(g, p, l); } catch (e) {
        // Le fichier change de dossier en ce moment même : sa nouvelle adresse arrive. Sinon, un Mac très occupé refuse parfois une fois.
        if (this.lecteur.ferme || g.enLigne || n >= (existsSync(this.chemin(g)) ? 1 : 6)) throw e; await new Promise(r => setTimeout(r, 300));
      }
    }
  }
  async uneImage(f, p, l) {
    const dest = join(this.coin(f), `${this.cle(f)}-${p}-${l}.jpg`);
    if (existsSync(dest)) return dest;
    if (f.enLigne) throw new Error('fichier resté en ligne');
    const enCours = this.images ??= new Map();
    if (!enCours.has(dest)) enCours.set(dest, this.lecteur.demander('image', { f: f.source ?? this.chemin(f), p, l, sortie: dest, presse: true }).finally(() => enCours.delete(dest)));
    await enCours.get(dest); return dest;
  }

  /** « Zoome sur la personne du milieu » : où sont les personnes, les visages et les mots d'une page. Rien n'est gardé sur le disque, rien ne part. */
  async reperes(f, p, mots) {
    const lignes = f.lignes.filter(l => l.p === p).map(({ t, b, m }) => ({ t, b, m })); if (mots) return { lignes };
    const cle = `${this.cle(f)}-${p}`, vus = this.vusLa ??= new Map(); if (vus.has(cle)) return vus.get(cle);
    const t = this.image(f, p, 2000).then(im => this.lecteur.demander('reperer', { f: im })).then(({ corps, bustes, visages, betes, objets }) => ({ corps, bustes, visages, betes, objets: objets ?? [] }));
    vus.set(cle, t); t.catch(() => vus.delete(cle)); if (vus.size > 40) vus.delete(vus.keys().next().value); return t;
  }

  /** Un fichier d'un ZIP, copié à part le temps de le regarder. Le ZIP n'est pas touché. */
  async dedans(f, n) {
    const id = `${f.id}z${n}`, la = this.fichiers.get(id); if (la) { await this.extraire(la, true); return la; } const x = (await lireZip(this.chemin(f))).entrees.find(e => e.n === n); if (!x) throw new Error('ce fichier n’est plus dans le ZIP');
    const ext = extname(x.nom).slice(1).toLowerCase(), ou = join(this.coin(f), `${this.cle(f)}-z${n}${ext ? '.' + ext.replace(/[^a-z0-9]/g, '') : ''}`); if (!existsSync(ou)) writeFileSync(ou, await tirer(this.chemin(f), x), { mode: 0o600 });
    const g = { id, r: `${f.r}/${x.nom}`, nom: x.nom, ext, piece: f.piece, taille: x.taille, modif: f.modif, sig: `${f.sig}-z${n}`, sigZip: f.sig, dedans: f.id, hors: f.hors, ou, etat: 'attente', pages: [], lignes: [], total: 0, motif: muet.get(ext) ?? null };
    this.fichiers.set(id, g); await this.extraire(g, true); return g;
  }
  /** Certains sons du Mac sont inconnus de l'écran : une copie lisible est faite ici, l'original ne bouge pas. */
  async son(f) {
    const dest = join(this.coin(f), this.cle(f) + '-son.m4a'); if (existsSync(dest)) return dest; const enCours = this.sons ??= new Map();
    if (!enCours.has(dest)) enCours.set(dest, new Promise((ok, ko) => { const t = dest + '.' + process.pid + '.m4a'; execFile('/usr/bin/afconvert', ['-f', 'm4af', '-d', 'aac', this.chemin(f), t], { timeout: 120000 }, e => { if (e) { rmSync(t, { force: true }); ko(new Error('son illisible')); } else { renameSync(t, dest); ok(dest); } }); }).finally(() => enCours.delete(dest)));
    return enCours.get(dest);
  }

  // ---- lecture par l'IA ----
  nouvelleQuestion(q) { this.question = q; this.lu.clear(); this.cherche = false; }
  /** L'explorateur note lui-même chaque ligne envoyée à l'IA. */
  noterLecture(f, a, b) {
    const l = [...(this.lu.get(f.id) ?? []), [a, b]].sort((x, y) => x[0] - y[0]), s = [];
    for (const x of l) { const d = s.at(-1); if (d && x[0] <= d[1] + 1) d[1] = Math.max(d[1], x[1]); else s.push([...x]); }
    this.lu.set(f.id, s);
  }
  part(f) { const n = Math.max(1, f.lignes.length); return Math.min(1, (this.lu.get(f.id) ?? []).reduce((a, [x, y]) => a + y - x + 1, 0) / n); }
  bilan() { const v = this.visibles(); return { ouverts: v.filter(f => this.lu.has(f.id)).length, total: v.length, muets: v.filter(f => f.muet).length, cherche: this.cherche || 0, coupe: !!this.coupe }; }
  note(f) { if (f.hors) return null; const n = this.memoire.notes[f.r]; return n ? { texte: n.texte, perimee: n.sig !== f.sig } : null; }
  poserNote(f, texte) { this.memoire.notes[f.r] = { texte, sig: f.sig, quand: Date.now() }; this.garder(); this.emit('fichier', f); }

  /** Retrouve des mots exacts dans un fichier et rend leur place sur les pages. */
  trouver(f, mots, ligne) {
    const q = comparable([mots]).t.trim();
    if (q.replace(/[^\p{L}\p{N}]/gu, '').length < 2) return { erreur: 'passage trop court' };
    const c = f.txt ??= comparable(f.lignes.map(l => l.t));
    const lieux = []; let coupes = null; for (let i = c.t.indexOf(q); i >= 0 && lieux.length < 500; i = c.t.indexOf(q, i + 1)) {
      // Des mots entiers seulement : « 50 € » ne doit pas être trouvé dans « 150 € ».
      const av = c.t[i - 1], ap = c.t[i + q.length], lettre = x => x !== undefined && /[\p{L}\p{N}]/u.test(x);
      if ((lettre(av) && lettre(q[0])) || (lettre(ap) && lettre(q.at(-1)))) continue;
      const entier = nombreCoupe(c, i, q); if (entier) { coupes ??= entier; continue; }
      lieux.push(i);
    }
    if (!lieux.length) return { erreur: coupes ? `coupe un nombre (« ${coupes} ») : cite le nombre entier,` : 'introuvable' };
    const no = i => c.ou[i][0] + 1, i = ligne ? lieux.reduce((a, b) => Math.abs(no(b) - ligne) < Math.abs(no(a) - ligne) ? b : a) : lieux[0];
    if (lieux.length > 1 && lieux.filter(x => no(x) === no(i)).length > 1) return { erreur: `revient plusieurs fois dans la même ligne (${no(i)}) : cite plus de mots,` };
    if (lieux.length > 1 && (!ligne || Math.abs(no(i) - ligne) > 3)) return { erreur: `revient ${lieux.length} fois (lignes ${[...new Set(lieux.map(no))].slice(0, 12).join(', ')}) : précise « ligne », ou cite plus de mots,` };
    const [l0, i0] = c.ou[i], [l1, i1] = c.ou[i + q.length - 1], traits = [];
    let texte = '';
    for (let l = l0; l <= l1; l++) {
      const L = f.lignes[l], d = l === l0 ? i0 : 0, a = l === l1 ? i1 + 1 : L.t.length, [bx, by, bw, bh] = L.b, n = Math.max(1, L.t.length);
      const m = L.m.filter(([s, e]) => e > d && s < a);
      // Dans un tableau, le libellé et le montant sont loin l'un de l'autre : deux traits, pas une barre qui traverse le vide.
      const vide = bh * f.pages[L.p].h / f.pages[L.p].w * 3, bouts = [];
      for (const [, , g, r] of m.length ? [...m].sort((p, q) => p[2] - q[2]) : [[0, 0, bx + bw * d / n, bx + bw * a / n]]) { const b = bouts.at(-1); if (b && g - b[1] < vide) b[1] = Math.max(b[1], r); else bouts.push([g, r]); }
      for (const [x0, x1] of bouts) if (x1 > x0) traits.push({ p: L.p, x: x0, y: by, w: x1 - x0, h: bh });
      texte += (texte ? ' ' : '') + L.t.slice(d, a);
    }
    return { traits, texte: texte.replace(/\s+/g, ' ').trim(), ligne: l0 + 1, ailleurs: lieux.length - 1 };
  }

  /** Vue envoyée à l'écran (l'humain voit tout, y compris ce qui est fermé à l'IA). */
  resume(f) { const n = this.note(f), k = reperes(f); return { id: f.id, nom: f.nom, titre: k.titre, detail: k.detail, dedans: f.dedans ?? (f.hors ? 'hors' : undefined), r: f.r, piece: f.piece, ext: f.ext, modif: f.modif, etat: f.etat, muet: f.muet, w: f.pages[0]?.w ?? 3, h: f.pages[0]?.h ?? 4, np: f.pages.length, sig: f.sig, note: n && !n.perimee ? n.texte : null, ferme: this.ferme(f), lu: this.lu.has(f.id) ? +this.part(f).toFixed(3) : 0 }; }
  vue() { return { racine: this.racine, nom: this.nom, coupe: !!this.coupe, total: this.total, lieux: Object.fromEntries([...this.pieces].map(([l, n]) => [n, l])), dossiers: this.dossiers.filter(d => !d.includes('/')), fermes: this.racine ? this.fermesIci() : [], question: this.question, fichiers: [...this.fichiers.values()].map(f => this.resume(f)) }; }
}
