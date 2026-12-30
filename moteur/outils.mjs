// Les outils donnés à l'IA. Elle lit à travers eux et compose un film ; elle ne touche jamais un fichier elle-même.
import { basename, dirname, extname, join, normalize } from 'node:path';
import { homedir } from 'node:os';
import { statSync, realpathSync } from 'node:fs';
import { sansAccent, MAX, nomDossier } from './terrain.mjs';
import { octets } from '../page/js/tailles.js';

const chaine = (description, o = {}) => ({ type: 'string', description, ...o });
const passage = { type: 'object', required: ['fichier', 'mots'], properties: { fichier: chaine('Identifiant du fichier (f12)'), mots: chaine('Mots EXACTS du document, recopiés de lire ou chercher. 3 à 25 mots : ils seront surlignés.'), ligne: { type: 'integer', description: 'Numéro de ligne, obligatoire si ces mots reviennent plusieurs fois' } } };

export const DEFINITIONS = [
  { name: 'terrain', description: 'Ce que contient le dossier ouvert : pièces (dossiers), fichiers avec identifiant, longueur, date, note laissée par une IA précédente. À appeler en premier. Donne la question de l’humain : elle s’affiche et remet à zéro le relevé de ce que tu as lu.',
    inputSchema: { type: 'object', properties: { question: chaine('La question de l’humain, avec ses mots'), sans_liste: { type: 'boolean', description: 'true si tu as déjà la liste des fichiers' }, dossier: chaine('Seulement la liste de ce dossier'), apres: { type: 'integer', description: 'Pour la suite d’une longue liste : nombre de fichiers déjà reçus' } } } },
  { name: 'ouvrir', description: 'Ouvre un autre dossier du Mac, ou plusieurs ensemble. La première fois, l’humain doit dire oui à l’écran. Chez presque tout le monde, les papiers traînent : pour une question sur « mes papiers », ouvre d’un coup ["~/Downloads", "~/Desktop", "~/Documents"], puis cherche par le contenu, jamais par le nom ou la place.',
    inputSchema: { type: 'object', properties: { dossier: chaine('Chemin complet'), dossiers: { type: 'array', items: { type: 'string' }, maxItems: 8, description: 'Plusieurs endroits, vus ensemble' } } } },
  { name: 'disques', description: 'Les disques branchés sur ce Mac (SSD, clés, disque interne), leur chemin et la place libre. Pour regarder dedans, appelle ouvrir avec un chemin : l’humain dit oui ou non.', inputSchema: { type: 'object', properties: {} } },
  { name: 'chercher', description: 'Cherche des mots dans les noms et dans le texte de tous les fichiers (PDF, scans, photos de papiers, Word, Excel…). Sans tenir compte des accents ni des majuscules. Rend les lignes trouvées avec leur numéro.',
    inputSchema: { type: 'object', required: ['mots'], properties: { mots: { type: 'array', items: { type: 'string' }, description: 'Plusieurs expressions possibles, ex. ["franchise", "dégât des eaux"]' }, limite: { type: 'integer', description: 'Lignes au plus (défaut 40)' }, programmes: { type: 'boolean', description: 'true pour lister aussi les fichiers des dossiers de programmes' } } } },
  { name: 'lire', description: 'Lit un ou plusieurs fichiers d’un coup, avec les numéros de ligne. Dit toujours ce qui n’a pas été rendu.',
    inputSchema: { type: 'object', required: ['lectures'], properties: { lectures: { type: 'array', items: { type: 'object', required: ['fichier'], properties: { fichier: chaine('f12'), de: { type: 'integer' }, a: { type: 'integer' } } } } } } },
  { name: 'regarder', description: 'Rend l’image d’une page ou d’une photo, quand le texte ne suffit pas.',
    inputSchema: { type: 'object', required: ['fichier'], properties: { fichier: chaine('f12'), page: { type: 'integer', description: 'À partir de 1' } } } },
  { name: 'montrer', description: `Joue un film à l’écran avec les vrais fichiers. L’humain regarde sans clavier ni souris ; « dire » est lu à voix haute et écrit en bas.
Compose tout le film en un seul appel, l’explorateur le joue de façon fluide. Types de plan :
- maison : tout le dossier, vu d’en haut.
- piece {piece} : un dossier en entier, ses fichiers en grand.
- rang {fichiers:[{fichier, legende}]} : 1 à 5 fichiers s’avancent. legende = ce que c’est vraiment, en 2 à 6 mots.
- lecture {fichier, arrets:[{mots, ligne?, dire}]} : le document défile seul, vite entre les arrêts, puis zoome et surligne chaque passage. Sans arrêt, il défile lentement en entier. Pour plusieurs lignes à la fois (toutes les dépenses d’un tableau) : arrets:[{passages:[{mots, ligne?}, …], dire}], 20 au plus.
- face {gauche:{fichier,mots,ligne?}, droite:{fichier,mots,ligne?}} : deux documents côte à côte, chacun au bon endroit. Pour une contradiction ou une évolution.
- reponse {phrases:[{texte, preuves:[{fichier,mots,ligne?}]}], pas_verifie?} : la conclusion, 1 à 4 phrases lues à voix haute, chacune à côté du morceau de document qui la prouve (2 preuves au plus par phrase). Pas besoin de « dire » en plus. Une phrase sans preuve est marquée « Je le déduis ».
Règles : question simple = un seul plan (rang ou lecture). Question à enquête = 3 à 6 plans, et finir par reponse. « dire » : une phrase parlée de moins de 25 mots, qui ne répète pas ce qu’on lit déjà à l’écran. titre : 1 à 3 mots, l’humain s’en sert pour dire « reviens à… ». Les mots cités sont vérifiés ; s’ils n’y sont pas, rien n’est montré et tu reçois la liste des erreurs. Un nouveau film remplace celui qui joue ; ajouter:true le met à la suite.`,
    inputSchema: { type: 'object', required: ['plans'], properties: { ajouter: { type: 'boolean', description: 'true = à la suite du film en cours, sans le couper' }, plans: { type: 'array', minItems: 1, maxItems: 10, items: { type: 'object', required: ['type'], properties: { type: { enum: ['maison', 'piece', 'rang', 'lecture', 'face', 'reponse'] }, titre: chaine('1 à 3 mots'), dire: chaine('Phrase dite à voix haute'), piece: chaine('Nom du dossier'), fichier: chaine('f12'), fichiers: { type: 'array', items: { type: 'object', required: ['fichier'], properties: { fichier: chaine('f12'), legende: chaine('Ce que c’est vraiment') } } }, arrets: { type: 'array', items: { type: 'object', properties: { mots: passage.properties.mots, ligne: passage.properties.ligne, passages: { type: 'array', maxItems: 20, items: { type: 'object', required: ['mots'], properties: { mots: passage.properties.mots, ligne: passage.properties.ligne } } }, dire: chaine('Phrase dite à l’arrêt') } } }, gauche: passage, droite: passage, phrases: { type: 'array', items: { type: 'object', required: ['texte'], properties: { texte: chaine('Phrase courte'), preuves: { type: 'array', items: passage } } } }, pas_verifie: chaine('Ce que tu n’as pas pu vérifier, en une phrase') } } } } } },
  { name: 'noter', description: 'Laisse sur des fichiers une étiquette « ce que c’est vraiment », visible par l’humain et par les prochaines IA. Elle se périme si le fichier change.',
    inputSchema: { type: 'object', required: ['notes'], properties: { notes: { type: 'array', items: { type: 'object', required: ['fichier', 'texte'], properties: { fichier: chaine('f12'), texte: chaine('2 à 8 mots, ex. « Avenant : franchise portée à 290 € »') } } } } } },
  { name: 'proposer', description: 'Propose des gestes sur les fichiers : déplacer, copier (sur un SSD par exemple), renommer, jeter. Rien ne bouge avant que l’humain dise oui. Si un film joue, la question attend sa fin. Un seul geste par fichier : pour déplacer ET renommer, « deplacer » avec le chemin complet et le nouveau nom. Utilise ensuite ecouter pour connaître sa décision.',
    inputSchema: { type: 'object', required: ['dire', 'gestes'], properties: { dire: chaine('La question posée à l’humain, ex. « Je range ces trois papiers ? »'), gestes: { type: 'array', minItems: 1, maxItems: 30, items: { type: 'object', required: ['faire', 'fichier'], properties: { faire: { enum: ['deplacer', 'copier', 'renommer', 'corbeille'] }, fichier: chaine('f12'), vers: chaine('deplacer : dossier d’arrivée, ou « Dossier/nouveau nom.pdf », depuis le dossier ouvert (créé au besoin). copier : dossier d’arrivée, depuis le dossier ouvert, ou sur un disque « /Volumes/Nom/Dossier » (le dossier doit exister). renommer : nouveau nom avec son extension.') } } } } } },
  { name: 'ecouter', description: 'Attend ce que l’humain dit ou décide, et rend ce qu’il a sous les yeux à ce moment-là : « ça », c’est ça. Rend la main après le délai si rien ne vient.',
    inputSchema: { type: 'object', properties: { secondes: { type: 'integer', description: '0 à 50, défaut 50' } } } },
];

