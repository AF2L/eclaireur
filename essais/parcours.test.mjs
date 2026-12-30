// Parcourir le Mac : les disques, les dossiers, les informations, la recherche. Sur un faux disque et une fausse maison.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { statfsSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Terrain } from '../moteur/terrain.mjs';
import { attache, avec, BASE, brancher, dodo } from './faux-disque.mjs';
import { octets, quand, duree } from '../page/js/tailles.js';

let ssd; before(() => { ssd = brancher('ESSAI SSD'); mkdirSync(join(ssd.c, 'Photos/2024'), { recursive: true }); writeFileSync(join(ssd.c, 'Photos/2024/gros.bin'), Buffer.alloc(3e6)); writeFileSync(join(ssd.c, 'facture plombier.txt'), 'fuite\n'); }); after(() => ssd?.debrancher());

test('tailles et dates s’écrivent comme dans le Finder', () => {
  assert.deepEqual([0, 1, 999, 1000, 1234567, 59.2e9, 494.38e9, 999.96e6, 2e12].map(octets), ['vide', '1 octet', '999 octets', '1 ko', '1,2 Mo', '59,2 Go', '494 Go', '1 Go', '2 To']);
  const ici = new Date(2026, 11, 27, 15).getTime(), s = (...a) => new Date(...a).getTime() / 1000; assert.equal(quand(s(2026, 11, 27, 14, 5), { ici }), 'aujourd’hui à 14:05'); assert.equal(quand(s(2026, 11, 26, 23, 59), { ici }), 'hier à 23:59'); assert.equal(quand(s(2025, 2, 3, 9, 0), { ici }), '3 mars 2025 à 9:00'); assert.equal(duree(3725), '1 h 02'); assert.equal(duree(75), '1 min 15');
});

test('les disques : le faux SSD apparaît, avec la vraie place libre', () => avec(async o => {
  await o.faire('commencer'); const v = o.p.vue(), d = v.lignes.find(x => x.nom === 'ESSAI SSD'), m = v.lignes.find(x => x.genre === 'mac'), f = statfsSync(ssd.c); assert.equal(v.etape, 'disques'); assert.equal(d.genre, 'image'); assert.ok(Math.abs(d.libre - f.bavail * f.bsize) < 2e6, `${d.libre} contre ${f.bavail * f.bsize}`); assert.ok(m.libre > 0 && m.libre < m.total);
  assert.match(v.dit, /^Il te reste \d+(,\d)? Go sur \d+ Go\..*ESSAI SSD.*libres/); assert.deepEqual(v.lignes.filter(x => x.genre === 'lieu').map(x => x.nom), ['Bureau', 'Documents', 'Téléchargements', 'Images', 'Vidéos', 'Musique', 'Mon dossier personnel']); assert.equal(v.lignes.at(-1).nom, 'Corbeille');
}));

test('on entre, on remonte, on revient', () => avec(async o => {
  await o.faire('commencer', { vers: 'le SSD' }); assert.equal(o.p.titre(), 'ESSAI SSD'); assert.deepEqual(o.noms(), ['Photos', 'facture plombier.txt']); assert.match(o.dit(), /^Un dossier|^1 dossier et 1 fichier\.$/); assert.ok(o.p.vue().disque.libre > 0);
  await o.sur('entrer', 'Photos'); await o.sur('entrer', '2024'); assert.deepEqual(o.p.vue().chemin, ['ESSAI SSD', 'Photos', '2024']); await o.faire('remonte'); assert.equal(o.p.titre(), 'Photos'); await o.faire('reviens'); assert.equal(o.p.titre(), '2024'); await o.faire('reviens'); await o.faire('reviens'); assert.equal(o.p.titre(), 'ESSAI SSD'); await o.faire('remonte'); assert.equal(o.etape(), 'disques');
  await o.faire('aller', { vers: 'mes documents' }); assert.deepEqual(o.p.vue().chemin, ['Documents']); assert.deepEqual(o.noms(), ['Maison', 'Voiture', 'note.txt', 'Rapport 9.txt', 'Rapport 10.txt']); assert.match(o.dit(), /2 dossiers et 3 fichiers\. Et 1 application que je ne montre pas\./); await o.faire('remonte'); assert.equal(o.p.titre(), 'Mon dossier personnel');
  assert.deepEqual(await o.faire('aller', { vers: 'le dossier des licornes' }), { inconnu: true }); assert.equal(o.p.titre(), 'Mon dossier personnel');
}));

