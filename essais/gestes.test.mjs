// Les gestes du Finder : après un oui, sans jamais rien remplacer, et avec un retour en arrière. Seulement sur de faux fichiers et de faux disques.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, linkSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { avec, brancher } from './faux-disque.mjs';

let ssd, cle; before(() => { ssd = brancher('ESSAI SSD', { taille: '60m' }); cle = brancher('ESSAI CLE', { format: 'ExFAT', taille: '24m' }); }); after(() => { ssd?.debrancher(); cle?.debrancher(); });
const sans = c => readdirSync(c).filter(n => !/^\.(DS_Store|fseventsd|Spotlight|Trashes|TemporaryItems)|^\._/.test(n)).map(n => n.normalize('NFC')).sort(), lire = c => readFileSync(c, 'utf8'), sha = c => createHash('sha1').update(readFileSync(c)).digest('hex');
/** Une clé exFAT rend parfois « é » écrit autrement qu'elle ne l'a rangé : on essaie les deux. */
const ote = c => { if (lstatSync(c).isDirectory()) { for (const n of readdirSync(c)) if (!n.startsWith('._')) ote(join(c, n)); return rmSync(c, { recursive: true, force: true, maxRetries: 5, retryDelay: 40 }); } for (const f of ['NFC', 'NFD']) rmSync(c.normalize(f), { force: true }); };
/** Vide un faux disque entre deux essais. Refuse tout autre endroit. */
const net = d => { assert.match(d.c, /^\/Volumes\/ESSAI (SSD|CLE)( \d+)?$/); assert.ok(existsSync(d.image)); for (const n of sans(d.c)) ote(join(d.c, n)); };
const etiquettes = c => { try { return execFileSync('/usr/bin/xattr', ['-px', 'com.apple.metadata:_kMDItemUserTags', c], { stdio: ['ignore', 'pipe', 'ignore'] }).length > 0; } catch { return false; } };

test('copier puis coller : rien avant le oui, l’original reste, « annule » retire la copie', () => avec(async o => {
  net(ssd); await o.aller(o.D); await o.sur('copier', ['Voiture', 'note.txt']); assert.match(o.dit(), /Je tiens 2 éléments\. Va où tu veux/); await o.faire('aller', { vers: 'essai ssd' }); assert.equal(o.p.vue().porte.n, 2); await o.faire('coller'); assert.equal(o.dit(), 'Je copie 2 éléments dans « ESSAI SSD » ?'); assert.deepEqual(o.p.vue().question.lignes.map(l => l.nom), ['Voiture', 'note.txt']); assert.deepEqual(sans(ssd.c), []); await o.oui(false); assert.deepEqual(sans(ssd.c), []); assert.equal(o.dit(), 'D’accord, rien ne bouge.');
  await o.faire('coller'); await o.oui(); assert.deepEqual(sans(ssd.c), ['Voiture', 'note.txt']); assert.match(o.dit(), /^2 copiés dans « ESSAI SSD »\. Dis « Ana, annule »/); for (const n of sans(join(o.D, 'Voiture'))) if (statSync(join(o.D, 'Voiture', n)).isFile()) { assert.equal(sha(join(ssd.c, 'Voiture', n)), sha(join(o.D, 'Voiture', n)), n); assert.equal(Math.floor(statSync(join(ssd.c, 'Voiture', n)).mtimeMs / 1000), Math.floor(statSync(join(o.D, 'Voiture', n)).mtimeMs / 1000)); }
  assert.ok(o.noms().includes('Voiture')); assert.equal(o.p.vue().porte, null); await o.faire('annuler'); assert.deepEqual(sans(ssd.c), []); assert.deepEqual(sans(o.corbeille), ['Voiture', 'note.txt']); assert.ok(existsSync(join(o.D, 'note.txt')));
}));

test('un nom déjà pris n’est jamais remplacé', () => avec(async o => {
  net(ssd); writeFileSync(join(ssd.c, 'note.txt'), 'à moi'); await o.aller(o.D); await o.sur('copier', 'note.txt', { vers: { nom: 'ESSAI SSD' } }); await o.oui(); assert.equal(lire(join(ssd.c, 'note.txt')), 'à moi'); assert.match(lire(join(ssd.c, 'note 2.txt')), /garage/); writeFileSync(join(o.maison, 'Desktop/note.txt'), 'bureau'); await o.sur('deplacer', 'note.txt', { vers: { nom: 'bureau' } }); await o.oui(); assert.equal(lire(join(o.maison, 'Desktop/note.txt')), 'bureau'); assert.match(lire(join(o.maison, 'Desktop/note 2.txt')), /garage/); await o.faire('annuler'); assert.match(lire(join(o.D, 'note.txt')), /garage/);
  await o.sur('renommer', 'note.txt', { nom: 'rapport 9' }); assert.match(o.dit(), /« Rapport 9\.txt » existe déjà ici\. Choisis un autre nom/); assert.equal(o.p.question, null, 'aucune question : il n’y a rien à accepter'); assert.equal(lire(join(o.D, 'Rapport 9.txt')), 'neuf\n'); assert.match(lire(join(o.D, 'note.txt')), /garage/);
}));