const court1 = c => c === homedir() ? '~' : c.startsWith(homedir() + '/') ? '~' + c.slice(homedir().length) : c;
const jour = s => new Date(s * 1000).toLocaleDateString('fr-FR');
const court = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;

export class Outils {
  constructor(terrain, scene) { this.t = terrain; this.scene = scene; }

  async appeler(nom, args = {}, qui = 'IA', signal) {
    if (!DEFINITIONS.some(d => d.name === nom)) return { erreur: `Outil inconnu : ${nom}` };
    // L'humain range ses fichiers : aucune IA ne lit, ne montre ni ne propose. Une demande déjà en route quand le tri s'ouvre est jetée elle aussi.
    const PRIVE = { erreur: 'L’humain range ses fichiers, en privé. Rien n’est accessible aux IA avant la fin du tri. Attends avec ecouter.' }, n = this.t.prives ?? 0; if (this.t.prive && nom !== 'ecouter') return PRIVE;
    this.scene.occupees++; try { const r = await this[nom](args ?? {}, qui, signal); if (nom !== 'ecouter' && (this.t.prive || (this.t.prives ?? 0) !== n)) return PRIVE; return typeof r === 'string' ? { texte: r } : r; } catch (e) { return { erreur: e.message }; } finally { this.scene.occupees--; this.scene.vueIA = Date.now(); }
  }
  fichier(id) {
    const f = this.t.fichiers.get(String(id ?? '').trim());
    // Un fichier fermé répond comme un fichier qui n'existe pas : l'IA n'apprend même pas son nom.
    if (!f || f.hors || this.t.ferme(f)) throw new Error(`Fichier inconnu : ${id}. Appelle terrain pour la liste.`);
    return f;
  }
  async disques() {
    const { disques } = await this.t.lecteur.demander('disques'); return disques.map(d => `- ${d.nom} (${d.c}) : ${octets(d.libre)} libres sur ${octets(d.total)}${d.lecture ? ', lecture seule' : ''}${d.format ? `, ${d.format}` : ''}`).join('\n');
  }
  dossierOuvert() {
    if (!this.t.racine) throw new Error('Aucun dossier ouvert. Appelle ouvrir.');
    if (this.t.fermeChemin(this.t.racine)) throw new Error('L’humain regarde un dossier qu’il a fermé à l’IA. Attends, ou appelle ouvrir pour un autre dossier.');
  }

