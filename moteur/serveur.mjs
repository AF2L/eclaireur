// Serveur local d'Éclaireur : l'écran d'un côté, l'IA de l'autre. N'écoute que ce Mac.
import { createServer } from 'node:http';
import { createInterface } from 'node:readline';
import { cpSync, createReadStream, statSync, lstatSync, existsSync, rmdirSync, rmSync, appendFileSync, openSync, readSync, closeSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { execFile } from 'node:child_process';
import { basename, dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Lecteur } from './lecteur.mjs';
import { Terrain } from './terrain.mjs';
import { Outils, DEFINITIONS } from './outils.mjs';
import { Parole } from './parole.mjs';
import { parmi } from './reperes.mjs';
import { lireZip } from './zip.mjs';
import { Tri } from './tri.mjs';
import { Parcours } from './parcours.mjs';

const ICI = dirname(fileURLToPath(import.meta.url)), BASE = join(ICI, '..');
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', woff2: 'font/woff2', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg' };
const MEDIAS = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', aac: 'audio/aac', flac: 'audio/flac', ogg: 'audio/ogg', opus: 'audio/ogg', aiff: 'audio/mp4', aif: 'audio/mp4', caf: 'audio/mp4', amr: 'audio/mp4' }, A_CONVERTIR = new Set(['aiff', 'aif', 'caf', 'amr']);

/** Ouvrir ces fichiers lancerait quelque chose : programmes, scripts, installateurs. Éclaireur montre, il ne lance rien. */
const LANCEURS = new Set('app exe msi com bat cmd ps1 vbs jar pkg mpkg dmg iso command tool sh bash zsh fish csh terminal workflow action scpt scptd applescript osax prefpane kext plugin bundle mobileconfig webloc inetloc fileloc url desktop py'.split(' '));
export function lance(chemin, ext) {
  if (LANCEURS.has(ext)) return true; let s; try { s = statSync(chemin); } catch { return true; } if (s.isDirectory()) return existsSync(join(chemin, 'Contents/MacOS')); if (ext && !(s.mode & 0o111)) return false;
  // Sans extension, ou marqué « exécutable » : on regarde ses premiers octets.
  try { const b = Buffer.alloc(4), d = openSync(chemin, 'r'); readSync(d, b, 0, 4, 0); closeSync(d); return b.toString('latin1', 0, 2) === '#!' || [0xfeedface, 0xfeedfacf, 0xcafebabe, 0xcefaedfe, 0xcffaedfe].includes(b.readUInt32BE(0)); } catch { return true; }
}

/** Le temps laissé à une IA au travail pour prendre une phrase dite pendant qu'elle avait le dos tourné. Après, la phrase est oubliée. */
const PATIENCE = +(process.env.ECLAIREUR_PATIENCE ?? 120000);

