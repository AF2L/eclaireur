import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, symlinkSync, mkdtempSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync, renameSync, mkdirSync, readdirSync } from 'node:fs';
import { request } from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { demarrer } from '../moteur/serveur.mjs';
import { lireCSV } from '../moteur/lecteur.mjs';
import { Parole } from '../moteur/parole.mjs';

const BASE = join(dirname(fileURLToPath(import.meta.url)), '..');

test('Ana dit les sigles et les unités en entier', () => {
  const l = [['Il te reste 65,3 Go sur 494 Go.', /soixante-cinq virgule trois gigaoctets sur quatre cent quatre-vingt-quatorze gigaoctets/], ['450 Go', /^quatre cent cinquante gigaoctets/], ['1 Go', /^un gigaoctet(?!s)/], ['1,5 To', /^un virgule cinq téraoctet(?!s)/], ['1 234 Mo libres', /deux cent trente-quatre mégaoctets libres/], ['12 ko', /^douze kilo-octets/], ['25 octets', /^vingt-cinq octets/], ['40 Mo/s', /^quarante mégaoctets par seconde/], ['1 min 21 s', /^une minute vingt et une secondes/], ['Une IA écoute.', /^Une intelligence artificielle écoute/], ['« ESSAI SSD »', /ESSAI S S D/], ['12 € HT', /euros hors taxes/], ['12 € TTC', /euros toutes taxes comprises/], ['2,4 GHz', /deux virgule quatre gigahertz/], ['facture_garage.pdf', /^facture garage PDF/], ['Devis.docx', /^Devis Word/], ['un MP3', /MP trois/], ['film.mov', /^film M O V/], ['Mme Durand', /^madame Durand/],
    // Ce qui ne doit pas changer.
    ['Je vais à 9 h 30.', /neuf heures trente/], ['Le 1er janvier', /premier janvier/], ['La maison est à toi.', /^La maison est à toi\.$/], ['Mon ami part.', /^Mon ami part\.$/], ['Page 3 sur 12', /^Page trois sur douze/]];
  const dit = execFileSync('/usr/bin/python3', ['-I', '-c', 'import importlib.util, json, sys\ns = importlib.util.spec_from_file_location("voix", sys.argv[1]); v = importlib.util.module_from_spec(s); s.loader.exec_module(v)\nprint(json.dumps([v.oral(t) for t in json.loads(sys.argv[2])]))', join(BASE, 'moteur/voix.py'), JSON.stringify(l.map(([t]) => t))], { encoding: 'utf8' });
  JSON.parse(dit).forEach((d, i) => assert.match(d, l[i][1], l[i][0]));
});
let s, tmp, D;
const ia = (nom, args) => s.outils.appeler(nom, args, 'Essai');
const id = r => [...s.terrain.fichiers.values()].find(f => f.r.normalize('NFC').endsWith(r))?.id;
const f = r => s.terrain.fichiers.get(id(r));
const ecran = () => { const l = []; const e = { write: m => l.push(m), end() {} }; s.scene.ecrans.add(e); return { l, films: () => l.filter(x => x.startsWith('event: film')), fin: () => s.scene.ecrans.delete(e) }; };
const attendre = async (c, ms = 5000) => { const t = Date.now(); while (!c()) { if (Date.now() - t > ms) throw new Error('délai dépassé'); await new Promise(r => setTimeout(r, 30)); } };

before(async () => {
  tmp = realpathSync(mkdtempSync(join(tmpdir(), 'ecl-'))); D = join(tmp, 'Maison');
  mkdirSync(join(tmp, 'corbeille')); cpSync(join(BASE, 'demo/Maison'), D, { recursive: true, preserveTimestamps: true });
  s = await demarrer({ port: 0, dossier: D, donnees: join(tmp, 'donnees'), corbeille: join(tmp, 'corbeille') }); await s.terrain.pret();
});
after(async () => { await s.arreter(); rmSync(tmp, { recursive: true, force: true }); });