  async terrain({ question, sans_liste, dossier, apres = 0 }, qui) {
    if (!this.t.racine && question) this.gardee = question; // posée avant d'ouvrir : elle s'affichera à l'ouverture
    this.dossierOuvert(); await this.t.pret(6000);
    if (question) { this.t.nouvelleQuestion(court(question, 200)); this.scene.envoyer('question', { question: this.t.question, qui }); }
    const v = this.t.visibles(), parPiece = new Map(), nf = this.t.fermesIci().length;
    const l = [this.t.lieux.length ? `Endroits ouverts ensemble : ${this.t.lieux.map(x => court1(join(this.t.racine, x))).join(' ; ')}. Les chemins partent de ${court1(this.t.racine)}.` : `Dossier ouvert : ${this.t.nom} (${court1(this.t.racine)})`, `${v.length} fichiers.${this.t.coupe ? ` ATTENTION : il y en a ${this.t.total} en tout, tu ne connais que les ${MAX} plus utiles (papiers puis photos, les plus récents d’abord). Dis-le à l’humain si tu ne trouves pas, et ouvre le sous-dossier qui convient.${this.t.projets.length ? ` Laissés pour la fin, ${this.t.projets.length} dossiers de programmes : ${court(this.t.projets.slice(0, 12).join(', '), 500)}.` : ''}` : ''}${nf ? ` ${nf} élément(s) fermé(s) à l’IA par l’humain : tu ne les vois pas, dis-le si c’est utile.` : ''}`, this.scene.ecrans.size ? 'L’écran est ouvert, l’humain regarde.' : 'ATTENTION : aucun écran ouvert, personne ne verra tes films pour l’instant.'];
    if (sans_liste) return l.join('\n');
    // Une longue liste noierait l'IA : le compte de chaque dossier, les plus récents, et la suite sur demande.
    const PAS = 300, dans = dossier ? v.filter(f => f.r.startsWith(String(dossier).replace(/\/+$/, '') + '/') || f.piece === dossier) : v.filter(f => !this.t.projetDe(f.r)); if (!dossier && !this.t.coupe && dans.length < v.length) l.push('', `Dossiers de programmes, non listés : ${this.t.projets.map(p => [p, v.filter(f => f.r.startsWith(p + '/')).length]).filter(x => x[1]).slice(0, 12).map(([p, n]) => `${p} (${n})`).join(' ; ')}.`);
    if (dossier && !dans.length) throw new Error(`Rien dans « ${dossier} ».`);
    let liste = dans; if (dans.length > PAS) {
      if (!dossier && !apres) { const n = new Map(); for (const f of v) { const d = dirname(f.r); n.set(d, (n.get(d) ?? 0) + 1); } const gros = [...n].sort((a, b) => b[1] - a[1]); l.push('', `Trop de fichiers pour tout lister. Cherche par le contenu avec chercher. Les plus gros dossiers : ${gros.slice(0, 40).map(([d, k]) => `${d} (${k})`).join(' ; ')}${gros.length > 40 ? ` ; et ${gros.length - 40} autres` : ''}.`); }
      liste = [...dans].sort((a, b) => b.modif - a.modif).slice(apres, apres + (dossier || apres ? PAS : 80)); l.push('', `Fichiers ${apres + 1} à ${apres + liste.length} sur ${dans.length}, du plus récent au plus ancien :`);
    }
    for (const f of liste) { const d = dirname(f.r) === '.' ? '' : dirname(f.r); parPiece.set(d, [...(parPiece.get(d) ?? []), f]); }
    for (const [d, fs] of parPiece) {
      l.push('', `[${d || 'à la racine'}]`);
      for (const f of fs) { const n = this.t.note(f); l.push([f.id, f.nom, f.etat === 'attente' ? 'en préparation' : f.muet ? `sans texte (${f.muet})` : `${f.pages.length} p, ${f.lignes.length} lignes`, jour(f.modif), this.t.copieDe(f) && `COPIE de ${this.t.copieDe(f).id}, même taille et même texte`, n && `note : ${n.texte}${n.perimee ? ' (PÉRIMÉE, le fichier a changé)' : ''}`].filter(Boolean).join(' · ')); }
    }
    return l.join('\n');
  }