test('trier, montrer les fichiers cachés, peser les dossiers', () => avec(async o => {
  writeFileSync(join(o.D, 'Maison/lourd.bin'), Buffer.alloc(5e6)); utimesSync(join(o.D, 'note.txt'), 1e9, 1e9); await o.aller(o.D); await o.faire('trier', { par: 'date' }); assert.equal(o.noms().at(-1), 'note.txt'); await o.faire('trier', {}); assert.equal(o.noms()[0], 'note.txt'); await o.faire('trier', { par: 'taille' }); await o.p.pesee?.fini; assert.equal(o.noms()[0], 'Maison'); assert.equal(o.p.lignes[0].t, 5e6);
  await o.faire('caches'); assert.ok(o.noms().includes('.secret')); await o.faire('caches'); assert.ok(!o.noms().includes('.secret')); await o.faire('trier', { par: 'nom' }); assert.equal(o.noms()[0], 'Maison');
}));

test('les informations d’un fichier, d’un dossier et d’un disque', () => avec(async o => {
  await o.aller(o.D); await o.sur('infos', 'note.txt'); let f = Object.fromEntries(o.p.vue().fiche.lignes); assert.equal(f.Type, 'Texte'); assert.equal(f.Taille, '25 octets'); assert.match(f['Modifié'], /^aujourd’hui à/); assert.equal(f.Emplacement, 'Documents'); assert.equal(f.Droits, 'Lecture et écriture'); await o.faire('reviens'); assert.equal(o.etape(), 'dossier');
  await o.sur('infos', 'Voiture'); await o.p.pesee?.fini; f = Object.fromEntries(o.p.vue().fiche.lignes); const n = readdirSync(join(o.D, 'Voiture')).filter(x => !x.startsWith('.')).length; assert.equal(f.Type, 'Dossier'); assert.match(f.Taille, new RegExp(`(ko|Mo), ${n} fichiers`)); await o.faire('disques'); await o.sur('infos', 'ESSAI SSD'); f = Object.fromEntries(o.p.vue().fiche.lignes); assert.equal(f.Format, 'APFS'); assert.match(f['Place libre'], /Mo/); assert.match(o.dit(), /^Il reste .* sur « ESSAI SSD »/);
  await o.faire('reglages', { quoi: 'stockage' }); await o.faire('reglages', { quoi: 'acces' }); assert.match(o.ouverts[0][0], /settings\.Storage$/); assert.match(o.ouverts[1][0], /Privacy_AllFiles$/);
}));

test('un fichier s’ouvre en grand, et sa copie de travail disparaît en sortant', () => avec(async o => {
  await o.aller(join(o.D, 'Voiture')); const pdf = o.noms().find(n => n.endsWith('.pdf')); await o.sur('entrer', pdf); const v = o.p.vue(); assert.equal(v.etape, 'fichier'); assert.equal(v.f.nom, pdf); assert.match(v.f.id, /^h\d+$/); const im = await o.http(`/api/page?f=${v.f.id}&p=0&l=480`); assert.equal(im.headers.get('content-type'), 'image/jpeg'); const c = o.s.terrain.cacheHors; assert.ok(readdirSync(c).length > 0);
  await o.faire('voisin', { d: 1 }); assert.notEqual(o.p.vue().f?.nom, pdf); await o.faire('reviens'); assert.equal(o.etape(), 'dossier'); assert.equal([...o.s.terrain.fichiers.values()].some(f => f.hors), false); assert.throws(() => readdirSync(c)); const x = o.p.vue().lignes.find(l => l.nom === pdf), vi = await o.http(`/api/vignette?i=${x.i}`); assert.equal(vi.headers.get('content-type'), 'image/jpeg'); assert.equal(vi.headers.get('cache-control'), 'no-store', 'sans la marque du fichier, l’image ne se garde pas'); await o.sur('corbeille', pdf); assert.equal(o.p.vue().question.lignes[0].sig, x.sig); await o.oui(false); assert.equal((await o.http('/api/vignette?i=99999')).status, 204); await o.faire('finir'); assert.throws(() => readdirSync(c)); assert.equal(o.etape(), null);
}, { dossier: true }));