export class Scene {
  constructor(terrain, choix) { this.t = terrain; this.ecrans = new Set(); this.boite = []; this.occupees = 0; this.vueIA = 0; this.oreilles = new Set(); this.film = null; this.proposition = null; this.acces = null; this.regard = null; this.n = 0; this.tri = new Tri(this); this.lance = lance; this.parcours = new Parcours(this, choix);
    // Autre dossier : les numéros de fichiers recommencent, un vieux film montrerait n'importe quoi.
    terrain.on('ouvert', () => { this.film = this.regard = this.parcours.garde = null; if (this.proposition) { this.proposition = null; this.envoyer('proposition', null); } });
    terrain.on('change', f => { if (!terrain.ferme(f) && JSON.stringify(this.film?.plans ?? []).includes(`"f":"${f.id}"`)) this.recevoir(`Le fichier ${f.id} (${f.nom}) a changé après ton film : ses passages ne sont plus surlignés. Relis-le avant d’en reparler.`); }); }
  /** Les gestes à défaire sont gardés sur le disque : « annule » marche encore après une relance. */
  get annulables() { return this.t.etat.annulables; }
  envoyer(quoi, d) { const m = `event: ${quoi}\ndata: ${JSON.stringify(d)}\n\n`; for (const e of this.ecrans) e.write(m); return this.ecrans.size; }
  jouer(film, ajouter) {
    // L'humain parcourt son Mac : le film l'attend, et joue quand il a fini.
    if (this.parcours.etape) { const p = this.parcours; p.attendu = true; if (ajouter && p.garde) p.garde.plans.push(...film.plans); else p.garde = { id: ++this.n, ...film }; return this.ecrans.size; }
    if (ajouter && this.film) { this.film.plans.push(...film.plans); this.envoyer('suite', { id: this.film.id, plans: film.plans }); }
    else { this.film = { id: ++this.n, ...film, vu: this.ecrans.size > 0 }; this.proposition = null; this.envoyer('film', this.film); }
    return this.ecrans.size;
  }
  proposer(p) { this.proposition = { id: ++this.n, ...p }; return this.envoyer('proposition', this.proposition); }
  demanderAcces(a) {
    if (!this.ecrans.size) return Promise.resolve(null);
    this.acces?.fin(null);
    return new Promise(ok => { const id = ++this.n, m = setTimeout(() => this.acces?.id === id && this.acces.fin(null), 55000); this.acces = { id, ...a, fin: r => { clearTimeout(m); this.acces = null; this.envoyer('acces', null); ok(r); } }; this.envoyer('acces', { id, ...a }); });
  }
  /** Ce que l'humain a sous les yeux, en mots. */
  vueHumaine() {
    if (this.t.prive || this.parcours.etape) return ''; const r = this.regard; if (!r) return '';
    const f = r.f && this.t.fichiers.get(r.f), piece = String(r.piece ?? '');
    if ((f && this.t.ferme(f)) || (piece && this.t.fermeChemin(join(this.t.racine, piece))) || this.t.fermeChemin(this.t.racine)) return 'à l’écran : quelque chose que l’humain a fermé à l’IA';
    if (!f || r.p === undefined) return r.titre ? `à l’écran : « ${r.titre} »` : '';
    const l = f.lignes.map((x, i) => [x, i]).filter(([x]) => x.p === r.p && x.b[1] + x.b[3] > r.y0 && x.b[1] < r.y1);
    return `à l’écran : ${f.id} ${f.nom}, page ${r.p + 1}${l.length ? `, lignes ${l[0][1] + 1} à ${l.at(-1)[1] + 1}, « ${l.map(([x]) => x.t).join(' ').slice(0, 260)} »` : ''}`;
  }
  recevoir(texte) { if (this.t.prive) return; const v = this.vueHumaine(); this.boite.push(v ? `${texte}\n(${v})` : texte); for (const o of [...this.oreilles]) o(); }
  /** Une IA se sert d'Éclaireur en ce moment : elle écoute, ou elle vient de demander quelque chose. */
  get iaPresente() { return this.oreilles.size > 0 || this.occupees > 0 || Date.now() - this.vueIA < PATIENCE; }
  /** Une phrase de l'humain. Sans IA, elle n'est gardée nulle part. Avec une IA occupée, elle l'attend un moment, puis elle est oubliée. */
  parler(texte) {
    const ecoute = this.oreilles.size > 0; if (this.t.prive || this.parcours.etape || !this.iaPresente) return { ecoute: false, garde: false };
    const n = this.boite.length; this.recevoir(`L’humain dit : « ${texte} »`); if (!ecoute) { const m = this.boite[n]; if (m) setTimeout(() => this.oublier(m), PATIENCE).unref(); } return { ecoute, garde: !ecoute };
  }
  oublier(m) { const i = this.boite.indexOf(m); if (i < 0) return; this.boite.splice(i, 1); this.envoyer('oubliee', {}); }
  /** Un message que l'IA n'a pas pu recevoir reprend sa place, devant les autres. */
  remettre(texte) { this.boite.unshift(texte); setTimeout(() => this.oublier(texte), PATIENCE).unref(); for (const o of [...this.oreilles]) o(); }
  ecouter(ms, signal) {
    const rendre = () => this.boite.splice(0).join('\n\n');
    if (this.boite.length) return Promise.resolve(rendre());
    return new Promise(ok => {
      const fin = () => { clearTimeout(m); signal?.removeEventListener('abort', partie); this.oreilles.delete(fin); this.envoyer('oreille', { ecoute: this.oreilles.size > 0 }); ok(this.boite.length ? rendre() : `Rien de nouveau. ${this.ecrans.size ? this.vueHumaine() : 'Aucun écran ouvert.'}`.trim()); };
      // L'IA a raccroché : son oreille s'en va, et rien n'est retiré de la boîte.
      const partie = () => { clearTimeout(m); this.oreilles.delete(fin); this.envoyer('oreille', { ecoute: this.oreilles.size > 0 }); ok(''); };
      const m = setTimeout(fin, ms); if (signal?.aborted) return partie(); signal?.addEventListener('abort', partie, { once: true }); this.oreilles.add(fin); this.envoyer('oreille', { ecoute: true });
    });
  }
  /** Fait les gestes acceptés par l'humain, un par un, en vérifiant chaque fichier. */
  async executer(gestes, humain = false, noter = () => {}) {
    const faits = [], rates = [];
    for (const g of gestes) {
      const f = this.t.fichiers.get(g.f), de = join(this.t.racine, g.de);
      // Entre la question et le oui, le fichier a pu bouger, changer, ou être remplacé par un autre du même nom.
      let sig = ''; try { const x = lstatSync(de); sig = x.size + '-' + Math.floor(x.mtimeMs / 1000); } catch {}
      if (!f || f.r !== g.de || sig !== g.sig) { rates.push(`${basename(g.de)} : a changé entre-temps`); continue; }
      if (g.vers && !g.vers.startsWith('/') && !this.t.arriveeSure(g.vers, humain)) { rates.push(`${basename(g.de)} : l’arrivée n’est plus sûre`); continue; }
      try {
        if (g.faire === 'corbeille') { const { ou } = await this.t.lecteur.jeter(de); faits.push({ ...g, ou }); noter({ ...g, ou }); }
        else if (g.faire === 'copier') { const c = await this.parcours.copierPour(de, g.vers.startsWith('/') ? g.vers : join(this.t.racine, g.vers)); faits.push({ ...g, ou: c }); noter({ ...g, ou: c }); }
        else { await this.t.lecteur.demander('deplacer', { de, vers: join(this.t.racine, g.vers) }); this.suivre(g.de, g.vers); faits.push(g); noter(g); }
      } catch (e) { rates.push(`${basename(g.de)} : ${e.message}`); }
    }
    return { faits, rates };
  }
  /** Remet les fichiers à leur place, du dernier geste au premier. Rend ce qui n'a pas pu revenir. */
  async defaire(racine, faits) {
    const rates = [], restes = []; for (const g of [...faits].reverse()) try {
      if (g.faire === 'dossier') { const c = join(racine, g.vers); rmSync(join(c, '.DS_Store'), { force: true }); try { rmdirSync(c); } catch { restes.push(g); } continue; } // créé pour le tri : il s'en va s'il est vide
      if (g.faire === 'copier') { if (existsSync(g.ou)) await this.t.lecteur.jeter(g.ou); continue; } // seule la copie part, jamais l'original
      const de = g.faire === 'corbeille' ? g.ou : join(racine, g.vers); await this.t.lecteur.demander('deplacer', { de, vers: join(racine, g.de) }); if (g.vers && racine === this.t.racine) this.suivre(g.vers, g.de);
    } catch (e) { restes.push(g); rates.push(g.faire === 'corbeille' && /not permitted|denied/i.test(e.message) ? `${basename(g.de)} est toujours dans la corbeille, le Mac ne me laisse pas l’en sortir` : `${basename(g.de)} : ${e.message}`); }
    return { rates, restes: rates.length ? restes.reverse() : [] };
  }
  async decider(id, oui) {
    if (this.acces?.id === id) { this.acces.fin(!!oui); return { dit: oui ? 'J’ouvre ce dossier.' : 'Je n’y touche pas.' }; }
    const p = this.proposition; if (!p || p.id !== id) throw new Error('cette proposition n’est plus là');
    this.proposition = null; this.envoyer('proposition', null);
    if (!oui) { this.recevoir('L’humain a dit NON à la proposition. Rien n’a bougé.'); return { dit: 'D’accord, rien ne bouge.' }; }
    const { faits, rates } = await this.executer(p.gestes);
    if (faits.length) { this.annulables.push({ racine: this.t.racine, faits, quand: Date.now() }); this.annulables.splice(0, this.annulables.length - 20); this.t.garderVite(); }
    await this.t.rafraichir(); this.t.garder(); this.t.emit('terrain');
    this.recevoir(`L’humain a dit OUI. ${faits.length} geste(s) fait(s).${rates.length ? ' ÉCHECS : ' + rates.join(' ; ') : ''}`);
    return { dit: rates.length ? `${faits.length} fait${faits.length > 1 ? 's' : ''}, ${rates.length} impossible${rates.length > 1 ? 's' : ''} : ${rates[0]}` : 'C’est fait. Dis « Ana, annule » pour revenir en arrière.' };
  }
  /** Sort tout le contenu d'un ZIP dans un dossier neuf, à côté de lui. « annule » jette ce dossier ; le ZIP ne bouge jamais. */
  async deballer(f) {
    if (f.hors) return this.parcours.agir({ faire: 'deballer' });
    if (f.dedans) return { dit: 'Ce ZIP est lui-même dans un ZIP. Dis « reviens », puis « Ana, déballe tout ».' }; const z = await lireZip(this.t.chemin(f)); if (z.protege) return { dit: 'Ce ZIP est protégé par un mot de passe. Je ne peux pas le déballer.' }; if (!z.sur) return { dit: 'Ce ZIP n’est pas construit normalement. Par prudence, je ne le déballe pas.' };
    const de = this.t.chemin(f), base = basename(f.nom, extname(f.nom)), ici = dirname(f.r) === '.' ? '' : dirname(f.r) + '/'; if (ici && !this.t.arriveeSure(ici.slice(0, -1))) return { dit: 'Je ne peux rien poser dans ce dossier.' }; let nom = base; for (let i = 2; existsSync(join(this.t.racine, ici + nom)); i++) nom = `${base} ${i}`; const vers = join(this.t.racine, ici + nom), faire = (p, a) => new Promise((ok, ko) => execFile(p, a, { timeout: 600000 }, (e, s) => e ? ko(e) : ok(s)));
    try { await faire('/usr/bin/ditto', ['-x', '-k', de, vers]); } catch { if (existsSync(vers)) await this.t.lecteur.jeter(vers).catch(() => {}); return { dit: 'Ce ZIP est abîmé, je n’ai pas pu le déballer.' }; }
    // Venu d'Internet, il doit le rester : sinon le Mac ne préviendrait plus avant d'ouvrir ce qu'il contient.
    const marque = await faire('/usr/bin/xattr', ['-p', 'com.apple.quarantine', de]).then(s => s.trim(), () => null); if (marque) await faire('/usr/bin/xattr', ['-r', '-w', 'com.apple.quarantine', marque, vers]).catch(() => {});
    this.parcours.heriter(de, vers); this.annulables.push({ racine: this.t.racine, faits: [{ faire: 'deballer', de: f.r, vers: ici + nom }], quand: Date.now() }); this.annulables.splice(0, this.annulables.length - 20); this.t.garderVite(); await this.t.rafraichir(); this.t.emit('terrain'); return { dit: `C’est déballé dans « ${nom} », à côté du ZIP. Dis « Ana, annule » pour revenir en arrière.` };
  }
  /** L'identifiant et la note suivent le fichier qui bouge. */
  suivre(de, vers) { this.t.bougerCopies(de, vers); const m = this.t.memoire; m.ids[vers] = m.ids[de]; delete m.ids[de]; if (m.notes[de]) { m.notes[vers] = m.notes[de]; delete m.notes[de]; } }
  /** Ce qu'un geste a créé, et qui a changé depuis : « annule » le jetterait avec ce que l'humain y a mis. */
  async changes(a) {
    const l = []; for (const g of a.faits) { const c = g.genre === 'cree' ? g.c : g.faire === 'copier' ? g.ou : g.faire === 'deballer' ? join(a.racine, g.vers) : null; if (c && (await this.t.lecteur.demander('depuis', { c, t: (g.q ?? a.quand) / 1000 })).oui) l.push(c); } return l;
  }
  /** Ce qui n'a pas pu revenir reste à annuler une fois de plus ; ensuite, il n'empêche plus d'annuler le geste d'avant. */
  garderRestes(a, restes) { const i = this.annulables.indexOf(a); if (restes.length && (!a.rate || restes.length < a.faits.length)) Object.assign(a, { faits: restes, rate: true }); else if (i >= 0) this.annulables.splice(i, 1); }
  /** « sur » : le geste que l'humain a accepté d'annuler, après la question posée pendant le parcours. */
  async annuler(sur = null) {
    if (this.tri.etape) return this.tri.agir({ faire: 'annuler' }); if (this.parcours.travail) { this.parcours.stop(); return { dit: 'J’arrête.' }; } if (this.annule) return { dit: 'J’annule déjà.' };
    this.annule = true; try { return await this.annulerUn(sur); } finally { this.annule = false; }
  }
  async annulerUn(sur) {
    const a = this.annulables.at(-1); if (!a || Date.now() - a.quand > 864e5 || sur && sur !== a) return { dit: 'Rien de récent à annuler.' };
    const change = sur ? [] : await this.changes(a); if (change.length) return { dit: `« ${basename(change[0])} » a changé depuis, je n’y touche pas. Dis « Ana, montre mes disques », puis « Ana, annule » pour le jeter quand même.` };
    if (a.parcours) { const { dit, restes } = await this.parcours.defaire(a); this.garderRestes(a, restes); this.t.garderVite(); if (this.t.racine) { await this.t.rafraichir(); this.t.emit('terrain'); } return { dit }; }
    if (a.faits[0]?.faire === 'deballer') { const c = join(a.racine, a.faits[0].vers); if (existsSync(c)) await this.t.lecteur.jeter(c); this.annulables.pop(); await this.t.rafraichir(); this.t.garderVite(); this.t.emit('terrain'); return { dit: 'Le dossier déballé est à la corbeille. Le ZIP n’a pas bougé.' }; }
    const total = a.faits.filter(g => g.faire !== 'dossier').length, { rates, restes } = await this.defaire(a.racine, a.faits); this.garderRestes(a, restes);
    if (this.t.racine) await this.t.rafraichir(); this.t.garderVite(); if (this.t.racine) this.t.emit('terrain'); if (a.racine === this.t.racine && !a.tri) this.recevoir(`L’humain a annulé les derniers gestes : ${total - rates.length} fichier(s) remis sur ${total}.`);
    return { dit: rates.length ? `Pas tout remis : ${rates[0]}.` : total > 1 ? `${total} fichiers sont revenus à leur place.` : 'Le fichier est revenu à sa place.' };
  }
}

