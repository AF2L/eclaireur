// Le tri local : juste, réversible, et invisible pour les IA. Chaque essai travaille sur une copie de demo/Rangement.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { demarrer } from '../moteur/serveur.mjs';

const BASE = join(dirname(fileURLToPath(import.meta.url)), '..'), n = x => x.normalize('NFC'), dodo = ms => new Promise(r => setTimeout(r, ms));
/** Tout ce qu'il y a sur le disque : chemin et contenu. */
const photo = D => Object.fromEntries(readdirSync(D, { recursive: true }).map(String).filter(r => !basename(r).startsWith('.') && statSync(join(D, r)).isFile()).sort().map(r => [n(r), createHash('sha1').update(readFileSync(join(D, r))).digest('hex')]));
async function jeu(faire, { lieux = ['Téléchargements', 'Bureau', 'Documents'], semer = () => {} } = {}) {
  const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'ecl-tri-'))), D = join(tmp, 'R'), l = []; cpSync(join(BASE, 'demo/Rangement'), D, { recursive: true, preserveTimestamps: true }); mkdirSync(join(tmp, 'corbeille')); await semer(D, tmp);
  const s = await demarrer({ port: 0, dossier: lieux.map(x => join(D, x)), donnees: join(tmp, 'donnees'), corbeille: join(tmp, 'corbeille') }); await s.terrain.pret(); const e = { write: m => l.push(m), end() {} }; s.scene.ecrans.add(e);
  const tri = s.scene.tri, o = { s, D, tmp, tri, l, avant: photo(D), photo: () => photo(D), dire: d => tri.agir(d), vue: () => tri.vue(), nom: i => n(s.terrain.fichiers.get(i)?.nom ?? '?'),
    ouvrir: async (ou = 'ici') => { await tri.agir({ faire: 'commencer', ou }); await tri.lecture; return tri.vue(); }, paquet: nom => tri.vue().paquets.find(p => n(p.nom) === nom),
    aller: async nom => { for (let i = 0; i < 80; i++) { const v = tri.vue(); if (v.etape !== 'un') throw new Error('plus rien : ' + nom); if (o.nom(v.f) === nom) return v; await tri.agir({ faire: 'passe', f: v.f }); } throw new Error('introuvable : ' + nom); }, un: (d) => tri.agir({ f: tri.vue().f, ...d }),
    http: (ch, d) => fetch(`http://127.0.0.1:${s.port}${ch}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-eclaireur': '1', cookie: s.passe }, body: JSON.stringify(d) }).then(r => r.json()) };
  try { await faire(o); } finally { await s.arreter(); rmSync(tmp, { recursive: true, force: true }); }
}

test('sur des papiers jamais vus, le tri ne range rien à tort', () => { const r = execFileSync(process.execPath, [join(BASE, 'essais/mesures/tri.mjs')], { timeout: 60000 }).toString(); for (const m of r.matchAll(/(\S+) : .*?(\d+) rangés juste, (\d+) à tort/g)) assert.equal(m[3], '0', m[0]); assert.match(r, /témoin : 18 en vrac, 9 rangés juste/); });

test('les paquets sont annoncés, et rien ne bouge avant un oui', () => jeu(async o => {
  const v = await o.ouvrir(); assert.equal(v.etape, 'paquets'); assert.match(v.dit, /^17 fichiers ont trouvé leur place\. Je range tout \?$/); assert.deepEqual(v.paquets.map(p => p.n), v.paquets.map((_, i) => i + 1));
  assert.deepEqual(o.paquet('Photos').ids.map(o.nom).sort(), ['IMG_6120.jpg', 'IMG_6121.jpg', 'IMG_6124.jpg', 'IMG_6130.jpg', 'IMG_6188.jpg', 'IMG_6201.jpg']); assert.deepEqual(o.paquet('Voiture').ids.map(o.nom), ['scan0031.pdf']);
  assert.ok(o.paquet('Voiture').pourquoi.some(m => /AB-000-CD|Rivana|garage|technique|contrôle/i.test(m)), o.paquet('Voiture').pourquoi.join()); assert.equal(v.paquets.some(p => /Téléchargements|Bureau|notaire/.test(p.nom)), false); assert.deepEqual(o.photo(), o.avant);
}));

test('« range le 1 » ne range que lui, « annule » le ramène', () => jeu(async o => {
  await o.ouvrir(); const p = o.paquet('Voiture'), noms = p.ids.map(o.nom); await o.dire({ faire: 'paquet', ns: [p.n], oui: true }); const d = o.photo(); for (const x of noms) assert.ok(d[`Documents/Voiture/${x}`], x);
  assert.equal(Object.keys(d).length, Object.keys(o.avant).length); assert.equal(Object.keys(o.avant).filter(r => !d[r]).length, noms.length); assert.equal(o.paquet('Voiture').etat, 'range'); assert.deepEqual(o.paquet('Voiture').ids, p.ids, 'les fichiers gardent leur identité'); assert.equal(o.tri.etape, 'paquets');
  await o.dire({ faire: 'annuler' }); assert.deepEqual(o.photo(), o.avant); assert.equal(o.paquet('Voiture').etat, 'attente'); assert.deepEqual(o.paquet('Voiture').ids, p.ids);
}));

test('« pas le 2 », « enlève celui-là » : ils passent à l’étape suivante, un par un', () => jeu(async o => {
  await o.ouvrir(); const a = o.paquet('Recettes'), b = o.paquet('Photos'); await o.dire({ faire: 'paquet', ns: [a.n], oui: false }); await o.dire({ faire: 'sortir', n: b.n, f: b.ids[0] }); assert.equal(o.paquet('Photos').ids.length, 5); await o.dire({ faire: 'tout' });
  const v = o.vue(); assert.equal(v.etape, 'un'); assert.match(v.dit, /^15 fichiers rangés\. Pour le reste, c’est toi qui dis\./); assert.equal(v.total, 23); const d = o.photo(); assert.ok(d['Bureau/crepes.txt'] && d['Téléchargements/note-iphone-12.md']); assert.equal(v.idees.length, 3); const w = await o.aller('crepes.txt'); assert.equal(n(w.idees[0].nom), 'Recettes', 'la bonne idée passe devant');
}));

test('ce qui vient d’être rangé aide à reconnaître la suite : la plaque de la voiture', () => jeu(async o => { await o.ouvrir(); await o.dire({ faire: 'tout' }); for (const x of ['F-2391.pdf', 'avis_20261004.pdf']) { const v = await o.aller(x); assert.equal(v.idees[0].nom, 'Voiture', x); } }));

test('un par un : un nom de dossier, un numéro, la corbeille, un dossier nouveau, « passe »', () => jeu(async o => {
  await o.ouvrir(); await o.dire({ faire: 'tout' }); assert.equal(o.vue().rang, 1); const lus = o.tri.reste.map(x => o.s.terrain.fichiers.get(x.id).lignes.length > 0); assert.ok(lus.includes(false) && lus.lastIndexOf(true) < lus.indexOf(false), 'les papiers avant les images et les archives');
  await o.aller('avis_20261004.pdf'); await o.un({ faire: 'dossier', nom: 'la voiture' }); assert.match(o.vue().dit, /^Rangé dans « Voiture »\. Et celui-ci \?/); assert.ok(o.photo()['Documents/Voiture/avis_20261004.pdf']);
  await o.aller('FA-99871.pdf'); const v = o.vue(); await o.un({ faire: 'dossier', d: v.idees[0].d }); assert.ok(o.photo()[n(`${v.idees[0].d}/FA-99871.pdf`)]);
  const avant = o.vue().f; await o.dire({ faire: 'corbeille', f: 'f1' }); assert.equal(o.vue().f, avant, 'un ordre qui vise un autre fichier ne fait rien'); assert.equal(readdirSync(join(o.tmp, 'corbeille')).length, 0);
  await o.un({ faire: 'corbeille' }); assert.equal(readdirSync(join(o.tmp, 'corbeille')).length, 1); assert.match(o.vue().dit, /^C’est jeté\./); await o.dire({ faire: 'annuler' }); assert.equal(o.vue().f, avant); assert.equal(readdirSync(join(o.tmp, 'corbeille')).length, 0);
  await o.un({ faire: 'dossier', nom: 'Sport', sur: true }); assert.match(o.vue().dit, /Je n’ai pas de dossier « Sport »\. Je le crée \?/); assert.equal(existsSync(join(o.D, 'Documents/Sport')), false); await o.un({ faire: 'reponse', oui: false }); assert.equal(o.vue().f, avant); assert.equal(existsSync(join(o.D, 'Documents/Sport')), false);
  await o.un({ faire: 'dossier', nom: 'Sport', sur: true }); await o.un({ faire: 'reponse', oui: true }); assert.equal(readdirSync(join(o.D, 'Documents/Sport')).length, 1); assert.equal(o.vue().idees.some(i => i.nom === 'Sport'), true, 'le dernier dossier choisi est proposé'); await o.dire({ faire: 'annuler' }); assert.equal(existsSync(join(o.D, 'Documents/Sport')), false, 'le dossier créé pour rien s’en va'); assert.equal(o.vue().f, avant);
  await o.un({ faire: 'nouveau', nom: 'mes sorties' }); assert.ok(existsSync(join(o.D, 'Documents/Mes sorties')));
}));

test('les noms de dossiers se comprennent même un peu déformés', () => jeu(async o => {
  await o.ouvrir(); await o.dire({ faire: 'suite' }); const c = x => o.tri.chercher(x).map(d => n(d)); assert.deepEqual(c('les impôts'), ['Documents/Impôts']); assert.deepEqual(c('impot'), ['Documents/Impôts']); assert.deepEqual(c('le dossier des recettes'), ['Documents/Recettes']); assert.deepEqual(c('fuite'), ['Documents/Fuite cuisine']); assert.deepEqual(c('assurence'), ['Documents/Assurance']); assert.deepEqual(c('piscine'), []); assert.deepEqual(c('le'), []);
}));

test('à la fin, le compte est juste, et un seul « annule » remet tout comme avant, même après une relance', () => jeu(async o => {
  await o.ouvrir(); await o.dire({ faire: 'tout' }); await o.un({ faire: 'corbeille' }); await o.un({ faire: 'nouveau', nom: 'Sport' }); await o.un({ faire: 'dossier', nom: 'École' }); await o.un({ faire: 'passe' }); await o.dire({ faire: 'finir' });
  const fin = JSON.parse(o.l.filter(x => x.startsWith('event: tri')).at(-1).split('data: ')[1]); assert.equal(fin.etape, null); assert.match(fin.dit, /^C’est fini\. 19 rangés, 1 à la corbeille, 18 laissés en place\. Dis « Ana, annule »/); assert.notDeepEqual(o.photo(), o.avant); assert.equal(o.s.scene.annulables.length, 1); assert.equal(o.s.terrain.prive, false);
  o.s.terrain.garderVite(); const s2 = await demarrer({ port: 0, donnees: join(o.tmp, 'donnees'), corbeille: join(o.tmp, 'corbeille') }); try { const r = await s2.scene.annuler(); assert.match(r.dit, /^20 fichiers sont revenus/); } finally { await s2.arreter(); }
  assert.deepEqual(o.photo(), o.avant); assert.equal(existsSync(join(o.D, 'Documents/Sport')), false);
}));

test('rien n’est jamais écrasé : même nom, nouveau numéro', () => jeu(async o => {
  await o.ouvrir(); await o.dire({ faire: 'tout' }); const d = o.photo(); assert.equal(d['Documents/Voiture/scan0031.pdf'], o.avant['Documents/Voiture/scan0031.pdf']); assert.equal(d['Documents/Voiture/scan0031 2.pdf'], o.avant['Téléchargements/scan0031.pdf']); await o.dire({ faire: 'annuler' }); assert.deepEqual(o.photo(), o.avant);
}, { semer: D => writeFileSync(join(D, 'Documents/Voiture/scan0031.pdf'), 'un autre papier, pas un vrai PDF') }));

test('un fichier changé après l’annonce ne bouge pas, et c’est dit', () => jeu(async o => {
  await o.ouvrir(); writeFileSync(join(o.D, 'Téléchargements/note-iphone-12.md'), 'une tout autre recette, plus longue que la première'); await dodo(700); // le tri a eu le temps de voir le changement
  await o.dire({ faire: 'paquet', ns: [o.paquet('Recettes').n], oui: true }); assert.ok(o.photo()['Téléchargements/note-iphone-12.md']); assert.ok(o.l.some(x => x.startsWith('event: tri') && /0 fichier rangé, 1 impossible/.test(x)));
}));

test('les doubles sont dits, les programmes et les dossiers reçus restent en place', () => jeu(async o => {
  await o.ouvrir(); await o.dire({ faire: 'tout' }); const w = await o.aller('F-2207.pdf'); assert.equal(n(w.copie.nom), 'facture garage juillet.pdf'); assert.match(n(w.dit), /Celui-ci est une copie de « facture garage juillet\.pdf », déjà dans « Voiture »/);
  const tous = o.tri.reste.map(x => o.s.terrain.fichiers.get(x.id)?.r ?? ''); assert.equal(tous.some(r => /mon-site|notaire/.test(r)), false); await o.dire({ faire: 'finir' }); const d = o.photo(); for (const r of Object.keys(o.avant).filter(r => /mon-site|notaire/.test(r))) assert.equal(d[r], o.avant[r], r);
}, { semer: D => { mkdirSync(join(D, 'Bureau/mon-site/src'), { recursive: true }); writeFileSync(join(D, 'Bureau/mon-site/package.json'), '{"name":"mon-site"}'); for (let i = 0; i < 12; i++) writeFileSync(join(D, `Bureau/mon-site/src/p${i}.js`), `// voiture Rivana L3, contrôle technique ${i}`); } }));

test('une image demandée pendant que son fichier change de dossier arrive quand même', () => jeu(async o => {
  await o.ouvrir(); const p = o.paquet('Photos'), t = o.s.terrain, url = (i, l) => fetch(`http://127.0.0.1:${o.s.port}/api/page?f=${i}&p=0&l=${l}`, { headers: { cookie: o.s.passe } }).then(async r => [r.status, (await r.arrayBuffer()).byteLength]); const demandes = []; const vrai = o.s.lecteur.demander.bind(o.s.lecteur);
  o.s.lecteur.demander = async (q, d) => { const r = await vrai(q, d); if (q === 'deplacer') for (const i of p.ids) for (const l of [160, 1000, 2000]) demandes.push(url(i, l)); return r; }; // juste après chaque déplacement, avant que la liste soit à jour
  await o.dire({ faire: 'paquet', ns: [p.n], oui: true }); const l = await Promise.all(demandes); assert.ok(l.length >= 18); assert.deepEqual(l.filter(([c, n]) => c !== 200 || n < 500), []);
}));

test('un raccourci ne fait pas sortir un fichier de l’endroit ouvert', () => jeu(async o => { await o.ouvrir(); await o.dire({ faire: 'suite' }); const avant = o.vue().f; o.tri.dossiers.push('Documents/Ailleurs'); await o.un({ faire: 'dossier', d: 'Documents/Ailleurs' }); assert.match(o.vue().dit, /Impossible/); assert.equal(o.vue().f, avant); assert.equal(readdirSync(join(o.tmp, 'dehors')).length, 0); }, { semer: (D, tmp) => { mkdirSync(join(tmp, 'dehors')); symlinkSync(join(tmp, 'dehors'), join(D, 'Documents/Ailleurs')); } }));

test('IA ne voit rien : ni liste, ni contenu, ni phrase, ni regard, même pour une demande déjà en route', () => jeu(async o => {
  const ia = (nom, args) => o.s.outils.appeler(nom, args, 'Essai'), id = o.s.terrain.visibles().find(f => f.nom === 'F-2391.pdf').id;
  // Une demande partie juste avant le tri, et une oreille ouverte.
  const vraiPret = o.s.terrain.pret.bind(o.s.terrain); let lacher; o.s.terrain.pret = ms => ms === 6000 ? new Promise(r => { lacher = r; }) : vraiPret(ms); const enRoute = ia('chercher', { mots: ['garage'] }), oreille = ia('ecouter', { secondes: 1 }); await dodo(30);
  await o.ouvrir(); lacher(); const r = await enRoute; assert.equal(r.texte, undefined); assert.match(r.erreur, /en privé/); assert.doesNotMatch(JSON.stringify(await oreille), /garage|F-2391|Voiture/); o.s.terrain.pret = vraiPret;
  for (const [nom, args] of [['terrain', {}], ['lire', { lectures: [{ fichier: id }] }], ['chercher', { mots: ['garage'] }], ['regarder', { fichier: id, page: 1 }], ['ouvrir', { dossier: o.D }], ['montrer', { plans: [{ type: 'maison' }] }], ['proposer', { dire: 'Je range ?', gestes: [{ faire: 'corbeille', fichier: id }] }], ['noter', { notes: [{ fichier: id, note: 'x' }] }]]) { const x = await ia(nom, args); assert.equal(x.texte, undefined, nom); assert.match(x.erreur, /en privé|Outil inconnu/, nom); }
  assert.match((await o.http('/api/dire', { texte: 'mon code est 1234' })).erreur, /privé/); assert.match((await o.http('/api/regard', { f: id })).erreur, /privé/); await o.dire({ faire: 'tout' }); await o.un({ faire: 'corbeille' }); await o.dire({ faire: 'finir' });
  assert.deepEqual(o.s.scene.boite, [], 'rien ne l’attend après'); assert.equal((await ia('terrain', {})).erreur, undefined, 'elle retrouve le dossier ouvert avant');
}));

test('la liste envoyée à une IA ne contient plus le début des papiers', () => jeu(async o => { const r = (await o.s.outils.appeler('terrain', {}, 'Essai')).texte; assert.match(r, /F-2391\.pdf/); assert.doesNotMatch(r, /début :|Rivana|Hémoglobine|Prélèvement à la source/); }));

test('mes vrais dossiers : une question d’abord, un non ne lit rien, un oui n’autorise aucune IA', () => jeu(async o => {
  const H = join(o.tmp, 'maison'), vieux = process.env.HOME; mkdirSync(H); for (const [a, b] of [['Téléchargements', 'Downloads'], ['Bureau', 'Desktop'], ['Documents', 'Documents']]) cpSync(join(BASE, 'demo/Rangement', a), join(H, b), { recursive: true, preserveTimestamps: true }); writeFileSync(join(H, 'secret.txt'), 'hors des trois endroits'); const avant = photo(H); process.env.HOME = H;
  try {
    const lus = [], vrai = o.s.lecteur.demander.bind(o.s.lecteur); o.s.lecteur.demander = (q, d) => { lus.push(d.racine ?? d.f ?? ''); return vrai(q, d); };
    await o.dire({ faire: 'commencer', ou: 'maison' }); assert.equal(o.vue().etape, 'accord'); assert.match(o.vue().dit, /aucune IA ne les voit\. Tu veux bien \?$/); await o.dire({ faire: 'accord', oui: false }); assert.deepEqual(lus.filter(x => x.startsWith(H)), []); assert.equal(o.tri.etape, null);
    await o.dire({ faire: 'commencer', ou: 'maison' }); await o.dire({ faire: 'accord', oui: true }); await o.tri.lecture; assert.equal(o.vue().etape, 'paquets'); assert.equal(o.s.terrain.nom, 'Téléchargements, Bureau et Documents'); assert.equal([...o.s.terrain.fichiers.values()].some(f => /secret/.test(f.r)), false); await o.dire({ faire: 'tout' }); assert.ok(photo(H)['Documents/Voiture/scan0031.pdf']); await o.dire({ faire: 'finir' });
    assert.equal(o.s.terrain.racine, o.D, 'retour au dossier d’avant'); assert.equal(o.s.terrain.etat.approuves.some(c => c.startsWith(H)), false); const r = await o.s.outils.appeler('terrain', {}, 'Essai'); assert.doesNotMatch(JSON.stringify(r), /maison/); const demande = o.s.outils.appeler('ouvrir', { dossier: join(H, 'Downloads') }, 'Essai'); for (let i = 0; i < 50 && !o.s.scene.acces; i++) await dodo(20); assert.ok(o.s.scene.acces, 'une IA doit toujours demander'); await o.s.scene.decider(o.s.scene.acces.id, false); assert.match((await demande).erreur, /refusé/);
    assert.match((await o.s.scene.annuler()).dit, /17 fichiers sont revenus/); assert.deepEqual(photo(H), avant);
  } finally { process.env.HOME = vieux; }
}));

test('deux ordres dits d’affilée passent l’un après l’autre, et « stop » arrête une longue lecture', () => jeu(async o => {
  await o.ouvrir(); const [a, b] = [o.paquet('Voiture').n, o.paquet('École').n]; await Promise.all([o.dire({ faire: 'paquet', ns: [a], oui: true }), o.dire({ faire: 'paquet', ns: [b], oui: true })]); assert.equal(o.paquet('Voiture').etat, 'range'); assert.equal(o.paquet('École').etat, 'range'); await o.dire({ faire: 'annuler' }); assert.equal(o.paquet('École').etat, 'attente'); assert.equal(o.paquet('Voiture').etat, 'range'); await o.dire({ faire: 'annuler' }); assert.deepEqual(o.photo(), o.avant); await o.dire({ faire: 'finir' });
  const f = [...o.s.terrain.fichiers.values()][0], enCours = o.s.terrain.encours; f.etat = 'attente'; o.s.terrain.encours = new Promise(() => {}); const vraiPret = o.s.terrain.pret; o.s.terrain.pret = () => new Promise(() => {}); await o.dire({ faire: 'commencer', ou: 'ici' }); await dodo(60); assert.equal(o.tri.etape, 'lecture'); await o.dire({ faire: 'finir' }); f.etat = 'pret'; o.s.terrain.encours = enCours; o.s.terrain.pret = vraiPret; await o.tri.lecture; assert.equal(o.tri.etape, null); assert.equal(o.s.terrain.prive, false);
}));
