// Filme la vraie fenêtre d'Éclaireur (version d'essai), en six prises, sur des papiers et des images fabriqués. Corbeille et maison à part : rien de vrai n'est touché.
// La voix qui demande est fabriquée sur ce Mac et entre par le faux micro ; la vraie dictée d'Apple l'écrit, la vraie application répond, avec la vraie voix d'Ana. Rien n'est accéléré.
//   ECLAIREUR_ESSAI=<version d'essai> node video/filmer.mjs voir|toucher|nom|chercher|ia|ranger      rend prises/<prise>.mp4, .json et -ana.json ; puis python3 video/monter.py
import { ouvrir, dodo } from '../essais/pilote.mjs';
import { son, sons } from '../essais/sons.mjs';
import { demarrer } from '../moteur/serveur.mjs';
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ICI = dirname(fileURLToPath(import.meta.url)), BASE = join(ICI, '..'), PRISES = join(ICI, 'prises'), PRISE = process.argv[2], VOIX = 'michael', AUTRE = 'marius', CLASSIQUE = ['voir', 'toucher', 'nom', 'chercher'].includes(PRISE); mkdirSync(PRISES, { recursive: true });
const duree = f => +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString();
const I = 'demo/images/', PHOTOS = { 'Le lac.jpg': 'lac', 'Le grand arbre.jpg': 'erable', 'Le bébé phoque.jpg': 'phoque', 'Au bord de la mer.jpg': 'mer', 'La pomme.jpg': 'pomme', 'Les statues.jpg': 'statues' };
/** Ce qu'on lui dit, ce qui doit être vrai ensuite, et le temps laissé pour regarder : e = l'écran, d = le dossier. Rien n'avance tant que ce n'est pas vrai. Un texte seul ouvre un chapitre. */
const SCENES = {
  voir: ['Tu parles, il montre',
    ['Ana, ouvre les photos', e => /Photos/.test(e.lieu) && e.lignes.length === 8, 800],
    ['Ana, ouvre le lac', e => /lac/.test(e.lieu), 900],
    ['Ana, zoome sur la partie gauche', e => e.zoom > 1.5, 1000],
    ['Ana, la photo suivante', e => /statues/.test(e.lieu), 600],
    ['Ana, zoome sur la personne du milieu', e => e.zoom > 1.5, 1300]],
  toucher: ['Rien ne bouge sans « Ana, oui »',
    ['Ana, copie le lac et le grand arbre dans Vacances', e => /copie/i.test(e.question) && /Vacances/.test(e.question), 300],
    ['Oui', (e, d) => /Ana, oui/.test(e.dit + e.etat) && !!e.question && !d.Vacances.length, 900, AUTRE],
    ['Ana, oui', (e, d) => d.Vacances.length === 2 && !e.question, 700],
    ['Ana, supprime la pomme', e => /corbeille/.test(e.question) && /pomme/i.test(e.question), 300],
    ['Ana, oui', (e, d) => !d.Photos.includes('La pomme.jpg') && !e.question, 700],
    ['Ana, annule', (e, d) => d.Photos.includes('La pomme.jpg'), 800]],
  nom: ['Il trouve un nom, sans Internet',
    ['Ana, ouvre le numéro deux', e => /IMG_4471/.test(e.lieu), 700],
    ['Ana, cherche un nom pour la photo', e => !!e.question, 900],
    ['Ana, oui', (e, d) => !d.Photos.includes('IMG_4471.jpg') && !e.question, 1200]],
  chercher: ['Il cherche dans le texte des papiers',
    ['Ana, cherche la facture du garage', e => e.lignes.some(l => /facture garage/i.test(l)), 800],
    ['Ana, ouvre celle de juillet', e => /^facture garage juillet/.test(e.lieu), 1600] ],
  ia: ['Avec une IA, ici Claude (réponse préparée avant)', ['Ana, est-ce que l’assurance rembourse la fuite de la cuisine ?', e => e.film === 'fini', 2600]],
  ranger: ['Il range tes téléchargements', ['Ana, trie mes téléchargements', e => /Je range tout/.test(e.dit), 2200], ['Ana, oui', (e, d) => d.rangés > 8, 2600]] }[PRISE];
if (!SCENES) { console.log('voir, toucher, nom, chercher, ia ou ranger'); process.exit(2); }
/** Le film de l'IA : préparé par Claude avec les dix outils, en lisant ces papiers inventés. En vrai, une IA met de quelques secondes à une minute à le préparer. */
const FILM = id => { const c = id('contrat-habitation-2023.pdf'), a = id('scan_0007.pdf'), p = id('devis Rossi plomberie.pdf'); return { plans: [
  { type: 'rang', titre: 'Les papiers', dire: 'Oui, en partie. Trois papiers le prouvent.', fichiers: [{ fichier: c, legende: 'Le contrat d’assurance' }, { fichier: a, legende: 'Un courrier oublié, mal nommé' }, { fichier: p, legende: 'La facture du plombier' }] },
  { type: 'lecture', titre: 'Le courrier oublié', fichier: a, dire: '', arrets: [{ mots: 'est portée de 150 € à 290 € par sinistre', dire: 'L’assurance garde maintenant 290 euros, au lieu de 150.' }] },
  { type: 'reponse', titre: 'La réponse', phrases: [{ texte: 'Il te restera 750 € à payer : 460 € de tuyau et 290 € gardés par l’assurance.', preuves: [{ fichier: p, mots: 'Remplacement du joint et de 1,20 m de conduite 460,00 €' }, { fichier: a, mots: '290 € par sinistre' }] }] }] }; };
