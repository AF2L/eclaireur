// Le parcours : tout le Mac, comme avec le Finder. Les disques, les dossiers, les informations, et les gestes.
// Trois règles : aucune IA ne voit ce que l'humain parcourt ; rien ne bouge sans un oui ; rien n'est jamais remplacé.
import { watch } from 'node:fs';
import { lstat, stat } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { basename, dirname, extname, join } from 'node:path';
import { homedir } from 'node:os';
import { nu, motsPleins } from '../page/js/ordres.js';
import { singulier } from '../page/js/libre.js';
import { octets, quand, duree } from '../page/js/tailles.js';
import { dedans } from './terrain.mjs';
import { lireZip } from './zip.mjs';
import { demandes, reprendre, sansGeste } from './demandes.mjs';
import { nomDit } from './reperes.mjs';

const NUAGE = 'Library/Mobile Documents/com~apple~CloudDocs';
const LIEUX = [['Desktop', 'Bureau'], ['Documents', 'Documents'], ['Downloads', 'Téléchargements'], ['Pictures', 'Images'], ['Movies', 'Vidéos'], ['Music', 'Musique'], [NUAGE, 'iCloud Drive'], ['', 'Mon dossier personnel']];
const RACINES = { '/Users': 'Utilisateurs', '/System': 'Système', '/Library': 'Bibliothèque', '/Applications': 'Applications', '/Users/Shared': 'Partagé' };
export const COULEURS = ['Gris', 'Vert', 'Violet', 'Bleu', 'Jaune', 'Rouge', 'Orange']; // l'ordre du Mac : 1 à 7
const REGLAGES = { stockage: 'x-apple.systempreferences:com.apple.settings.Storage', acces: 'x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension?Privacy_AllFiles' };
/** Les sortes de fichiers que Spotlight sait reconnaître, et leurs terminaisons pour les disques qu'il ne connaît pas. */
const SORTES = { photo: ['kMDItemContentTypeTree == "public.image" && (kMDItemAcquisitionModel == "*" || kMDItemContentType == "public.heic")', 'jpg jpeg heic', 'photo', 'photos'], image: ['kMDItemContentTypeTree == "public.image"', 'jpg jpeg heic png gif webp tif tiff bmp', 'image', 'images'], video: ['kMDItemContentTypeTree == "public.movie"', 'mov mp4 m4v avi mkv webm', 'vidéo', 'vidéos'], pdf: ['kMDItemContentType == "com.adobe.pdf"', 'pdf', 'PDF', 'PDF'], son: ['kMDItemContentTypeTree == "public.audio"', 'mp3 m4a wav aac flac aiff', 'son', 'sons'],
  // Les sortes que l'on demande par leur sigle : reconnues à la fin de leur nom.
  ...Object.fromEntries([['word', 'docx doc', 'document Word', 'documents Word'], ['excel', 'xlsx xls xlsm', 'tableau Excel', 'tableaux Excel'], ['powerpoint', 'pptx ppt', 'présentation PowerPoint', 'présentations PowerPoint'], ['csv', 'csv', 'tableau CSV', 'tableaux CSV'], ['zip', 'zip', 'ZIP', 'ZIP'], ['jpeg', 'jpg jpeg', 'image JPEG', 'images JPEG'], ['png', 'png', 'image PNG', 'images PNG'], ['heic', 'heic', 'photo HEIC', 'photos HEIC'], ['gif', 'gif', 'image GIF', 'images GIF'], ['raw', 'dng cr2 cr3 nef arw raf orf rw2', 'photo RAW', 'photos RAW'], ['mp4', 'mp4', 'vidéo MP4', 'vidéos MP4'], ['mov', 'mov', 'vidéo MOV', 'vidéos MOV']].map(([s, x, un, des]) => [s, [x.split(' ').map(e => `kMDItemFSName == "*.${e}"c`).join(' || '), x, un, des]])) };
/** « Grosses vidéos, les plus lourdes », mais « gros PDF, les plus lourds ». */
const grosses = s => /^(?:photo|image|vidéo|présentation)/.test(s) ? `grosses ${s}, les plus lourdes` : `gros ${s}, les plus lourds`;
const PAPIERS = '(kMDItemContentType == "com.adobe.pdf" || kMDItemContentTypeTree == "public.composite-content" || kMDItemContentTypeTree == "public.image" || kMDItemContentTypeTree == "public.movie")';
/** Les fichiers de fabrication des programmes passent en dernier : un humain ne les cherche presque jamais. */
const TECHNIQUE = /\.(?:[cm]?[jt]sx?|json|css|scss|map|lock|py|pyc|rb|php|go|rs|java|kt|swift|[ch]|cpp|hpp|m|mm|o|a|dylib|so|sh|sql|ya?ml|toml|plist|xml|strings|log|pbxproj|xcconfig|db|sqlite)$|\/(?:build|dist|vendor|target|site-packages|DerivedData|Pods|__pycache__|venv|caches?)\//i;
/** « Supprime le numéro » : la dictée a coupé la phrase avant le chiffre. */
const COUPEE = /^(?!ouvre|montre|affiche|va )\p{L}+(?:[- ]moi)?(?: \p{L}+){0,5} (?:le|la|les) num[ée]ros?[\s.!?]*$/iu;
const BRANCHE = /^(?:(?:le|la|mon|ma) )?(?:ssd|disque|cle|usb|externe|carte sd)(?: (?:usb|dur|externe|branchee?|ssd|sd))*$/;
const LONG = Symbol('long'), MONTRES = 2000, combien = (n, un, des) => `${n.toLocaleString('fr-FR')} ${n > 1 ? des : un}`, maj = t => t ? t[0].toUpperCase() + t.slice(1) : t;
const radical = w => nu(singulier(w));
const nomDe = l => l.length === 1 ? `« ${l[0].nom} »` : `${l.length} éléments`, article = l => l.length === 1 ? 'il' : 'ils';
/** Le genre d'un fichier, en français. Le Mac ne le donne qu'en anglais à un programme sans fenêtre. */
const GENRES = Object.entries({ 'document PDF': 'pdf', 'document Word': 'doc docx', 'tableau Excel': 'xls xlsx xlsm', 'présentation': 'ppt pptx key', 'document Pages': 'pages', 'tableau Numbers': 'numbers', tableau: 'csv tsv', texte: 'txt rtf md log', image: 'jpg jpeg png heic heif webp gif tif tiff bmp svg', 'vidéo': 'mov mp4 m4v avi mkv webm', son: 'mp3 m4a wav aiff aif caf aac flac ogg opus', archive: 'zip rar 7z gz tar xz bz2', 'image disque': 'dmg iso', installateur: 'pkg mpkg', 'page web': 'html htm webloc', courrier: 'eml', programme: 'js mjs ts py swift sh command php c h cpp java rb go rs css json yml yaml xml sql plist', police: 'ttf otf woff woff2' }).flatMap(([g, l]) => l.split(' ').map(e => [e, g]));
const genres = new Map(GENRES), ext = n => extname(n).slice(1).toLowerCase(), genre = e => e.a ? e.d ? 'raccourci vers un dossier' : 'raccourci' : e.d ? 'dossier' : genres.get(ext(e.n)) ?? (ext(e.n) ? `fichier ${ext(e.n).toUpperCase()}` : 'fichier');
/** Copier un raccourci ne copie pas ce qu'il montre : l'humain doit le savoir avant de dire oui. */
const liens = l => { const x = l.filter(e => e.a); return !x.length ? '' : l.length === 1 ? ' C’est un raccourci : ce qu’il montre ne part pas avec.' : ` Attention, ${x.length > 1 ? `${x.length} sont des raccourcis : ce qu’ils montrent` : `« ${x[0].nom} » est un raccourci : ce qu’il montre`} ne part pas avec.`; };
const la = c => lstat(c).then(() => true, () => false);
/** De quoi reconnaître un fichier plus tard. Rien si le Mac ne laisse pas regarder. */
const empreinte = c => lstat(c).then(s => s.isDirectory() ? 'd' : `${s.size}-${Math.floor(s.mtimeMs / 1000)}`, () => null);
const lancer = (p, a, o = {}) => new Promise(ok => execFile(p, a, { timeout: 20000, maxBuffer: 20e6, ...o }, (e, s) => ok(e && !s ? null : s)));

/** Deux noms de dossier se valent sans les accents, les tirets, les petits mots ni les pluriels. */
const memeNom = s => nu(s.replace(/[_.-]/g, ' ')).split(' ').map(radical).filter(w => !/^(?:de|du|des|d|l|la|le|les|et|dossier|mon|ma|mes)$/.test(w)).join(' ');
export class Parcours {
  constructor(scene, { maison = homedir(), ouvreur = a => execFile('/usr/bin/open', a, () => {}), zone = null } = {}) {
    this.zone = zone; /* essais : Spotlight ne regarde que là */ this.s = scene; this.t = scene.t; this.l = scene.t.lecteur; this.maison = maison; this.ouvreur = ouvreur; this.tour = Promise.resolve(); this.patience = 2500; this.retenus = new Map(); this.aReprendre = null; this.disques = []; this.lieux = []; this.noms = []; this.vide(); this.t.etat.chantiers ??= [];
  }
  vide() { this.place = null; this.rev = 1; this.envoyee = 0; this.pile = []; this.lignes = []; this.connus = new Map(); this.numeros = new Map(); this.n ??= 0; /* un numéro ne sert qu'une fois : l'écran garde les images par numéro */ this.porte = this.question = this.fiche = this.f = this.refus = null; this.choix = { par: 'nom', envers: false, caches: false }; this.compte = {}; this.accueil = false; }
  get etape() { return !this.place ? null : this.fiche ? 'infos' : this.f ? 'fichier' : this.place.genre; }

  // ---- ce que l'écran reçoit ----
  vue(dit = this.dit) {
    this.dit = dit; const p = this.place; if (!p) return { etape: null, dit }; const q = this.question, w = this.travail;
    const v = { etape: this.etape, dit, titre: this.titre(), chemin: p.c ? this.fil(p.c) : [], complet: this.complet, accueil: this.accueil || undefined, refus: this.refus?.code ?? null, tri: this.choix, porte: this.porte && { nom: nomDe(this.porte.l), n: this.porte.l.length, genre: this.porte.genre }, question: q && { id: q.id, texte: q.texte, fort: q.fort, lignes: q.lignes.slice(0, 40), total: q.lignes.length }, travail: w && { titre: w.titre, fait: w.fait, total: w.total, unite: w.unite }, lequel: this.lequel?.d?.faire === 'ejecter' ? this.lequel.t : undefined };
    if (this.etape === 'disques') v.lignes = [...this.disques, ...this.lieux].map(x => ({ i: x.i, nom: x.nom, genre: x.genre, total: x.total, libre: x.libre, lecture: x.lecture, format: x.format }));
    else if (this.etape === 'infos') v.fiche = { nom: this.fiche.nom, i: this.fiche.i, d: this.fiche.d, img: this.fiche.img, sig: this.fiche.sig, lignes: this.fiche.lignes, disque: this.fiche.disque };
    else if (this.etape === 'fichier') { v.f = this.t.resume(this.f); v.i = this.ouvertI; const l = this.lignes.filter(e => !e.d), k = l.findIndex(e => e.i === this.ouvertI); v.rang = k + 1; v.sur = l.length; }
    else { const ici = this.ici(); Object.assign(v, this.compte, { disque: this.disque && { nom: this.disque.nom, total: this.disque.total, libre: this.disque.libre }, lignes: this.lignes.slice(0, MONTRES).map(e => ({ i: e.i, nom: e.nom, d: e.d || undefined, t: e.t, m: e.m, g: genre(e), a: e.a, l: e.l, v: e.v, k: e.k, p: e.partiel || undefined, e: e.e?.map(x => { const [n, c] = x.split('\n'); return { nom: n, c: +c || 0 }; }), ou: e.ou && p.genre !== 'corbeille' && dirname(e.ou) !== ici ? this.fil(dirname(e.ou)).slice(-2).join(' › ') : undefined, sig: `${e.t}-${e.m}` })) }); }
    return v;
  }
  /** Une longue liste n'est renvoyée que si elle a changé. « discret » : la phrase change à l'écran, sans être dite à voix haute. */
  dire(dit, discret) { if (this.brouillon) { this.brouillon.refus ??= dit; return {}; } const v = this.vue(dit); if (discret) v.discret = true; if (v.lignes && this.envoyee === this.rev) { delete v.lignes; v.meme = true; } else if (v.lignes && this.s.ecrans.size) this.envoyee = this.rev; this.s.envoyer('parcours', v); return {}; }
  ici() { return this.place?.genre === 'dossier' ? this.place.c : null; }
  /** Le nom qu'un humain connaît, plutôt que celui du disque. */
  nom(c) {
    const d = this.disques.find(d => d.c === c); if (d) return d.nom; const r = c === this.maison ? '' : c.startsWith(this.maison + '/') ? c.slice(this.maison.length + 1) : null; return (r !== null && LIEUX.find(l => l[0] === r)?.[1]) || (r === '.Trash' && 'Corbeille') || (r === 'Library' && 'Bibliothèque') || RACINES[c] || basename(c);
  }
  /** Le chemin, du disque jusqu'ici, en mots. Ce qui est chez l'humain commence chez lui. */
  fil(c) { const l = []; for (let x = c; ; x = dirname(x)) { l.unshift(this.nom(x)); if (x === '/' || x === this.maison || this.disques.some(d => d.c === x) || LIEUX.some(([r]) => r && x === join(this.maison, r))) return l; } }
  titre() { const p = this.place; return p.genre === 'disques' ? 'Mon Mac' : p.genre === 'corbeille' ? 'Corbeille' : p.genre === 'cherche' ? p.titre : this.nom(p.c); }
  disqueDe(c) { return [...this.disques].sort((a, b) => b.c.length - a.c.length).find(d => d.c === '/' || dedans(c, d.c)) ?? this.disques[0]; }