test('chaque sorte de papier donne son texte', () => {
  const texte = r => f(r).lignes.map(l => l.t).join('\n');
  assert.match(texte('scan_0007.pdf'), /290 €/, 'scan'); assert.match(texte('IMG_4471.jpg'), /21 décembre 2026/, 'photo');
  assert.match(texte('courrier cotisation.docx'), /338 €/, 'Word'); assert.match(texte('dépenses 2026.xlsx'), /Rossi Plomberie/, 'Excel');
  assert.match(texte('sans titre.txt'), /pneus neige/); assert.match(texte('Tarte aux pommes.md'), /6 pommes/);
  assert.equal(f('contrat-habitation-2023.pdf').pages.length, 8); assert.equal(f('contrat-habitation-2023.pdf').lignes.every(l => l.b.every(v => v >= -0.01 && v <= 1.01)), true);
});
test('une ligne de tableau reste une ligne, avec le montant', () => assert.ok(f('dépenses 2026.xlsx').lignes.some(l => /Rossi Plomberie.*780/.test(l.t))));
test('un passage est retrouvé au bon endroit, au mot près', () => {
  const c = f('contrat-habitation-2023.pdf'), r = s.terrain.trouver(c, 'Une franchise de 150 € est déduite de chaque indemnité versée au titre des dégâts des eaux');
  assert.equal(r.traits.length, 2, 'à cheval sur deux lignes'); assert.ok(r.traits[0].x > 0.2, 'ne surligne pas le début de la ligne');
  const m = s.terrain.trouver(c, '150 €'); assert.ok(m.traits[0].w < 0.1, 'seulement le montant');
  assert.equal(s.terrain.trouver(c, 'prise d\'effet : 1ER MARS 2023').traits.length, 1, 'ligature, apostrophe et majuscules');
});
test('un nombre coupé n’est pas une preuve', () => { assert.equal(s.terrain.trouver(f('contrat-habitation-2023.pdf'), '50 €').erreur, 'introuvable'); assert.equal(s.terrain.trouver(f('contrat-habitation-2023.pdf'), '€').erreur, 'passage trop court'); });
test('une fausse citation bloque tout le film', async () => {
  const e = ecran(), r = await ia('montrer', { plans: [{ type: 'rang', fichiers: [{ fichier: id('scan_0007.pdf') }] }, { type: 'lecture', fichier: id('contrat-habitation-2023.pdf'), arrets: [{ mots: 'une franchise de 90 €' }] }] });
  assert.match(r.erreur, /RIEN N’EST MONTRÉ/); assert.match(r.erreur, /Plan 2.*franchise/s); assert.equal(e.films().length, 0); e.fin();
});
test('un bon film arrive à l’écran avec ses surlignages', async () => {
  const e = ecran(), r = await ia('montrer', { plans: [{ type: 'face', gauche: { fichier: id('contrat-habitation-2023.pdf'), mots: 'Une franchise de 150 €' }, droite: { fichier: id('scan_0007.pdf'), mots: 'portée de 150 € à 290 €' } }, { type: 'reponse', phrases: [{ texte: 'Il reste 290 €.', preuves: [{ fichier: id('scan_0007.pdf'), mots: '290 €' }] }, { texte: 'Sans preuve.' }] }] });
  assert.equal(r.erreur, undefined); const film = JSON.parse(e.films()[0].split('data: ')[1]);
  assert.equal(film.plans[0].cotes[1].traits.length, 1); assert.equal(film.plans[1].phrases[1].preuves.length, 0); assert.ok(film.plans[1].bilan.total >= 38); e.fin();
});
test('une phrase trop longue ou un plan inconnu est refusé', async () => { assert.match((await ia('montrer', { plans: [{ type: 'maison', dire: 'mot '.repeat(40) }] })).erreur, /trop long/); assert.match((await ia('montrer', { plans: [{ type: 'danse' }] })).erreur, /type inconnu/); });
test('c’est l’explorateur qui note ce que l’IA a lu', async () => {
  await ia('terrain', { question: 'essai' }); assert.equal(s.terrain.bilan().ouverts, 0);
  const r = await ia('lire', { lectures: [{ fichier: id('contrat-habitation-2023.pdf'), de: 1, a: 20 }] }); assert.match(r.texte, /lignes 1 à 20 sur/);
  assert.equal(s.terrain.bilan().ouverts, 1); assert.ok(s.terrain.part(f('contrat-habitation-2023.pdf')) < 0.2);
  const g = await ia('lire', { lectures: Array.from({ length: 6 }, () => ({ fichier: id('contrat-habitation-2023.pdf') })) }); assert.match(g.texte, /NON (LU|RENDU)/, 'la coupure est dite');
});
test('la recherche dit ce qu’elle n’a pas pu fouiller', async () => { const r = await ia('chercher', { mots: ['Dégat des eaux', 'franchise'] }); assert.match(r.texte, /scan_0007/); assert.match(r.texte, /n’ont pas de texte/); });
test('un dossier fermé n’existe pas pour l’IA', async () => {
  const o = id('ordonnance.pdf'); s.terrain.fermer('Santé', true);
  for (const [n, a] of [['terrain', {}], ['chercher', { mots: ['ordonnance'] }]]) assert.doesNotMatch((await ia(n, a)).texte, /ordonnance|Santé|Dentiste/i, n);
  assert.match((await ia('lire', { lectures: [{ fichier: o }] })).texte, /inconnu/); assert.match((await ia('regarder', { fichier: o })).erreur, /inconnu/);
  assert.match((await ia('montrer', { plans: [{ type: 'piece', piece: 'Santé' }] })).erreur, /introuvable/); assert.match((await ia('noter', { notes: [{ fichier: o, texte: 'x' }] })).texte, /refusé/);
  assert.match((await ia('proposer', { dire: '?', gestes: [{ faire: 'deplacer', fichier: id('sans titre.txt'), vers: 'Santé' }] })).erreur, /refusée/);
  s.scene.regard = { f: o, p: 0, y0: 0, y1: 1 }; assert.doesNotMatch(s.scene.vueHumaine(), /ordonnance/i); s.scene.regard = null; s.terrain.fermer('Santé', false);
});
test('rien ne bouge sans un oui ; tout revient avec annuler', async () => {
  const e = ecran(), x = id('scan_0007.pdf'), r = await ia('proposer', { dire: 'Je range ?', gestes: [{ faire: 'deplacer', fichier: x, vers: 'Assurance/avenant 2026.pdf' }, { faire: 'corbeille', fichier: id('IMG_4480.jpg') }] });
  assert.equal(r.erreur, undefined); assert.ok(existsSync(join(D, 'À trier/scan_0007.pdf')), 'pas encore');
  await s.scene.decider(s.scene.proposition.id, true); assert.ok(existsSync(join(D, 'Assurance/avenant 2026.pdf'))); assert.ok(!existsSync(join(D, 'À trier/scan_0007.pdf'))); assert.ok(!existsSync(join(D, 'À trier/IMG_4480.jpg')));
  assert.equal(id('avenant 2026.pdf'), x, 'garde son identifiant'); assert.match((await ia('ecouter', { secondes: 0 })).texte ?? await ia('ecouter', { secondes: 0 }), /OUI. 2 geste/);
  await s.scene.annuler(); assert.ok(existsSync(join(D, 'À trier/scan_0007.pdf'))); assert.ok(existsSync(join(D, 'À trier/IMG_4480.jpg'))); assert.equal(id('scan_0007.pdf'), x);
  await ia('proposer', { dire: '?', gestes: [{ faire: 'corbeille', fichier: x }] }); await s.scene.decider(s.scene.proposition.id, false); assert.ok(existsSync(join(D, 'À trier/scan_0007.pdf')), 'non = rien'); await ia('ecouter', { secondes: 0 }); e.fin();
});
test('ne remplace jamais un fichier arrivé entre la question et le oui', async () => {
  await ia('proposer', { dire: '?', gestes: [{ faire: 'renommer', fichier: id('sans titre.txt'), vers: 'rappels.txt' }] });
  const p = s.scene.proposition; writeFileSync(join(D, 'À trier/rappels.txt'), 'précieux'); await s.scene.decider(p.id, true);
  assert.equal(readFileSync(join(D, 'À trier/rappels.txt'), 'utf8'), 'précieux'); assert.ok(existsSync(join(D, 'À trier/sans titre.txt'))); rmSync(join(D, 'À trier/rappels.txt')); await ia('ecouter', { secondes: 0 }); await s.terrain.rafraichir();
});
test('un fichier déplacé entre la question et le oui n’est pas touché', async () => {
  await ia('proposer', { dire: '?', gestes: [{ faire: 'corbeille', fichier: id('fournitures CM1.txt') }] }); const p = s.scene.proposition;
  renameSync(join(D, 'École/fournitures CM1.txt'), join(D, 'École/liste.txt')); writeFileSync(join(D, 'École/fournitures CM1.txt'), 'un autre'); await s.terrain.rafraichir();
  await s.scene.decider(p.id, true); const autre = existsSync(join(D, 'École/fournitures CM1.txt')) && readFileSync(join(D, 'École/fournitures CM1.txt'), 'utf8'); assert.equal(autre, 'un autre', 'le nouveau fichier du même nom reste');
  rmSync(join(D, 'École/fournitures CM1.txt')); renameSync(join(D, 'École/liste.txt'), join(D, 'École/fournitures CM1.txt')); await ia('ecouter', { secondes: 0 }); await s.terrain.rafraichir();
});
test('les arrivées dangereuses sont refusées', async () => {
  const x = id('sans titre.txt'); for (const [faire, vers] of [['deplacer', '../dehors'], ['deplacer', '/tmp'], ['renommer', 'a/b.txt'], ['renommer', '.cache.txt'], ['renommer', 'programme.command'], ['renommer', 'SCAN_0007.pdf'], ['deplacer', 'À trier'], ['effacer', 'x']]) assert.match((await ia('proposer', { dire: '?', gestes: [{ faire, fichier: x, vers }] })).erreur ?? '', /RIEN N’EST PROPOSÉ/, vers);
});
test('la question d’une proposition ne peut pas contenir l’accord', async () => { for (const dire of ['Je range, oui ?', 'Je le jette, d’accord ?']) assert.match((await ia('proposer', { dire, gestes: [{ faire: 'corbeille', fichier: id('sans titre.txt') }] })).erreur ?? '', /micro/); assert.equal(s.scene.proposition, null); });
test('plusieurs lignes d’un tableau se surlignent ensemble', async () => { const t = f('dépenses 2026.xlsx'), l = t.lignes.flatMap((x, i) => /Électricité/.test(x.t) ? [{ mots: x.t, ligne: i + 1 }] : []); assert.ok(l.length >= 8, `${l.length}`); const p = new Map(); for (const q of l) { const k = t.lignes[q.ligne - 1].p; p.set(k, [...(p.get(k) ?? []), q]); } const r = await ia('montrer', { plans: [{ type: 'lecture', fichier: t.id, arrets: [...p.values()].map(passages => ({ passages, dire: 'Voilà.' })) }] }); assert.equal(r.erreur, undefined); assert.equal(s.scene.film.plans[0].arrets.flatMap(a => a.traits).length >= l.length, true); assert.match((await ia('montrer', { plans: [{ type: 'lecture', fichier: t.id, arrets: [{ passages: [l[0], { mots: 'dépense inventée 12 €' }] }] }] })).erreur, /passage 2/); });
test('trois preuves pour une phrase : refusé, pas coupé en silence', async () => { const q = { fichier: id('scan_0007.pdf'), mots: '290 €' }; assert.match((await ia('montrer', { plans: [{ type: 'reponse', phrases: [{ texte: 'x', preuves: [q, q, q] }] }] })).erreur, /2 preuves au plus/); });
test('une note se périme quand le fichier change, et exige une lecture', async () => {
  const x = id('sans titre.txt'); await ia('terrain', { question: 'q' }); assert.match((await ia('noter', { notes: [{ fichier: x, texte: 'Pense-bête' }] })).texte, /pas lu/);
  await ia('lire', { lectures: [{ fichier: x }] }); await ia('noter', { notes: [{ fichier: x, texte: 'Pense-bête' }] }); assert.equal(s.terrain.note(f('sans titre.txt')).perimee, false);
  writeFileSync(join(D, 'À trier/sans titre.txt'), 'tout autre chose, plus long'); utimesSync(join(D, 'À trier/sans titre.txt'), 1e9, 1e9); await s.terrain.rafraichir(); await s.terrain.pret();
  assert.equal(s.terrain.note(f('sans titre.txt')).perimee, true); assert.match(f('sans titre.txt').lignes[0].t, /tout autre chose/);
});
test('un nouveau fichier apparaît tout seul', async () => { writeFileSync(join(D, 'Voiture/nouveau.txt'), 'pneus neige commandés'); await attendre(() => id('nouveau.txt')); await s.terrain.pret(); assert.match((await ia('chercher', { mots: ['pneus neige'] })).texte, /nouveau\.txt/); });
test('« ça » arrive à l’IA avec ce que l’humain regarde', async () => {
  const c = f('contrat-habitation-2023.pdf'), r = s.terrain.trouver(c, 'Une franchise de 150 €'); s.scene.regard = { f: c.id, p: r.traits[0].p, y0: r.traits[0].y, y1: r.traits[0].y + .01 };
  const p = ia('ecouter', { secondes: 5 }); s.scene.recevoir('L’humain dit : « ça veut dire quoi ? »'); assert.match((await p).texte, /ça veut dire quoi.*franchise de 150/s); s.scene.regard = null;
});
test('un dossier jamais approuvé attend un oui', async () => {
  const autre = join(process.env.HOME, 'Library'); assert.match((await ia('ouvrir', { dossier: autre })).erreur, /réservé/); assert.match((await ia('ouvrir', { dossier: '~/.ssh' })).erreur, /réservé|introuvable/); assert.match((await ia('ouvrir', { dossier: '/etc' })).erreur, /réservé/);
  assert.match((await ia('ouvrir', { dossier: join(BASE, 'essais') })).erreur, /Pas de réponse/);
  const e = ecran(), p = ia('ouvrir', { dossier: join(BASE, 'essais') }); await attendre(() => s.scene.acces); await s.scene.decider(s.scene.acces.id, false); assert.match((await p).erreur, /refusé/); assert.equal(s.terrain.racine, D); e.fin();
});
test('un autre site ne peut ni lire ni commander', async () => {
  const http = (chemin, headers, method = 'GET', corps) => new Promise(ok => { const r = request({ port: s.port, host: '127.0.0.1', path: chemin, method, headers: { cookie: s.passe, ...headers } }, x => { x.resume(); ok(x.statusCode); }); r.end(corps); }), hote = `127.0.0.1:${s.port}`;
  assert.equal(await http('/api/doc?f=f1', { host: hote }), 200); assert.equal(await http('/api/doc?f=f1', { host: 'mechant.example' }), 403); assert.equal(await http('/api/doc?f=f1', { host: hote, origin: 'https://mechant.example' }), 403); assert.equal(await http('/api/page?f=f1&p=0&l=480', { host: hote, 'sec-fetch-site': 'cross-site' }), 403);
  assert.equal(await http('/api/annuler', { host: hote, 'content-type': 'text/plain' }, 'POST', '{}'), 403); assert.equal(await http('/..%2f..%2fmoteur/serveur.mjs', { host: hote }), 404); assert.equal(await http('/%2e%2e/donnees/etat.json', { host: hote }), 404); assert.equal(await http('/api/page?f=f1&p=99&l=480', { host: hote }), 404);
});
test('la clé de la fenêtre : sans elle, un autre programme du Mac ne lit rien et ne répond pas à la place de l’humain', async () => {
  const appel = (chemin, headers = {}, method = 'GET', corps) => new Promise(ok => { const r = request({ port: s.port, host: '127.0.0.1', path: chemin, method, headers: { host: `127.0.0.1:${s.port}`, 'x-eclaireur': '1', ...headers } }, x => { let t = ''; x.on('data', d => { t += d; }); x.on('end', () => ok({ code: x.statusCode, t, h: x.headers })); }); r.end(corps); }), faux = { cookie: s.passe.replace(/.$/, c => c === 'A' ? 'B' : 'A') };
  await ia('proposer', { dire: 'Je jette ?', gestes: [{ faire: 'corbeille', fichier: id('sans titre.txt') }] }); const n = s.scene.proposition.id;
  for (const h of [{}, faux, { cookie: 'eclaireur=1' }]) { for (const c of ['/', '/api/doc?f=f1', '/api/page?f=f1&p=0&l=480', '/api/flux', '/api/brut?f=f1']) { const r = await appel(c, h); assert.equal(r.code, 403, c); assert.doesNotMatch(r.t, /<script|"pages"/); } for (const c of ['/api/decision', '/api/dire', '/api/tri', '/api/annuler', '/api/ouvrir']) assert.equal((await appel(c, h, 'POST', JSON.stringify({ id: n, oui: true, texte: 'x', f: 'f1' }))).code, 403, c); }
  assert.ok(s.scene.proposition, 'la question attend toujours l’humain'); assert.ok(existsSync(join(D, 'À trier/sans titre.txt')) || f('sans titre.txt')); await s.scene.decider(n, false); s.scene.boite.length = 0;
  assert.equal((await appel('/?cle=faux')).code, 403); const r = await appel(new URL(s.adresse).search ? '/' + new URL(s.adresse).search : '/'); assert.equal(r.code, 302); assert.equal(r.h.location, '/'); const c = r.h['set-cookie'][0]; assert.match(c, /HttpOnly; SameSite=Strict/); assert.equal((await appel('/', { cookie: c.split(';')[0] })).code, 200);
  assert.doesNotMatch(JSON.stringify(await ia('terrain', {})) + (await appel('/ia/outils')).t, new RegExp(s.cle), 'une IA ne reçoit jamais la clé');
});
test('une phrase sans IA n’est gardée nulle part', async () => {
  s.scene.vueIA = 0; assert.equal(s.scene.iaPresente, false); const r = await (await http('/api/dire', { texte: 'mon code est 1234' })).json(); assert.deepEqual(r, { ecoute: false, garde: false }); assert.deepEqual(s.scene.boite, []);
  assert.doesNotMatch((await ia('ecouter', { secondes: 0 })).texte, /1234/, 'la prochaine IA ne reçoit rien'); for (const n of readdirSync(join(tmp, 'donnees'))) if (n.endsWith('.json')) assert.doesNotMatch(readFileSync(join(tmp, 'donnees', n), 'utf8'), /1234/, n);
});
test('une phrase sans IA à l’oreille, mais avec une IA au travail : elle la reçoit, ou elle est oubliée', async () => {
  const e = ecran(); await ia('ecouter', { secondes: 0 }); assert.deepEqual(await (await http('/api/dire', { texte: 'et la voiture ?' })).json(), { ecoute: false, garde: true }); assert.match((await ia('ecouter', { secondes: 0 })).texte, /et la voiture/);
  await http('/api/dire', { texte: 'laisse tomber' }); assert.equal(s.scene.boite.length, 1); s.scene.oublier(s.scene.boite[0]); assert.deepEqual(s.scene.boite, []); assert.match(e.l.join(''), /event: oubliee/); assert.doesNotMatch((await ia('ecouter', { secondes: 0 })).texte, /laisse tomber/); e.fin();
});
test('la porte MCP présente et sert les outils', async () => {
  const p = spawn('node', [join(BASE, 'moteur/mcp.mjs')], { env: { ...process.env, ECLAIREUR_PORT: s.port }, stdio: ['pipe', 'pipe', 'inherit'] }), r = new Map(); createInterface({ input: p.stdout }).on('line', l => { const m = JSON.parse(l); r.set(m.id, m); });
  const dire = (i, method, params) => p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: i, method, params }) + '\n');
  dire(1, 'initialize', { protocolVersion: '2025-06-18', clientInfo: { name: 'claude-code' } }); dire(2, 'tools/list'); dire(3, 'tools/call', { name: 'terrain', arguments: {} }); dire(4, 'tools/call', { name: 'regarder', arguments: { fichier: id('IMG_4471.jpg') } });
  await attendre(() => r.size === 4); assert.equal(r.get(2).result.tools.length, 10); assert.match(r.get(3).result.content[0].text, /scan_0007/); assert.ok(r.get(4).result.content[1].data.length > 5000);
  assert.match((await ia('disques')).texte, /^- .+ \(\/.*\) : .+ (?:Go|To) libres sur .+ (?:Go|To)/); await ia('ecouter', { secondes: 0 }); dire(5, 'tools/call', { name: 'ecouter', arguments: { secondes: 30 } }); await attendre(() => s.scene.oreilles.size === 1); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 5 } }) + '\n'); await attendre(() => s.scene.oreilles.size === 0); s.scene.recevoir('L’humain dit : « encore là »'); assert.match((await ia('ecouter', { secondes: 0 })).texte, /encore là/); p.kill();
});
test('CSV avec guillemets et points-virgules', () => assert.deepEqual(lireCSV('a;b\n"x;y";"il a dit ""oui"""\n').feuilles[0].lignes, [['a', 'b'], ['x;y', 'il a dit "oui"']]));