sons(SCENES.filter(Array.isArray).map(([p, , , v = VOIX]) => [v, p]));
const tmp = realpathSync(mkdtempSync(join(BASE, 'essais/ecl-video-'))), maison = join(tmp, 'maison'), E = join(maison, 'Documents/Mes affaires'), DL = join(maison, 'Downloads');
let s, n; const journal = { prise: PRISE, chapitres: [], dits: [] };
try {
  for (const d of ['Desktop', 'Documents', 'Downloads', 'Pictures', 'Movies', 'Music', '.Trash']) mkdirSync(join(maison, d), { recursive: true });
  const exemple = join(tmp, 'exemple'); mkdirSync(exemple); let dossier = exemple;
  if (CLASSIQUE) {
    for (const d of ['Photos', 'Vacances', 'Papiers']) mkdirSync(join(E, d), { recursive: true });
    for (const [n, f] of Object.entries(PHOTOS)) copyFileSync(join(BASE, I, f + '.jpg'), join(E, 'Photos', n));
    execFileSync('sips', [join(BASE, I, 'lac.jpg'), '-c', '470', '740', '--cropOffset', '430', '830', '--out', join(E, 'Photos/Le feu de camp.jpg')], { stdio: 'ignore' });
    copyFileSync(join(BASE, I, 'voiture.jpg'), join(E, 'Photos/IMG_4471.jpg')); // sous le nom que donne un appareil photo
    for (const d of ['Voiture', 'Recettes', 'Assurance']) cpSync(join(BASE, 'demo/Maison', d), join(E, 'Papiers', d), { recursive: true, preserveTimestamps: true });
  } else if (PRISE === 'ia') cpSync(join(BASE, 'demo/Maison'), dossier = join(tmp, 'Maison'), { recursive: true, preserveTimestamps: true });
  else { cpSync(join(BASE, 'demo/Rangement'), join(tmp, 'R'), { recursive: true, preserveTimestamps: true }); dossier = ['Téléchargements', 'Bureau', 'Documents'].map(x => join(tmp, 'R', x)); }
  s = await demarrer({ port: 0, dossier, donnees: join(tmp, 'donnees'), corbeille: join(maison, '.Trash'), maison, zone: maison, accueil: CLASSIQUE, ouvreur() {} }); const p = s.scene.parcours, tri = s.scene.tri, agir = tri.agir.bind(tri); tri.agir = a => { if (a.ou === 'maison') throw new Error('ce seraient les vrais dossiers du Mac'); return agir(a); }; // le tournage ne range que ses propres papiers
  await s.terrain.pret(); if (CLASSIQUE) for (let i = 0; +execFileSync('/usr/bin/mdfind', ['-onlyin', maison, '-count', 'kMDItemFSName == "*garage*"c']).toString() < 1; i++) { if (i > 150) throw new Error('Spotlight n’a pas lu le dossier'); await dodo(200); }
  n = await ouvrir({ w: 1280, h: 720 });
  await n.avant(`(() => { window.ana = []; const vrai = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (q = 0) { const c = this.buffer.getChannelData(0), b = new Int16Array(c.length); for (let i = 0; i < c.length; i++) b[i] = Math.max(-1, Math.min(1, c[i])) * 32767; let t = ''; const o = new Uint8Array(b.buffer); for (let i = 0; i < o.length; i += 8192) t += String.fromCharCode(...o.subarray(i, i + 8192)); window.ana.push({ t: Date.now() + Math.max(0, q - this.context.currentTime) * 1000, taux: this.buffer.sampleRate, son: btoa(t) }); return vrai.call(this, q); }; const d = AudioNode.prototype.disconnect; AudioNode.prototype.disconnect = function (...a) { if (this instanceof GainNode) window.ana.push({ t: Date.now(), coupe: true }); return d.apply(this, a); }; })()`);
  await n.aller(s.adresse);
  const vu = async () => ({ ...await n.js(`({ lieu: document.getElementById('lieu').textContent, dit: document.getElementById('dit').textContent, lignes: [...document.querySelectorAll('#parcours li')].map(e => e.innerText.replace(/\\s+/g, ' ')), zoom: (() => { const v = [...eclaireur.toile.vues.values()][0], c = v && (v.voyage && v.cible || v.cam); return v ? c.s / v.base : 0; })(), micro: eclaireur.voix.active, ana: eclaireur.voix.sonore, etat: document.getElementById('etat').textContent, film: eclaireur.etat().etat, parle: !!eclaireur.voix.enCours })`), question: p.question ? p.dit : '' });
  const noms = d => existsSync(d) ? readdirSync(d, { recursive: true }).map(x => x.normalize('NFC')).filter(x => x.split('/').at(-1)[0] !== '.') : [], avantTri = noms(join(tmp, 'R/Documents')).length;
  const dossiers = () => ({ Photos: noms(join(E, 'Photos')), Vacances: noms(join(E, 'Vacances')), rangés: noms(join(tmp, 'R/Documents')).length - avantTri });
  const voir = async (c, quoi, ms = 45000) => { const t = Date.now(); for (;;) { const e = await vu(); if (c(e, dossiers())) return e; if (Date.now() - t > ms) throw new Error(`jamais vu : ${quoi}\n${JSON.stringify(e).slice(0, 900)}`); await dodo(30); } };
  if (CLASSIQUE) { await p.agir({ faire: 'commencer' }); for (const d of ['Photos', 'Papiers/Voiture']) { await p.aller({ genre: 'dossier', c: join(E, d) }); await dodo(2500); } p.pile.length = 0; await p.aller({ genre: 'dossier', c: E }); await voir(e => /Mes affaires/.test(e.lieu), 'mon dossier'); if (['toucher', 'nom'].includes(PRISE)) { await p.aller({ genre: 'dossier', c: join(E, 'Photos') }); await voir(e => /^Photos/.test(e.lieu), 'les photos'); } } /* déjà ouverts une fois : les vignettes sont prêtes, comme chez quelqu'un qui s'en sert */
  let ecoute; const fin = new AbortController(); if (PRISE === 'ia') ecoute = (async () => { let r; do r = await s.outils.appeler('ecouter', { secondes: 50 }, 'Claude', fin.signal); while (!fin.signal.aborted && !/fuite/.test(r.texte ?? '')); return r; })().then(async r => { if (fin.signal.aborted) return;
    const ia = async (x, y) => { const r = await s.outils.appeler(x, y, 'Claude'); if (r.erreur) throw new Error(r.erreur); return r; }, id = r => [...s.terrain.fichiers.values()].find(f => f.r.normalize('NFC').endsWith(r)).id, film = FILM(id);
    await ia('lire', { lectures: film.plans[0].fichiers.map(f => ({ fichier: f.fichier })) }); await ia('montrer', film); return r; });
  ecoute?.catch(e => { console.log('IA :', e.message); process.exitCode = 1; });
  await dodo(1200); const [x, y] = await n.js(`(() => { const r = document.querySelector('#voix').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`); await n.clic(x, y); await voir(e => e.micro && e.ana, 'le micro et Ana', 60000); await voir(e => !e.parle, 'Ana se tait'); await dodo(1200);
  const film = await n.faire('filmer', { ou: join(PRISES, PRISE + '.mp4'), l: 1920, h: 1080 }), t0 = film.debut, quand = () => Math.round(Date.now() - t0) / 1000; await dodo(700);
  for (const c of SCENES) {
    if (typeof c === 'string') { journal.chapitres.push({ avant: journal.dits.length, titre: c }); continue; }
    const [texte, vrai, apres, qui = VOIX] = c, f = son(qui, texte), l = { texte, qui, t: quand(), duree: duree(f), son: f }; journal.dits.push(l); await n.son(f); const e = await voir(vrai, `« ${texte} »`); l.vu = quand(); console.log(`${l.t.toFixed(1)} s : « ${texte} » → ${(l.vu - l.t - l.duree).toFixed(2)} s : ${(e.question || e.dit).slice(0, 100)}`);
    const reste = l.t + l.duree + .25 - quand(); await dodo(apres + Math.max(0, reste * 1000)); // jamais deux phrases l'une sur l'autre
    for (let tu = Date.now(), t = tu; Date.now() - tu < 220 && Date.now() - t < 9000; await dodo(30)) if ((await vu()).parle) tu = Date.now(); // et on laisse Ana finir : à l'écoute, deux voix ensemble se brouillent
  }
  await voir(e => !e.parle, 'Ana a fini', 20000); await dodo(1200); journal.fin = quand(); console.log(await n.faire('coupez')); const l = await n.js('window.ana'); writeFileSync(join(PRISES, PRISE + '-ana.json'), JSON.stringify(l.map(x => ({ ...x, t: (x.t - t0) / 1000 })))); journal.erreurs = n.erreurs; writeFileSync(join(PRISES, PRISE + '.json'), JSON.stringify(journal, null, 1)); console.log(n.erreurs, `${journal.fin} s`); fin.abort();
} catch (e) { console.log(e.stack); process.exitCode = 1; } finally { await n?.fermer(); await s?.arreter(); if (existsSync(tmp)) { execFileSync('chflags', ['-R', 'nouchg', tmp]); rmSync(tmp, { recursive: true, force: true }); } }
process.exit();