  /** Pendant qu'il parcourt son Mac, l'humain ne répond à aucune question d'IA. */
  pasOccupe() { if (this.scene.parcours.etape) { this.scene.parcours.attendu = true; throw new Error('L’humain parcourt ses fichiers en privé. Attends avec ecouter : tu seras prévenu quand il aura fini.'); } }
  async ouvrir({ dossier, dossiers }, qui) {
    this.pasOccupe();
    const voulus = Array.isArray(dossiers) && dossiers.length ? dossiers.slice(0, 8) : [dossier], l = [];
    for (const x of voulus) {
      let d; try { d = realpathSync.native(normalize(String(x).replace(/^~(?=\/|$)/, homedir()))); if (!statSync(d).isDirectory()) throw 0; } catch { throw new Error(voulus.length > 1 ? `Dossier introuvable : ${x}` : 'Dossier introuvable.'); }
      const rel = d.startsWith(homedir() + '/') ? d.slice(homedir().length + 1) : null;
      if ((!rel && !d.startsWith('/Volumes/')) || /(^|\/)(\.|Library(\/|$))/i.test(rel ?? '')) throw new Error('Ce dossier est réservé au Mac. Choisis un dossier de l’utilisateur.');
      if (this.t.fermeChemin(d)) throw new Error('L’humain a fermé ce dossier à l’IA.');
      if (!l.includes(d)) l.push(d);
    }
    if (new Set(l.map(d => d.startsWith(homedir() + '/') ? 'maison' : d.split('/')[2])).size > 1) throw new Error('Ces dossiers sont sur des disques différents. Ouvre-les l’un après l’autre.');
    if ([this.t.etat.dernier].flat().join('|') === l.join('|') && this.t.racine) return 'Déjà ouvert.';
    const neufs = l.filter(d => !this.t.etat.approuves.includes(d));
    if (neufs.length) {
      const oui = await this.scene.demanderAcces({ dossiers: neufs.map(d => d.replace(homedir() + '/', '').split('/').map((x, i, l) => i || !d.startsWith(homedir() + '/') ? x : nomDossier(join(homedir(), x))).join(' / ')), nom: neufs.map(nomDossier).join('\u00a0», «\u00a0').replace(/», «\u00a0([^«]*)$/, '» et «\u00a0$1'), plusieurs: neufs.length > 1, qui });
      if (oui !== true) throw new Error(oui === false ? 'L’humain a refusé.' : 'Pas de réponse de l’humain (ou aucun écran ouvert).');
    }
    await this.t.ouvrir(l.length > 1 ? l : l[0]); const question = this.gardee; this.gardee = null; return this.terrain({ question }, qui);
  }