test('les raccourcis mènent au bon endroit ; un raccourci cassé le dit', () => avec(async o => {
  symlinkSync(join(o.D, 'Voiture'), join(o.D, 'lien')); symlinkSync(join(o.D, 'nulle part'), join(o.D, 'casse')); await o.s.lecteur.demander('alias', { c: join(ssd.c, 'Photos'), vers: o.D }); await o.aller(o.D); await o.sur('entrer', 'lien'); assert.equal(o.p.ici(), join(o.D, 'Voiture')); await o.faire('reviens'); await o.sur('entrer', 'Photos alias'); assert.equal(o.p.ici(), join(ssd.c, 'Photos')); await o.faire('reviens'); await o.sur('entrer', 'casse'); assert.match(o.dit(), /ne mène plus nulle part/); assert.equal(o.p.ici(), o.D);
}));

test('un dossier interdit est expliqué, et on peut en revenir', () => avec(async o => {
  const c = join(o.D, 'Interdit'); mkdirSync(c); chmodSync(c, 0); try { await o.aller(o.D); await o.sur('entrer', 'Interdit'); assert.match(o.dit(), /réservé à un autre compte/); assert.equal(o.p.ici(), o.D); } finally { chmodSync(c, 0o755); }
  // L'accès refusé par le Mac : la même réponse que pour la corbeille ou Mail sans « Accès complet au disque ».
  const vrai = o.s.lecteur.demander.bind(o.s.lecteur); o.s.lecteur.demander = (q, d, a) => q === 'lister' && d.c === c ? Promise.reject(Object.assign(new Error('le Mac ne me laisse pas entrer ici'), { code: 'acces' })) : vrai(q, d, a); await o.sur('entrer', 'Interdit'); assert.equal(o.p.vue().refus, 'acces'); assert.match(o.dit(), /ouvre les réglages d’accès/); await o.faire('reviens'); assert.equal(o.p.ici(), o.D); assert.equal(o.p.vue().refus, null);
}));

test('la liste se met à jour seule, et un disque débranché ramène aux disques', () => avec(async o => {
  await o.aller(o.D); writeFileSync(join(o.D, 'Aaa nouveau.txt'), 'x'); for (let i = 0; i < 60 && !o.noms().includes('Aaa nouveau.txt'); i++) await dodo(100); assert.ok(o.noms().includes('Aaa nouveau.txt')); const d2 = brancher('ESSAI CLE', { format: 'ExFAT', taille: '20m' }); try { for (let i = 0; i < 60 && !o.p.noms.includes('ESSAI CLE'); i++) await dodo(100); assert.ok(o.p.noms.includes('ESSAI CLE')); assert.ok(o.l.some(([n, d]) => n === 'disques' && d.includes('ESSAI CLE'))); await o.faire('aller', { vers: 'essai clé' }); assert.equal(o.p.ici(), d2.c); await o.faire('ejecter'); assert.match(o.dit(), /Tu peux débrancher « ESSAI CLE »/); assert.equal(o.etape(), 'disques'); assert.ok(!o.p.disques.some(d => d.nom === 'ESSAI CLE')); } finally { d2.debrancher(); }
  await o.faire('ejecter', { ns: [o.i(o.p.disques.find(d => d.genre === 'mac').nom)] }); assert.match(o.dit(), /ne s’éjecte pas/);
}));