test('déplacer : dans un dossier, puis sur un autre disque', () => avec(async o => {
  net(ssd); await o.aller(o.D); await o.sur('deplacer', ['note.txt', 'Rapport 9.txt'], { vers: { i: o.i('Maison') } }); assert.equal(o.dit(), 'Je déplace 2 éléments dans « Maison » ?'); await o.oui(); assert.deepEqual(sans(join(o.D, 'Maison')), ['Rapport 9.txt', 'note.txt']); await o.faire('annuler'); assert.deepEqual(sans(join(o.D, 'Maison')), []); assert.ok(existsSync(join(o.D, 'note.txt')));
  await o.sur('deplacer', 'Voiture', { vers: { nom: 'essai ssd' } }); assert.match(o.dit(), /autre disque : je copie, puis je mets l’original à la corbeille/); await o.oui(); assert.ok(existsSync(join(ssd.c, 'Voiture'))); assert.ok(!existsSync(join(o.D, 'Voiture'))); assert.deepEqual(sans(o.corbeille), ['Voiture']); await o.faire('annuler'); assert.ok(existsSync(join(o.D, 'Voiture'))); assert.ok(!existsSync(join(ssd.c, 'Voiture')));
  await o.sur('deplacer', 'Voiture'); await o.sur('entrer', 'Voiture'); await o.faire('coller'); assert.match(o.dit(), /dans lui-même/); await o.faire('reviens'); await o.faire('coller'); assert.match(o.dit(), /y est déjà/);
}));