  async chercher({ mots, limite = 40, programmes = false }, qui) {
    this.dossierOuvert(); const enRetard = await this.t.pret(6000);
    const q = (Array.isArray(mots) ? mots : [mots]).map(m => sansAccent(String(m ?? '')).replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()).filter(m => m.length > 1);
    if (!q.length) throw new Error('Donne au moins un mot de deux lettres.');
    limite = Math.max(1, Math.min(200, limite | 0 || 40));
    const v = this.t.visibles(), trouves = []; let total = 0;
    for (const f of v) {
      const l = []; f.lignes.forEach((x, i) => { const s = x.s ??= sansAccent(x.t.normalize('NFKC')).replace(/[’‘]/g, "'").replace(/\s+/g, ' '); const n = q.filter(m => s.includes(m)).length; if (n) l.push([i, n]); });
      const nom = sansAccent(f.r.normalize('NFC')), dansNom = q.filter(m => nom.includes(m)).length;
      if (l.length || dansNom) { trouves.push({ f, l, note: dansNom * 3 + new Set(l.flatMap(([i]) => q.filter(m => f.lignes[i].s.includes(m)))).size * 4 + Math.min(l.length, 5) }); total += l.length; }
    }
    trouves.sort((a, b) => b.note - a.note);
    // Du code plein du même mot cacherait les papiers : il est compté, pas listé, sauf s'il n'y a que lui.
    const code = programmes ? [] : trouves.filter(x => this.t.projetDe(x.f.r)); let caches = 0; if (code.length && code.length < trouves.length) { caches = code.length; for (const x of code) { trouves.splice(trouves.indexOf(x), 1); total -= x.l.length; } }
    this.scene.envoyer('activite', { quoi: 'chercher', mots: court(q.join(', '), 80), touches: trouves.map(x => x.f.id), total: v.length, qui });
    let reste = limite; const s = [], parFichier = Math.max(8, Math.floor(limite / Math.max(1, trouves.length)));
    for (const { f, l } of trouves) {
      const j = this.t.copieDe(f); if (j && trouves.some(x => x.f === j)) { s.push(`${f.id} ${f.r} : COPIE de ${j.id}, même taille et même texte`); continue; }
      s.push(`${f.id} ${f.r}${l.length ? '' : ' (seulement dans le nom)'}`);
      for (const [i] of l.sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, Math.min(parFichier, Math.max(0, reste))).sort((a, b) => a[0] - b[0])) { s.push(`  ${i + 1}| ${f.lignes[i].t}`); reste--; }
      if (f.avis) s.push(`  ATTENTION : ${f.avis}`);
      if (l.length > parFichier) s.push(`  … ${l.length} lignes en tout dans ce fichier`);
    }
    const muets = v.filter(f => f.muet).length, sansMot = v.filter(f => !f.muet && f.etat === 'pret' && !f.lignes.length).length;
    // Une ligne trouvée n'est pas un fichier lu : seuls « lire » et « regarder » comptent comme ouverts.
    this.t.cherche = v.filter(f => f.etat === 'pret' && f.lignes.length).length; const partiels = v.filter(f => f.avis && !trouves.some(x => x.f === f));
    if (partiels.length) s.push(`Lus en partie seulement, le mot peut être plus loin : ${partiels.slice(0, 8).map(f => `${f.id} (${f.avis})`).join(', ')}${partiels.length > 8 ? '…' : ''}`);
    s.unshift(`${enRetard ? `ATTENTION : ${enRetard} fichiers sont encore en préparation, NON fouillés. Rappelle chercher dans quelques secondes.\n` : ''}${this.t.coupe ? `ATTENTION : ${this.t.total} fichiers en tout, seuls les ${MAX} plus utiles sont fouillés.\n` : ''}${trouves.length} fichiers sur ${v.length}, ${total} lignes trouvées${total > limite - Math.max(0, reste) ? `, ${limite - Math.max(0, reste)} rendues` : ''}.${muets + sansMot ? ` ${muets + sansMot} fichiers n’ont pas de texte (photos, sons, vidéos…) : non fouillés.` : ''}${caches ? ` ${caches} fichiers de programmes contiennent aussi ces mots, non listés (programmes: true pour les voir).` : ''}`);
    return s.join('\n');
  }

  async lire({ lectures }, qui) {
    this.dossierOuvert(); if (!Array.isArray(lectures) || !lectures.length) throw new Error('lectures : liste de { fichier, de?, a? }');
    await this.t.pretPour(lectures.map(l => l?.fichier));
    let reste = 700; const s = [];
    for (const { fichier, de, a } of lectures) {
      let f; try { f = this.fichier(fichier); } catch (e) { s.push(`=== ${e.message}`); continue; }
      const n = f.lignes.length;
      if (!n) { s.push(`=== ${f.id} ${f.nom} : aucun texte${f.muet ? ` (${f.muet})` : ''}. Essaie regarder.`); continue; }
      const d = Math.max(1, de | 0 || 1), fin = Math.min(n, a | 0 || n, d + Math.max(0, reste) - 1);
      if (d > n) { s.push(`=== ${f.id} ${f.nom} : seulement ${n} lignes.`); continue; }
      if (fin < d) { s.push(`=== ${f.id} ${f.nom} : NON LU, limite de 700 lignes atteinte. Rappelle lire.`); continue; }
      s.push(`=== ${f.id} ${f.r} · lignes ${d} à ${fin} sur ${n}${f.total > f.pages.length ? ` · ATTENTION : seules les ${f.pages.length} premières pages sur ${f.total} sont connues` : ''}${f.avis ? ` · ATTENTION : ${f.avis}` : ''}`);
      let p = -1; for (let i = d - 1; i < fin; i++) { const l = f.lignes[i]; if (l.p !== p) { p = l.p; if (f.pages.length > 1) s.push(`[page ${p + 1}]`); } s.push(`${i + 1}| ${l.t}`); }
      if (fin < Math.min(n, a | 0 || n)) s.push(`… NON RENDU : lignes ${fin + 1} à ${Math.min(n, a | 0 || n)}`);
      reste -= fin - d + 1; this.t.noterLecture(f, d - 1, fin - 1);
      this.scene.envoyer('activite', { quoi: 'lire', f: f.id, lu: +this.t.part(f).toFixed(3), qui });
    }
    return s.join('\n');
  }

  async regarder({ fichier, page = 1 }, qui) {
    this.dossierOuvert(); await this.t.pretPour([fichier]); const f = this.fichier(fichier), p = (page | 0) - 1;
    if (p < 0 || p >= f.pages.length) throw new Error(`Ce fichier a ${f.pages.length} page(s).`);
    const image = await this.t.image(f, p, 1000);
    const ls = f.lignes.flatMap((l, i) => l.p === p ? [i] : []); this.t.noterLecture(f, ls[0] ?? 0, ls.at(-1) ?? 0);
    this.scene.envoyer('activite', { quoi: 'regarder', f: f.id, lu: +this.t.part(f).toFixed(3), qui });
    return { texte: `${f.nom}, page ${p + 1} sur ${f.pages.length}`, image };
  }

  /** Vérifie un passage ; empile les erreurs au lieu de s'arrêter à la première. */
  verifier(p, ou, erreurs) {
    let f; try { f = this.fichier(p?.fichier); } catch (e) { erreurs.push(`${ou} : ${e.message}`); return null; }
    const r = this.t.trouver(f, String(p.mots ?? ''), p.ligne);
    if (r.erreur) {
      const premier = sansAccent(String(p.mots ?? '')).split(/\s+/).filter(m => m.length > 3).sort((a, b) => b.length - a.length)[0];
      const pres = premier && f.lignes.findIndex(l => sansAccent(l.t).includes(premier));
      erreurs.push(`${ou} : « ${court(String(p.mots ?? ''), 70)} » ${r.erreur} dans ${f.nom}.${pres > -1 && premier ? ` Ligne ${pres + 1} : « ${court(f.lignes[pres].t, 110)} »` : ''}`); return null;
    }
    return { f: f.id, sig: f.sig, traits: r.traits, texte: r.texte, ligne: r.ligne };
  }

  async montrer({ plans, ajouter = false }, qui) {
    this.dossierOuvert();
    if (!Array.isArray(plans) || !plans.length) throw new Error('plans : au moins un plan.');
    if (plans.length > 10) throw new Error('10 plans au plus : un film trop long perd l’humain.');
    await this.t.pretPour(plans.flatMap(p => [p?.fichier, p?.gauche?.fichier, p?.droite?.fichier, ...[p?.fichiers, ...(Array.isArray(p?.phrases) ? p.phrases.map(x => x?.preuves) : [])].flatMap(l => Array.isArray(l) ? l.map(x => x?.fichier) : [])]).filter(Boolean));
    const err = [], film = [];
    plans.forEach((p, i) => {
      const ou = `Plan ${i + 1} (${p?.type})`, dire = p?.dire ? String(p.dire).trim() : '';
      const parole = (d, o) => { if (d && d.split(/\s+/).length > 34) err.push(`${o} : « dire » trop long (${d.split(/\s+/).length} mots, 34 au plus). Coupe en deux arrêts.`); };
      parole(dire, ou);
      const base = { type: p?.type, titre: court(String(p?.titre ?? '').trim(), 26), dire };
      if (p?.type === 'maison') film.push({ ...base, titre: base.titre || 'La maison' });
      else if (p?.type === 'piece') {
        const nom = sansAccent(String(p.piece ?? '')).replace(/\/+$/, ''), d = this.t.lieux.length ? [...this.t.pieces].find(([r, n]) => sansAccent(r) === nom || sansAccent(n) === nom)?.[1] : ['', ...this.t.dossiers].find(x => sansAccent(x) === nom || (nom && sansAccent(basename(x)) === nom));
        const piece = this.t.lieux.length ? d : d?.split('/')[0];
        if (d === undefined || !this.t.visibles().some(f => f.piece === piece)) err.push(`${ou} : dossier « ${p.piece} » introuvable ou vide.`); else film.push({ ...base, piece, titre: base.titre || piece || this.t.nom });
      } else if (p?.type === 'rang') {
        const l = (p.fichiers ?? []).map(x => { try { const f = this.fichier(x?.fichier); return { f: f.id, legende: court(String(x.legende ?? this.t.note(f)?.texte ?? ''), 60) }; } catch (e) { err.push(`${ou} : ${e.message}`); return null; } }).filter(Boolean);
        if (!l.length || l.length > 5) err.push(`${ou} : de 1 à 5 fichiers.`); film.push({ ...base, fichiers: l, titre: base.titre || (l.length > 1 ? `${l.length} fichiers` : 'Le fichier') });
      } else if (p?.type === 'lecture') {
        let f; try { f = this.fichier(p.fichier); } catch (e) { err.push(`${ou} : ${e.message}`); return; }
        const arrets = (p.arrets ?? []).map((a, k) => { parole(String(a?.dire ?? ''), `${ou}, arrêt ${k + 1}`); const ps = Array.isArray(a?.passages) && a.passages.length ? a.passages : [a]; if (ps.length > 20) err.push(`${ou}, arrêt ${k + 1} : 20 passages au plus.`);
          const r = ps.slice(0, 20).map((q, m) => this.verifier({ ...q, fichier: f.id }, `${ou}, arrêt ${k + 1}${ps.length > 1 ? `, passage ${m + 1}` : ''}`, err)).filter(Boolean); if (new Set(r.flatMap(x => x.traits.map(t => t.p))).size > 1 && r.length > 1) err.push(`${ou}, arrêt ${k + 1} : passages sur plusieurs pages. Fais un arrêt par page.`);
          return r.length ? { traits: r.flatMap(x => x.traits), texte: r.length > 1 ? r.slice(0, 3).map(x => x.texte).join(' ') : r[0].texte, dire: String(a.dire ?? '').trim() } : null; }).filter(Boolean);
        film.push({ ...base, f: f.id, sig: f.sig, arrets, titre: base.titre || court(this.t.note(f)?.texte ?? f.nom, 26) });
      } else if (p?.type === 'face') film.push({ ...base, titre: base.titre || 'Face à face', cotes: [this.verifier(p.gauche, `${ou}, gauche`, err), this.verifier(p.droite, `${ou}, droite`, err)] });
      else if (p?.type === 'reponse') {
        const phrases = (p.phrases ?? []).map((x, k) => ({ texte: court(String(x?.texte ?? '').trim(), 220), preuves: ((x?.preuves ?? []).length > 2 && err.push(`${ou}, phrase ${k + 1} : 2 preuves au plus. Fais deux phrases.`), x?.preuves ?? []).slice(0, 2).map((q, m) => this.verifier(q, `${ou}, phrase ${k + 1}, preuve ${m + 1}`, err)).filter(Boolean) })).filter(x => x.texte);
        if (!phrases.length || phrases.length > 4) err.push(`${ou} : de 1 à 4 phrases.`);
        film.push({ ...base, titre: base.titre || 'La réponse', phrases, reste: court(String(p.pas_verifie ?? '').trim(), 240), bilan: this.t.bilan() });
      } else err.push(`${ou} : type inconnu.`);
    });
    if (err.length) throw new Error('RIEN N’EST MONTRÉ. À corriger :\n- ' + err.join('\n- '));
    const retiree = !ajouter && this.scene.proposition, ecrans = this.scene.jouer({ plans: film, qui, question: this.t.question }, !!ajouter);
    return `${ajouter ? 'Ajouté au film' : 'Film lancé'} : ${film.length} plan(s). ${this.scene.parcours.etape ? 'L’humain parcourt ses fichiers en privé : ton film jouera quand il aura fini.' : ecrans ? 'L’humain le regarde.' : 'ATTENTION : aucun écran n’est ouvert, il se jouera à l’ouverture d’Éclaireur.'}${retiree ? ' Ta proposition sans réponse est retirée : refais-la après, si elle compte encore.' : ''}`;
  }

  async noter({ notes }) {
    this.dossierOuvert(); if (!Array.isArray(notes)) throw new Error('notes : liste de { fichier, texte }');
    const s = notes.map(n => { try { const f = this.fichier(n.fichier), t = court(String(n.texte ?? '').trim(), 80); if (!t) throw new Error('note vide'); if (!this.t.lu.has(f.id)) throw new Error(`${f.nom} : tu ne l’as pas lu, pas de note`); this.t.poserNote(f, t); return `${f.nom} : noté`; } catch (e) { return `refusé, ${e.message}`; } });
    return s.join('\n');
  }

  async proposer({ dire, gestes }, qui) {
    this.pasOccupe();
    this.dossierOuvert(); const err = [], loins = [], prises = new Set(), l = [];
    const dehors = r => !r || r.startsWith('/') || r.split('/').some(x => x === '..' || x.startsWith('.') || !x.trim());
    (gestes ?? []).forEach((g, i) => {
      let f; try { f = this.fichier(g?.fichier); } catch (e) { err.push(`Geste ${i + 1} : ${e.message}`); return; }
      if (l.some(x => x.f === f.id)) { err.push(`Geste ${i + 1} : ${f.nom} a déjà un geste. Pour déplacer et renommer, donne à deplacer un chemin complet avec le nouveau nom.`); return; }
      if (g.faire === 'corbeille') { l.push({ faire: g.faire, f: f.id, de: f.r, sig: f.sig }); return; }
      let v = String(g.vers ?? '').normalize('NFC').replace(/^\.\//, '').replace(/\/+$/, '');
      if (g.faire === 'copier') {
        const loin = v.startsWith('/Volumes/'), c = loin ? v : join(this.t.racine, v); let la = null; try { la = realpathSync.native(c); if (!statSync(la).isDirectory()) la = null; } catch {}
        // Une seule réponse pour « il n'existe pas » et « il est fermé » : l'IA n'a pas à deviner ce qu'il y a ailleurs.
        if (!la || (loin ? !la.startsWith('/Volumes/') || la.split('/').some(x => x.startsWith('.')) || this.t.fermeChemin(la) : dehors(v || '.x') && v !== '' || !this.t.arriveeSure(v))) { (loin ? loins : err).push(`Geste ${i + 1} : arrivée refusée « ${g.vers} ». Ce dossier n’existe pas, ou il ne t’est pas ouvert.`); return; }
        l.push({ faire: 'copier', f: f.id, de: f.r, vers: loin ? la : v, sig: f.sig }); return;
      }
      if (g.faire === 'renommer') v = v.includes('/') ? '' : join(dirname(f.r), v); else if (g.faire === 'deplacer') { if (extname(v).toLowerCase() !== extname(f.r).toLowerCase() || !extname(v)) v = join(v, f.nom); } else { err.push(`Geste ${i + 1} : « ${g.faire} » impossible.`); return; }
      if (dehors(v)) { err.push(`Geste ${i + 1} : arrivée refusée « ${g.vers} ».`); return; }
      if (g.faire === 'renommer' && extname(v).toLowerCase() !== extname(f.r).toLowerCase()) { err.push(`Geste ${i + 1} : garde l’extension ${extname(f.r)}.`); return; }
      if (!this.t.arriveeSure(v)) { err.push(`Geste ${i + 1} : arrivée refusée « ${g.vers} ».`); return; }
      const c = v.toLowerCase(); if (prises.has(c) || [...this.t.fichiers.values()].some(x => x.id !== f.id && x.r.normalize('NFC').toLowerCase() === c)) { err.push(`Geste ${i + 1} : ${v} existe déjà.`); return; }
      if (v === f.r) { err.push(`Geste ${i + 1} : ${f.nom} y est déjà.`); return; }
      prises.add(c); l.push({ faire: g.faire, f: f.id, de: f.r, vers: v, sig: f.sig });
    });
    // La question est dite à voix haute : le micro ne doit pas y entendre un accord.
    if (/(^|[^a-z])(oui|d['’]accord|je valide|accepte)([^a-z]|$)/i.test(String(dire ?? ''))) err.push('« dire » : n’y écris pas « oui » ni « d’accord », l’explorateur le dit à voix haute et le micro pourrait le prendre pour la réponse.');
    if (!err.length) err.push(...loins); if (err.length || !l.length) throw new Error('RIEN N’EST PROPOSÉ. À corriger :\n- ' + (err.join('\n- ') || 'aucun geste'));
    l.sort((a, b) => (b.faire === 'corbeille') - (a.faire === 'corbeille')); // ce qui part à la corbeille se voit en premier
    const ecrans = this.scene.proposer({ dire: court(String(dire ?? 'Je le fais ?'), 200), gestes: l, qui });
    return `Proposition prête (${l.length} geste(s)) :\n${l.map(g => `- ${g.de} → ${g.vers ?? 'corbeille'}`).join('\n')}\n${ecrans ? 'Appelle ecouter pour connaître la décision.' : 'ATTENTION : aucun écran ouvert.'}`;
  }

  async ecouter({ secondes = 50 }, qui, signal) { return this.scene.ecouter(Math.max(0, Math.min(50, Number(secondes) || 0)) * 1000, signal); }
}