test('chercher : par nom sur un disque que Spotlight ne connaît pas, accents ou pas', () => avec(async o => {
  writeFileSync(join(ssd.c, 'Photos/Électricité été.txt'), 'x'); mkdirSync(join(ssd.c, '.cache'), { recursive: true }); writeFileSync(join(ssd.c, '.cache/electricite.txt'), 'x'); execFileSync('/usr/bin/mdutil', ['-s', ssd.c]); const r = await o.s.lecteur.demander('fouiller', { c: ssd.c, mots: ['electricite', 'ete'] }); assert.equal(r.trouves.length, 1); await o.aller(ssd.c); await o.faire('chercher', { mots: 'facture' }); assert.equal(o.etape(), 'cherche'); assert.deepEqual(o.noms(), ['facture plombier.txt']); await o.sur('entrer', 'facture plombier.txt'); assert.equal(o.etape(), 'fichier'); await o.faire('reviens'); assert.equal(o.etape(), 'cherche'); await o.faire('reviens'); assert.equal(o.p.ici(), ssd.c); await o.faire('chercher', { mots: 'zzqx' }); assert.match(o.dit(), /rien trouvé/);
  await o.faire('chercher', { mots: '" ; rm *' }); assert.ok(o.etape()); rmSync(join(ssd.c, '.cache'), { recursive: true });
}));

test('chercher par sorte : Word, Excel, ZIP, JPEG, dits par leur sigle', () => avec(async o => {
  const c = join(ssd.c, 'Sortes'); mkdirSync(c); for (const n of ['Lettre.docx', 'Vieille lettre.DOC', 'Budget.xlsx', 'Exposé.pptx', 'Photos été.zip', 'plage.JPG', 'mot.txt', 'docx.txt']) writeFileSync(join(c, n), 'x');
  await o.aller(c); for (const [genre, noms] of Object.entries({ word: ['Lettre.docx', 'Vieille lettre.DOC'], excel: ['Budget.xlsx'], powerpoint: ['Exposé.pptx'], zip: ['Photos été.zip'], jpeg: ['plage.JPG'] })) { await o.aller(c); await o.faire('chercher', { mots: '', genre }); assert.deepEqual(o.noms().map(n => n.normalize('NFC')).sort(), noms, genre); }
  await o.aller(c); await o.faire('chercher', { mots: '', genre: 'word' }); assert.match(o.dit(), /^J’ai trouvé 2 documents Word\./); rmSync(c, { recursive: true });
}));

test('chercher : Spotlight trouve aussi dans le texte des papiers', () => avec(async o => {
  const c = join(BASE, 'demo/Maison'); await o.aller(c); await o.faire('chercher', { mots: 'franchise' }); if (!o.noms().length) return console.log('Spotlight ne connaît pas ce dossier : essai passé'); assert.ok(o.p.lignes.every(x => x.c.startsWith(c + '/'))); assert.ok(o.p.lignes.some(x => !/franchise/i.test(x.nom)), 'trouvé dans le texte'); assert.match(o.p.titre(), /« franchise » dans Maison/);
}));

test('aucune IA ne voit ce que l’humain parcourt', () => avec(async o => {
  const { outils, scene } = o.s, ia = (n, a = {}) => outils.appeler(n, a, 'Claude'); await ia('terrain'); await o.faire('commencer', { vers: 'documents' }); await o.sur('entrer', 'note.txt'); const id = o.p.f.id, t = JSON.stringify([await ia('terrain'), await ia('chercher', { mots: ['garage lundi'] }), await ia('ecouter', { secondes: 0 })]); assert.doesNotMatch(t, /note\.txt|garage lundi\.|Documents\/note/); assert.match((await ia('lire', { lectures: [{ fichier: id }] })).texte ?? (await ia('lire', { lectures: [{ fichier: id }] })).erreur, /inconnu/i); assert.ok((await (await o.http('/api/dire', { texte: 'mon secret' })).json()).erreur); assert.ok((await (await o.http('/api/regard', { titre: 'x', f: id })).json()).erreur); assert.equal(scene.vueHumaine(), ''); assert.doesNotMatch(JSON.stringify(scene.boite), /secret/);
  assert.match((await ia('ouvrir', { dossier: o.D })).erreur, /parcourt/); const f = [...o.s.terrain.visibles()][0]; assert.match((await ia('proposer', { dire: 'Je le jette ?', gestes: [{ faire: 'corbeille', fichier: f.id }] })).erreur, /parcourt/);
  // Son film l'attend, et joue à la sortie.
  const m = await ia('montrer', { plans: [{ type: 'maison', titre: 'Tout' }] }); assert.match(m.texte, /quand il aura fini/); assert.equal(o.l.some(([n]) => n === 'film'), false); await o.faire('finir'); assert.equal(o.l.filter(([n]) => n === 'film').length, 1); assert.match((await ia('ecouter', { secondes: 0 })).texte, /a fini de parcourir/); assert.match((await ia('disques')).texte, /ESSAI SSD \(\/Volumes\/ESSAI SSD\) : .* libres sur/);
}, { dossier: true }));