  /** Une chose à la fois : deux ordres dits d'affilée ne se marchent jamais dessus. « stop » passe devant. */
  agir(d) { if (d.accueil) this.accueil = true; if (d.faire === 'stop') return Promise.resolve(this.stop()); const r = this.tour.then(() => this.faire(d)).catch(e => { this.dire(this.excuse(e)); return {}; }); this.tour = r; return r; }
  /** Une fenêtre d'autorisation du Mac retient la lecture tant que l'humain n'y a pas répondu. On n'attend pas avec elle : l'écran le dit,
   *  les demandes suivantes passent, et « suite » reprend toute seule dès que le Mac laisse lire, sauf si l'humain a demandé autre chose. */
  async patienter(cle, lire, nom, suite = null, { delai = this.patience, dit = `« ${nom} » ne s’ouvre pas encore. Si le Mac te demande ton accord, réponds dans sa fenêtre` } = {}) {
    let p = this.retenus.get(cle), m; if (!p) { p = lire(); this.retenus.set(cle, p); const fin = () => this.retenus.delete(cle); p.then(fin, fin); }
    const r = await Promise.race([p, new Promise(ok => { m = setTimeout(ok, delai, LONG); })]); clearTimeout(m); if (r !== LONG) return r;
    if (suite) { const j = this.aReprendre = {}, reprendre = () => { if (this.aReprendre === j && this.place) this.agir(suite); }; p.then(reprendre, reprendre); }
    throw Object.assign(new Error(dit), { code: 'attente' });
  }
  excuse(e) { return e.code === 'acces' ? `${maj(e.message)}. Dis « donne tous les accès » pour voir comment faire.` : `${maj(e.message)}.`; }
  /** Les éléments désignés par l'écran, tels qu'ils étaient quand l'humain les a vus. */
  vises(ns) { return [...new Set(ns ?? [])].map(i => this.connus.get(i)).filter(Boolean); }

  /** Une IA se met au travail alors que l'humain n'a encore rien demandé : l'écran lui laisse la place. */
  ceder() { if (!this.accueil) return Promise.resolve(); const r = this.tour.then(() => { if (!this.accueil) return; this.finirVite(); this.dit = null; this.s.envoyer('parcours', { etape: null }); }).catch(() => {}); this.tour = r; return r; }

  async faire(d) {
    if (d.faire === 'demande') { this.lequel = null; return this.demande(d); }
    if (!['relu', 'disquesChanges'].includes(d.faire)) { this.aReprendre = null; this.coupee = false; }
    if (!['commencer', 'relu', 'disquesChanges'].includes(d.faire)) this.accueil = false;
    if (d.faire === 'commencer') return this.commencer(d); if (!this.place) return ['relu', 'disquesChanges'].includes(d.faire) ? {} : { dit: 'Dis « montre mes disques ».' };
    if (d.faire === 'disquesChanges') return this.disquesChanges(); if (d.faire === 'relu') { if (this.ici() !== d.c) return {}; const n = this.rev, suit = this.dit === this.annonce(); let parti = null; await this.relire().catch(async e => { if (e.code === 'parti') parti = await this.aller({ genre: 'disques' }, `« ${this.nom(d.c)} » n’est plus là.`, { garder: false }); }); if (parti) return parti; return this.f || this.fiche || this.rev === n ? {} : this.dire(suit ? this.annonce() : undefined, true); }
    // « Déballe », puis « le 2 » : le numéro répond à « Dis lequel », il n'ouvre pas le fichier.
    if (!['relu', 'disquesChanges'].includes(d.faire)) { const q = this.lequel; this.lequel = null; if (q && d.faire === 'entrer' && d.ns && q.place === this.place && Date.now() - q.t < 20000) { if (!q.texte) d = { ...q.d, ns: d.ns }; else { const k = d.ns.map(i => (q.vus ?? this.lignes.map(l => l.i)).indexOf(i) + 1); if (k.every(x => x > 0)) { const c = k.map(x => `le numéro ${x}`).join(' et '), m = /^(\p{L}+(?:[- ]moi)?) ((?:en|dans|vers|sur|à) .+)$/iu.exec(q.texte); return { redire: m ? `${m[1]} ${c} ${m[2]}` : `${q.texte} ${c}` }; } } } }
    if (d.faire === 'repondre') return this.repondre(d); if (d.nomme) { let l = this.trouverNom(d.nomme); if (d.faire === 'ejecter' && !l.length && /\b(?:ssd|disque|cle|usb)\b/.test(nu(d.nomme))) l = this.trouverNom('ssd'); /* « éjecte SCI SSD » : un sigle mal écrit, mais c'est bien le disque branché */ if (d.faire === 'infos' && (!l.length ? BRANCHE.test(nu(d.nomme)) : l.length > 1 && l.every(x => x.disque))) return this.aucunOuPlusieurs(l); if (!l.length && d.repli) return this.faire(d.repli); if (l.length !== 1) return this.dire(l.length ? `J’en vois ${l.length} : ${l.slice(0, 4).map(x => `« ${x.nom} »`).join(', ')}. Dis son numéro.` : `Je ne vois pas « ${d.nomme} » ici. Dis son numéro, ou « cherche ${d.nomme} ».`); d = { ...d, ns: [l[0].i] }; } if (d.faire !== 'finir' && this.question) this.question = null; // il est passé à autre chose : c'est non
    switch (d.faire) {
      case 'finir': return this.finir();
      case 'disques': return this.aller({ genre: 'disques' });
      case 'aller': return this.allerVers(d);
      case 'rouvrir': return this.aller(d.p);
      case 'entrer': { const [x] = this.vises(d.ns); return x ? this.entrer(x) : this.dire('Je ne vois plus cet élément.'); }
      case 'reviens': return this.reviens();
      case 'remonte': return this.remonte();
      case 'trier': return this.trier(d);
      case 'caches': this.choix.caches = d.oui ?? !this.choix.caches; await this.relire(); return this.dire(this.choix.caches ? 'Je montre aussi les fichiers cachés du Mac.' : 'Les fichiers cachés le sont de nouveau.');
      case 'voisin': { const l = this.lignes.filter(e => !e.d), k = l.findIndex(e => e.i === this.ouvertI) + d.d; return !this.f ? {} : l[k] ? this.entrer(l[k]) : this.dire(d.d > 0 ? 'C’était le dernier fichier.' : 'C’est le premier fichier.'); }
      case 'infos': return this.infos(d);
      case 'chercher': return this.chercher(d);
      case 'recents': return this.aller({ genre: 'cherche', titre: 'Fichiers récents', recents: true });
      case 'gros': return this.gros(d);
      case 'reglages': this.ouvreur([REGLAGES[d.quoi] ?? REGLAGES.stockage]); return this.dire(d.quoi === 'acces' ? 'J’ouvre les réglages du Mac. Allume Éclaireur dans la liste : toi seul peux le faire.' : 'J’ouvre les réglages de stockage du Mac.');
      case 'annuler': return this.annuler();
      case 'donner': return this.donner(d);
    }
    if (this.travail) return this.dire(`${this.travail.titre} Dis « stop » pour arrêter.`); return this.geste(d);
  }