test('dupliquer, renommer, créer un dossier, faire un raccourci', () => avec(async o => {
  await o.aller(o.D); await o.sur('dupliquer', 'note.txt'); await o.oui(); await o.sur('dupliquer', 'note.txt'); await o.oui(); assert.ok(o.noms().includes('note copie.txt')); assert.ok(o.noms().includes('note copie 2.txt')); await o.sur('renommer', 'note.txt', { nom: 'garage lundi' }); await o.oui(); assert.ok(o.noms().includes('Garage lundi.txt')); await o.faire('annuler'); assert.ok(o.noms().includes('note.txt')); await o.sur('renommer', 'note.txt', { nom: 'Note' }); await o.oui(); assert.ok(readdirSync(o.D).includes('Note.txt'), 'majuscule seule'); await o.faire('annuler');
  await o.sur('renommer', 'note.txt', { nom: '../../dehors/x' }); assert.doesNotMatch(o.p.question.texte, /\//); await o.oui(); assert.ok(!existsSync(join(o.maison, 'dehors'))); assert.equal(sans(o.D).filter(n => /dehors/i.test(n)).length, 1); await o.faire('annuler'); assert.ok(existsSync(join(o.D, 'note.txt')));
  await o.faire('creer', { nom: 'factures 2026' }); assert.equal(o.dit(), 'Je crée le dossier « Factures 2026 » ici ?'); await o.oui(); assert.ok(statSync(join(o.D, 'Factures 2026')).isDirectory()); await o.faire('creer', { nom: 'factures 2026' }); await o.oui(); assert.match(o.dit(), /existe déjà/); await o.sur('alias', 'Voiture'); await o.oui(); await o.sur('entrer', 'Voiture alias'); assert.equal(o.p.ici(), join(o.D, 'Voiture')); assert.equal(o.p.titre(), 'Voiture');
}));

test('corbeille, puis « annule » ou « remets-le »', () => avec(async o => {
  await o.aller(o.D); await o.sur('corbeille', ['note.txt', 'Voiture']); assert.match(o.dit(), /^Je mets 2 éléments à la corbeille, dossiers compris \?$/); assert.ok(existsSync(join(o.D, 'note.txt'))); await o.oui(); assert.deepEqual(sans(o.corbeille), ['Voiture', 'note.txt']); await o.faire('aller', { lieu: 'corbeille' }); assert.deepEqual(o.noms(), ['Voiture', 'note.txt']); await o.sur('remettre', 'note.txt'); await o.oui(); assert.ok(existsSync(join(o.D, 'note.txt'))); writeFileSync(join(o.corbeille, 'inconnu.txt'), 'x'); await o.p.relire(); await o.sur('remettre', 'inconnu.txt'); assert.match(o.dit(), /Je ne sais pas d’où ça vient/); await o.faire('annuler'); await o.faire('annuler'); assert.ok(existsSync(join(o.D, 'Voiture')));
}));

test('vider la corbeille : deux oui, et seulement ce qui a été montré', () => avec(async o => {
  for (const n of ['a.txt', 'b.txt']) writeFileSync(join(o.corbeille, n), n); mkdirSync(join(o.corbeille, 'dossier')); writeFileSync(join(o.corbeille, 'dossier/verrou.txt'), 'x'); execFileSync('/usr/bin/chflags', ['uchg', join(o.corbeille, 'dossier/verrou.txt')]); await o.faire('commencer'); await o.faire('vider'); assert.match(o.dit(), /Je vide la corbeille \? 3 éléments, effacés pour toujours/); assert.equal(o.p.vue().question.fort, true); const q = o.p.question.id; await o.oui(); assert.match(o.dit(), /définitif/); assert.equal(sans(o.corbeille).length, 3); await o.faire('repondre', { id: q, oui: true }); assert.equal(sans(o.corbeille).length, 3, 'un vieux oui ne compte pas'); writeFileSync(join(o.corbeille, 'arrive après.txt'), 'x'); await o.oui(); assert.deepEqual(sans(o.corbeille), ['arrive après.txt']); assert.equal(o.dit(), 'La corbeille est vide.');
  await o.faire('vider'); await o.oui(); await o.oui(false); assert.deepEqual(sans(o.corbeille), ['arrive après.txt']);
}));

test('les dossiers du Mac sont protégés, et seul le contenu d’une corbeille s’efface', () => avec(async o => {
  // On demande seulement « est-ce protégé ? » : aucun geste n'est tenté sur un vrai dossier.
  const l = o.s.lecteur, protege = async c => (await l.demander('protege', { c })).oui; for (const c of ['/', '/Users', '/System/Library', '/Applications', '/Volumes', homedir(), join(homedir(), 'Documents'), join(homedir(), 'Library'), homedir() + '/', ssd.c]) assert.equal(await protege(c), true, c); for (const c of [o.D, join(o.D, 'note.txt'), join(homedir(), 'Documents/un papier.pdf')]) assert.equal(await protege(c), false, c);
  const f = join(o.D, 'précieux.txt'); writeFileSync(f, 'x'); await assert.rejects(l.demander('vider', { chemins: [f], corbeille: o.corbeille }), /pas dans la corbeille/); assert.ok(existsSync(f));
}));

test('compresser et déballer', () => avec(async o => {
  await o.aller(o.D); await o.sur('compresser', 'Voiture'); await o.oui(); assert.ok(o.noms().includes('Voiture.zip')); assert.equal(readdirSync(o.D).some(n => n.startsWith('.eclaireur')), false); await o.sur('deballer', 'Voiture.zip'); await o.oui(); assert.deepEqual(sans(join(o.D, 'Voiture 2/Voiture')), sans(join(o.D, 'Voiture'))); assert.match(o.dit(), /déballé dans « Voiture 2 »/); await o.faire('annuler'); assert.ok(!existsSync(join(o.D, 'Voiture 2'))); assert.ok(existsSync(join(o.D, 'Voiture.zip')));
  await o.sur('compresser', ['note.txt', 'Rapport 9.txt']); await o.oui(); assert.ok(o.noms().includes('Archive.zip')); assert.match(execFileSync('/usr/bin/unzip', ['-l', join(o.D, 'Archive.zip')]).toString(), /note\.txt/); await o.sur('entrer', 'Archive.zip'); await o.http('/api/deballer', { f: o.p.f.id }); await o.oui(); assert.deepEqual(sans(join(o.D, 'Archive')), ['Rapport 9.txt', 'note.txt']);
}));

test('étiquettes : posées, vues, retirées, annulées', () => avec(async o => {
  await o.aller(o.D); await o.sur('etiqueter', 'note.txt', { nom: 'rouge' }); assert.match(o.dit(), /l’étiquette « Rouge » sur « note\.txt » \?/); await o.oui(); assert.ok(etiquettes(join(o.D, 'note.txt'))); assert.deepEqual(o.p.vue().lignes.find(l => l.nom === 'note.txt').e, [{ nom: 'Rouge', c: 6 }]); await o.sur('etiqueter', 'note.txt', { nom: 'à payer' }); await o.oui(); assert.deepEqual(o.p.lignes.find(l => l.nom === 'note.txt').e.map(x => x.split('\n')[0]), ['Rouge', 'À payer']); await o.faire('annuler'); assert.deepEqual(o.p.lignes.find(l => l.nom === 'note.txt').e, ['Rouge\n6']); await o.sur('etiqueter', 'note.txt'); await o.oui(); assert.ok(!o.p.lignes.find(l => l.nom === 'note.txt').e);
}));

test('sur une clé exFAT : copier, renommer, créer, sans rien remplacer', () => avec(async o => {
  net(cle); await o.aller(o.D); execFileSync('/usr/bin/xattr', ['-w', 'user.essai', 'oui', join(o.D, 'note.txt')]); await o.sur('copier', ['Voiture', 'note.txt'], { vers: { nom: 'essai cle' } }); await o.oui(); assert.deepEqual(sans(cle.c), ['Voiture', 'note.txt']); assert.equal(lire(join(cle.c, 'note.txt')), lire(join(o.D, 'note.txt'))); await o.faire('aller', { vers: 'essai cle' }); await o.sur('renommer', 'note.txt', { nom: 'liste' }); await o.oui(); assert.ok(sans(cle.c).includes('Liste.txt'), o.dit()); writeFileSync(join(cle.c, 'pris.txt'), 'pris'); await o.p.relire(); await o.sur('renommer', 'Liste.txt', { nom: 'pris' }); await o.oui(); assert.equal(lire(join(cle.c, 'pris.txt')), 'pris'); assert.ok(sans(cle.c).includes('Liste.txt')); await o.sur('renommer', 'Liste.txt', { nom: 'LISTE' }); await o.oui(); assert.ok(sans(cle.c).includes('LISTE.txt'), `${o.dit()} ${sans(cle.c)}`); await o.faire('creer', { nom: 'vacances' }); await o.oui(); assert.ok(sans(cle.c).includes('Vacances'));
}));

test('sur une clé exFAT, un nom avec accent s’efface vraiment', () => avec(async o => {
  net(cle); const l = o.s.lecteur, c = join(cle.c, 'Fausse corbeille'), a = join(cle.c, '.eclaireur-copie-' + randomUUID()); for (const d of [c, a, join(c, 'Été')]) mkdirSync(d); for (const q of ['NFC', 'NFD']) for (const d of [a, c, join(c, 'Été')]) writeFileSync(join(d, `relevé ${q}.txt`.normalize(q)), 'x');
  assert.deepEqual((await l.demander('balayer', { chemins: [a] })).restes, []); assert.ok(!existsSync(a)); const r = await l.demander('vider', { chemins: readdirSync(c).filter(n => !n.startsWith('._')).map(n => join(c, n)), corbeille: c }); assert.deepEqual([r.faits, r.rates], [3, []]); assert.deepEqual(sans(c), []);
}));

test('pas assez de place : rien n’est copié', () => avec(async o => {
  net(cle); writeFileSync(join(o.D, 'film.bin'), randomBytes(3e7)); await o.aller(o.D); await o.sur('copier', ['note.txt', 'film.bin'], { vers: { nom: 'essai cle' } }); await o.oui(); assert.match(o.dit(), /pas assez de place sur « ESSAI CLE » : il faut 30 Mo, il reste .* Rien n’a bougé/); assert.deepEqual(sans(cle.c), []);
}));

test('« stop » arrête une copie et ne laisse aucun reste', () => avec(async o => {
  net(ssd); writeFileSync(join(o.D, 'film.bin'), randomBytes(2.4e7)); await o.aller(o.D); await o.sur('copier', 'film.bin', { vers: { nom: 'essai ssd' } }); const vrai = o.s.lecteur.demander.bind(o.s.lecteur); let vu = false; o.s.lecteur.demander = (q, d, a) => { const p = vrai(q, d, a); if (q === 'copier') { vu = true; p.arreter(); } return p; }; await o.oui(); assert.ok(vu); assert.match(o.dit(), /Arrêté\. Rien n’a bougé/); assert.deepEqual(readdirSync(ssd.c).filter(n => n.startsWith('.eclaireur')), []); assert.deepEqual(sans(ssd.c), []); assert.deepEqual(o.s.terrain.etat.chantiers, []);
}));

test('après une coupure, la copie à moitié faite est effacée, et rien d’autre', () => avec(async o => {
  const a = join(o.D, '.eclaireur-copie-' + randomUUID()), b = join(o.D, '.eclaireur-copie-moi'), c = join('/Volumes/PAS LA', '.eclaireur-copie-' + randomUUID()); mkdirSync(a); writeFileSync(join(a, 'x'), 'x'); mkdirSync(b); o.s.terrain.etat.chantiers = [a, b, c, join(o.D, 'note.txt')]; await o.faire('commencer'); assert.ok(!existsSync(a)); assert.ok(existsSync(b)); assert.ok(existsSync(join(o.D, 'note.txt'))); assert.deepEqual(o.s.terrain.etat.chantiers, [c]);
}));

test('un fichier changé ou parti entre la question et le oui ne bouge pas', () => avec(async o => {
  await o.aller(o.D); await o.sur('corbeille', 'note.txt'); writeFileSync(join(o.D, 'note.txt'), 'tout autre chose, écrit après'); await o.oui(); assert.match(o.dit(), /changé entre-temps/); assert.ok(existsSync(join(o.D, 'note.txt'))); await o.p.relire(); await o.sur('renommer', 'Rapport 9.txt', { nom: 'neuf' }); renameSync(join(o.D, 'Rapport 9.txt'), join(o.D, 'ailleurs.txt')); await o.oui(); assert.match(o.dit(), /plus là/); await o.p.relire(); await o.sur('corbeille', 'note.txt'); await o.faire('trier', { par: 'date' }); await o.faire('repondre', { id: 0, oui: true }); assert.equal(o.p.question, null); assert.ok(existsSync(join(o.D, 'note.txt')));
}));

test('verrous et raccourcis sont copiés tels quels', () => avec(async o => {
  net(ssd); mkdirSync(join(o.D, 'Lot')); writeFileSync(join(o.D, 'Lot/v.txt'), 'v'); symlinkSync('v.txt', join(o.D, 'Lot/lien')); execFileSync('/usr/bin/chflags', ['uchg', join(o.D, 'Lot/v.txt')]); try { await o.aller(o.D); await o.sur('copier', 'Lot', { vers: { nom: 'essai ssd' } }); await o.oui(); assert.ok(lstatSync(join(ssd.c, 'Lot/lien')).isSymbolicLink()); assert.match(execFileSync('/bin/ls', ['-lO', join(ssd.c, 'Lot')]).toString(), /uchg/); await o.sur('entrer', 'Lot'); await o.sur('renommer', 'v.txt', { nom: 'autre' }); await o.oui(); assert.match(o.dit(), /verrouillé/); } finally { for (const c of [join(o.D, 'Lot'), join(ssd.c, 'Lot')]) if (existsSync(c)) execFileSync('/usr/bin/chflags', ['-R', 'nouchg', c]); }
}));

test('un dossier fermé à l’IA le reste quand il bouge, et sa copie aussi', () => avec(async o => {
  const { terrain } = o.s; await terrain.ouvrir(o.D); await terrain.pret(); terrain.fermer('Voiture', true); await o.aller(o.D); await o.sur('deplacer', 'Voiture', { vers: { i: o.i('Maison') } }); await o.oui(); await terrain.rafraichir(); assert.equal(terrain.visibles().some(f => /Voiture/.test(f.r)), false); await o.faire('aller', { vers: 'Maison' }); await o.sur('dupliquer', 'Voiture'); await o.oui(); await terrain.rafraichir(); assert.ok(existsSync(join(o.D, 'Maison/Voiture copie'))); assert.equal(terrain.visibles().some(f => /Voiture/.test(f.r)), false);
}));

test('une IA propose de copier sur le SSD ; rien ne part avant le oui', () => avec(async o => {
  net(ssd); const { outils, scene, terrain } = o.s; await terrain.ouvrir(o.D); await terrain.pret(); const f = terrain.visibles().find(f => f.nom === 'note.txt'), ia = g => outils.appeler('proposer', { dire: 'Je copie cette note sur ton SSD ?', gestes: [{ faire: 'copier', fichier: f.id, ...g }] }, 'Claude'); assert.match((await ia({ vers: '/Volumes/ESSAI SSD/pas là' })).erreur, /n’existe pas/); assert.match((await ia({ vers: '/etc' })).erreur, /n’existe pas|refusée/); assert.match((await ia({ vers: '../Desktop' })).erreur, /refusée/); const muet = async v => (await ia({ vers: v })).erreur.replace(v, '…'); assert.equal(await muet('../Desktop'), await muet('../rien du tout'), 'l’IA ne devine pas ce qui existe ailleurs'); assert.equal(await muet('/etc'), await muet('/rien')); const deux = await outils.appeler('proposer', { dire: 'Je copie cette note ?', gestes: [{ faire: 'renommer', fichier: f.id, vers: 'x.pdf' }, { faire: 'copier', fichier: terrain.visibles().find(x => x.id !== f.id).id, vers: '/Volumes/ESSAI SSD/deviné' }] }, 'Claude'); assert.doesNotMatch(deux.erreur, /deviné/); assert.ok((await ia({ vers: '/Volumes/ESSAI SSD' })).texte); assert.deepEqual(sans(ssd.c), []); await scene.decider(scene.proposition.id, true); assert.deepEqual(sans(ssd.c), ['note.txt']); assert.ok(existsSync(join(o.D, 'note.txt'))); await scene.annuler(); assert.deepEqual(sans(ssd.c), []);
}));

test('ouvrir en vrai ou dans le Finder ; jamais un programme', () => avec(async o => {
  writeFileSync(join(o.D, 'piege.command'), '#!/bin/sh\n', { mode: 0o755 }); await o.aller(o.D); await o.sur('ouvrir', 'note.txt'); assert.deepEqual(o.ouverts.pop(), [join(o.D, 'note.txt')]); await o.sur('finder', 'note.txt'); assert.deepEqual(o.ouverts.pop(), ['-R', join(o.D, 'note.txt')]); await o.sur('ouvrir', 'piege.command'); assert.match(o.dit(), /je ne lance pas de programme/); assert.equal(o.ouverts.length, 0); await o.faire('finder'); assert.deepEqual(o.ouverts.pop(), [o.D]);
}));

test('Documents, Bureau… se copient sur un disque, mais ne se déplacent, ne se renomment et ne se jettent jamais', () => avec(async o => {
  net(ssd); await o.faire('commencer'); for (const [f, d] of [['corbeille'], ['renommer', { nom: 'Autre' }], ['deplacer', { vers: { nom: 'ESSAI SSD' } }]]) { await o.sur(f, 'Documents', d); assert.equal(o.p.question, null, f); }
  // Le même dossier, vu depuis la maison, est protégé pareil.
  await o.faire('aller', { vers: 'Mon dossier personnel' }); await o.faire('corbeille', { nomme: 'Documents' }); assert.equal(o.p.question, null); assert.ok(existsSync(o.D));
  await o.faire('disques'); await o.sur('copier', 'Documents', { vers: { nom: 'ESSAI SSD' } }); assert.match(o.dit(), /^Je copie « Documents » dans « ESSAI SSD » \?/); await o.oui(); assert.equal(sans(ssd.c).length, 1); assert.ok(existsSync(join(ssd.c, sans(ssd.c)[0], 'note.txt'))); assert.ok(existsSync(join(o.D, 'note.txt')));
}));

// ---- ce qu'une relecture à froid a trouvé le 27 décembre 2026 ----
const attends = ms => new Promise(r => setTimeout(r, ms)), CLE_ETIQ = 'com.apple.metadata:_kMDItemUserTags';

test('« annule » garde la copie si l’original ne peut pas revenir', () => avec(async o => {
  net(ssd); await o.aller(o.D); await o.sur('deplacer', 'Voiture', { vers: { nom: 'essai ssd' } }); await o.oui(); await o.faire('vider'); await o.oui(); await o.oui(); assert.deepEqual(sans(o.corbeille), []); await o.aller(o.D);
  for (let i = 0; i < 3; i++) { await o.faire('annuler'); assert.deepEqual(sans(ssd.c), ['Voiture'], 'la seule copie restante ne part jamais'); assert.deepEqual(sans(o.corbeille), []); if (!i) assert.match(o.dit(), /^Pas tout remis\..*Je garde la copie dans « ESSAI SSD »/); }
  net(ssd); await o.aller(o.D); await o.sur('deplacer', 'note.txt', { vers: { nom: 'essai ssd' } }); await o.oui(); writeFileSync(join(o.D, 'note.txt'), 'une autre'); await o.faire('annuler'); assert.match(o.dit(), /Pas tout remis/); assert.match(lire(join(ssd.c, 'note.txt')), /garage/); assert.equal(lire(join(o.D, 'note.txt')), 'une autre'); assert.match(lire(join(o.corbeille, 'note.txt')), /garage/);
  rmSync(join(o.D, 'note.txt')); await o.faire('annuler'); assert.match(lire(join(o.D, 'note.txt')), /garage/, 'la place libérée, il réussit'); assert.deepEqual(sans(ssd.c), []); assert.equal(o.dit(), 'C’est remis comme avant.');
}));

test('« annule » pendant une copie l’arrête, sans toucher au geste d’avant ; quand il tient un fichier, il le lâche', () => avec(async o => {
  net(ssd); writeFileSync(join(o.D, 'gros.bin'), randomBytes(20e6)); await o.aller(o.D); await o.faire('creer', { nom: 'avant' }); await o.oui(); await o.sur('copier', 'gros.bin', { vers: { nom: 'essai ssd' } }); const r = o.p.agir({ faire: 'repondre', id: o.p.question.id, oui: true }); await r; assert.ok(o.p.travail); await o.s.scene.annuler(); await o.fini(); assert.match(o.dit(), /^Arrêté/); assert.deepEqual(sans(ssd.c), []); assert.ok(existsSync(join(o.D, 'Avant')));
  await o.sur('copier', 'note.txt'); await o.faire('annuler'); assert.match(o.dit(), /Je ne tiens plus « note\.txt »/); assert.equal(o.p.vue().porte, null); assert.ok(existsSync(join(o.D, 'Avant'))); await o.faire('annuler'); assert.ok(!existsSync(join(o.D, 'Avant')));
}));

test('« annule » demande avant de jeter ce qui a changé depuis, ou de défaire un vieux geste', () => avec(async o => {
  await o.aller(o.D); await o.faire('creer', { nom: 'vacances' }); await o.oui(); const c = join(o.D, 'Vacances'); await attends(2300); writeFileSync(join(c, 'billets.txt'), 'x'); assert.match((await o.s.scene.annuler()).dit, /« Vacances » a changé depuis, je n’y touche pas\. Dis « Ana, montre mes disques »/); await o.faire('annuler'); assert.match(o.dit(), /« Vacances » a changé depuis\. J’annule/); assert.ok(existsSync(join(c, 'billets.txt'))); await o.oui(false); assert.ok(existsSync(join(c, 'billets.txt'))); await o.faire('annuler'); await o.oui(); assert.ok(!existsSync(c)); assert.deepEqual(sans(o.corbeille), ['Vacances']);
  await o.aller(o.D); await o.sur('renommer', 'note.txt', { nom: 'vieux' }); await o.oui(); o.s.scene.annulables.at(-1).quand -= 3e6; await o.faire('annuler'); assert.match(o.dit(), /^J’annule ce que j’ai fait /); assert.deepEqual(o.p.vue().question.lignes.map(l => [l.nom, l.vers]), [['note.txt', 'Documents']]); assert.ok(existsSync(join(o.D, 'Vieux.txt'))); await o.oui(); assert.ok(existsSync(join(o.D, 'note.txt')));
}));

test('déplacer vers un autre disque : un fichier modifié pendant la copie retient l’original', () => avec(async o => {
  const S = join(o.D, 'Album'); let touche = null;
  for (let essai = 0; essai < 4 && !touche; essai++) {
    net(ssd); rmSync(S, { recursive: true, force: true }); for (let i = 0; i < 9; i++) { mkdirSync(join(S, 's' + i), { recursive: true }); writeFileSync(join(S, 's' + i, 'gros.bin'), randomBytes(4e6)); writeFileSync(join(S, 's' + i, 'note.txt'), 'avant'); }
    await o.aller(o.D); await o.sur('deplacer', 'Album', { vers: { nom: 'essai ssd' } }); await o.p.agir({ faire: 'repondre', id: o.p.question.id, oui: true });
    // Un dossier déjà recopié en entier, pendant que les autres suivent : son original est modifié sur place.
    while (o.p.travail && !touche) { await attends(1); const a = readdirSync(ssd.c).find(n => n.startsWith('.eclaireur-copie-')); if (!a) continue; const l = readdirSync(join(ssd.c, a)); if (l.length > 1 && l.length < 9) { touche = l.find(d => { try { return existsSync(join(ssd.c, a, d, 'note.txt')) && statSync(join(ssd.c, a, d, 'gros.bin')).size === 4e6 && readdirSync(join(ssd.c, a)).length > 1; } catch { return false; } }) ?? null; if (touche) writeFileSync(join(S, touche, 'note.txt'), 'après'); } }
    await o.fini(); if (!touche) await o.faire('annuler');
  }
  assert.ok(touche, 'le fichier a bien été modifié pendant la copie'); assert.ok(existsSync(join(S, touche, 'note.txt')), 'l’original reste'); assert.equal(lire(join(S, touche, 'note.txt')), 'après'); assert.match(o.dit(), /a changé pendant la copie, l’original reste/); assert.deepEqual(sans(o.corbeille).filter(n => n === 'Album' && !existsSync(S)), []);
}));

test('le lecteur meurt pendant une copie : l’original est intact, et il ne reste rien de caché à l’arrivée', () => avec(async o => {
  net(ssd); writeFileSync(join(o.D, 'gros.bin'), randomBytes(30e6)); await o.aller(o.D); await o.sur('copier', 'gros.bin', { vers: { nom: 'essai ssd' } }); await o.p.agir({ faire: 'repondre', id: o.p.question.id, oui: true }); let vu = false; while (o.p.travail && !vu) { await attends(1); vu = readdirSync(ssd.c).some(n => n.startsWith('.eclaireur-copie-')); } assert.ok(vu); o.s.lecteur.p.kill('SIGKILL'); await o.fini();
  assert.equal(statSync(join(o.D, 'gros.bin')).size, 30e6); assert.deepEqual(readdirSync(ssd.c).filter(n => n.startsWith('.eclaireur')), []); assert.deepEqual(o.s.terrain.etat.chantiers, []);
}));

test('étiquettes : jamais à travers un lien, et la couleur d’une étiquette personnelle revient', () => avec(async o => {
  const plist = l => execFileSync('/usr/bin/plutil', ['-convert', 'binary1', '-o', '-', '-'], { input: `<?xml version="1.0"?><plist version="1.0"><array>${l.map(x => `<string>${x}</string>`).join('')}</array></plist>` }).toString('hex'), poser = (c, l) => execFileSync('/usr/bin/xattr', ['-wx', CLE_ETIQ, plist(l), c]), e = async n => { await o.p.relire(); return o.p.lignes.find(x => x.nom === n).e; };
  poser(join(o.D, 'Rapport 9.txt'), ['Essai inconnu\n3', 'Impots']); symlinkSync(join(o.D, 'Rapport 9.txt'), join(o.D, 'lien.txt')); await o.aller(o.D); const avant = await e('Rapport 9.txt'); assert.equal(avant[0], 'Essai inconnu\n3');
  await o.sur('etiqueter', 'lien.txt', { nom: 'rouge' }); await o.oui(); assert.match(o.dit(), /est un raccourci/); assert.deepEqual(await e('Rapport 9.txt'), avant);
  await o.sur('etiqueter', 'Rapport 9.txt', { nom: 'rouge' }); await o.oui(); const l = await e('Rapport 9.txt'); assert.ok(l.includes('Essai inconnu\n3'), JSON.stringify(l)); assert.ok(l.some(x => x.startsWith('Rouge'))); await o.faire('annuler'); assert.deepEqual((await e('Rapport 9.txt')).map(x => x.replace(/\n0$/, '')), avant.map(x => x.replace(/\n0$/, '')));
}));

test('un raccourci se dit raccourci, et « tout » prend tout ou prévient', () => avec(async o => {
  symlinkSync(join(o.D, 'Voiture'), join(o.D, 'Projets')); await o.aller(o.D); assert.equal(o.p.vue().lignes.find(l => l.nom === 'Projets').g, 'raccourci vers un dossier'); await o.sur('copier', 'Projets', { vers: { nom: 'bureau' } }); assert.match(o.dit(), /C’est un raccourci : ce qu’il montre ne part pas avec/); await o.oui(false); await o.sur('copier', ['Projets', 'note.txt'], { vers: { nom: 'bureau' } }); assert.match(o.dit(), /« Projets » est un raccourci/); await o.oui(false); await o.sur('corbeille', 'Projets'); assert.doesNotMatch(o.dit(), /tout ce qu’il contient/); await o.oui(false);
  const B = join(o.maison, 'Pictures/Beaucoup'); mkdirSync(B); for (let i = 0; i < 2100; i++) writeFileSync(join(B, `p${i}.txt`), ''); await o.aller(B); assert.equal(o.p.vue().lignes.length, 2000); assert.equal(o.p.vue().total, 2100); await o.faire('corbeille', { tout: true }); assert.equal(o.p.question.lignes.length, 2100); await o.oui(false); o.p.compte.total = 30000; await o.faire('copier', { tout: true, vers: { nom: 'bureau' } }); assert.match(o.dit(), /trop pour les prendre un par un/); assert.equal(o.p.question, null);
}));

test('un ZIP fermé à l’IA le reste une fois déballé, et le ZIP d’un dossier fermé l’est aussi', () => avec(async o => {
  const t = o.s.terrain; await o.aller(o.D); await o.sur('compresser', 'Voiture'); await o.oui(); t.etat.fermes.push({ chemin: join(o.D, 'Voiture.zip') }); await o.sur('deballer', 'Voiture.zip'); await o.oui(); assert.ok(t.fermeChemin(join(o.D, 'Voiture 2/Voiture'))); assert.ok(!t.fermeChemin(join(o.D, 'Voiture'))); t.etat.fermes.push({ chemin: join(o.D, 'Maison') }); await o.sur('compresser', 'Maison'); await o.oui(); assert.ok(t.fermeChemin(join(o.D, 'Maison.zip')));
}));

test('un autre fichier du même nom ne part pas à sa place', () => avec(async o => {
  await o.aller(o.D); await o.sur('copier', 'note.txt', { vers: { nom: 'bureau' } }); writeFileSync(join(o.D, 'note.txt'), 'un tout autre contenu, plus long'); await o.oui(); assert.match(o.dit(), /a changé entre-temps.*Rien n’a bougé/); assert.deepEqual(sans(join(o.maison, 'Desktop')), []);
  await o.p.relire(); await o.sur('copier', 'note.txt'); writeFileSync(join(o.D, 'note.txt'), 'corrigé'); await o.faire('aller', { vers: 'bureau' }); await o.faire('coller'); await o.oui(); assert.equal(lire(join(o.maison, 'Desktop/note.txt')), 'corrigé', 'tenu, puis corrigé : la question porte sur l’état du moment');
  await o.aller(o.D); await o.sur('corbeille', 'Rapport 9.txt'); await o.oui(); rmSync(join(o.corbeille, 'Rapport 9.txt')); writeFileSync(join(o.corbeille, 'Rapport 9.txt'), 'imposteur bien plus long'); await o.faire('annuler'); assert.match(o.dit(), /plus le même fichier/); assert.ok(!existsSync(join(o.D, 'Rapport 9.txt')));
}));

test('nuages et Bibliothèque protégés ; un fichier qui a un deuxième nom garde son verrou', () => avec(async o => {
  // On demande seulement « est-ce protégé ? » : aucun geste n'est tenté sur un vrai dossier.
  const B = join(homedir(), 'Library'), protege = async c => (await o.s.lecteur.demander('protege', { c })).oui; for (const c of ['Mail', 'Mobile Documents/com~apple~CloudDocs', 'Mobile Documents/com~apple~Pages/Documents', 'CloudStorage/kDrive']) assert.equal(await protege(join(B, c)), true, c); assert.equal(await protege(join(B, 'Mobile Documents/com~apple~CloudDocs/Papiers')), false);
  const f = join(o.D, 'garde.txt'), g = join(o.corbeille, 'garde.txt'); writeFileSync(f, 'x'); linkSync(f, g); execFileSync('/usr/bin/chflags', ['uchg', f]); try { await o.faire('commencer'); await o.faire('vider'); await o.oui(); await o.oui(); assert.match(execFileSync('/usr/bin/stat', ['-f', '%Sf', f]).toString(), /uchg/); } finally { execFileSync('/usr/bin/chflags', ['nouchg', f]); }
}));

test('la dictée coupe la phrase avant le numéro : le numéro dit ensuite la complète, et « oui » reste demandé', async () => {
  const rares = o => { const R = join(o.D, 'Rares'); mkdirSync(join(R, 'Vacances'), { recursive: true }); for (const n of ['Affiche', 'Billet', 'Carnet']) writeFileSync(join(R, n + '.txt'), n); return R; };
  for (const [dit, suite, question] of [['supprime le numéro', 'supprime le numéro 2', /« Affiche\.txt » à la corbeille \?/], ['copie dans Vacances', 'copie le numéro 2 dans Vacances', /Je copie « Affiche\.txt » dans « Vacances » \?/], ['renomme en plage', 'renomme le numéro 2 en plage', /« Affiche\.txt » en « Plage\.txt » \?/]]) await avec(async o => {
    const R = rares(o); await o.aller(R); const vus = o.p.lignes.map(l => l.i); await o.faire('demande', { texte: dit, vus }); assert.match(o.dit(), /^Dis lequel/); assert.equal(o.p.question, null); const r = await o.faire('entrer', { ns: [vus[1]] }); assert.equal(r.redire, suite); assert.equal(o.p.etape, 'dossier', 'le fichier ne s’ouvre pas');
    await o.faire('demande', { texte: r.redire, vus }); assert.match(o.p.question.texte, question); await o.oui(false); assert.ok(existsSync(join(R, 'Affiche.txt'))); });
  await avec(async o => { await o.aller(rares(o)); await o.faire('demande', { texte: 'renomme le numéro 2', vus: o.p.lignes.map(l => l.i) }); assert.match(o.dit(), /^Quel nom \?/); await o.faire('entrer', { ns: [o.i('Affiche.txt')] }); assert.equal(o.p.etape, 'fichier', 'sans « lequel » avant, le numéro ouvre'); });
});

test('« déballe », puis « le 2 » : le numéro répond, il n’ouvre pas', () => avec(async o => {
  await o.aller(o.D); await o.sur('compresser', 'Voiture'); await o.oui(); await o.faire('deballer', {}); assert.match(o.dit(), /^Dis lequel/); await o.faire('entrer', { ns: [o.i('Voiture.zip')] }); assert.match(o.p.question?.texte ?? o.dit(), /[Dd]éball/); assert.equal(o.p.etape, 'dossier');
}));