test('donner un dossier à l’IA demande un oui', () => avec(async o => {
  await o.faire('commencer', { vers: 'documents' }); await o.sur('donner', 'Voiture'); assert.match(o.dit(), /à l’IA \?/); assert.equal(o.s.terrain.racine, undefined); await o.oui(false); assert.equal(o.s.terrain.racine, undefined); await o.sur('donner', 'Voiture'); await o.oui(); assert.equal(o.s.terrain.racine, join(o.D, 'Voiture')); assert.equal(o.etape(), null);
}));

test('un nom dit à la place d’un numéro : trouvé, en double, ou inconnu', () => avec(async o => {
  await o.aller(o.D); await o.faire('infos', { nomme: 'note' }); assert.equal(o.etape(), 'infos'); assert.equal(o.p.fiche.nom, 'note.txt'); await o.faire('reviens');
  await o.faire('infos', { nomme: 'rapport' }); assert.equal(o.etape(), 'dossier'); assert.match(o.dit(), /^J’en vois 2 : .*Dis son numéro/); await o.faire('corbeille', { nomme: 'facture du voisin' }); assert.match(o.dit(), /^Je ne vois pas « facture du voisin » ici/); assert.equal(o.p.question, null);
}));

test('le dossier d’à côté s’ouvre tout de suite, sans chercher dans tout le Mac', () => avec(async o => {
  const D = join(o.maison, 'Documents/Essai voisin'); for (const x of ['Photos', 'Vacances', 'Factures 2025', 'Factures 2026', 'Photos/Portraits']) mkdirSync(join(D, x), { recursive: true });
  const vrai = o.p.l.demander.bind(o.p.l); let fouilles = 0; o.p.l.demander = (q, ...a) => { if (!['lister', 'infos', 'poids', 'disques'].includes(q)) fouilles++; return vrai(q, ...a); };
  const de = async (ou, geste) => { await o.p.aller({ genre: 'dossier', c: join(D, ou) }); fouilles = 0; const r = await o.p.agir(geste); return [o.p.ici()?.replace(D + '/', '') ?? null, r, fouilles]; };
  for (const g of [{ faire: 'aller', vers: 'le dossier Vacances' }, { faire: 'chercher', mots: 'vacances', dossier: true, libre: true, genre: null }]) { const [ou,, k] = await de('Photos', g); assert.equal(ou, 'Vacances'); assert.equal(k, 0, 'aucune recherche'); }
  assert.equal((await de('Photos/Portraits', { faire: 'aller', vers: 'vacances' }))[0], 'Vacances', 'deux étages plus haut');
  assert.deepEqual((await de('Photos', { faire: 'aller', vers: 'factures' })).slice(0, 2), ['Photos', { inconnu: true }], 'deux dossiers possibles : on ne choisit pas à sa place');
}));
test('« infos » depuis le dossier ouvert : on va là où le fichier est rangé', () => avec(async o => {
  const f = o.s.terrain.visibles().find(f => f.ext === 'pdf'), c = o.s.terrain.chemin(f); await o.faire('commencer', { f: f.id }); assert.equal(o.etape(), 'infos'); assert.equal(o.p.fiche.nom, f.nom); assert.equal(join(o.p.ici(), f.nom), c); assert.equal(o.s.terrain.etat.confidentiels?.length ?? 0, 0);
}, { dossier: true }));