// ---- les défauts trouvés à la relecture à froid du 26/12/2026 ----
const poser = async (r, contenu) => { writeFileSync(join(D, r), contenu); await s.terrain.rafraichir(); await s.terrain.pret(); return f(r); };
const oter = async (...l) => { for (const x of l) rmSync(join(D, x), { recursive: true, force: true }); await s.terrain.rafraichir(); await s.terrain.pret(); };
const http = (chemin, corps, signal) => fetch(`http://127.0.0.1:${s.port}${chemin}`, { method: corps ? 'POST' : 'GET', headers: { 'x-eclaireur': '1', cookie: s.passe }, body: corps && JSON.stringify(corps), signal });
test('un montant coupé n’est jamais une preuve', async () => {
  const x = await poser('nombres.txt', ['Franchise : 1 290 €', 'Timbre à 1,50 €', 'Solde de -400 €', 'Total 12.500 €', 'Il reste 3 pages et 290 € à payer', 'Entre 150-290 €', 'Le 3 200 € arrive', 'Article 4', '120 € par an'].join('\n')), c = (m, l) => s.terrain.trouver(x, m, l);
  assert.match(c('50 €').erreur, /coupe un nombre.*1,50/); assert.match(c('400 €').erreur, /coupe un nombre.*-400/); assert.match(c('500 €').erreur, /coupe un nombre/); assert.match(c('200 €').erreur, /3 200/); assert.match(c('1').erreur, /court|coupe/); assert.match(c('Total 12').erreur, /coupe/); assert.match(c('Franchise : 1').erreur, /coupe/);
  for (const m of ['1 290 €', '1,50 €', '-400 €', '12.500 €', '3 200 €']) assert.equal(c(m).erreur, undefined, m); assert.equal(c('290 € à payer').ligne, 5); assert.equal(c('290 €', 5).ligne, 5); assert.equal(c('Entre 150-290 €').ligne, 6); assert.equal(c('Article 4').erreur, undefined, 'un nombre sur la ligne d’après n’est pas la suite'); assert.equal(c('120 € par an').ligne, 9);
});
test('des mots qui reviennent demandent la ligne, au lieu de surligner le premier endroit', async () => {
  const x = await poser('doublons.txt', 'Franchise : 150 € (vol)\nAutre chose\nEncore autre\nEt encore\nEt puis\nFranchise : 150 € (dégât des eaux)\nPayé 80 € et rendu 80 €'), c = (m, l) => s.terrain.trouver(x, m, l);
  assert.match(c('Franchise : 150 €').erreur, /revient 2 fois \(lignes 1, 6\)/); assert.equal(c('Franchise : 150 €', 6).ligne, 6); assert.equal(c('150 € (dégât').ligne, 6); assert.match(c('80 €', 7).erreur, /même ligne/); assert.equal(c('rendu 80 €').ligne, 7); await oter('doublons.txt', 'nombres.txt');
});
test('fermé à l’IA : fermé par le dossier du dessus, après un changement de nom, et même par son titre', async () => {
  s.terrain.fermer('Santé', true); s.scene.regard = { titre: 'Santé', piece: 'Santé' }; assert.doesNotMatch(s.scene.vueHumaine(), /Santé/); assert.match(s.scene.vueHumaine(), /fermé/); s.scene.regard = null;
  await s.terrain.ouvrir(tmp); await s.terrain.pret(); for (const [n, a] of [['terrain', {}], ['chercher', { mots: ['dentiste', 'ordonnance'] }]]) assert.doesNotMatch((await ia(n, a)).texte, /ordonnance|Santé|Dentiste :/i, n);
  renameSync(join(D, 'Santé'), join(D, 'Médical')); await s.terrain.rafraichir(); await s.terrain.pret(); assert.ok([...s.terrain.fichiers.values()].some(x => /Médical/.test(x.r.normalize('NFC')))); assert.doesNotMatch((await ia('terrain', {})).texte, /Médical|Santé|ordonnance/); assert.match((await ia('ouvrir', { dossier: join(D, 'Médical') })).erreur, /fermé|réservé/);
  assert.match((await ia('proposer', { dire: '?', gestes: [{ faire: 'deplacer', fichier: id('sans titre.txt'), vers: 'Maison/Médical' }] })).erreur, /refusée/);
  renameSync(join(D, 'Médical'), join(D, 'Santé')); await s.terrain.ouvrir(D); await s.terrain.pret(); assert.doesNotMatch((await ia('terrain', {})).texte, /ordonnance/); s.terrain.fermer('Santé', false); assert.match((await ia('terrain', {})).texte, /ordonnance/);
});
test('Éclaireur ne lit jamais ses propres copies, et les efface avec le fichier', async () => {
  await s.terrain.ouvrir(tmp); await s.terrain.pret(); assert.equal([...s.terrain.fichiers.values()].filter(x => x.r.startsWith('donnees')).length, 0); assert.ok(!s.terrain.dossiers.includes('donnees')); await s.terrain.ouvrir(D); await s.terrain.pret();
  const cles = () => readdirSync(s.terrain.cache), x = await poser('secret.txt', 'mot de passe du voisin'), k = s.terrain.cle(x); assert.ok(cles().some(n => n.startsWith(k))); await oter('secret.txt'); assert.ok(!cles().some(n => n.startsWith(k)), 'la copie reste');
});
test('changer de dossier vide le film et la proposition', async () => {
  const e = ecran(); await ia('montrer', { plans: [{ type: 'maison' }] }); await ia('proposer', { dire: '?', gestes: [{ faire: 'corbeille', fichier: id('sans titre.txt') }] }); await s.terrain.ouvrir(join(D, 'Voiture')); assert.equal(s.scene.film, null); assert.equal(s.scene.proposition, null); assert.match(e.l.join(''), /event: proposition\ndata: null/); await s.terrain.ouvrir(D); await s.terrain.pret(); e.fin();
});
test('un fichier du film qui change : l’IA est prévenue, et le passage porte sa signature', async () => {
  const x = await poser('devis.txt', 'La franchise est de 150 €'); await ia('ecouter', { secondes: 0 }); await ia('montrer', { plans: [{ type: 'lecture', fichier: x.id, arrets: [{ mots: '150 €' }] }] }); assert.equal(s.scene.film.plans[0].sig, x.sig);
  await poser('devis.txt', 'Annulé et remplacé\nLa franchise est de 900 €'); assert.notEqual(f('devis.txt').sig, s.scene.film.plans[0].sig); assert.match((await ia('ecouter', { secondes: 0 })).texte, /devis\.txt.*a changé/); await oter('devis.txt');
});
test('Excel : toutes les feuilles, et un long texte en entier', async () => {
  const x = join(tmp, 'x'), long = 'Le locataire doit prévenir par lettre, faute de quoi une pénalité de retard de 45 € par jour sera due au bailleur sans autre avis préalable'; for (const d of ['xl/worksheets', 'xl/_rels']) mkdirSync(join(x, d), { recursive: true });
  const c = (r, t) => `<c r="${r}" t="inlineStr"><is><t>${t}</t></is></c>`, feuille = l => `<worksheet><sheetData>${l.map((y, i) => `<row r="${i + 1}">${y.map((t, k) => c('AB'[k] + (i + 1), t)).join('')}</row>`).join('')}</sheetData></worksheet>`;
  writeFileSync(join(x, 'xl/workbook.xml'), '<workbook><sheets><sheet name="Janvier" sheetId="1" r:id="rId1"/><sheet name="Travaux" sheetId="2" r:id="rId7"/></sheets></workbook>'); writeFileSync(join(x, 'xl/_rels/workbook.xml.rels'), '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Target="/xl/worksheets/sheet2.xml" Id="rId7"/></Relationships>');
  writeFileSync(join(x, 'xl/worksheets/sheet1.xml'), feuille([['Poste', 'Montant'], ['Loyer', '700']])); writeFileSync(join(x, 'xl/worksheets/sheet2.xml'), feuille([['Poste', 'Montant'], ['Plombier', '780'], [long, '45']])); execFileSync('/usr/bin/zip', ['-qr', join(D, 'classeur.xlsx'), 'xl'], { cwd: x }); await s.terrain.rafraichir(); await s.terrain.pret();
  const t = f('classeur.xlsx').lignes.map(l => l.t).join('\n'); assert.match(t, /Loyer/); assert.match(t, /Travaux/); assert.match(t, /Plombier.*780/); assert.match(t.replace(/\s+/g, ' '), /avis préalable/); assert.match((await ia('chercher', { mots: ['pénalité'] })).texte, /classeur/); await oter('classeur.xlsx');
});
test('un tableau en ancien codage Windows garde ses accents ; un texte trop long le dit', async () => {
  await poser('vieux.csv', Buffer.from('Poste;Montant\nélectricité;82\n', 'latin1')); assert.match((await ia('chercher', { mots: ['électricité'] })).texte, /vieux\.csv/); assert.match(f('vieux.csv').lignes[1].t, /électricité/);
  await poser('long.txt', 'été '.repeat(500000)); assert.match(f('long.txt').lignes[0].t, /^été été/); assert.match((await ia('lire', { lectures: [{ fichier: id('long.txt'), a: 2 }] })).texte, /ATTENTION : .*(fin n'est pas lue|premières pages)/); assert.match((await ia('chercher', { mots: ['zzz introuvable'] })).texte, /Lus en partie/); await oter('vieux.csv', 'long.txt');
});
test('une ligne trouvée ne compte pas comme un fichier ouvert', async () => { await ia('terrain', { question: 'q' }); await ia('chercher', { mots: ['de', 'le'], limite: 200 }); const b = s.terrain.bilan(); assert.equal(b.ouverts, 0); assert.ok(b.cherche > 20 && b.cherche <= b.total); });
test('l’écran sait qui écoute, et une phrase dite pendant une coupure n’est pas perdue', async () => {
  await ia('ecouter', { secondes: 0 }); const p = http('/ia/outil', { nom: 'ecouter', args: { secondes: 5 } }).then(r => r.json()); await attendre(() => s.scene.oreilles.size === 1); assert.equal((await (await http('/api/dire', { texte: 'coucou' })).json()).ecoute, true); assert.match((await p).texte, /coucou/); assert.equal((await (await http('/api/dire', { texte: 'personne' })).json()).ecoute, false); await ia('ecouter', { secondes: 0 });
  const c = new AbortController(), q = http('/ia/outil', { nom: 'ecouter', args: { secondes: 30 } }, c.signal).catch(() => 'coupé'); await attendre(() => s.scene.oreilles.size === 1); c.abort(); assert.equal(await q, 'coupé'); await attendre(() => s.scene.oreilles.size === 0); await http('/api/dire', { texte: 'tu es là ?' }); assert.match((await ia('ecouter', { secondes: 0 })).texte, /tu es là/);
});
test('une page rouverte retrouve la question en attente', async () => { await ia('proposer', { dire: 'Je jette ?', gestes: [{ faire: 'deplacer', fichier: id('sans titre.txt'), vers: 'Voiture' }, { faire: 'corbeille', fichier: id('IMG_4480.jpg') }] }); assert.equal(s.scene.proposition.gestes[0].faire, 'corbeille', 'la corbeille d’abord'); const c = new AbortController(), l = (await http('/api/flux', null, c.signal)).body.getReader(); let t = ''; for (let i = 0; i < 20 && !/event: proposition/.test(t); i++) t += new TextDecoder().decode((await l.read()).value); assert.match(t, /Je jette/); c.abort(); await s.scene.decider(s.scene.proposition.id, false); await ia('ecouter', { secondes: 0 }); });
test('un gros dossier : le fichier demandé est lu tout de suite, et la recherche dit ce qui manque', async () => {
  const G = join(tmp, 'Gros'); mkdirSync(G); for (let i = 0; i < 700; i++) writeFileSync(join(G, `note ${String(i).padStart(3, '0')}.txt`), `Note numéro ${i}\n${'du texte pour remplir la page\n'.repeat(40)}`); await s.terrain.ouvrir(G); const t = Date.now(), r = await ia('lire', { lectures: [{ fichier: id('note 699.txt'), a: 1 }] }); const ms = Date.now() - t, reste = [...s.terrain.fichiers.values()].filter(x => x.etat === 'attente').length;
  assert.match(r.texte, /Note numéro 699/); assert.ok(reste > 300, `encore ${reste} à préparer`); assert.ok(ms < 3000, `${ms} ms`); const vrai = s.terrain.pret; s.terrain.pret = function (d) { return vrai.call(this, d === undefined ? d : 1); }; assert.match((await ia('chercher', { mots: ['numéro'] })).texte, /ATTENTION : \d+ fichiers sont encore en préparation/); s.terrain.pret = vrai; await s.terrain.ouvrir(D); await s.terrain.pret();
});
test('un raccourci ne fait pas sortir un fichier du dossier, et « library » en minuscules reste réservé', async () => { mkdirSync(join(tmp, 'dehors')); symlinkSync(join(tmp, 'dehors'), join(D, 'raccourci')); assert.match((await ia('proposer', { dire: '?', gestes: [{ faire: 'deplacer', fichier: id('sans titre.txt'), vers: 'raccourci' }] })).erreur, /refusée/); rmSync(join(D, 'raccourci')); assert.match((await ia('ouvrir', { dossier: '~/library' })).erreur, /réservé/); });
test('« annule » marche encore après une relance', async () => {
  await ia('proposer', { dire: '?', gestes: [{ faire: 'corbeille', fichier: id('IMG_4480.jpg') }] }); await s.scene.decider(s.scene.proposition.id, true); assert.ok(!existsSync(join(D, 'À trier/IMG_4480.jpg'))); await s.arreter(); s = await demarrer({ port: 0, dossier: D, donnees: join(tmp, 'donnees'), corbeille: join(tmp, 'corbeille') }); await s.terrain.pret(); assert.match((await s.scene.annuler()).dit, /revenu/); assert.ok(existsSync(join(D, 'À trier/IMG_4480.jpg')));
  s.terrain.etat.annulables.push({ racine: D, faits: [{ faire: 'renommer', de: 'a', vers: 'b' }], quand: Date.now() - 2 * 864e5 }); assert.match((await s.scene.annuler()).dit, /Rien de récent/); s.terrain.etat.annulables.length = 0;
});

// ——— Le vrac : les papiers traînent dans Téléchargements, Bureau et Documents, à la fois.
const vrac = async (f, { gros = 0 } = {}) => {
  const ch = join(tmp, 'vrac-' + Math.random().toString(36).slice(2)), avant = process.env.HOME; for (const d of ['Downloads', 'Desktop/Nouveau dossier', 'Documents/site/src', 'Privé']) mkdirSync(join(ch, d), { recursive: true });
  const e = (r, t, j) => { writeFileSync(join(ch, r), t); if (j) utimesSync(join(ch, r), new Date(j), new Date(j)); };
  e('Downloads/8841207.txt', 'Contrôle technique du 9 décembre 2026, favorable\n', '2026-12-09'); e('Desktop/contrôle technique.txt', 'Contrôle technique du 11 juin 2024\n', '2024-06-11'); e('Desktop/Nouveau dossier/f (2).txt', 'Courroie de distribution : 612 €\n', '2026-03-18');
  e('Documents/site/package.json', '{}'); e('Documents/site/src/notes.md', 'contrôle du site\n'); e('Privé/secret.txt', 'ne pas ouvrir\n'); e('papiers.txt', 'à la racine\n');
  for (let i = 0; i < gros; i++) e(i % 3 ? `Documents/site/src/p${i}.md` : `Desktop/vieux-${i}.txt`, `fichier ${i}\n`, i % 3 ? '2026-12-25' : '2020-01-01');
  process.env.HOME = ch; const donnees = join(ch, '.donnees'), v = await demarrer({ port: 0, donnees, corbeille: join(tmp, 'corbeille') }), dire = (n, a) => v.outils.appeler(n, a, 'Essai'), vu = r => [...v.terrain.fichiers.values()].find(x => x.r.normalize('NFC').endsWith(r));
  const l = [], ec = { write: m => { l.push(m); const a = /^event: acces\ndata: (\{.*)/.exec(m); if (a) setTimeout(() => v.scene.decider(JSON.parse(a[1]).id, ec.oui), 5); }, end() {}, oui: true }; v.scene.ecrans.add(ec);
  const TROIS = { dossiers: ['~/Downloads', '~/Desktop', '~/Documents'] };
  try { return await f({ ch, v, dire, vu, ec, l, TROIS, donnees }); } finally { process.env.HOME = avant; v.scene.ecrans.delete(ec); await v.arreter(); }
};
const releve = d => readdirSync(d, { recursive: true, withFileTypes: true }).filter(x => x.isFile() && !x.parentPath.includes('.donnees')).map(x => join(x.parentPath, x.name)).sort().map(c => `${c} ${readFileSync(c).length}`).join('\n');

test('vrac : un seul oui ouvre les trois endroits, avec leur nom français, et rien d’autre de la maison', () => vrac(async ({ v, dire, l, TROIS }) => {
  const r = await dire('ouvrir', TROIS); assert.equal(r.erreur, undefined); await v.terrain.pret();
  assert.equal(l.filter(m => /^event: acces\ndata: \{/.test(m)).length, 1); assert.match(l.find(m => m.startsWith('event: acces')), /Téléchargements\u00a0», «\u00a0Bureau\u00a0» et «\u00a0Documents/); assert.match(l.find(m => m.startsWith('event: acces')), /"dossiers":\["Téléchargements","Bureau","Documents"\]/);
  const f = [...v.terrain.fichiers.values()]; assert.deepEqual([...new Set(f.map(x => x.piece))].sort(), ['Bureau', 'Documents', 'Téléchargements']); assert.equal(f.length, 5); assert.ok(!f.some(x => /secret|papiers/.test(x.r)));
  assert.doesNotMatch(r.texte, /secret|Privé/); assert.doesNotMatch(r.texte, /début :|Contrôle technique du 9/, 'le contenu ne part que si l’IA ouvre le papier');
}));
test('vrac : la question posée avant l’ouverture n’est pas perdue, les copies et le code sont signalés', () => vrac(async ({ ch, v, dire, vu, TROIS }) => {
  writeFileSync(join(ch, 'Downloads/8841207 (1).txt'), readFileSync(join(ch, 'Downloads/8841207.txt'))); assert.match((await dire('terrain', { question: 'Où est mon contrôle ?' })).erreur, /Appelle ouvrir/);
  const r = (await dire('ouvrir', TROIS)).texte; assert.equal(v.terrain.question, 'Où est mon contrôle ?'); await v.terrain.pret(); assert.match(r, /Endroits ouverts ensemble : ~\/Downloads ; ~\/Desktop/); assert.match(r, /Dossiers de programmes, non listés : Documents\/site \(2\)/); assert.doesNotMatch(r, /notes\.md/);
  const bon = vu('8841207.txt').id, q = (await dire('chercher', { mots: ['contrôle'] })).texte; assert.ok(q.includes(`8841207 (1).txt : COPIE de ${bon}`), q); assert.doesNotMatch(q, /notes\.md/); assert.match(q, /1 fichiers de programmes contiennent aussi/);
  assert.match((await dire('chercher', { mots: ['contrôle'], programmes: true })).texte, /notes\.md/); assert.match((await dire('chercher', { mots: ['du site'] })).texte, /notes\.md/, 'seul le code contient ces mots : il est montré');
}));
test('vrac : un non n’ouvre rien', () => vrac(async ({ v, dire, ec, TROIS }) => { ec.oui = false; assert.match((await dire('ouvrir', TROIS)).erreur, /refusé/); assert.equal(v.terrain.fichiers.size, 0); }));
test('vrac : la recherche trouve par le contenu, quel que soit le nom, et rien ne bouge sur le disque', () => vrac(async ({ ch, v, dire, vu, TROIS }) => {
  const avant = releve(ch); await dire('ouvrir', TROIS); await v.terrain.pret(); const r = (await dire('chercher', { mots: ['contrôle technique', 'courroie'] })).texte;
  for (const n of ['8841207.txt', 'contrôle technique.txt', 'f (2).txt']) assert.ok(r.normalize('NFC').includes(n), n);
  await dire('lire', { lectures: [{ fichier: vu('8841207.txt').id }] }); const m = await dire('montrer', { plans: [{ type: 'piece', piece: 'Téléchargements' }, { type: 'lecture', fichier: vu('8841207.txt').id, arrets: [{ mots: '9 décembre 2026', dire: 'Le bon.' }] }] }); assert.equal(m.erreur, undefined); assert.equal(releve(ch), avant);
}));
test('vrac : on ne range que dans les endroits ouverts', () => vrac(async ({ v, dire, vu, TROIS }) => {
  await dire('ouvrir', TROIS); await v.terrain.pret(); const id = vu('8841207.txt').id, p = vers => dire('proposer', { dire: 'Je le range ?', gestes: [{ faire: 'deplacer', fichier: id, vers }] });
  for (const vers of ['Privé/8841207.txt', '8841207.txt', '../8841207.txt', 'Downloads/../Privé/8841207.txt']) assert.match((await p(vers)).erreur ?? '', /RIEN N’EST PROPOSÉ/, vers); assert.ok(!v.scene.proposition);
  const bon = await p('Documents/Voiture/contrôle technique 2026.txt'); assert.equal(bon.erreur, undefined);
}));
test('vrac : 6 000 fichiers, les papiers d’abord, les programmes en dernier, et l’IA le sait', () => vrac(async ({ v, dire, vu, TROIS }) => {
  const t = Date.now(), r = await dire('ouvrir', TROIS), ms = Date.now() - t; assert.equal(r.erreur, undefined); assert.equal(v.terrain.fichiers.size, 4000); assert.ok(ms < 8000, `${ms} ms`);
  for (const n of ['8841207.txt', 'contrôle technique.txt', 'f (2).txt', 'vieux-0.txt', 'vieux-5997.txt']) assert.ok(vu(n), n); // même anciens, les papiers passent avant 4 000 fichiers de programme tout neufs
  assert.match(r.texte, /il y en a 6005 en tout/); assert.match(r.texte, /1 dossiers de programmes : Documents\/site/); assert.ok(r.texte.length < 20000, `${r.texte.length} lettres`);
  const s2 = (await dire('terrain', { dossier: 'Desktop', apres: 80 })).texte; assert.match(s2, /Fichiers 81 à 380 sur 2002/); assert.equal((await dire('terrain', { dossier: 'Rien' })).erreur, 'Rien dans « Rien ».');
}, { gros: 6000 }));
test('vrac : après une relance, les trois endroits reviennent, et une ancienne place reste fermée', () => vrac(async ({ v, dire, donnees, vu, TROIS }) => {
  await dire('ouvrir', TROIS); await v.terrain.pret(); v.terrain.fermer('Desktop/Nouveau dossier', true); v.terrain.garderVite();
  const w = await demarrer({ port: 0, donnees, corbeille: join(tmp, 'corbeille') }); try { await w.terrain.pret(); assert.deepEqual(w.terrain.lieux, ['Downloads', 'Desktop', 'Documents']); assert.doesNotMatch((await w.outils.appeler('terrain', {}, 'Essai')).texte, /f \(2\)/); } finally { await w.arreter(); }
}));

test('Ana part aussitôt si Éclaireur se ferme, même pendant qu’elle se prépare', { skip: !new Parole().installee && 'Ana n’est pas sur ce Mac' }, async () => {
  for (const ms of [400, 1500]) {
    const v = new Parole(); v.prete().catch(() => {}); const p = v.p, partie = new Promise(ok => p.on('exit', () => ok(Date.now())));
    await new Promise(ok => setTimeout(ok, ms)); assert.equal(p.exitCode, null, 'elle se prépare encore');
    const t = Date.now(); p.stdin.end(); // ce que voit Ana quand le moteur tombe d'un coup
    const fin = await Promise.race([partie, new Promise(ok => setTimeout(ok, 2000, null))]); clearTimeout(v.sommeil); if (fin === null) p.kill('SIGKILL');
    assert.ok(fin !== null && fin - t < 1000, `fermée à ${ms} ms, elle tournait encore`);
  }
});

test('une phrase préparée d’avance, demandée puis coupée avant son tour, n’est pas oubliée', async () => {
  // Une fausse voix qui parle comme moteur/voix.py : 60 ms par phrase.
  const faux = `const b=(n,d=Buffer.alloc(0))=>{const t=Buffer.alloc(8);t.writeUInt32LE(n,0);t.writeUInt32LE(d.length,4);process.stdout.write(Buffer.concat([t,d]))};b(0,Buffer.from('{"taux":24000}'));let r='',f=Promise.resolve();const c=new Set();process.stdin.on('data',d=>{r+=d;const l=r.split('\\n');r=l.pop();for(const x of l){const o=JSON.parse(x);if('stop' in o){c.add(o.stop);continue}f=f.then(()=>new Promise(k=>setTimeout(()=>{if(!c.has(o.id))b(o.id,Buffer.alloc(200));b(o.id);k()},60)))}})`;
  const p = new Parole({ programme: process.execPath, args: ['-e', faux] }), l = ['un', 'deux', 'trois', 'quatre'], fini = async q => { for (let i = 0; i < 60 && !q(); i++) await new Promise(r => setTimeout(r, 50)); };
  try { p.preparer(l); await p.prete(); p.dire('trois', () => {}, () => {})(); await fini(() => l.every(x => p.faites.has(x))); assert.deepEqual(l.filter(x => !p.faites.has(x)), []); let rendu = 0; p.dire('cinq', () => {}, () => rendu++)(); await fini(() => !p.cours && !p.file.length); assert.ok(!p.file.some(x => x.texte === 'cinq'), 'une phrase non préparée et coupée ne traîne pas'); } finally { p.arreter(); }
});