  // ---- se promener ----
  async charger() {
    const r = await this.l.demander('disques', { maison: this.maison }), l = []; this.complet = r.complet; const nommer = (x, c) => { const e = { ...x, c, d: true, n: basename(c) || x.nom, [x.format === undefined ? 'lieu' : 'disque']: true }; e.i = this.id(c, e); return e; };
    this.disques = r.disques.map(d => nommer(d, d.c)); for (const [d, nom] of LIEUX) { const c = d ? join(this.maison, d) : this.maison; if (await stat(c).then(s => s.isDirectory(), () => false)) l.push(nommer({ nom, genre: 'lieu' }, c)); }
    for (const c of r.nuages) l.push(nommer({ nom: basename(c).replace(/^([A-Za-z]+)-/, (_, a) => `${{ GoogleDrive: 'Google Drive', OneDrive: 'OneDrive' }[a] ?? a} `).trim(), genre: 'nuage' }, c)); l.push(nommer({ nom: 'Corbeille', genre: 'corbeille' }, join(this.maison, '.Trash'))); this.lieux = l;
    this.nommer();
  }
  /** Les noms des disques, pour que « ouvre … » les reconnaisse depuis n'importe où. */
  nommer() { const n = this.disques.map(d => d.nom); if (n.join('|') !== this.noms.join('|')) { this.noms = n; this.s.envoyer('disques', n); } }
  async veillerDisques() {
    const lire = () => this.l.demander('disques', { maison: this.maison }).then(r => { const n = r.disques.map(d => d.nom); if (n.join('|') !== this.noms.join('|')) { this.noms = n; this.s.envoyer('disques', n); } }).catch(() => {}); await lire();
    if (this.fermee) return; // Éclaireur s'est fermé pendant la première lecture : une surveillance oubliée l'empêcherait de quitter
    try { this.veilleD = watch('/Volumes', () => { clearTimeout(this.relireD); this.relireD = setTimeout(() => this.place ? this.agir({ faire: 'disquesChanges' }) : lire(), 350); }); this.veilleD.on('error', () => {}); } catch {}
  }
  id(c, e) { let i = this.numeros.get(c); if (!i) this.numeros.set(c, i = ++this.n); this.connus.set(i, { ...e, c, i }); return i; }
  async commencer(d) {
    if (this.s.tri.etape) return { dit: 'Le tri est ouvert. Dis « j’ai fini » pour en sortir.' };
    if (!this.place) {
      // Une question d'une IA ne reste pas ouverte ici : un « oui » pourrait lui répondre.
      if (this.s.proposition) { this.s.proposition = null; this.s.envoyer('proposition', null); this.s.recevoir('L’humain a mis ta proposition de côté. Rien n’a bougé.'); } this.s.acces?.fin(null);
      this.vide(); this.accueil = !!d.accueil; this.place = { genre: 'disques' }; await this.balayer();
    }
    this.accueil = !!d.accueil; await this.charger(); if (d.vers || d.lieu) { const r = await this.allerVers(d); if (r.inconnu && !this.pile.length && !d.reste) { this.finirVite(); this.s.envoyer('parcours', { etape: null }); } return r; }
    if (d.f) return this.infosDe(d.f); if (d.puis) { const r = await this.faire(d.puis); return r?.inconnu ? this.aller({ genre: 'disques' }, `Je ne vois pas « ${d.puis.vers} » sur ce Mac.`) : r; } return this.aller({ genre: 'disques' }, d.dit);
  }
  /** Change d'endroit. L'ancien reste dans l'historique : « reviens » y ramène. */
  async aller(p, dit, { garder = true } = {}) {
    const a = this.place, av = this.pile.length, avant = this.choix; this.fermerFichier(); this.fiche = null; this.stopPoids(); if (garder && a && JSON.stringify(a) !== JSON.stringify(p) && (a.genre !== 'disques' || p.genre !== 'disques')) this.pile.push({ ...a, choix: this.choix });
    const u = this.choix.avant ?? this.choix, c = { par: p.genre === 'cherche' ? 'pertinence' : u.par === 'pertinence' ? 'nom' : u.par, envers: u.envers, caches: u.caches }; if (p.par) Object.assign(c, { par: p.par, envers: false, avant: u }); /* un ordre choisi pour cette liste ne suit pas l'humain ailleurs */ this.choix = p.choix ?? c; const { choix: _, par: __, ...net } = p; this.place = net;
    try { await this.relire(true); } catch (e) { if (e.code !== 'acces') { this.place = a; this.pile.length = av; this.choix = a?.genre ? avant : this.choix; this.refus = null; await this.relire().catch(() => {}); throw e; } this.refus = { code: 'acces', message: e.message }; this.lignes = []; this.compte = {}; this.disque = null; this.rev++; }
    this.veiller(); return this.dire(dit ?? this.annonce());
  }
  /** Relit l'endroit affiché. */
  async relire(neuf = false) {
    const p = this.place; if (!p) return; if (p.genre === 'disques') { await this.charger(); this.lignes = []; this.refus = null; this.rev++; return; } let r;
    if (p.genre === 'dossier') { const caches = !!this.choix.caches; r = await this.patienter(`lister ${caches} ${p.c}`, () => this.l.demander('lister', { c: p.c, caches, presse: true }), this.nom(p.c), neuf ? { faire: 'rouvrir', p: { ...p, choix: this.choix } } : null); } else if (p.genre === 'corbeille') r = await this.listerCorbeille(); else { if (!neuf && !p.chemins) return; r = await this.trouver(p); }
    if (this.place !== p) return; // il est déjà ailleurs
    this.refus = null; this.disque = r.disque?.total ? r.disque : null; const pese = neuf ? new Map() : new Map(this.lignes.filter(e => e.pese !== undefined).map(e => [e.i, e.pese]));
    this.lignes = r.elements.map((e, k) => { const c = e.ou ?? (p.c === '/' ? '/' : p.c + '/') + e.n, x = { ...e, c, c0: e.c, k0: k, nom: e.d ? this.nom(c) : e.n, img: !e.d && !e.l }; x.i = this.id(c, x); if (e.d) { x.pese = pese.get(x.i); x.t = x.pese ?? null; } return x; });
    this.compte = { total: r.total ?? this.lignes.length, applications: r.applications ?? 0, caches: r.caches ?? 0, ecrire: r.ecrire ?? true, coupe: r.coupe }; this.ranger(); if (this.choix.par === 'taille') this.peser();
  }
  ranger() {
    const { par, envers } = this.choix, nom = (a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true, sensitivity: 'base' }), cle = { nom: (a, b) => (b.d ? 1 : 0) - (a.d ? 1 : 0) || nom(a, b), date: (a, b) => b.m - a.m || nom(a, b), creation: (a, b) => b.c0 - a.c0, taille: (a, b) => (b.t ?? -1) - (a.t ?? -1) || nom(a, b), type: (a, b) => genre(a).localeCompare(genre(b), 'fr') || nom(a, b), pertinence: (a, b) => a.k0 - b.k0 }[par];
    this.lignes.sort(envers ? (a, b) => cle(b, a) : cle); this.rev++;
  }
  annonce() {
    const p = this.place, n = this.compte.total ?? 0; if (this.refus) return `${maj(this.refus.message)}. Dis « ouvre les réglages d’accès ».`;
    if (p.genre === 'disques') { const m = this.disques.find(d => d.c === '/') ?? this.disques[0], a = this.disques.filter(d => d !== m); return `Il te reste ${octets(m.libre)} sur ${octets(m.total)}.${a.length === 1 ? ` « ${a[0].nom} » est branché, avec ${octets(a[0].libre)} libres.` : a.length ? ` ${a.length} autres disques sont branchés.` : ''}${this.accueil ? ' Dis « Ana, mes factures » ou « Ana, ouvre Documents ».' : ''}`; }
    if (p.genre === 'cherche') return this.annonceCherche(p, n);
    if (p.genre === 'corbeille') return n ? `${combien(n, 'élément', 'éléments')} dans la corbeille.` : 'La corbeille est vide.';
    const d = this.lignes.filter(e => e.d).length, f = n - d, a = this.compte.applications, l = [d && combien(d, 'dossier', 'dossiers'), f && combien(f, 'fichier', 'fichiers')].filter(Boolean).join(' et ');
    return `${l ? maj(l) : a ? 'Rien d’autre que des applications' : 'Ce dossier est vide'}.${a ? ` Et ${combien(a, 'application que je ne montre pas', 'applications que je ne montre pas')}.` : ''}`;
  }
  /** Ce que la recherche a donné, sans rien cacher : les mots abandonnés, les endroits fermés, ce qu'il faudrait d'une IA. */
  annonceCherche(p, n) {
    const mots = l => `« ${l.join(' ')} »`, S = SORTES[p.sorte], quoi = S ? combien(n, S[2], S[3]) : this.lignes.some(e => e.d) ? combien(n, 'élément', 'éléments') : combien(n, 'fichier', 'fichiers'), ferme = this.complet ? '' : ' Certains dossiers me restent fermés. Dis « donne tous les accès » pour voir comment faire.', ia = p.question ? 'Pour répondre, il faut une IA, et aucune n’est branchée. ' : '';
    if (!n) return this.coupee ? 'Recherche arrêtée.' : p.panne ? 'Spotlight, la recherche d’Apple, ne répond pas. Redemande dans un instant.' : p.recents ? 'Rien d’ouvert récemment.' : p.gros ? `Je ne vois aucun gros fichier.${ferme}` : `${ia}Je n’ai rien trouvé${p.mots?.length ? ` avec ${mots(p.mots)}` : S ? `, aucun fichier de ce genre` : ''}${p.ou ? ` dans « ${this.nom(p.ou)} »` : ''}.${ferme}`;
    if (p.recents) return `${p.perdus ? `Rien de récent avec ${mots(p.perdus)}. ` : ''}Tes derniers fichiers, les plus récents d’abord.`; if (p.gros) return `Tes plus ${S ? grosses(S[3]) : 'gros fichiers, les plus lourds'} d’abord.${S ? '' : ' Dis « ouvre les réglages » pour voir ce que le Mac prend lui-même.'}`;
    if (p.trouves) return `${ia}Rien avec ${mots(p.mots)}. Voici ${quoi} avec ${mots(p.trouves)}.`;
    return `${ia}${p.perdus ? `Aucun nom de ${S[2]} avec ${mots(p.perdus)}. J` : p.ailleurs ? `Rien dans « ${this.nom(p.ailleurs)} ». Ailleurs, j` : 'J'}’ai trouvé ${quoi}${p.question ? n > 1 ? ' qui en parlent' : ' qui en parle' : ''}.${S && p.sorte === 'photo' && !p.mots.length ? ' Celles de l’application Photos n’y sont pas.' : ''}`;
  }
  /** « Le SSD », quand aucun disque n'est branché, ou plusieurs : on montre les disques et on le dit. */
  aucunOuPlusieurs(l) { return this.aller({ genre: 'disques' }, l.length ? `J’en vois ${l.length} : ${l.slice(0, 4).map(x => `« ${x.nom} »`).join(', ')}. Dis son numéro.` : 'Je ne vois que le disque du Mac. Branche ta clé ou ton disque : il s’affichera ici.'); }
  async allerVers(d) {
    if (d.lieu === 'corbeille') return this.aller({ genre: 'corbeille' }); if (d.lieu === 'disques') return this.aller({ genre: 'disques' });
    if (!this.disques.length) await this.charger(); let l = this.trouverNom(d.vers); if (!l.length) l = await this.aCote(d.vers); if (l.length === 1) return this.entrer(l[0], d.par); if (l.length ? l.every(x => x.disque) : BRANCHE.test(nu(d.vers))) return this.aucunOuPlusieurs(l);
    if (l.length) { this.lignesChoix = l; return this.dire(`J’en vois ${l.length} : ${l.slice(0, 4).map(x => `« ${x.nom} »`).join(', ')}. Lequel ?`); } return { inconnu: true };
  }
  /** « Ouvre le dossier Vacances » depuis Photos : le dossier d'à côté, sans chercher dans tout le Mac. Le même nom, rien de moins ; sinon la recherche s'en charge. */
  async aCote(dit) {
    const ici = this.ici(), n = memeNom(dit ?? ''), bord = c => c === '/' || c === this.maison || this.disques.some(d => d.c === c), l = []; if (!ici || !n) return l;
    for (let x = ici, k = 0; !l.length && !bord(x) && !this.lieux.some(y => y.c === x) && k < 2; k++) { x = dirname(x); const r = await Promise.race([this.l.demander('lister', { c: x, caches: false }), new Promise(ok => setTimeout(ok, 1500, null))]).catch(() => null); for (const e of r?.elements ?? []) if (e.d && !e.a && join(x, e.n) !== ici && memeNom(e.n) === n) l.push({ nom: this.nom(join(x, e.n)), c: join(x, e.n), d: true }); }
    return l;
  }
  /** « le SSD », « Documents », « Voiture » : ce qui est à l'écran d'abord, puis les disques et les lieux du Mac. */
  trouverNom(dit) {
    const n = nu(dit ?? '').replace(/^(?:(?:le|la|les|l'|mon|ma|mes|dossier|disque|sur|dans) ?)+(?=\S)/, ''), q = motsPleins(dit ?? ''), branches = this.disques.filter(x => x.genre !== 'mac'), propre = x => nu(x.nom.replace(/\.[^. ]{1,8}$/, '').replace(/[_.-]/g, ' '));
    if (/^(?:(?:ssd|disque|cle|usb|dur|externe|branche|stick|carte|sd)(?: (?:usb|dur|externe|branchee?|ssd|sd))*)$/.test(n) && branches.length && !branches.some(x => propre(x) === n)) return branches; if (/^(?:mac|ordinateur|disque du mac|disque interne|macintosh)$/.test(n)) return this.disques.filter(x => x.genre === 'mac'); if (/^(?:maison|dossier personnel|personnel|chez moi)$/.test(n)) return this.lieux.filter(x => x.c === this.maison);
    for (const l of [this.lignes, [...this.disques, ...this.lieux]]) { const juste = l.filter(x => propre(x) === n || nu(x.nom) === nu(dit ?? '')); if (juste.length) return juste.length > 1 && juste.some(x => x.d) ? juste.filter(x => x.d) : juste; if (!q.length) continue; const m = l.filter(x => { const t = motsPleins(x.nom.replace(/[_.-]/g, ' ')); return q.every(w => t.includes(w)); }); if (m.length) return m; } return [];
  }
  async entrer(x, par) {
    if (x.genre === 'corbeille') return this.aller({ genre: 'corbeille' }); if (x.a) { const r = await this.patienter(`suivre ${x.c}`, () => this.l.demander('suivre', { c: x.c }), x.nom, { faire: 'entrer', ns: [x.i] }); if (r.d) return this.aller({ genre: 'dossier', c: r.c, par }); const s = await stat(r.c); x = { ...x, c: r.c, n: basename(r.c), t: s.size, m: Math.floor(s.mtimeMs / 1000) }; }
    else if (x.d || x.disque || x.lieu) return this.aller({ genre: 'dossier', c: x.c, par }); this.fermerFichier(); this.fiche = null; this.ouvertI = x.i; // Lire un scan ou une photo dépend de Vision, d'Apple : la première fois, ou quand une autre application occupe la puce d'IA, cela peut durer. On le dit, les autres demandes passent, et le fichier s'ouvre tout seul une fois lu.
    const f = await this.patienter(`regarder ${this.t.ecartes ?? 0} ${x.c} ${x.t} ${x.m}`, () => this.t.regarderHors({ ...x, ou: x.c }), x.nom, { faire: 'entrer', ns: [x.i] }, { delai: 2 * this.patience, dit: `« ${x.nom} » est long à lire. Il s’ouvrira tout seul` }); if (!this.place) { this.t.oublierHors(); return {}; } this.f = f; return this.dire('');
  }
  fermerFichier() { if (this.f) { this.t.oublierHors(); this.f = null; } }
  async reviens() {
    if (this.fiche) { this.fiche = null; this.stopPoids(); return this.dire(this.f ? '' : this.annonce()); } if (this.f) { this.fermerFichier(); return this.dire(this.annonce()); }
    const p = this.pile.pop(); if (p) return this.aller(p, undefined, { garder: false }); if (this.place.genre !== 'disques') return this.aller({ genre: 'disques' }, undefined, { garder: false }); return this.dire('On est au début. Dis « j’ai fini » pour sortir.');
  }
  remonte() { if (this.fiche || this.f) return this.reviens(); const c = this.ici(); return !c || c === '/' || this.disques.some(d => d.c === c) ? this.aller({ genre: 'disques' }) : this.aller({ genre: 'dossier', c: dirname(c) }); }
  trier({ par, envers }) { if (this.place.genre === 'disques') return this.dire('Entre d’abord dans un dossier.'); this.fiche = null; this.fermerFichier(); this.stopPoids(); this.choix = { ...this.choix, par: par ?? this.choix.par, envers: envers ?? (par === undefined ? !this.choix.envers : false) }; this.ranger(); if (this.choix.par === 'taille') this.peser(); return this.dire({ nom: 'Par ordre alphabétique', date: 'Par date de modification', taille: 'Par taille', type: 'Par type' }[this.choix.par] + (this.choix.envers ? ', à l’envers.' : this.choix.par === 'date' ? ', les plus récents d’abord.' : this.choix.par === 'taille' ? ', les plus gros d’abord.' : '.')); }
  /** Pèse chaque dossier affiché, du premier au dernier. La liste se range au fur et à mesure. */
  peser() {
    this.stopPoids(); const jeton = this.pesee = { encours: new Set() }, file = this.lignes.filter(e => e.d && e.pese === undefined); if (!file.length) return; let vu = 0;
    const un = async () => { for (let e; (e = file.shift()) && this.pesee === jeton;) { const p = this.l.demander('poids', { c: e.c }); jeton.encours.add(p); const r = await p.catch(() => null); jeton.encours.delete(p); if (this.pesee !== jeton) return; const x = this.lignes.find(y => y.i === e.i); if (x && r) { x.pese = x.t = r.octets; x.partiel = r.refus > 0; } if (Date.now() - vu > 400 || !file.length) { vu = Date.now(); this.ranger(); if (!this.f && !this.fiche && !this.question) this.dire(); } } };
    jeton.fini = Promise.all([un(), un(), un()]).then(() => { if (this.pesee === jeton) { this.pesee = null; this.ranger(); if (this.place && !this.f && !this.fiche) this.dire(); } });
  }
  stopPoids() { const j = this.pesee; this.pesee = null; for (const p of j?.encours ?? []) p.arreter(); }
  /** L'endroit affiché se met à jour tout seul quand quelque chose y change. */
  veiller() {
    this.veille?.forEach(w => w.close()); this.veille = null; clearTimeout(this.relireV); const c = this.ici(); if (!c || this.refus) return;
    const bouge = () => { clearTimeout(this.relireV); this.relireV = setTimeout(() => { if (this.ici() === c && !this.question && !this.travail) this.agir({ faire: 'relu', c }); }, 500); }, n = basename(c).normalize('NFC');
    // Le dossier lui-même, et celui qui le contient : macOS ne dit rien au dossier qu'on efface ou qu'on renomme.
    this.veille = []; for (const [d, f] of [[c, bouge], [dirname(c), (_, x) => { if (x?.normalize('NFC') === n) bouge(); }]]) try { const w = watch(d, f); w.on('error', () => {}); this.veille.push(w); } catch {}
  }
  async disquesChanges() {
    const c = this.ici(), noms = () => this.disques.map(d => `${d.c}|${d.nom}`).join('\n'), avant = noms(); await this.charger();
    if (noms() === avant && this.dit?.startsWith('Tu peux débrancher')) return {}; // c'est l'éjection qu'on vient de faire : la réponse reste à l'écran
    if (c?.startsWith('/Volumes/') && !this.disques.some(d => d.c !== '/' && dedans(c, d.c))) { this.pile = this.pile.filter(p => !p.c?.startsWith('/Volumes/') || this.disques.some(d => d.c !== '/' && dedans(p.c, d.c))); this.question = this.porte = null; return this.aller({ genre: 'disques' }, 'Ce disque n’est plus branché.', { garder: false }); }
    return this.place.genre === 'disques' && !this.travail ? this.dire(this.annonce()) : {};
  }

  // ---- chercher ----
  async chercher(d) {
    let { mots, partout, etiquette, dans, genre: sorte = null, par, question, dossier, libre, ici, recent } = d, ou = null; if (etiquette) return this.aller({ genre: 'cherche', titre: `Étiquette « ${etiquette} »`, etiquette });
    if (dans) { const x = this.trouverNom(dans).filter(x => x.d); if (libre && BRANCHE.test(nu(dans)) && x.length !== 1) return this.aucunOuPlusieurs(x); if (x.length) ou = x[0].c; else if (d.repli) return this.chercher(d.repli); else if (!libre) { mots = `${mots} ${dans}`; partout ||= this.place.genre === 'disques'; } }
    else if (!partout && (!libre || ici)) ou = this.ici() ?? (this.place.genre === 'cherche' ? this.place.ou : null) ?? null;
    const l = [...new Set((String(mots ?? '').match(/[\p{L}\p{N}]+/gu) ?? []).filter(m => m.length > 1 || /\d/.test(m)))].slice(0, 8); if (!l.length && !sorte) return this.dire('Dis ce que je dois chercher.');
    if (dossier && !dans && !sorte && l.length) { const x = await this.aCote(l.join(' ')); if (x.length === 1) return this.entrer(x[0]); }
    const quoi = l.length ? `« ${l.join(' ')} »` : maj(SORTES[sorte][3]), p = { genre: 'cherche', titre: `${quoi}${ou ? ` dans ${this.nom(ou)}` : ''}`, mots: l, ou, sorte, question, dossier, par }; this.dire(l.length ? `Je cherche ${quoi}…` : 'Je cherche…'); let r = await this.aller(p); if (this.coupee) return r; const rien = () => this.place?.mots === l && !this.lignes.length && !this.refus;
    // Rien ici : la même chose, partout. L'humain ne sait pas toujours où il a rangé.
    if (ou && rien()) r = await this.aller({ ...p, titre: quoi, ou: null, ailleurs: ou }, undefined, { garder: false });
    // Une photo s'appelle souvent « IMG_2041 » : aucune ne porte les mots dits. On montre toutes les photos, et on le dit.
    if (libre && l.length && rien() && (sorte || recent)) return this.aller(sorte ? { ...p, titre: maj(SORTES[sorte][3]), mots: [], ou: null, par: 'date', perdus: l } : { genre: 'cherche', titre: 'Fichiers récents', recents: true, perdus: l }, undefined, { garder: false });
    // « Ouvre le dossier vacances » : s'il n'y en a qu'un de ce nom, on y entre.
    if (dossier && this.place?.mots === l) { const x = this.lignes.filter(e => e.d && memeNom(e.nom) === memeNom(l.join(' '))); if (x.length === 1) return this.entrer(x[0]); } return r;
  }
  /** Les plus gros fichiers du Mac. Sur un disque que Spotlight ne connaît pas, il faut y entrer et trier par taille. */
  gros({ genre: sorte = null }) { this.dire('Je cherche ce qui prend le plus de place…'); return this.aller({ genre: 'cherche', titre: sorte ? `Les plus ${grosses(SORTES[sorte][3]).split(',')[0]}` : 'Les plus gros fichiers', gros: true, mots: [], sorte, par: 'taille' }); }

  /** Spotlight, la recherche d'Apple, connaît déjà les noms et le texte des papiers de ce Mac. */
  async spot(p, requete, ou = p.ou ?? this.zone) { const s = await lancer('/usr/bin/mdfind', [...(ou ? ['-onlyin', ou] : []), requete]); if (s === null) p.panne = true; return this.utiles((s ?? '').split('\n')); }
  /** Ni les affaires du Mac, ni les applications, ni ce qui est caché. */
  utiles(l) { const prive = join(this.maison, 'Library') + '/', nuage = join(this.maison, NUAGE) + '/'; return [...new Set(l)].filter(c => c && !/^\/(?:System|Library|private|usr|bin|sbin|opt|Applications)\//.test(c) && !/\/\.|\.app(?:\/|$)|\/node_modules\/|\.photoslibrary\//.test(c) && (!c.startsWith(prive) || c.startsWith(nuage)) && !dedans(c, this.t.donnees)); }
  /** Un disque que Spotlight ne connaît pas est fouillé dossier par dossier, par nom. */
  fouiller(c, mots, ext = []) {
    if (this.coupee) return Promise.resolve([]);
    const f = this.l.demander('fouiller', { c, mots, ext }), lache = new Promise(ok => { f.lacher = () => ok([]); }), m = setTimeout(() => this.dire('Je cherche encore. Si le Mac te demande ton accord, réponds dans sa fenêtre. Dis « stop » pour arrêter.'), 2 * this.patience); (this.fouilles ??= new Set()).add(f);
    return Promise.race([f.then(r => this.utiles(r.trouves), () => []), lache]).finally(() => { clearTimeout(m); this.fouilles.delete(f); });
  }
  async trouver(p) {
    if (!p.chemins) await this.explorer(p); const { elements } = await this.l.demander('detailler', { chemins: p.chemins }); if (p.recents) elements.sort((a, b) => b.m - a.m);
    if (p.neuve) { // la première fois : les plus proches de la demande d'abord, puis les plus récents
      p.neuve = false; const m = (p.trouves ?? p.mots).map(radical), dansNom = c => { const n = nu(basename(c).replace(/[_.-]/g, ' ')); return m.every(w => n.includes(w)); }, note = e => (TECHNIQUE.test(e.ou) ? 4 : 0) + (dansNom(e.ou) ? 0 : 2) + (e.d === !!p.dossier ? 0 : p.dossier ? 1 : 0), cle = new Map(elements.map(e => [e, note(e)]));
      elements.sort(p.gros ? (a, b) => (b.t ?? 0) - (a.t ?? 0) : this.choix.par === 'date' ? (a, b) => b.m - a.m : (a, b) => cle.get(a) - cle.get(b) || b.m - a.m); p.total = Math.max(p.total, 0) > p.chemins.length ? p.total : elements.length; elements.length = Math.min(elements.length, 300); p.chemins = elements.map(e => e.ou);
    }
    return { elements, total: p.total > 300 ? p.total : elements.length };
  }
  /** Remplit p.chemins : les fichiers trouvés, du plus sûr au moins sûr. */
  async explorer(p) {
    const q = s => s.replace(/["\\*]/g, ' '), S = SORTES[p.sorte], poser = (l, max = 300) => { p.total = l.length; p.chemins = l.slice(0, max); p.neuve = true; }, et = (...l) => l.filter(Boolean).map(x => `(${x})`).join(' && ');
    if (p.etiquette) { p.mots = []; return poser(await this.spot(p, `kMDItemUserTags == "${q(p.etiquette)}"c`)); }
    if (p.recents) { const l = await this.spot(p, `(kMDItemLastUsedDate >= $time.now(-2592000) && kMDItemContentTypeTree != "public.folder" && kMDItemContentTypeTree != "com.apple.application") || (kMDItemDateAdded >= $time.now(-604800) && ${PAPIERS})`); p.chemins = l.filter(c => !TECHNIQUE.test(c)).slice(0, 4000); const { elements } = await this.l.demander('detailler', { chemins: p.chemins }); p.chemins = elements.sort((a, b) => b.m - a.m).slice(0, 300).map(e => e.ou); p.total = p.chemins.length; return; }
    if (p.gros) { let l = []; for (const n of [1e9, 2e8, 2e7, 1e6, 1e4]) { l = await this.spot(p, et(`kMDItemFSSize > ${n}`, 'kMDItemContentTypeTree != "public.folder" || kMDItemContentTypeTree == "com.apple.package"', S?.[0].split(' && ')[0])); if (l.length >= 60) break; } poser(l, 4000); p.total = Math.min(l.length, 300); return; }
    const inconnus = []; for (const d of p.ou ? [this.disqueDe(p.ou)] : this.disques) if (!/enabled/i.test(await lancer('/usr/bin/mdutil', ['-s', d.c]) ?? '')) inconnus.push(p.ou ?? d.c); const connu = !p.ou || !inconnus.length, ext = S ? S[1].split(' ') : [];
    /** Tous ces mots à la fois, dans le nom ou dans le texte. */
    const cher = async (mots, sorte = S?.[0]) => { const m = mots.map(w => q(singulier(w))), [a, b, ...rab] = await Promise.all([connu && m.length ? this.spot(p, et(sorte, ...m.map(w => `kMDItemFSName == "*${w}*"cd`))) : [], connu ? this.spot(p, et(sorte, ...m.map(w => `kMDItemFSName == "*${w}*"cd || kMDItemTextContent == "${w}*"cd`))) : [], ...inconnus.map(c => this.fouiller(c, m, ext))]); return [...new Set([...a, ...rab.flat(), ...b])]; };
    let l = await cher(p.mots); if (!l.length && p.sorte === 'photo') l = await cher(p.mots, SORTES.image[0]);
    if (!l.length && p.mots.length > 1) {
      // Aucun fichier n'a tous les mots. Le dossier où il est rangé compte aussi : « facture voiture » trouve « Voiture/facture.pdf ».
      const par = await Promise.all(p.mots.map(w => cher([w], p.sorte === 'photo' ? SORTES.image[0] : undefined))), m = p.mots.map(radical), a = new Map(); par.forEach((s, i) => s.forEach(c => a.set(c, (a.get(c) ?? 0) | 1 << i)));
      // Un mot rare en dit plus long qu'un mot courant.
      const poids = par.map(s => Math.log(1e6 / (1 + s.length))), valeur = b => m.reduce((n, _, i) => n + (b >> i & 1 ? poids[i] : 0), 0); for (const [c, b] of a) { const ici = nu(c.slice(c.startsWith(this.maison) ? this.maison.length : 0).replace(/[/_.-]/g, ' ')); let x = b; m.forEach((w, i) => { if (ici.includes(w)) x |= 1 << i; }); a.set(c, x); }
      const mieux = [...new Set(a.values())].sort((x, y) => valeur(y) - valeur(x))[0] ?? 0; l = [...a].filter(([, b]) => b === mieux).map(([c]) => c); if (l.length && mieux !== (1 << m.length) - 1) p.trouves = p.mots.filter((_, i) => mieux >> i & 1);
    }
    if (this.choix.par === 'date' && l.length > 4000 && connu && S) for (const j of [30, 365]) { const r = await this.spot(p, et(S[0], `kMDItemFSContentChangeDate >= $time.now(-${j * 86400})`, ...p.mots.map(w => `kMDItemFSName == "*${q(singulier(w))}*"cd`))); if (r.length >= 300) { const n = l.length; poser(r, 4000); p.total = n; return; } }
    const net = l.filter(c => !TECHNIQUE.test(c)); poser([...net, ...l.filter(c => TECHNIQUE.test(c))], 4000);
  }
  async listerCorbeille() { const l = this.l.corbeille ? [this.l.corbeille] : (await this.l.demander('corbeilles')).l, r = await Promise.all(l.map(c => this.l.demander('lister', { c, caches: true }).then(r => r.elements.map(e => ({ ...e, ou: join(c, e.n) }))))); return { elements: r.flat(), total: r.flat().length }; }

  // ---- les informations ----
  async infos({ ns }) {
    let [x] = this.vises(ns); if (!x && this.f) x = this.connus.get(this.ouvertI); if (!x) { const c = this.ici(); if (!c) return this.infosDisque(this.disques.find(d => d.genre === 'mac') ?? this.disques[0]); x = this.connus.get(this.numeros.get(c)) ?? { c, nom: this.nom(c), d: true, i: this.id(c, { c, nom: this.nom(c), n: basename(c), d: true }) }; }
    if (x.disque) return this.infosDisque(this.disques.find(d => d.i === x.i)); this.stopPoids(); const r = await this.patienter(`infos ${x.c}`, () => this.l.demander('infos', { c: x.c }), x.nom, { faire: 'infos', ns: [x.i] }), l = [], poser = (n, v) => { if (v) l.push([n, v]); }, d = r.d || x.lieu;
    poser('Type', maj(genre({ ...r, d, n: r.n ?? x.nom }))); if (!d) poser('Taille', octets(r.t) + (r.l ? ', resté en ligne' : '')); else l.push(['Taille', 'Je calcule…']);
    poser('Emplacement', this.fil(dirname(x.c)).join(' › ')); poser('Créé', quand(r.c)); poser('Modifié', quand(r.m)); poser('Ajouté ici', quand(r.ajoute)); poser('Dernière ouverture', quand(r.ouvert)); if (r.pixels) poser('Dimensions', `${r.pixels[0]} × ${r.pixels[1]} pixels`); if (r.duree) poser('Durée', duree(r.duree)); if (r.pages) poser('Pages', String(r.pages));
    poser('Vient de', r.vient); poser('S’ouvre avec', r.app); poser('Étiquettes', r.e?.map(t => t.split('\n')[0]).join(', ')); poser('Droits', r.v ? 'Verrouillé' : r.ecrire ? 'Lecture et écriture' : 'Lecture seule'); if (r.k) poser('Visible', 'Non, caché par le Mac');
    this.fiche = { nom: x.nom, i: x.i, d, img: !d && !r.l, sig: `${r.t}-${r.m}`, lignes: l }; this.dire(d ? '' : `« ${x.nom} », ${octets(r.t)}.`); if (d) this.peserFiche(x); return {};
  }
  /** Les informations d'un fichier du dossier ouvert : on va là où il est rangé. */
  async infosDe(id) {
    let f = this.t.fichiers.get(id); if (f?.dedans && !f.hors) f = this.t.fichiers.get(f.dedans); if (!f) return this.aller({ genre: 'disques' }); const c = this.t.chemin(f); await this.aller({ genre: 'dossier', c: dirname(c) }, ''); const x = this.lignes.find(e => e.c === c); return x ? this.infos({ ns: [x.i] }) : this.dire('Je ne vois plus ce fichier.');
  }
  peserFiche(x) {
    const f = this.fiche, j = this.pesee = { encours: new Set() }, ligne = f.lignes.find(l => l[0] === 'Taille'), p = this.l.demander('poids', { c: x.c }, a => { if (this.pesee === j && this.fiche === f) { ligne[1] = `${octets(a.octets)}, je calcule encore…`; this.dire(''); } }); j.encours.add(p);
    j.fini = p.then(r => { if (this.pesee !== j) return; this.pesee = null; ligne[1] = `${octets(r.octets)}, ${combien(r.fichiers, 'fichier', 'fichiers')}${r.dossiers ? ` dans ${combien(r.dossiers, 'dossier', 'dossiers')}` : ''}${r.refus ? `, sans compter ${combien(r.refus, 'endroit fermé', 'endroits fermés')}` : ''}`; if (this.fiche === f) this.dire(`« ${x.nom} » prend ${octets(r.octets)}.`); }, e => { if (this.pesee === j) { this.pesee = null; ligne[1] = maj(e.message); this.dire(''); } });
  }
  infosDisque(d) {
    const s = { mac: 'Disque du Mac', interne: 'Disque interne', externe: 'Disque branché', cle: 'Clé ou carte', image: 'Image disque', reseau: 'Disque du réseau' }[d.genre], pris = d.total - d.libre;
    this.fiche = { nom: d.nom, i: d.i, d: true, disque: { total: d.total, libre: d.libre }, lignes: [['Type', s], ['Place libre', octets(d.libre)], ['Place prise', octets(pris)], ['Capacité', octets(d.total)], ['Format', d.format], ['Écriture', d.lecture ? 'Lecture seule' : 'Oui'], ['Emplacement', d.c]] }; return this.dire(`Il reste ${octets(d.libre)} sur « ${d.nom} ». Dis « ouvre les réglages » pour le détail du Mac.`);
  }

  // ---- une phrase entière ----
  /** Ce qui est à portée de voix : ce que l'écran montre, et les dossiers autour, du plus proche au plus lointain. */
  async contexte(texte, vus) {
    const l = vus?.length ? this.vises(vus) : this.lignes.map(x => this.connus.get(x.i)), ici = this.ici(), n = nu(texte), courant = this.connus.get(this.f ? this.ouvertI : this.fiche?.i) ?? null, total = this.compte.total ?? 0, dossiers = l.filter(x => x.d).map(x => ({ nom: x.nom, c: x.c })), vides = new Set(), dans = c => Promise.race([this.l.demander('lister', { c, caches: false }), new Promise(ok => setTimeout(ok, 1500, null))]).catch(() => null);
    if (/\b(?:dans|sur|vers|vert|verre|ver|chez|aux?|a|en)\b|\b(?:et|puis|apres) (?:tu )?ouvr/.test(n)) {
      const bord = c => c === '/' || c === this.maison || this.disques.some(d => d.c === c); for (let x = ici, k = 0; x && !bord(x) && k < 4; k++) { const c = x; x = dirname(x); if (!bord(x)) dossiers.push({ nom: this.nom(x), c: x }); for (const e of (await dans(x))?.elements ?? []) if (e.d && !e.a) dossiers.push({ nom: this.nom(join(x, e.n)), c: join(x, e.n) }); if (this.lieux.some(y => y.c === c)) break; }
      for (const p of [...this.pile].reverse()) if (p.c) dossiers.push({ nom: this.nom(p.c), c: p.c }); for (const x of [...this.lieux, ...this.disques]) if (x.genre !== 'corbeille') dossiers.push({ nom: x.nom, c: x.c });
    }
    for (const x of dossiers) if (dossiers.some(y => y.c !== x.c && nu(y.nom) === nu(x.nom))) x.double = true;
    if (/\bvides?\b/.test(n)) for (const x of l.filter(x => x.d && !x.a).slice(0, 300)) { const r = await this.l.demander('lister', { c: x.c, caches: true }).catch(() => null); if (r && !r.applications && r.elements.every(e => /^(?:\.DS_Store|\.localized|Icon\r)$/.test(e.n))) vides.add(x.c); }
    const d = this.derniers, derniers = d && Date.now() - d.quand < 18e4 ? l.filter(x => d.l.includes(x.c)) : []; return { lignes: l, ici: this.nom(ici ?? ''), courant: courant?.disque ? null : courant, derniers, dossiers, vides, partiel: total > l.length ? total : 0 };
  }
  /** Une phrase dite comme elle vient : un ou plusieurs gestes. Une seule question les résume, un seul « oui » les fait, un seul « annule » les défait. */
  async demande({ texte, vus, corrige }) {
    const passe = { passe: true }, g = this.place?.genre; if (!g || this.travail || typeof texte !== 'string' || texte.length > 600) return passe; const q = this.question; if (corrige && !q?.etapes) return passe; if (COUPEE.test(texte)) { this.question = null; return this.demanderLequel(texte, vus); }
    const ctx = await this.contexte(texte, g === 'disques' ? [] : vus), r = corrige ? reprendre(texte, q.etapes, ctx) : demandes(texte, ctx); if (!r) return passe; if (r.rien && !q && sansGeste(texte)) return { passe: true, rien: true }; if (['disques', 'corbeille'].includes(g) && !(r.rien || r.etapes?.every(e => ['annuler', 'chercher'].includes(e.faire)))) return passe;
    this.aReprendre = null; this.coupee = this.accueil = false; this.question = null; if (r.rien) return this.dire('D’accord, je ne touche à rien.'); if (r.doute) { // « Supprime le numéro », puis « deux » : la suite complète la phrase
      if (/^Dis lequel/.test(r.doute)) return this.demanderLequel(texte, vus); return { ...this.dire(r.doute), doute: true }; }
    // « Trie par date et ouvre la quatre » : la quatrième se compte dans le nouvel ordre.
    if (r.etapes.length > 1 && r.etapes[0].faire === 'trier') { await this.simple(r.etapes[0]); const n = demandes(texte, await this.contexte(texte)); if (n?.doute) return { ...this.dire(n.doute), doute: true }; return n?.etapes ? this.enchainer(n.etapes.slice(1)) : {}; }
    return this.enchainer(r.etapes);
  }
  /** La phrase est gardée : le numéro dit ensuite la complète. */
  demanderLequel(texte, vus) { this.lequel = { texte: texte.replace(/[\s,.!?]*(?<!\p{L})(?:l[ea]s? )?(?:l[ea]s?|num[ée]ros?)?[\s,.!?]*$/iu, ''), vus, place: this.place, t: Date.now() }; return { ...this.dire('Dis lequel, par son numéro ou par son nom.'), doute: true }; }
  async enchainer(etapes, dites = etapes) {
    const sans = etapes.find(e => e.trouver); if (sans) return this.chercherNom(sans.l[0], nom => this.enchainer(etapes.map(e => e === sans ? { ...e, trouver: false, nom } : e), dites));
    const SIMPLES = ['annuler', 'reviens', 'voisin', 'trier', 'infos', 'ouvrir', 'chercher', 'peser', 'entrer']; let k = 0, r = {}; while (etapes[k] && SIMPLES.includes(etapes[k].faire)) r = await this.simple(etapes[k++]); if (k === etapes.length) return r;
    const l = []; while (etapes[k] && !SIMPLES.includes(etapes[k].faire)) l.push(etapes[k++]); const suite = etapes.slice(k);
    // « Supprime-la et montre la suivante » : la suivante se compte avant de supprimer.
    for (const [i, e] of suite.entries()) if (e.faire === 'voisin' && this.f) { const f = this.lignes.filter(x => !x.d), x = f[f.findIndex(x => x.i === this.ouvertI) + e.d]; suite[i] = x ? { faire: 'entrer', l: [x] } : { faire: 'reviens' }; }
    const neufs = new Map(), plan = this.brouillon = []; let refus; try { for (const e of l) { const n = plan.length; await this.preparer(e, neufs, l); if (plan.length > n) { plan.at(-1).e = e; if (e.vers?.double) plan.at(-1).texte += ` Celui qui est dans « ${this.nom(dirname(e.vers.c))} ».`; } else if (this.brouillon.refus) break; } } finally { refus = plan.refus; this.brouillon = null; }
    if (refus) return this.dire(refus); if (!plan.length) return {}; this.derniers = { l: l.at(-1).l?.map(x => x.c) ?? [], quand: Date.now() };
    const seul = plan.length === 1, notes = [...new Set(plan.map(p => p.texte.replace(/^[^?]*\?/, '')).filter(Boolean))].join(''), dit = plan.map((p, i) => { const t = p.texte.replace(/ ?\?.*$/s, ''); return i ? t.replace(/^J(?=[e’])/, 'j') : t; }), texte = seul ? plan[0].texte : `${dit.slice(0, -1).join(', ')}, puis ${dit.at(-1)} ?${notes}`;
    this.demander(texte, plan.flatMap(p => p.l.map(x => ({ ...x, vers: x.vers ?? (seul ? undefined : p.e.faire === 'corbeille' ? 'Corbeille' : p.e.faire === 'creer' ? 'nouveau dossier' : undefined) }))), () => this.travailler('Je m’en occupe.', w => this.derouler(plan, w, suite), suite.length ? () => this.enchainer(suite) : null)); this.question.etapes = dites; return {};
  }
  async simple(e) {
    const ns = e.l?.map(x => x.i); if (e.la) return this.aller({ genre: 'dossier', c: e.la.c }); if (e.neuf) { const n = this.propre(e.neuf); return this.aller({ genre: 'dossier', c: join(this.ici(), n[0].toUpperCase() + n.slice(1)) }); } if (e.faire === 'ouvrir' || e.faire === 'entrer') return this.entrer(e.l[0]); if (e.faire !== 'peser') return this.faire({ ...e, l: undefined, ns });
    let t = 0; for (const x of e.l) t += x.d ? (await this.l.demander('poids', { c: x.c })).octets : x.t ?? 0; return this.dire(`${combien(e.l.length, 'élément', 'éléments')}, ${octets(t)} en tout.`);
  }
  /** Un geste de la phrase, avec les mêmes contrôles que s'il était dit seul. Il s'ajoute au brouillon, ou dit pourquoi il ne peut pas se faire. */
  async preparer(e, neufs, tous) {
    const ici = this.ici(), propre = n => { const x = this.propre(n) || 'Nouveau dossier'; return x[0].toUpperCase() + x.slice(1); };
    if (e.faire === 'creer') { if (!ici) return this.dire('Entre d’abord dans un dossier.'); const n = propre(e.nom), c = join(ici, n); neufs.set(nu(n), c); if (tous.length > 1 && await stat(c).then(s => s.isDirectory(), () => false)) return; return this.creer(e); } // il existe déjà : on s'en sert
    if (e.de) { const r = await this.l.demander('lister', { c: e.de.c, caches: false }); if ((r.total ?? r.elements.length) > r.elements.length) return this.dire(`Il y a trop d’éléments dans « ${e.de.nom} ». Prends le dossier entier.`); if (!r.elements.length) return this.dire(`« ${e.de.nom} » est vide.`); e.l = r.elements.map(x => { const c = join(e.de.c, x.n), y = { ...x, c, nom: x.d ? this.nom(c) : x.n, img: !x.d && !x.l }; return { ...y, i: this.id(c, y) }; }); }
    e.l = (e.l ?? []).map(x => ({ ...x })); if (!e.vers) return this.geste({ faire: e.faire, l: e.l, nom: e.nom }); if (e.vers.inconnu) return this.dire(`Je ne vois pas de dossier « ${e.vers.inconnu} » ici ni à côté. Va dedans. Dis « Ana, colle ici » une fois arrivé.`);
    const vers = e.vers.neuf ? neufs.get(nu(propre(e.vers.neuf))) ?? join(ici ?? this.maison, propre(e.vers.neuf)) : e.vers.c, d = e.l.find(x => x.disque || this.disques.some(d => d.c === x.c)); if (d || e.l.some(x => this.lieux.some(y => y.c === x.c) && (e.faire !== 'copier' || x.genre === 'corbeille'))) return this.dire(d ? 'Entre dans ce disque, et choisis ce que je dois prendre.' : 'Ça, c’est un endroit du Mac. Je n’y touche pas.'); if (vers === join(this.maison, '.Trash')) return this.geste({ faire: 'corbeille', l: e.l }); return this.poser(e.faire, e.l, vers);
  }
  /** Fait les étapes l'une après l'autre. Un fichier renommé ou déplacé garde sa suite ; un nom donné après une copie va à la copie. */
  async derouler(plan, w, suite) {
    const dits = []; for (const [k, p] of plan.entries()) {
      const avant = this.entree?.faits.length ?? 0; try { this.enchaine = w; dits.push(await p.faire()); } catch (e) { if (!k || e.code === 'arrete') throw e; throw new Error(`${dits.join(' ')} Mais ensuite, ${e.message}`); } finally { this.enchaine = null; }
      const faits = this.entree?.faits.slice(avant) ?? [], cree = faits.filter(g => g.genre === 'cree'), copie = ['copier', 'dupliquer'].includes(p.e.faire) && cree.length === p.e.l?.length;
      for (const q of [...plan.slice(k + 1), ...suite.map(e => ({ e }))]) for (const x of q.e.l ?? []) { const i = copie && q.e.faire === 'renommer' ? p.e.l.findIndex(y => y.c === x.c) : -1, g = i < 0 && faits.find(g => g.genre === 'bouge' && (g.de === x.c || dedans(x.c, g.de))), c = i >= 0 ? cree[i].c : g ? g.vers + x.c.slice(g.de.length) : null; if (c) Object.assign(x, { c, n: basename(c) }); }
    } return dits.join(' ');
  }

  // ---- demander avant de faire ----
  demander(texte, l, faire, { fort = false } = {}) { if (this.brouillon) { this.brouillon.push({ texte, l, faire }); return {}; } this.question = { id: ++this.s.n, texte, fort, lignes: l.map(x => ({ i: x.i, nom: x.nom, d: x.d, img: x.img, vers: x.vers, sig: x.sig ?? `${x.t}-${x.m}` })), faire }; return this.dire(texte); }
  async repondre({ id, oui }) { const q = this.question; if (!q || q.id !== id) return {}; this.question = null; if (oui !== true) return this.dire('D’accord, rien ne bouge.'); return this.travail ? this.dire('J’ai déjà un travail en cours.') : q.faire(); }
  /** Un nom dit à la voix devient un nom de fichier possible. */
  propre(nom) { return String(nom ?? '').normalize('NFC').replace(/[/\\:\0\n]/g, ' ').replace(/^[\s.]+|[\s.?!]+$/g, '').replace(/\s+/g, ' ').slice(0, 120).trim(); }
  async geste(d) {
    if (d.tout) { const n = this.compte.total ?? 0; if (n > this.lignes.length) return this.dire(`Il y a ${combien(n, 'élément', 'éléments')} ici, trop pour les prendre un par un. Dis « remonte », et prends le dossier entier.`); d = { ...d, ns: this.lignes.map(x => x.i) }; }
    const l = d.l ? d.l : d.ns ? this.vises(d.ns) : this.f || this.fiche ? this.vises([this.f ? this.ouvertI : this.fiche.i]) : [], ici = this.ici(), disque = l.find(x => x.disque || this.disques.some(d => d.c === x.c)), lieu = l.find(x => x.lieu || this.lieux.some(y => y.c === x.c));
    if (d.faire === 'ejecter') { const x = disque ?? (d.ns ? null : this.disqueIci()); if (!x && !d.ns) this.lequel = { d, place: this.place, t: Date.now() }; return this.ejecter(x); } if (d.faire === 'ouvrir' || d.faire === 'finder') return this.ouvrir(d.faire, l);
    if (d.faire === 'vider') return this.vider(); if (d.faire === 'creer') return this.creer(d); if (d.faire === 'coller') return this.porte ? this.poser(this.porte.genre, await this.rafraichis(this.porte.l), ici) : this.dire('Je ne tiens rien. Dis « Ana, copie le 2 », puis reviens ici.');
    if (d.faire === 'lacher') { this.porte = null; return this.dire('D’accord, je le laisse où il est.'); }
    if (!l.length) { if (!d.ns) this.lequel = { d, place: this.place, t: Date.now() }; return this.dire('Dis lequel, par son numéro.'); } if (d.ns && l.length < new Set(d.ns).size) return this.dire('Je ne vois plus tout ce que tu as dit. Redis-le.');
    if (disque || lieu && (d.faire !== 'copier' || lieu.genre === 'corbeille')) return this.dire(disque && ['copier', 'deplacer'].includes(d.faire) ? 'Entre dans ce disque, et choisis ce que je dois prendre.' : 'Ça, c’est un endroit du Mac. Je n’y touche pas.');
    const corbeille = this.place.genre === 'corbeille'; if (corbeille && !['remettre', 'deplacer', 'copier', 'corbeille'].includes(d.faire)) return this.dire('C’est dans la corbeille. Dis « Ana, remets le 2 » ou « Ana, vide la corbeille ».');
    switch (d.faire) {
      case 'copier': case 'deplacer': {
        if (!d.vers) { this.porte = { genre: d.faire, l }; return this.dire(`Je tiens ${nomDe(l)}. Va où tu veux. Dis « Ana, colle ici » une fois arrivé.`); }
        const v = d.vers.i ? this.vises([d.vers.i]) : this.trouverNom(d.vers.nom).filter(x => x.d || x.disque || x.lieu); if (v.length !== 1 || v[0].genre === 'corbeille') return this.dire(v.length > 1 ? `J’en vois ${v.length} avec ce nom. Dis « Ana, copie le … », va dans le bon, puis « Ana, colle ici ».` : `Je ne vois pas où. Dis « Ana, ${d.faire === 'copier' ? 'copie' : 'déplace'} le … », va au bon endroit, puis « Ana, colle ici ».`); return this.poser(d.faire, l, v[0].c);
      }
      case 'dupliquer': return this.poser('copier', l, dirname(l[0].c), true);
      case 'renommer': return this.renommer(l[0], d.nom);
      case 'corbeille': { if (corbeille) return this.dire('C’est déjà dans la corbeille.'); const n = l.filter(x => x.d && !x.a).length; return this.demander(`Je mets ${nomDe(l)} à la corbeille${n ? n === l.length && l.length === 1 ? ', avec tout ce qu’il contient' : ', dossiers compris' : ''} ?${liens(l)}`, l, () => this.jeter(l)); }
      case 'remettre': return this.remettre(l);
      case 'compresser': return this.demander(`Je fais un ZIP avec ${nomDe(l)} ?${liens(l)}`, l, () => this.travailler('Je compresse.', async w => { for (const x of l) await this.pareil(x); const r = await w.long('compresser', { chemins: l.map(x => x.c) }, dirname(l[0].c)); this.noter({ genre: 'cree', c: r.ou }); const f = this.t.etat.fermes; if (l.some(x => this.t.fermeChemin(x.c) || f.some(y => dedans(y.chemin, x.c)))) { f.push({ chemin: r.ou }); this.t.garder(); } return `C’est fait : « ${basename(r.ou)} ».`; }));
      case 'deballer': return this.deballer(l[0]);
      case 'etiqueter': return this.etiqueter(l, d.nom);
      case 'alias': return this.demander(`Je crée un raccourci vers ${nomDe(l)}, ici ?`, l, () => this.travailler('Je crée le raccourci.', async () => { for (const x of l) this.noter({ genre: 'cree', c: (await this.l.demander('alias', { c: x.c, vers: dirname(x.c) })).ou }); return l.length > 1 ? `${l.length} raccourcis créés.` : 'Le raccourci est créé.'; }));
    }
    return {};
  }
  disqueIci() { const c = this.ici(), d = c && this.disqueDe(c); if (d && d.genre !== 'mac') return this.connus.get(d.i); const l = this.disques.filter(x => x.genre !== 'mac'); return l.length === 1 ? this.connus.get(l[0].i) : null; }

  // ---- les gestes ----
  /** Un travail à part, sous un nom provisoire noté sur le disque : après une coupure, il est effacé au retour. */
  async long(quoi, d, vers, avance, w = {}) {
    const noms = [randomUUID(), randomUUID()].map(u => '.eclaireur-copie-' + u), chemins = noms.map(n => join(vers, n)), l = this.t.etat.chantiers; l.push(...chemins); this.t.garderVite();
    try { const p = this.l.demander(quoi, { ...d, vers, atelier: noms[0], fini: noms[1] }, avance); w.arreter = p.arreter; return await p; } finally {
      // Un nom provisoire n'est oublié que s'il ne reste rien à cet endroit : si le lecteur est mort en route, ou le disque débranché, il sera effacé plus tard.
      w.arreter = null; const ici = await la(vers), restes = []; for (const c of chemins) if (!ici || await la(c)) restes.push(c); this.t.etat.chantiers = this.t.etat.chantiers.filter(c => !chemins.includes(c) || restes.includes(c)); this.t.garderVite();
    }
  }
  /** La copie proposée par une IA et acceptée par l'humain : le même chemin sûr. */
  async copierPour(de, vers) { const { ou } = await this.long('copier', { de }, vers); this.heriter(de, ou); return ou; }
  /** Un long travail : il avance à l'écran, « stop » l'arrête, et « annule » défait ce qui a été fait. */
  travailler(titre, faire, apres = null) {
    if (this.enchaine) { this.enchaine.titre = titre; return faire(this.enchaine); } // une étape d'un travail déjà lancé
    const w = this.travail = { titre, fait: 0, total: 0, unite: '', arret: false }; this.entree = null; let vu = 0, plus = null; const avancer = () => { const reste = 250 - (Date.now() - vu); if (reste <= 0) { vu = Date.now(); this.dire(titre); } else plus ??= setTimeout(() => { plus = null; if (this.travail === w) avancer(); }, reste); };
    w.montrer = (fait, total, unite) => { Object.assign(w, { fait, total, unite }); avancer(); };
    w.long = (quoi, d, vers, avance) => { if (w.arret) throw Object.assign(new Error('arrêté'), { code: 'arrete' }); return this.long(quoi, d, vers, avance, w); };
    this.dire(titre); const debut = this.entree; this.chantier = (async () => {
      let dit, casse = false; try { dit = await faire(w); } catch (e) { casse = true; const fait = this.entree && this.entree !== debut; dit = e.code === 'arrete' ? fait ? 'Arrêté. Dis « Ana, annule » pour défaire ce qui était déjà fait.' : 'Arrêté. Rien n’a bougé.' : `${this.excuse(e)}${fait ? '' : ' Rien n’a bougé.'}`; }
      this.travail = null; await this.balayer(); if (this.entree) dit += ' Dis « Ana, annule » pour revenir en arrière.'; if (this.place) { await this.relire().catch(() => {}); this.dire(dit.replace(/( Dis « Ana, annule »[^.]*\.) Dis « Ana, annule ».*$/, '$1')); if (apres && !casse) this.tour = this.tour.then(apres).catch(e => { this.dire(this.excuse(e)); }); }
    })(); return Promise.resolve({});
  }
  stop() { this.aReprendre = null; if (this.travail) { this.travail.arret = true; this.travail.arreter?.(); return {}; } const n = this.fouilles?.size; if (n) this.coupee = true; for (const f of this.fouilles ?? []) { f.arreter(); setTimeout(f.lacher, 400); } if (this.pesee) { this.stopPoids(); if (this.fiche) { const x = this.fiche.lignes.find(l => l[0] === 'Taille'); if (x) x[1] = 'Calcul arrêté'; } return this.dire('J’arrête le calcul.'); } return n ? {} : { rien: true }; }
  /** Tout un travail tient dans une seule annulation, écrite au fur et à mesure. */
  noter(...faits) { const l = this.s.annulables; if (!this.entree || !l.includes(this.entree)) l.push(this.entree = { parcours: true, faits: [], quand: Date.now() }); const q = Date.now(); this.entree.faits.push(...faits.map(g => ({ ...g, q }))); this.entree.quand = q; l.splice(0, l.length - 20); this.t.garderVite(); }
  async poser(quoi, l, vers, double = false) {
    if (!vers) return this.dire('Entre d’abord dans le dossier où je dois le poser.'); const copie = quoi === 'copier', d1 = this.disqueDe(l[0].c), d2 = this.disqueDe(vers), loin = l.some(x => this.disqueDe(x.c).c !== d2.c), nom = `« ${this.nom(vers)} »`;
    if (d2.lecture) return this.dire(`« ${d2.nom} » ne se laisse pas écrire.`); if (l.some(x => x.d && dedans(vers, x.c))) return this.dire('Un dossier ne peut pas aller dans lui-même.'); if (!copie && l.every(x => dirname(x.c) === vers)) return this.dire(l.length > 1 ? 'Ils y sont déjà.' : 'Il y est déjà.');
    const texte = (double ? `Je duplique ${nomDe(l)} ?` : copie ? `Je copie ${nomDe(l)} dans ${nom} ?` : `Je déplace ${nomDe(l)} dans ${nom} ?${loin ? ` C’est un autre disque : je copie, puis je mets l’original à la corbeille.` : ''}`) + liens(l);
    return this.demander(texte, l.map(x => ({ ...x, vers: this.nom(vers) })), () => { this.porte = null; return this.travailler(copie ? 'Je copie.' : 'Je déplace.', async w => {
      const rates = [], restes = []; let faits = 0, avant = 0, total = 0;
      if (loin) { for (const x of l) { const p = this.l.demander('poids', { c: x.c }); w.arreter = p.arreter; x.poids = (await p).octets; if (w.arret) throw Object.assign(new Error('arrêté'), { code: 'arrete' }); total += x.poids; } const d = (await this.l.demander('disques', { maison: this.maison })).disques.find(d => d.c === d2.c); if (d && total > d.libre) throw new Error(`il n’y a pas assez de place sur « ${d2.nom} » : il faut ${octets(total)}, il reste ${octets(d.libre)}`); }
      for (const [k, x] of l.entries()) try {
        if (w.arret) throw Object.assign(new Error('arrêté'), { code: 'arrete' }); await this.pareil(x); const autre = this.disqueDe(x.c).c !== d2.c; if (!loin) w.montrer(k, l.length, 'nombre');
        if (!copie && !autre) { const { ou } = await this.l.demander('ranger', { de: x.c, vers }); this.noter({ genre: 'bouge', de: x.c, vers: ou }); this.suivre(x.c, ou); faits++; continue; }
        const meme = dirname(x.c) === vers, e = x.d ? '' : extname(x.n), nom = meme ? `${x.n.slice(0, x.n.length - e.length)} copie${e}` : x.n, r = await w.long('copier', { de: x.c, nom, part: !copie }, vers, a => w.montrer(avant + a.fait, total || a.total, 'octets')); this.noter({ genre: 'cree', c: r.ou, ...(copie ? {} : { de: x.c }) }); this.heriter(x.c, r.ou); avant += x.poids ?? 0; faits++;
        if (!copie) { if (r.bouge) restes.push(`« ${x.nom} » a changé pendant la copie, l’original reste`); else try { const { ou } = await this.l.jeter(x.c); this.noter({ genre: 'jete', de: x.c, ou, s: await empreinte(ou) }); } catch (e) { restes.push(`« ${x.nom} » est copié, mais l’original reste : ${e.message}`); } }
      } catch (e) { if (e.code === 'arrete' || e.code === 'place') throw e; rates.push(`« ${x.nom} » : ${e.message}`); }
      if (!faits) throw new Error(rates[0]); return `${l.length === 1 ? copie ? double ? 'C’est dupliqué' : `C’est copié dans ${nom}` : `C’est déplacé dans ${nom}` : `${faits} ${copie ? 'copiés' : 'déplacés'} dans ${nom}`}.${rates.length ? ` ${rates.length} impossible${rates.length > 1 ? 's' : ''} : ${rates[0]}.` : ''}${restes.length ? ` ${maj(restes[0])}.` : ''}`;
    }); });
  }
  async jeter(l) {
    return this.travailler('Je mets à la corbeille.', async w => { const rates = []; let faits = 0; for (const [k, x] of l.entries()) { if (w.arret) throw Object.assign(new Error('arrêté'), { code: 'arrete' }); w.montrer(k, l.length, 'nombre'); try { await this.pareil(x); const { ou } = await this.l.jeter(x.c); this.noter({ genre: 'jete', de: x.c, ou, s: await empreinte(ou) }); faits++; } catch (e) { rates.push(`« ${x.nom} » : ${e.message}`); } } if (faits && this.f) this.fermerFichier(); if (faits) this.fiche = null; if (!faits) throw new Error(rates[0]); return `${l.length === 1 ? 'C’est à la corbeille' : `${faits} éléments à la corbeille`}.${rates.length ? ` ${rates.length} impossible${rates.length > 1 ? 's' : ''} : ${rates[0]}.` : ''}`; });
  }
  /** Entre la question et le oui, le fichier a pu être remplacé par un autre du même nom. */
  async pareil(x) { const s = await stat(x.c).catch(() => null); if (!s && !x.a) throw new Error('il n’est plus là'); if (s && !x.d && !x.a && !x.p && (s.size !== x.t || Math.floor(s.mtimeMs / 1000) !== x.m)) throw new Error('il a changé entre-temps'); }
  /** Ce qui est tenu depuis un moment a pu changer : la question montre son état du moment. */
  async rafraichis(l) { for (const x of l) if (!x.d && !x.a && !x.p) { const s = await stat(x.c).catch(() => null); if (s) { x.t = s.size; x.m = Math.floor(s.mtimeMs / 1000); } } return l; }
  async renommer(x, dit) {
    let n = this.propre(dit); if (!n) return this.dire('Quel nom ? Dis « Ana, renomme-le en … ».'); n = n[0].toUpperCase() + n.slice(1); const e = x.d ? '' : extname(x.n); if (e && extname(n).toLowerCase() !== e.toLowerCase()) n += e; if (n === x.n) return this.dire('Il s’appelle déjà comme ça.');
    if (n.toLowerCase() !== x.n.normalize('NFC').toLowerCase() && await la(join(dirname(x.c), n))) return this.dire(`« ${n} » existe déjà ici. Choisis un autre nom.`);
    return this.demander(`Je renomme « ${x.nom} » en « ${n} » ?`, [{ ...x, vers: n }], () => this.travailler('Je renomme.', async () => { await this.pareil(x); const vers = join(dirname(x.c), n); await this.l.demander('deplacer', { de: x.c, vers }); this.noter({ genre: 'bouge', de: x.c, vers }); this.suivre(x.c, vers); if (this.fiche) this.fiche = null; this.fermerFichier(); return `C’est renommé : « ${n} ».`; }));
  }
  /** « Trouve un nom » : l'IA d'Apple, installée avec macOS, lit le papier ou regarde la photo. Rien n'est envoyé, et rien n'est renommé sans un oui. */
  async chercherNom(x, suite) {
    if (x.d || x.a || x.disque || x.lieu) return this.dire('Je sais trouver un nom pour un fichier, pas pour un dossier. Dis « Ana, renomme-le en … ».'); let nom;
    return this.travailler('Je cherche un nom.', async w => {
      await this.pareil(x); const la1 = this.f?.ou === x.c ? this.f : null, f = la1 ?? await this.t.regarderHors({ ...x, ou: x.c });
      try {
        const texte = f.lignes.map(l => l.t).join('\n').slice(0, 4000), im = f.pages.length ? await this.t.image(f, 1, 1400).catch(() => null) : null, r = this.l.demander('nommer', { texte, f: im }); w.arreter = r.arreter; if (w.arret) r.arreter(); nom = nomDit(await r, f.lignes);
      } finally { if (!la1 && !this.f) this.t.oublierHors(); }
      nom = this.propre(nom).slice(0, 80).trim(); if (!/\p{L}{2}/u.test(nom)) throw new Error('je ne trouve pas de nom pour celui-là. Dis « Ana, renomme-le en … »');
      const e = extname(x.n), libre = nom; for (let k = 2; k < 100 && (nom + e).toLowerCase() !== x.n.toLowerCase() && await la(join(dirname(x.c), nom + e)); k++) nom = `${libre} ${k}`; return '';
    }, () => suite(nom));
  }
  async creer({ nom }) { const ici = this.ici(); if (!ici) return this.dire('Entre d’abord dans un dossier.'); if (this.compte.ecrire === false) return this.dire('Je ne peux rien créer ici.'); let n = this.propre(nom) || 'Nouveau dossier'; n = n[0].toUpperCase() + n.slice(1); if (await la(join(ici, n))) return this.dire(`« ${n} » existe déjà ici.`); return this.demander(`Je crée le dossier « ${n} » ici ?`, [{ nom: n, d: true }], () => this.travailler('Je crée le dossier.', async () => { const { ou } = await this.l.demander('creer', { dans: ici, nom: n }); this.noter({ genre: 'cree', c: ou }); return `Le dossier « ${n} » est créé.`; })); }
  async deballer(x) {
    if (ext(x.n) !== 'zip') return this.dire('Ce n’est pas un ZIP.'); const z = await lireZip(x.c); if (z.protege) return this.dire('Ce ZIP est protégé par un mot de passe. Je ne peux pas le déballer.'); if (!z.sur) return this.dire('Ce ZIP n’est pas construit normalement. Par prudence, je ne le déballe pas.');
    return this.demander(`Je déballe « ${x.nom} » à côté de lui ?`, [x], () => this.travailler('Je déballe.', async w => { await this.pareil(x); const r = await w.long('deballer', { de: x.c }, dirname(x.c)); this.noter({ genre: 'cree', c: r.ou }); this.heriter(x.c, r.ou); this.fermerFichier(); return `C’est déballé dans « ${basename(r.ou)} ». Le ZIP n’a pas bougé.`; }));
  }
  etiqueter(l, dit) {
    const c = COULEURS.find(c => nu(c) === nu(dit ?? '')), n = dit ? c ?? maj(this.propre(dit)) : null; return this.demander(n ? `Je mets l’étiquette « ${n} » sur ${nomDe(l)} ?` : `J’enlève les étiquettes de ${nomDe(l)} ?`, l, () => this.travailler('J’étiquette.', async () => { for (const x of l) { await this.pareil(x); const { avant } = await this.l.demander('etiqueter', { c: x.c, ...(n ? { ajoute: n } : { noms: [] }) }); this.noter({ genre: 'etiquettes', c: x.c, avant }); } this.fiche = null; return n ? `L’étiquette « ${n} » est posée.` : 'Les étiquettes sont enlevées.'; }));
  }
  /** Seul ce qu'Éclaireur a jeté a une adresse de retour. */
  remettre(l) {
    if (this.place.genre !== 'corbeille') return this.dire('Va d’abord dans la corbeille.'); const connus = new Map(), sceaux = new Map(); for (const a of this.s.annulables) for (const g of a.faits) { if (g.genre === 'jete') { connus.set(g.ou, g.de); sceaux.set(g.ou, g.s); } else if (g.faire === 'corbeille') connus.set(g.ou, join(a.racine, g.de)); }
    const bons = l.filter(x => connus.has(x.c)).map(x => ({ ...x, vers: this.fil(dirname(connus.get(x.c))).join(' › ') })); if (!bons.length) return this.dire('Je ne sais pas d’où ça vient, car ce n’est pas moi qui l’ai jeté. Dis « Ana, déplace le … dans Documents ».');
    return this.demander(`Je remets ${nomDe(bons)} à sa place d’avant ?`, bons, () => this.travailler('Je remets.', async () => { for (const x of bons) { const de = connus.get(x.c); await this.memeEncore(x.c, sceaux.get(x.c)); await this.l.demander('deplacer', { de: x.c, vers: de }); this.noter({ genre: 'bouge', de: x.c, vers: de }); } return bons.length > 1 ? `${bons.length} éléments sont revenus à leur place.` : 'Il est revenu à sa place.'; }));
  }
  /** Le seul geste sans retour : deux questions, et seulement ce qui a été montré. */
  async vider() {
    if (this.place.genre !== 'corbeille') { await this.aller({ genre: 'corbeille' }); if (this.refus) return {}; } else await this.relire(); const l = [...this.lignes]; if (!l.length) return this.dire('La corbeille est déjà vide.'); const n = combien(l.length, 'élément', 'éléments');
    return this.demander(`Je vide la corbeille ? ${n[0].toUpperCase() + n.slice(1)}, effacé${l.length > 1 ? 's' : ''} pour toujours.`, l, () => this.demander('C’est définitif, « annule » ne marchera pas. J’efface vraiment tout ?', l, () => this.travailler('Je vide la corbeille.', async w => { const p = this.l.demander('vider', { chemins: l.map(x => x.c), corbeille: this.l.corbeille }, a => w.montrer(a.fait, a.total, 'nombre')); w.arreter = p.arreter; const r = await p; return r.rates.length ? `${r.faits} effacés, ${r.rates.length} impossibles : « ${r.rates[0]} ».` : r.arrete ? `Arrêté. ${r.faits} sur ${l.length} sont effacés.` : 'La corbeille est vide.'; }), { fort: true }), { fort: true });
  }
  async ejecter(x) {
    if (!x) return this.dire(this.disques.some(d => d.genre !== 'mac') ? 'Quel disque ? Dis « Ana, éjecte le 2 », avec son numéro.' : 'Aucun disque n’est branché.'); if (x.genre === 'mac') return this.dire('Le disque du Mac ne s’éjecte pas.'); const dessus = c => c && dedans(c, x.c);
    this.pile = this.pile.filter(p => !dessus(p.c)); if (this.porte?.l.some(y => dessus(y.c))) this.porte = null; if (dessus(this.ici()) || this.f || this.fiche || this.place.genre === 'cherche') await this.aller({ genre: 'disques' }, 'J’éjecte…', { garder: false }); this.stopPoids(); this.veille?.forEach(w => w.close()); this.veille = null;
    const avant = [...this.disques]; await this.l.demander('ejecter', { c: x.c }); await this.relire(); const aussi = avant.filter(d => d.c !== x.c && !this.disques.some(y => y.c === d.c)).map(d => `« ${d.nom} »`);
    return this.dire(`Tu peux débrancher « ${x.nom} ».${aussi.length ? ` ${aussi.join(' et ')} ${aussi.length > 1 ? 'étaient' : 'était'} sur le même disque : c’est éjecté aussi.` : ''}`);
  }
  async ouvrir(quoi, l) {
    const x = l[0] ?? (this.ici() && { c: this.ici(), d: true, nom: this.nom(this.ici()) }); if (!x) return this.dire('Dis lequel, par son numéro.');
    if (quoi === 'finder') { this.ouvreur(x.disque || x.lieu || !l[0] ? [x.c] : ['-R', x.c]); return this.dire('Je l’ouvre dans le Finder.'); } if (x.d) return this.entrer(x); if (this.s.lance(x.c, ext(x.n))) return this.dire('Je montre les fichiers, je ne lance pas de programme.'); this.ouvreur([x.c]); return this.dire('Je l’ouvre avec son application.');
  }
  /** Rien de ce qui est parcouru ne va à une IA, sauf si l'humain lui donne ce dossier. */
  donner({ ns }) { const [x] = this.vises(ns), c = x ? x.c : this.ici(); if (!c || x && !x.d) return this.dire('Entre d’abord dans le dossier à donner.'); if (!(c.startsWith(this.maison + '/') || c.startsWith('/Volumes/')) || dedans(c, join(this.maison, 'Library')) || dedans(c, join(this.maison, '.Trash'))) return this.dire('Ce dossier est réservé au Mac. Choisis un de tes dossiers.'); return this.demander(`J’ouvre « ${this.nom(c)} » à l’IA ? Elle pourra lire ce qu’il contient.`, [{ nom: this.nom(c), d: true }], async () => { await this.t.ouvrir(c); return this.finir(`« ${this.nom(c)} » est ouvert à l’IA.`); }); }

  // ---- ce qui suit un fichier qui bouge ----
  /** Un dossier fermé à l'IA le reste après un déplacement, et sa copie aussi. */
  suivre(de, vers) { for (const x of this.t.etat.fermes) if (dedans(x.chemin, de)) x.chemin = vers + x.chemin.slice(de.length); const r = this.t.racine, a = r && this.t.relatif(de), b = r && this.t.relatif(vers); if (a && b) for (const k of Object.keys(this.t.memoire.ids)) if (k === a || k.startsWith(a + '/')) this.s.suivre(k, b + k.slice(a.length)); this.t.garder(); }
  heriter(de, vers) { const f = this.t.etat.fermes; if (this.t.fermeChemin(de)) f.push({ chemin: vers }); else for (const x of [...f]) if (dedans(x.chemin, de)) f.push({ chemin: vers + x.chemin.slice(de.length) }); this.t.garder(); }
  /** Un autre fichier a pu prendre ce nom dans la corbeille. */
  async memeEncore(c, s) { const e = s && await empreinte(c); if (e && e !== s) throw new Error('ce n’est plus le même fichier dans la corbeille'); }
  /** Défait le dernier geste. Si ce qu'il a créé a changé depuis, ou si ce geste est ancien, il demande d'abord. */
  async annuler() {
    if (this.travail) return this.stop(); if (this.porte) { const n = nomDe(this.porte.l); this.porte = null; return this.dire(`Je ne tiens plus ${n}. Dis « Ana, annule » pour défaire le dernier geste.`); }
    const a = this.s.annulables.at(-1), age = a ? Date.now() - a.quand : 0, fait = async () => { const r = await this.s.annuler(a); await this.relire().catch(() => this.aller({ genre: 'disques' }, r.dit, { garder: false })); return this.dire(r.dit); }; if (!a || age > 864e5) return fait();
    const c = await this.s.changes(a); if (!c.length && age < 6e5) return fait();
    const l = await Promise.all(a.faits.map(async g => { const ici = g.c ?? g.ou ?? g.vers, x = a.racine && !ici.startsWith('/') ? join(a.racine, ici) : ici, cree = g.genre === 'cree' || ['copier', 'deballer'].includes(g.faire), de = g.genre ? g.de : join(a.racine, g.de ?? ''); return { i: 0, nom: basename(cree || !de ? x : de), d: await stat(x).then(s => s.isDirectory(), () => false), img: false, vers: cree ? 'Corbeille' : de ? this.nom(dirname(de)) : 'étiquettes d’avant' }; }));
    return this.demander(c.length ? `« ${basename(c[0])} »${c.length > 1 ? ` et ${c.length - 1} autre${c.length > 2 ? 's' : ''}` : ''} a changé depuis. J’annule, et je le mets à la corbeille avec ce changement ?` : `J’annule ce que j’ai fait ${quand(a.quand / 1000)} ?`, l, fait);
  }
  /** Rend ce qu'il faut dire, et ce qui n'a pas pu revenir. La copie d'un fichier déplacé ne part que si l'original est vraiment revenu : il en reste toujours un. */
  async defaire(a) {
    const rates = [], restes = [], gardes = []; for (const g of [...a.faits].reverse()) try {
      if (g.genre === 'cree') {
        if (g.de && (restes.some(x => x.genre === 'jete' && x.de === g.de) || !await la(g.de))) { restes.push(g); gardes.push(g.c); continue; }
        if (await la(g.c)) await this.l.jeter(g.c); else if (g.c.startsWith('/Volumes/') && !await la(g.c.split('/').slice(0, 3).join('/'))) throw new Error('ce disque n’est plus branché');
      } else if (g.genre === 'bouge') { await this.l.demander('deplacer', { de: g.vers, vers: g.de }); this.suivre(g.vers, g.de); } else if (g.genre === 'jete') { await this.memeEncore(g.ou, g.s); await this.l.demander('deplacer', { de: g.ou, vers: g.de }); } else if (g.genre === 'etiquettes') await this.l.demander('etiqueter', { c: g.c, noms: g.avant });
    } catch (e) { restes.push(g); rates.push(g.genre === 'jete' && e.code === 'acces' ? `« ${basename(g.de)} » est toujours dans la corbeille, le Mac ne me laisse pas l’en sortir` : `« ${basename(g.de ?? g.c)} » : ${e.message}`); }
    const n = a.faits.length, cree = a.faits.every(g => g.genre === 'cree'); const dit = rates.length || gardes.length ? `Pas tout remis. ${rates[0] ?? `L’original de « ${basename(gardes[0])} » n’est plus là`}.${gardes.length ? ` Je garde ${gardes.length > 1 ? 'les copies' : 'la copie'} dans « ${this.nom(dirname(gardes[0]))} ».` : ''}` : cree ? `C’est annulé : ${n > 1 ? 'ce que j’avais créé est' : `« ${basename(a.faits[0].c)} » est`} à la corbeille.` : 'C’est remis comme avant.'; return { dit, restes: restes.reverse() };
  }
  /** Ce qu'une coupure a laissé à moitié copié s'efface au retour, même sur un disque rebranché plus tard. */
  async balayer() { const l = this.t.etat.chantiers; if (!l.length || this.travail) return; const r = await this.l.demander('balayer', { chemins: l }).catch(() => null); if (r) { this.t.etat.chantiers = r.restes; this.t.garder(); } }

  // ---- une vignette ----
  async vignette(i, l = 160) { const x = this.connus.get(i); if (!x || x.d || x.l || x.disque || ![160, 480].includes(l)) return null; const sortie = join(this.t.cacheHors, `v${createHash('sha1').update(x.c).digest('hex').slice(0, 16)}-${l}-${x.t}-${x.m}.jpg`); await this.t.preparerHors(); if (await stat(sortie).then(() => true, () => false)) return sortie; await this.l.demander('image', { f: x.c, l, sortie }); return sortie; }

  // ---- sortir ----
  finirVite() { this.stopPoids(); for (const f of this.fouilles ?? []) { f.arreter(); f.lacher(); } this.veille?.forEach(w => w.close()); this.veille = null; clearTimeout(this.relireV); this.f = null; this.t.oublierHors(); this.vide(); }
  async finir(dit = this.t.racine ? 'On revient au dossier.' : 'D’accord.') {
    if (this.travail) return this.dire(`${this.travail.titre} Dis « stop » pour arrêter, ou attends la fin.`); this.finirVite(); this.dit = null; if (this.t.racine) this.t.emit('terrain'); this.s.envoyer('parcours', { etape: null, dit });
    const f = this.garde; this.garde = null; if (f) { this.s.envoyer('film', this.s.film = f); f.vu = true; } if (this.attendu) { this.attendu = false; this.s.recevoir('L’humain a fini de parcourir ses fichiers. Tu peux reprendre.'); } return { fini: true };
  }
  arreter() { this.fermee = true; this.stopPoids(); this.travail?.arreter?.(); this.veille?.forEach(w => w.close()); this.veilleD?.close(); clearTimeout(this.relireD); clearTimeout(this.relireV); }
}