test('« cherche la facture dans ESSAI SSD », dit depuis l’accueil', () => avec(async o => {
  await o.faire('commencer', { puis: { faire: 'chercher', mots: 'facture', dans: 'ESSAI SSD' } }); assert.equal(o.etape(), 'cherche'); assert.match(o.p.titre(), /« facture » dans ESSAI SSD/); assert.deepEqual(o.noms(), ['facture plombier.txt']);
}));

test('les aperçus : deux tailles, jamais une autre, jamais un dossier', () => avec(async o => {
  await o.aller(o.D); const pdf = join(o.D, 'Voiture'); await o.faire('aller', { vers: 'Voiture' }); assert.equal(o.p.ici(), pdf); const i = o.p.lignes.find(l => /\.pdf$/.test(l.nom)).i, poids = []; for (const l of [160, 480]) { const r = await o.http(`/api/vignette?i=${i}&l=${l}`); assert.equal(r.status, 200); poids.push((await r.arrayBuffer()).byteLength); }
  assert.ok(poids[1] > poids[0]); assert.equal((await o.http(`/api/vignette?i=${i}&l=4000`)).status, 204); await o.faire('remonte'); assert.equal((await o.http(`/api/vignette?i=${o.i('Voiture')}`)).status, 204);
}));

test('un numéro ne sert qu’une fois : après « j’ai fini », l’image d’un ancien fichier ne peut pas revenir', () => avec(async o => {
  await o.aller(o.D); const vus = new Set(o.p.lignes.map(l => l.i)); await o.faire('finir'); await o.aller(join(o.D, 'Voiture')); assert.ok(o.p.lignes.length); for (const l of o.p.lignes) assert.ok(!vus.has(l.i), l.nom);
}));

test('éjecter détache le disque entier, avec tous ses volumes, et le dit', () => avec(async o => {
  const d = brancher('ESSAI DEUX', { taille: '1100m' }); try {
    const conteneur = execFileSync('/usr/sbin/diskutil', ['info', '-plist', d.c]).toString().match(/<key>APFSContainerReference<\/key>\s*<string>(disk\d+)</)[1]; execFileSync('/usr/sbin/diskutil', ['apfs', 'addVolume', conteneur, 'APFS', 'ESSAI DEUX BIS'], { stdio: 'ignore' }); assert.ok(attache(d.image));
    await o.faire('commencer'); await o.faire('disques'); assert.ok(o.i('ESSAI DEUX BIS')); await o.faire('ejecter', { ns: [o.i('ESSAI DEUX')] }); assert.equal(attache(d.image), null, 'plus rien n’est attaché'); assert.match(o.dit(), /^Tu peux débrancher « ESSAI DEUX »\. « ESSAI DEUX BIS » était sur le même disque/); assert.ok(!existsSync('/Volumes/ESSAI DEUX BIS'));
  } finally { d.debrancher(); }
}));

test('quitter les disques pendant que des images s’écrivent : jamais d’erreur, et aucune copie ne reste', async () => {
  const d = mkdtempSync(join(tmpdir(), 'ecl-course-')), t = new Terrain({ on() {} }, d); t.preparerHors();
  const p = spawn(process.execPath, ['-e', `const f=require('fs');let i=0;for(;;){try{f.writeFileSync(${JSON.stringify(t.cacheHors)}+'/x'+(i++%400),'')}catch{Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,1)}}`], { stdio: 'ignore' });
  try { await dodo(200); for (let i = 0; i < 30; i++) { t.preparerHors(); await dodo(8); t.oublierHors(); } }
  finally { const fin = new Promise(r => p.once('exit', r)); p.kill('SIGKILL'); await fin; }
  t.oublierHors(); for (let i = 0; i < 100 && readdirSync(join(d, 'cache')).length; i++) await dodo(50);
  assert.deepEqual(readdirSync(join(d, 'cache')), []); rmSync(d, { recursive: true, force: true });
});