export async function demarrer({ port = 4785, dossier, donnees = join(BASE, 'donnees'), programme = join(BASE, 'donnees', 'lecteur'), corbeille, parole = new Parole(), exemple, choisir = async () => '', maison, ouvreur, zone, accueil = false, cle = randomBytes(24).toString('base64url') } = {}) {
  const lecteur = new Lecteur(programme, corbeille), terrain = new Terrain(lecteur, donnees), scene = new Scene(terrain, { maison, ouvreur, zone }), outils = new Outils(terrain, scene);
  terrain.on('terrain', () => scene.envoyer('terrain', terrain.vue()));
  terrain.on('fichier', f => scene.envoyer('fichier', terrain.resume(f)));
  const humain = f => { const x = terrain.fichiers.get(f); if (!x) throw Object.assign(new Error('fichier inconnu'), { code: 404 }); return x; };
  const corps = req => new Promise((ok, ko) => { let s = ''; req.on('data', d => { s += d; if (s.length > 2e6) { ko(new Error('trop long')); req.destroy(); } }); req.on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch { ko(new Error('demande illisible')); } }); });
  const fichier = (req, res, chemin, type, duree = 'private, max-age=31536000, immutable') => {
    const { size } = statSync(chemin), m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? ''), h = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': duree };
    if (m && (m[1] || m[2])) { const a = m[1] ? +m[1] : Math.max(0, size - +m[2]), b = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1; if (a > b) { res.writeHead(416, { 'content-range': `bytes */${size}` }).end(); return; } res.writeHead(206, { ...h, 'content-range': `bytes ${a}-${b}/${size}`, 'content-length': b - a + 1 }); createReadStream(chemin, { start: a, end: b }).on('error', () => res.destroy()).pipe(res); }
    else { res.writeHead(200, { ...h, 'content-length': size }); createReadStream(chemin).on('error', () => res.destroy()).pipe(res); }
  };

  // La clé de la fenêtre : seule l'application la reçoit, par son fil privé. Un autre programme du Mac ne peut donc ni regarder par cette porte, ni dire « oui » à la place de l'humain.
  const juste = x => { const a = Buffer.from(String(x ?? '')), b = Buffer.from(cle); return a.length === b.length && timingSafeEqual(a, b); }, nomCle = () => `eclaireur${serveur.address().port}`;
  const chezLui = req => (req.headers.cookie ?? '').split(/;\s*/).some(c => c.startsWith(nomCle() + '=') && juste(c.slice(nomCle().length + 1)));

  const serveur = createServer(async (req, res) => {
    const json = (o, c = 200) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
    res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('referrer-policy', 'no-referrer'); res.setHeader('cross-origin-resource-policy', 'same-origin');
    try {
      // Un site web ouvert dans le même navigateur ne doit ni lire ni commander.
      const p = serveur.address().port, hotes = [`127.0.0.1:${p}`, `localhost:${p}`], origine = req.headers.origin;
      if (!hotes.includes(req.headers.host) || (origine && !hotes.includes(origine.replace(/^http:\/\//, ''))) || (req.headers['sec-fetch-site'] === 'cross-site' && !(req.method === 'GET' && req.url === '/'))) return json({ erreur: 'refusé' }, 403);
      if (req.method === 'POST' && req.headers['x-eclaireur'] !== '1') return json({ erreur: 'refusé' }, 403);
      const u = new URL(req.url, 'http://x'), ch = decodeURIComponent(u.pathname), q = u.searchParams;
      if (ch === '/' && q.has('cle')) { if (!juste(q.get('cle'))) return json({ erreur: 'refusé' }, 403); res.writeHead(302, { 'set-cookie': `${nomCle()}=${cle}; HttpOnly; SameSite=Strict; Path=/`, location: '/', 'cache-control': 'no-store' }); return res.end(); }
      if ((ch === '/' || ch.startsWith('/api/')) && !chezLui(req)) { if (ch !== '/') return json({ erreur: 'refusé' }, 403); res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('Éclaireur s’ouvre avec son application, pas dans un navigateur.'); }
      if (req.method === 'GET') {
        if (ch === '/ia/outils') return json(DEFINITIONS);
        if (ch === '/api/flux') {
          res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
          scene.ecrans.add(res); const tic = setInterval(() => res.write(': \n\n'), 20000);
          req.on('close', () => { clearInterval(tic); scene.ecrans.delete(res); if (!scene.ecrans.size) scene.regard = null; });
          const e = (n, d) => res.write(`event: ${n}\ndata: ${JSON.stringify(d)}\n\n`);
          if (terrain.racine) e('terrain', terrain.vue()); e('oreille', { ecoute: scene.oreilles.size > 0 }); e('disques', scene.parcours.noms); e('parcours', scene.parcours.vue());
          if (scene.film) { e('film', { ...scene.film, reprise: scene.film.vu }); scene.film.vu = true; } // déjà vu : la page rouverte montre la fin, sinon tout le film
          if (scene.tri.etape) e('tri', scene.tri.vue()); if (scene.proposition) e('proposition', scene.proposition); if (scene.acces) e('acces', { id: scene.acces.id, nom: scene.acces.nom, dossier: scene.acces.dossier, qui: scene.acces.qui });
          // Sans IA, un écran qui attend ne sert à rien : il s'ouvre sur les disques, une seule fois.
          if (accueil && !scene.accueilli) { scene.accueilli = true; if (!scene.parcours.etape && !scene.iaPresente && !scene.film && !scene.tri.etape && !scene.proposition) scene.parcours.agir({ faire: 'commencer', accueil: true }); }
          return;
        }
        if (ch === '/api/doc') { const f = humain(q.get('f')); return json({ pages: f.pages, media: MEDIAS[f.ext]?.split('/')[0] ?? null }); }
        if (ch === '/api/page') { const f = humain(q.get('f')), l = +q.get('l'), n = +q.get('p'); if (![160, 480, 1000, 2000, 3000].includes(l) || !Number.isInteger(n) || n < 0 || n >= Math.max(1, f.pages.length)) return json({ erreur: 'page inconnue' }, 404); const im = await terrain.image(f, n, l).catch(e => { const g = terrain.fichiers.get(f.id); if (g && existsSync(terrain.chemin(g))) throw e; return null; }); if (!im || !existsSync(im)) return res.writeHead(204).end(); /* parti entre-temps : pas d'image, et ce n'est pas une erreur */ return fichier(req, res, im, 'image/jpeg'); }
        if (ch === '/api/vignette') { const im = await scene.parcours.vignette(+q.get('i'), +(q.get('l') ?? 160)).catch(() => null); return im && existsSync(im) ? fichier(req, res, im, 'image/jpeg', q.get('v') ? undefined : 'no-store') : res.writeHead(204, { 'cache-control': 'no-store' }).end(); }
        if (ch === '/api/zip') { const f = humain(q.get('f')), z = await lireZip(terrain.chemin(f)).catch(e => ({ erreur: e.message })); return json(z.erreur ? z : { entrees: z.entrees.map(e => ({ n: e.n, nom: e.nom, dossier: e.dossier })), applications: z.applications, protege: z.protege }); }
        if (ch === '/api/brut') { const f = humain(q.get('f')); if (!MEDIAS[f.ext] || f.enLigne) return json({ erreur: 'non' }, 404); return fichier(req, res, A_CONVERTIR.has(f.ext) ? await terrain.son(f) : terrain.chemin(f), MEDIAS[f.ext], 'no-store'); }
        const s = normalize(ch === '/' ? '/index.html' : ch), dest = join(BASE, 'page', s);
        if (!dest.startsWith(join(BASE, 'page') + '/') || !existsSync(dest) || !statSync(dest).isFile()) return json({ erreur: 'introuvable' }, 404);
        if (s === '/index.html') res.setHeader('content-security-policy', "default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'");
        res.writeHead(200, { 'content-type': TYPES[extname(dest).slice(1)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }); return res.end(await readFile(dest));
      }
      if (req.method !== 'POST') return json({ erreur: 'non' }, 405);
      const d = await corps(req);
      if (ch === '/ia/outil') {
        const t = Date.now(), coupure = new AbortController(); res.on('close', () => { if (!res.writableFinished) coupure.abort(); });
        scene.accueilli = true; await scene.parcours.ceder(); const r = await outils.appeler(d.nom, d.args, String(d.qui ?? 'IA').slice(0, 24), coupure.signal);
        if (d.nom === 'ecouter' && r.texte && !r.texte.startsWith('Rien de nouveau')) { if (coupure.signal.aborted) return scene.remettre(r.texte); coupure.signal.addEventListener('abort', () => scene.remettre(r.texte), { once: true }); }
        // Journal seulement si on le demande (essais) : il contient les questions et les citations.
        if (process.env.ECLAIREUR_JOURNAL) appendFileSync(process.env.ECLAIREUR_JOURNAL, JSON.stringify({ t, ms: Date.now() - t, qui: d.qui, nom: d.nom, args: d.args, erreur: r.erreur, texte: r.texte?.slice(0, 400), lettres: r.texte?.length }) + '\n');
        return json(r);
      }
      if (ch === '/api/tri') { if (d.faire === 'commencer' && scene.parcours.etape) await scene.parcours.agir({ faire: 'finir' }); return json(scene.parcours.etape ? {} : await scene.tri.agir(d)); }
      if (ch === '/api/parcours') return json(await scene.parcours.agir(d));
      if (scene.parcours.etape && ['/api/dire', '/api/regard'].includes(ch)) return json({ erreur: 'Tu parcours ton Mac : rien ne part vers une IA.' });
      // Pendant le tri, rien de ce qui est dit ou regardé ne part vers une IA.
      if (terrain.prive && ['/api/dire', '/api/regard'].includes(ch)) return json({ erreur: 'Le tri est privé : rien ne part vers une IA.' });
      if (ch === '/api/dire') { const t = String(d.texte ?? '').trim().slice(0, 1000); if (!t) return json({ erreur: 'vide' }, 400); return json(scene.parler(t)); }
      if (ch === '/api/voix') {
        if (Array.isArray(d.avance)) { parole.preparer(d.avance.slice(0, 80).map(t => String(t ?? '').slice(0, 600))); return json({}); }
        const taux = await parole.prete().catch(e => { json({ erreur: e.message }); }); if (!taux) return; if (!d.texte) return json({ taux });
        let quitter = null; res.writeHead(200, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' }); res.on('close', () => quitter?.());
        quitter = parole.dire(String(d.texte).slice(0, 600), x => res.write(x), () => res.end()); return;
      }
      // La recherche de l'humain dans ses propres fichiers : elle reste sur ce Mac, aucune IA n'en sait rien.
      if (ch === '/api/parmi') { const l = Array.isArray(d.ids) ? d.ids.map(i => terrain.fichiers.get(i)).filter(Boolean) : [...terrain.fichiers.values()].filter(f => !f.dedans && !f.hors); return json({ ids: parmi(terrain, l, String(d.texte ?? '').slice(0, 300)).map(f => f.id) }); }
      if (ch === '/api/regard') { scene.regard = d; return json({}); }
      if (ch === '/api/decision') return json(await scene.decider(d.id, d.oui === true));
      if (ch === '/api/annuler') return json(await scene.annuler());
      if (ch === '/api/fermer') { terrain.fermer(String(d.r), d.ferme === true); return json({}); }
      if (ch === '/api/reperes') { const f = humain(d.f), p = Number(d.p); if (!Number.isInteger(p) || p < 0 || p >= Math.max(1, f.pages.length)) return json({ erreur: 'page inconnue' }, 404); return json(await terrain.reperes(f, p, d.mots === true).catch(() => ({ erreur: 'Je n’arrive pas à regarder cette image.' }))); }
      if (ch === '/api/dedans') return json(terrain.resume(await terrain.dedans(humain(d.f), Number(d.n))));
      if (ch === '/api/deballer') return json(await scene.deballer(humain(d.f)));
      if (ch === '/api/ouvrir') { let f = humain(d.f); if (f.dedans) { if (d.ou !== 'finder') return json({ dit: 'Ce fichier est encore dans le ZIP. Dis « reviens », puis « Ana, déballe tout ».' }); f = humain(f.dedans); } if (d.ou !== 'finder' && lance(terrain.chemin(f), f.ext)) return json({ dit: 'Je montre les fichiers, je ne lance pas de programme. Dis « dans le Finder » pour le retrouver.' }); execFile('/usr/bin/open', [...(d.ou === 'finder' ? ['-R'] : []), terrain.chemin(f)], () => {}); return json({}); }
      if (ch === '/api/choisir') { const c = await choisir(); if (!c) return json({ dit: '' }); if (scene.parcours.etape) await scene.parcours.agir({ faire: 'finir' }); try { await terrain.ouvrir(c); return json({ dit: '' }); } catch (x) { return json({ dit: x.message }); } }
      json({ erreur: 'inconnu' }, 404);
    } catch (e) { if (e.code !== 404) console.error(`erreur ${new URL(req.url, 'http://x').pathname} : ${e.message}`); if (!res.headersSent) json({ erreur: e.message }, e.code === 404 ? 404 : 500); else res.destroy(); }
  });
  await new Promise((ok, ko) => { serveur.once('error', ko); serveur.listen(port, '127.0.0.1', ok); });
  await scene.parcours.balayer(); scene.parcours.veillerDisques();
  const depart = dossier ?? terrain.etat.dernier ?? exemple?.(); if (depart && [depart].flat().every(d => existsSync(d))) await terrain.ouvrir(depart).catch(() => {});
  const arreter = async () => { scene.parcours.arreter(); terrain.oublierVeilles(); clearTimeout(terrain.minuterie); terrain.garderVite(); for (const e of scene.ecrans) e.end(); lecteur.arreter(); parole.arreter(); serveur.closeAllConnections(); await new Promise(r => serveur.close(r)); };
  return { port: serveur.address().port, cle, adresse: `http://127.0.0.1:${serveur.address().port}/?cle=${cle}`, passe: `${nomCle()}=${cle}`, terrain, scene, outils, lecteur, parole, arreter };
}

/** Lancé par l'application (app/Moteur.swift). Les deux se parlent par l'entrée et la sortie, une ligne à la fois ; quand elle s'arrête, l'entrée se ferme et tout s'arrête. */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const l = process.argv, opt = n => { const i = l.indexOf('--' + n); return i > 0 ? l[i + 1] : undefined }, donnees = opt('donnees'), modele = opt('exemple'), dire = d => process.stdout.write(JSON.stringify(d) + '\n');
  const attente = new Map(); let n = 0, s = null, fini = false;
  const choisir = () => new Promise(ok => { attente.set(++n, ok); dire({ choisir: n }); });
  // Premier lancement : un dossier d'exemple, avec de faux papiers, pour essayer sans risque.
  const exemple = () => { const ou = join(donnees, 'Exemple'); if (modele && !existsSync(ou)) cpSync(modele, ou, { recursive: true, preserveTimestamps: true }); return existsSync(ou) ? ou : undefined; };
  const finir = async () => { if (fini) return; fini = true; await s?.arreter(); process.exit(0); };
  createInterface({ input: process.stdin }).on('line', x => { let m; try { m = JSON.parse(x); } catch { return; } attente.get(m.choisi)?.(m.chemin); attente.delete(m.choisi); }).on('close', finir);
  for (const x of ['SIGINT', 'SIGTERM']) process.on(x, finir);
  // L'Éclaireur d'avant met parfois un instant à rendre la place.
  for (let i = 0; !s; i++) try { s = await demarrer({ donnees, programme: opt('programme'), port: +(opt('port') ?? 4785), exemple, choisir, accueil: l.includes('--accueil'), maison: opt('maison'), zone: opt('maison') }); } catch (e) { if (e.code !== 'EADDRINUSE') { console.error(e.message); process.exit(1); } if (i > 20) { dire({ occupe: true }); process.exit(2); } await new Promise(ok => setTimeout(ok, 250)); }
  dire({ pret: s.port, cle: s.cle });
}