// Le 28 décembre 2026, une fenêtre d'autorisation du Mac (« Éclaireur veut accéder au Bureau ») a rendu l'application muette 52 secondes.
const RETENU = join(BASE, 'essais/lecteur-retenu.mjs'), attendre = async (quoi, ms = 4000) => { for (const t = Date.now(); Date.now() - t < ms; await dodo(20)) if (quoi()) return true; return false; };
async function avecRetenu(faire) { const F = process.env.ECL_RETENU = join(tmpdir(), `ecl-retenu-${process.pid}.json`), r = { poser: d => writeFileSync(F, JSON.stringify(d)), rendre: () => rmSync(F, { force: true }) }; try { await avec(o => { o.p.patience = 300; return faire(o, r).finally(r.rendre); }, { programme: RETENU }); } finally { r.rendre(); delete process.env.ECL_RETENU; } }

test('une fenêtre d’autorisation ouverte sur un dossier : l’écran le dit, et les demandes suivantes passent', () => avecRetenu(async (o, r) => {
  const B = join(o.maison, 'Desktop'); writeFileSync(join(B, 'photo.txt'), 'x\n'); await o.faire('commencer'); r.poser({ chemin: B });
  const t = Date.now(); await o.faire('aller', { vers: 'le bureau' }); assert.ok(Date.now() - t < 1500, `${Date.now() - t} ms`); assert.match(o.dit(), /^« Bureau » ne s’ouvre pas encore\. Si le Mac te demande ton accord, réponds dans sa fenêtre\.$/); assert.equal(o.etape(), 'disques'); assert.ok(o.p.vue().lignes.length > 5, 'l’écran d’avant reste');
  const u = Date.now(); await o.faire('aller', { vers: 'mes documents' }); assert.equal(o.p.titre(), 'Documents'); assert.ok(Date.now() - u < 1000, `${Date.now() - u} ms`); await o.faire('disques'); assert.match(o.dit(), /^Il te reste/);
  r.rendre(); await dodo(400); await o.p.tour; assert.equal(o.etape(), 'disques', 'il a demandé autre chose : le Bureau ne s’impose pas'); await o.faire('aller', { vers: 'le bureau' }); assert.deepEqual(o.noms(), ['photo.txt']);
}));

test('une fenêtre d’autorisation acceptée : le dossier demandé s’ouvre tout seul', () => avecRetenu(async (o, r) => {
  const B = join(o.maison, 'Desktop'); writeFileSync(join(B, 'photo.txt'), 'x\n'); await o.aller(o.D); r.poser({ chemin: B }); await o.faire('aller', { vers: 'le bureau' }); await o.faire('aller', { vers: 'le bureau' }); assert.match(o.dit(), /ne s’ouvre pas encore/); assert.equal(o.p.titre(), 'Documents'); assert.equal(o.p.retenus.size, 1, 'une seule lecture attend, même redemandée');
  r.rendre(); assert.ok(await attendre(() => o.p.titre() === 'Bureau'), o.p.titre()); await o.p.tour; assert.deepEqual(o.noms(), ['photo.txt']); assert.equal(o.p.retenus.size, 0); await o.faire('reviens'); assert.equal(o.p.titre(), 'Documents');
}));

// Le 31 décembre 2026, une autre application occupait la puce d'IA du Mac : Vision n'a pas rendu une photo pendant 8 minutes, et Éclaireur n'a rien dit.
test('une photo très longue à lire : l’écran le dit, les demandes suivantes passent, et elle ne s’impose pas après', () => avecRetenu(async (o, r) => {
  const c = join(o.D, 'lente.txt'); writeFileSync(c, 'lente\n'); await o.aller(o.D); r.poser({ chemin: c }); const t = Date.now(); await o.sur('entrer', 'lente.txt'); assert.ok(Date.now() - t < 2000, `${Date.now() - t} ms`); assert.equal(o.dit(), '« lente.txt » est long à lire. Il s’ouvrira tout seul.'); assert.equal(o.p.f, null); assert.equal(o.etape(), 'dossier');
  o.p.patience = 20000; await o.sur('entrer', 'note.txt'); assert.equal(o.p.f?.nom, 'note.txt', 'un autre fichier s’ouvre pendant ce temps'); r.rendre(); await dodo(500); await o.p.tour; assert.equal(o.p.f?.nom, 'note.txt', 'le premier ne s’impose pas');
  await o.sur('entrer', 'lente.txt'); assert.equal(o.p.f?.nom, 'lente.txt', o.dit()); assert.equal(o.p.f.etat, 'pret'); assert.ok(o.s.terrain.fichiers.has(o.p.f.id), 'son image reste servie');
}));

test('une photo très longue à lire s’ouvre toute seule dès qu’elle est lue', () => avecRetenu(async (o, r) => {
  const c = join(o.D, 'lente.txt'); writeFileSync(c, 'lente\n'); await o.aller(o.D); r.poser({ chemin: c }); await o.sur('entrer', 'lente.txt'); await o.sur('entrer', 'lente.txt'); assert.match(o.dit(), /est long à lire/); assert.equal(o.p.retenus.size, 1, 'une seule lecture attend, même redemandée');
  r.rendre(); assert.ok(await attendre(() => o.p.f?.nom === 'lente.txt'), o.dit()); await o.p.tour; assert.equal(o.p.f.etat, 'pret'); assert.ok(o.p.f.lignes.length, 'son texte est lu'); assert.equal(o.p.retenus.size, 0);
}));

test('une fenêtre d’autorisation refusée : l’écran « endroit fermé » dit comment faire', () => avecRetenu(async (o, r) => {
  const B = join(o.maison, 'Desktop'); await o.faire('commencer'); r.poser({ chemin: B, refus: true }); await o.faire('aller', { vers: 'le bureau' }); assert.match(o.dit(), /ne s’ouvre pas encore/); chmodSync(B, 0o000);
  try { r.rendre(); assert.ok(await attendre(() => /réservé|ne me laisse pas entrer/.test(o.dit() ?? '')), o.dit()); await o.p.tour; await o.faire('aller', { vers: 'mes documents' }); assert.equal(o.p.titre(), 'Documents'); assert.equal(o.p.vue().refus, null); } finally { chmodSync(B, 0o755); }
}));

test('une fenêtre d’autorisation ouverte pendant une recherche sur un disque branché : l’écran le dit, « stop » rend la main', () => avecRetenu(async (o, r) => {
  await o.faire('commencer', { vers: 'le SSD' }); r.poser({ chemin: ssd.c, quoi: 'fouiller' }); const p = o.faire('chercher', { mots: 'plombier' }); assert.ok(await attendre(() => /^Je cherche encore\. Si le Mac te demande ton accord/.test(o.dit() ?? '')), o.dit());
  await o.faire('stop'); assert.ok(await Promise.race([p.then(() => true), dodo(3000)]), 'la recherche rend la main'); await o.faire('aller', { vers: 'mes documents' }); assert.equal(o.p.titre(), 'Documents');
}));

// En dernier : il éjecte pour de bon le faux SSD des autres essais.
test('« éjecte SCI SSD », mal écrit par la dictée : le disque branché ; et « Tu peux débrancher » reste à l’écran', t => {
  const autres = readdirSync('/Volumes').filter(n => /ssd/i.test(n) && join('/Volumes', n) !== ssd.c); if (autres.length) return t.skip('un vrai SSD est branché : ne jamais viser le sien');
  return avec(async o => {
    await o.faire('commencer'); await o.faire('disques'); assert.ok(o.i('ESSAI SSD')); await o.faire('ejecter', { nomme: 'SCI SSD' }); assert.ok(!existsSync(ssd.c)); assert.equal(attache(ssd.image), null); assert.match(o.dit(), /^Tu peux débrancher « ESSAI SSD »/);
    await dodo(1500); await o.p.tour; assert.equal(o.i('ESSAI SSD'), undefined, 'la liste s’est relue'); assert.match(o.dit(), /^Tu peux débrancher/, 'sans effacer la phrase'); }); });
