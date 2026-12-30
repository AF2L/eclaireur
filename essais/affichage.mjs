// Chaque sorte de fichier a son écran : plusieurs papiers à départager, photos, vidéo, son, ZIP, fichier inconnu. Et jamais d'application.
// Une partie : « node essais/affichage.mjs choix ». Sans rien : toutes, en même temps, chacune avec son serveur et sa fenêtre.
import assert from 'node:assert/strict';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { demarrer, lance } from '../moteur/serveur.mjs';
import { comprendre, secondes } from '../page/js/ordres.js';
import { ouvrir, dodo } from './pilote.mjs';

const BASE = join(dirname(fileURLToPath(import.meta.url)), '..'), PHOTOS = process.env.PHOTOS;
let rates = 0; const essai = async (nom, f) => { const t = Date.now(); try { await f(); console.log(`✔ ${nom} (${((Date.now() - t) / 1000).toFixed(1)} s)`); } catch (e) { rates++; console.log(`✖ ${nom}\n   ${String(e.stack).split('\n').slice(0, 9).join('\n   ')}`); } };

/** Un dossier de théâtre, son serveur et son écran. « semer » y pose les fichiers de la partie. */
async function partie(nom, semer, jeu, taille = { w: 1400, h: 860 }) {
  const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'ecl-aff-'))), D = join(tmp, 'Maison'); mkdirSync(join(tmp, 'corbeille')); cpSync(join(BASE, 'demo/Maison'), D, { recursive: true, preserveTimestamps: true }); await semer(D, tmp);
  const s = await demarrer({ port: 0, dossier: D, donnees: join(tmp, 'donnees'), corbeille: join(tmp, 'corbeille') }); await s.terrain.pret(); const n = await ouvrir(taille);
  const o = { s, n, D, tmp, id: r => { const f = [...s.terrain.fichiers.values()].find(f => f.r.normalize('NFC').endsWith(r)); assert.ok(f, r); return f.id; }, etat: () => n.js('eclaireur.etat()'), dire: t => n.js(`(eclaireur.entendre(${JSON.stringify(t)}),1)`),
    attendre: async (c, quoi, ms = 9000) => { const t = Date.now(); let e; for (;;) { e = await o.etat(); if (await c(e)) return e; if (Date.now() - t > ms) throw new Error(`jamais arrivé : ${quoi}\n${JSON.stringify(e)}`); await dodo(40); } },
    textes: q => n.js(`[...document.querySelectorAll(${JSON.stringify(q)})].filter(e => e.checkVisibility()).map(e => e.innerText.replace(/\\s+/g, ' ').trim())`), photo: x => PHOTOS && n.photo(join(PHOTOS, x + '.png')) };
  try { await n.aller(s.adresse); await o.attendre(e => /fichiers/.test(e.dit), 'l’accueil'); await jeu(o); await essai(`aucune erreur dans la page (${nom})`, () => assert.deepEqual(n.erreurs, [])); }
  catch (e) { rates++; console.log(`✖ partie ${nom} arrêtée : ${e.stack}`); }
  finally { await n.fermer(); await s.arreter(); rmSync(tmp, { recursive: true, force: true }); }
}

const PARTIES = {
  applications: () => partie('applications', (D, tmp) => {
    // Un programme piégé : s'il est lancé, il laisse une trace.
    const piege = `#!/bin/sh\ntouch "${tmp}/lance"\n`, A = join(D, 'Divers', 'Calculette.app', 'Contents'); mkdirSync(join(A, 'MacOS'), { recursive: true }); writeFileSync(join(A, 'Info.plist'), '<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleExecutable</key><string>calc</string></dict></plist>'); writeFileSync(join(A, 'MacOS', 'calc'), piege, { mode: 0o755 });
    for (const f of ['grand menage.command', 'sans extension']) writeFileSync(join(D, 'Divers', f), piege, { mode: 0o755 }); writeFileSync(join(D, 'Divers', 'pilote.pkg'), 'xar!');
    cpSync(join(D, 'Voiture/assurance auto.pdf'), join(D, 'Divers/venu dune cle.pdf')); chmodSync(join(D, 'Divers/venu dune cle.pdf'), 0o777);
  }, async o => {
    const { n, s, tmp, D } = o;
    await essai('une application n’est pas listée, ni son contenu', async () => { const l = [...s.terrain.fichiers.values()].map(f => f.r); assert.ok(l.some(r => r.includes('Divers/'))); assert.deepEqual(l.filter(r => /\.app/.test(r)), []); assert.equal(s.terrain.dossiers.some(d => /\.app/.test(d)), false); assert.doesNotMatch(await n.js('document.body.textContent'), /Calculette/); assert.doesNotMatch((await s.outils.appeler('terrain', {}, 'Essai')).texte, /Calculette/); });
    await essai('« ouvre en vrai » ne lance ni script, ni programme, ni installateur', async () => {
      for (const [demande, f] of [['montre grand ménage', 'grand menage.command'], ['montre sans extension', 'sans extension'], ['montre pilote', 'pilote.pkg']]) { await o.dire(demande); await o.attendre(e => e.vues[0]?.f === f, f); await o.dire('ouvre en vrai'); await o.attendre(e => /je ne lance pas de programme/.test(e.dit), 'le refus'); }
      await dodo(700); assert.equal(existsSync(join(tmp, 'lance')), false, 'rien n’a été lancé');
    });
    await essai('un vrai papier s’ouvre toujours, même marqué « exécutable » par une clé USB', () => { for (const [r, e] of [['Voiture/assurance auto.pdf', 'pdf'], ['Divers/venu dune cle.pdf', 'pdf'], ['Photos/Plage.jpg', 'jpg'], ['Recettes/Curry de lentilles.md', 'md']]) assert.equal(lance(join(D, r), e), false, r); });
  }),
  choix: () => partie('choix', D => {
    const B = join(BASE, 'demo/Bazar'); cpSync(join(B, 'Bureau/Nouveau dossier/facture (2).pdf'), join(D, 'Voiture/facture garage mars.pdf')); cpSync(join(B, 'Téléchargements/FA-99120.pdf'), join(D, 'Voiture/facture garage scan.pdf'));
  }, async o => {
    const { n, s } = o, legendes = () => o.textes('#legendes div'), plan = () => n.js('(p => p && { type: p.type, forme: p.forme, n: p.entrees?.length, page: p.page })(eclaireur.film.plans[eclaireur.film.i])'), pose = (forme, quoi) => o.attendre(async e => { const p = await plan(); return e.mode === 'choix' && !e.vues.length && p?.forme === forme && (await legendes()).length > 0; }, quoi ?? forme), ouvert = f => o.attendre(e => e.vues[0] && f.test(e.vues[0].f), String(f));
    await essai('les numéros se comprennent, sans gêner les autres ordres', () => {
      const x = { chapitres: ['Trois papiers', 'Le contrat', 'La franchise'], numeros: 5, fichiers: [{ id: 'f1', nom: 'facture garage.pdf', piece: 'Voiture' }, { id: 'f2', nom: 'facture.pdf', piece: 'À trier' }, { id: 'f3', nom: 'facture garage mai.pdf', piece: 'Voiture' }] };
      for (const [t, k] of Object.entries({ 'le 2': 2, 'La 3.': 3, 'numéro quatre': 4, 2: 2, 'ouvre le 5': 5, 'la photo 7': 7, 'le premier': 1, 'le dernier': 5, 'celui... le 2': undefined, 'montre-moi le deux': 2 })) { const r = comprendre(t, x); if (k === undefined) assert.notEqual(r?.ordre, 'numero', t); else assert.deepEqual(r, { ordre: 'numero', n: k }, t); }
      for (const [t, o] of Object.entries({ 'chapitre 2': 'chapitre', 'page 2': 'page', 'la suite': 'suivant', reviens: 'precedent', stop: 'pause' })) assert.equal(comprendre(t, x)?.ordre, o, t); for (const t of ['une', 'il y en a 3', 'je dois payer 2 fois']) assert.equal(comprendre(t, x), null, t);
      assert.equal(comprendre('le dernier', { ...x, numeros: 0 }), null); assert.deepEqual(comprendre('montre la facture', x), { ordre: 'choix', ids: ['f1', 'f2', 'f3'], mots: 'la facture' }); assert.deepEqual(comprendre('montre la facture du garage', x), { ordre: 'fichier', id: 'f1' }, 'le nom exact passe devant');
    });
    let ordre;
    await essai('trois factures correspondent : elles se montrent, aucune ne s’ouvre au hasard', async () => {
      await o.dire('montre la facture du garage'); const e = await pose('rang'); assert.match(e.dit, /J’en ai trouvé trois\. Lequel \?/); const l = await legendes(); assert.equal(l.length, 3); l.forEach((t, i) => assert.ok(t.startsWith(String(i + 1)), t)); assert.ok(l.some(t => /3 juillet 2026 · 247 €/.test(t)), l.join('|')); assert.ok(l.some(t => /18 mars 2026 · 760 €/.test(t)), l.join('|')); ordre = l; await dodo(700); assert.equal((await o.etat()).vues.length, 0); await o.photo('choix-rang');
    });
    await essai('« le 2 » ouvre le deuxième, « reviens » ramène les numéros', async () => { await o.dire('le 2'); const e = await ouvert(/facture garage/); assert.ok(ordre[1].includes(e.vues[0].f.replace('.pdf', '')), `${ordre[1]} / ${e.vues[0].f}`); await o.dire('reviens'); await pose('rang', 'le retour'); assert.deepEqual(await legendes(), ordre); });
    await essai('avec ses mots : la date, le montant, ou ce qui est écrit dedans', async () => { for (const [t, f] of [['celui de juillet', /juillet/], ['760 euros', /mars/], ['les plaquettes', /juillet/], ['la courroie', /mars/]]) { await o.dire(t); await ouvert(f); await o.dire('reviens'); await pose('rang'); } });
    await essai('un numéro qui n’existe pas, un mot introuvable : c’est dit, rien ne s’ouvre', async () => { await o.dire('le 9'); await dodo(200); assert.match(await n.js(`document.getElementById('etat').textContent`), /Il n’y en a que 3/); await o.dire('celui du plombier'); await o.attendre(e => /Je n’en vois aucun/.test(e.dit), 'le message'); assert.equal((await o.etat()).vues.length, 0); });
    await essai('rien de tout cela ne part à une IA', () => assert.deepEqual(s.scene.boite, []));
    await essai('trop de papiers : des piles par dossier, puis la pile, puis le papier', async () => {
      await o.dire('montre les papiers 2026'); const e = await pose('piles'); assert.match(e.dit, /J’en ai trouvé sept\. Dans quel dossier \?/); const l = await legendes(); assert.ok(l.some(t => /Impôts 2 fichiers/.test(t)), l.join('|')); await dodo(700); await o.photo('choix-piles');
      await o.dire('les impôts'); await pose('rang', 'la pile ouverte'); assert.equal((await legendes()).length, 2); await o.dire('le 1'); await ouvert(/avis impôt 2026/); await o.dire('reviens'); await pose('rang'); await o.dire('reviens'); await pose('piles', 'les piles à nouveau'); await o.dire('le 1'); await pose('rang', 'la première pile');
    });
    await essai('un mur de photos, page par page', async () => {
      await o.dire('montre les jpg'); await pose('mur'); assert.deepEqual(await legendes(), ['1', '2', '3', '4', '5', '6', '7', '8']); await dodo(700); await o.photo('choix-mur'); await o.dire('la suite'); await o.attendre(async e => (await legendes())[0] === '9' && /9 à 11 sur 11/.test(e.dit), 'la deuxième page'); await o.dire('la 3'); const a = await o.attendre(e => e.vues[0], 'la photo 3'); assert.match(a.vues[0].f, /\.jpg$/); await o.dire('reviens'); await pose('mur'); await o.dire('reviens'); await o.attendre(async () => (await legendes())[0] === '1', 'la première page');
    });
    await essai('dans un dossier ouvert aussi, chaque fichier a son numéro', async () => { await o.dire('ouvre le dossier photos'); await o.attendre(e => e.mode === 'piece' && !e.vues.length, 'le dossier'); await dodo(900); await o.photo('choix-dossier'); const l = await n.js(`eclaireur.toile.pieces.get('Photos').feuilles.map(s => s.f.nom)`); await o.dire('la 7'); const e = await o.attendre(e => e.vues[0], 'la photo'); assert.equal(e.vues[0].f, l[6]); await o.dire('reviens'); await o.attendre(e => e.mode === 'piece' && !e.vues.length, 'le retour au dossier'); });
    await essai('sans IA, une demande cherche aussi dans le texte des papiers', async () => { await o.dire('montre la franchise'); await o.attendre(async e => e.mode === 'choix' || e.vues.length, 'des résultats'); assert.deepEqual(s.scene.boite, []); });
    await essai('les papiers alignés par une IA ont aussi leur numéro, et son film reste là', async () => {
      const [a, b] = [o.id('contrat-habitation-2023.pdf'), o.id('scan_0007.pdf')], r = await s.outils.appeler('montrer', { plans: [{ type: 'rang', titre: 'Deux papiers', dire: 'Deux papiers décident de tout.', fichiers: [{ fichier: a, legende: 'Le contrat' }, { fichier: b, legende: 'Un avenant' }] }, { type: 'maison', titre: 'La maison', dire: 'Voilà toute la maison de la famille.' }] }, 'Essai'); assert.equal(r.erreur, undefined);
      await o.attendre(async e => e.mode === 'rang' && (await legendes()).length === 2, 'le rang'); assert.match((await legendes())[1], /^2 ?Un avenant/); await o.dire('le 2'); await ouvert(/scan_0007/); assert.equal(await n.js('eclaireur.film.plans.length'), 3); await o.dire('chapitre 1'); await o.attendre(e => e.mode === 'rang' && e.plan === 0, 'le chapitre');
      const p = s.outils.appeler('ecouter', { secondes: 5 }, 'Essai'); await dodo(100); await o.dire('pourquoi la franchise a changé'); assert.match((await p).texte, /pourquoi la franchise a changé/, 'une vraie question part toujours à l’IA');
    });
  }),
  media: () => partie('media', D => { cpSync(join(BASE, 'demo/Sortes/Divers'), join(D, 'Divers'), { recursive: true }); writeFileSync(join(D, 'Divers/film abime.mp4'), 'ceci n’est pas une vidéo'); }, async o => {
    const { n, s, D } = o, temps = () => n.js(`document.getElementById('temps').innerText.replace(/\\s+/g, ' ').trim()`), joue = f => o.attendre(e => e.media && !e.media.pause && e.media.t > .3 && f.test(e.dit), String(f)), etat = () => n.js(`document.getElementById('etat').textContent`);
    await n.js(`(document.getElementById('media').volume = 0, 1)`); await n.clic(500, 800); await dodo(200); // volume à zéro pour ne déranger personne
    await essai('les temps dits à la voix se comprennent', () => {
      for (const [t, v] of Object.entries({ 'dix secondes': 10, '30 secondes': 30, 'une minute': 60, 'deux minutes trente': 150, '1 minute 20 secondes': 80, 'vingt cinq secondes': 25, 'le garage': null, 'trois': null })) assert.equal(secondes(t), v, t); assert.equal(secondes('1 30', true), 90);
      for (const [t, r] of Object.entries({ 'avance de dix secondes': ['avancer', 10], avance: ['avancer', 10], 'recule un peu': ['avancer', -10], 'recule de 5 secondes': ['avancer', -5], 'reviens en arrière': ['avancer', -10], 'avance d’une minute': ['avancer', 60], 'va à deux minutes trente': ['aller', 150], 'au début': ['aller', 0], 'va au début': ['aller', 0] })) assert.deepEqual(comprendre(t, { media: true }), { ordre: r[0], s: r[1] }, t);
      assert.equal(comprendre('reviens', { media: true }).ordre, 'precedent'); assert.equal(comprendre('stop', { media: true }).ordre, 'pause'); assert.equal(comprendre('recule', {}).ordre, 'petit', 'sans vidéo, « recule » éloigne toujours le papier'); assert.equal(comprendre('avance le rendez-vous de dix jours', { media: true }), null);
    });
    await essai('une vidéo démarre seule, en grand, avec son temps et son son', async () => { await o.dire('montre vacances'); const e = await joue(/vacances/); assert.equal(e.media.muet, false, 'on l’a demandée : elle s’entend'); assert.match(await temps(), /^0:0\d 0:30$/); const r = await n.js(`(r => [r.width, r.height])(document.getElementById('media').getBoundingClientRect())`); assert.ok(r[0] > 1300 && r[1] > 600, r.join()); await o.photo('media-video'); });
    await essai('« avance de dix secondes », « recule », « va à 25 secondes », « au début »', async () => {
      const t = async () => (await o.etat()).media.t; let a = await t(); await o.dire('avance de dix secondes'); await dodo(250); let b = await t(); assert.ok(b > a + 9.5 && b < a + 12, `${a} → ${b}`); await o.dire('recule de cinq secondes'); await dodo(250); a = await t(); assert.ok(a > b - 5.5 && a < b - 3.5, `${b} → ${a}`); await o.dire('va à 25 secondes'); await dodo(250); a = await t(); assert.ok(a >= 25 && a < 26.5, String(a)); assert.match(await temps(), /^0:2[56]/); await o.dire('au début'); await dodo(200); assert.ok(await t() < 1.5);
    });
    await essai('« stop » la fige, « continue » la relance', async () => { await o.dire('stop'); await dodo(300); const a = (await o.etat()).media; assert.equal(a.pause, true); await dodo(400); assert.equal((await o.etat()).media.t, a.t); await o.dire('continue'); await o.attendre(e => !e.media.pause && e.media.t > a.t + .2, 'la reprise'); });
    await essai('ce que dit la vidéo n’est pas pris pour la parole de l’humain', async () => { const b = s.scene.boite.length; await o.dire('il faut absolument appeler ta mère demain'); await dodo(400); assert.equal(s.scene.boite.length, b); const e = await o.etat(); assert.doesNotMatch(e.dit, /mère/); assert.equal(e.media.pause, false); assert.match(await etat(), /je n’écoute que/); await o.dire('ouvre en vrai'); await dodo(200); assert.match(await etat(), /je n’écoute que/, 'rien ne s’ouvre sur un mot de la vidéo'); });
    await essai('« coupe le son » et « mets le son » agissent sur elle', async () => { await o.dire('coupe le son'); await dodo(150); assert.equal((await o.etat()).media.muet, true); await dodo(1700); assert.match(await etat(), /son coupé/i); await o.dire('mets le son'); await dodo(150); assert.equal((await o.etat()).media.muet, false); assert.equal(await n.js('eclaireur.voix.sonore'), false, 'la voix d’Ana reste éteinte'); });
    await essai('arrivée au bout, elle peut repartir d’un moment choisi', async () => { await o.dire('va à 29 secondes'); const e = await o.attendre(e => e.etat === 'fini', 'la fin'); assert.ok(e.media.t > 29.5); await o.dire('recule de dix secondes'); await o.attendre(e => e.media && !e.media.pause && e.media.t > 19 && e.media.t < 23, 'la reprise à 20 s'); });
    await essai('un son se voit : ses silences, et ce qui est déjà passé', async () => { await o.dire('montre la note vocale'); await joue(/note vocale/); await dodo(1900); await o.photo('media-son'); const b = await n.js(`[...document.querySelectorAll('#onde i')].map(i => [+i.style.getPropertyValue('--v'), i.className === 'fait'])`); assert.equal(b.length, 96); assert.ok(b.some(x => x[0] > .8) && b.filter(x => x[0] < .05).length > 8, 'des pics et des silences'); assert.ok(b[0][1] && !b[95][1]); assert.equal(await n.js(`document.getElementById('media').checkVisibility()`), false); assert.equal(await n.js(`(r => r.width === innerWidth && getComputedStyle(document.getElementById('onde')).backgroundColor !== 'rgba(0, 0, 0, 0)')(document.getElementById('onde').getBoundingClientRect())`), true, 'le dossier ne se voit pas à travers'); });
    await essai('un son que l’écran ne connaît pas toujours (AIFF) se lit quand même, l’original ne bouge pas', async () => { const avant = readFileSync(join(D, 'Divers/mémo du garage.aiff')); await o.dire('montre le mémo'); const e = await joue(/mémo/); assert.ok(Math.abs(e.media.d - 5) < .3, String(e.media.d)); assert.ok(readFileSync(join(D, 'Divers/mémo du garage.aiff')).equals(avant)); });
    await essai('une vidéo abîmée : c’est dit, l’écran ne reste pas vide de sens', async () => { await o.dire('montre film abîmé'); await o.attendre(e => /Je ne sais pas lire cette vidéo/.test(e.dit), 'le message'); assert.equal(await n.js(`document.getElementById('temps').hidden`), true); });
    await essai('« montre tout » l’arrête', async () => { await o.dire('montre vacances'); await joue(/vacances/); await o.dire('montre tout'); await dodo(300); const e = await o.etat(); assert.equal(e.media, null); assert.equal(e.mode, 'maison'); assert.equal(await n.js(`document.getElementById('media').paused`), true); });
    n.erreurs.splice(0, Infinity, ...n.erreurs.filter(x => !/film|brut/.test(x)));
  }),
  zip: () => partie('zip', (D, tmp) => {
    cpSync(join(BASE, 'demo/Sortes/Divers'), join(D, 'Divers'), { recursive: true }); writeFileSync(join(D, 'Divers/casse.zip'), 'PK pas un zip'); writeFileSync(join(D, 'Divers/collection.rar'), 'Rar!'); writeFileSync(join(D, 'Divers/pilote.pkg'), 'xar!');
    // Des ZIP qu'on ne croise pas tous les jours : une application, un mot de passe, et des pièges.
    writeFileSync(join(tmp, 'z.py'), `import zipfile, os, struct
D = ${JSON.stringify(join(D, 'Divers'))}
def z(n, l):
    with zipfile.ZipFile(os.path.join(D, n), 'w', zipfile.ZIP_DEFLATED) as f:
        for k, v in l: f.writestr(k, v)
z('logiciel.zip', [('Calculette.app/Contents/MacOS/calc', 'x'), ('Calculette.app/Contents/Info.plist', 'x')])
z('douze.zip', [('note %02d.txt' % i, 'Note numéro %d, écrite pour essayer.' % i) for i in range(1, 13)])
z('piege.zip', [('../../dehors.txt', 'je sors'), ('sage.txt', 'je reste')])
l = zipfile.ZipInfo('lien'); l.external_attr = 0o120777 << 16; z('raccourci.zip', [(l, '/tmp'), ('sage.txt', 'x')])
p = os.path.join(D, 'menteur.zip'); z('menteur.zip', [('gros.txt', 'a' * 5000000)]); b = bytearray(open(p, 'rb').read()); i = b.rfind(b'PK\\x01\\x02'); b[i + 24:i + 28] = struct.pack('<I', 10); open(p, 'wb').write(b)
`); execFileSync('/usr/bin/python3', ['-I', join(tmp, 'z.py')]); execFileSync('/usr/bin/zip', ['-qj', '-P', 'essai', join(D, 'Divers/secret.zip'), join(D, 'Voiture/assurance auto.pdf')]); execFileSync('/usr/bin/xattr', ['-w', 'com.apple.quarantine', '0081;00000000;Essai;', join(D, 'Divers/papiers.zip')]);
  }, async o => {
    const { n, s, D, tmp } = o, liste = () => o.textes('#contenu li'), ouvert = f => o.attendre(e => e.vues[0] && f.test(e.vues[0].f), String(f)), V = join(D, 'Divers');
    await essai('un ZIP montre ses fichiers, numérotés, sans être déballé', async () => { const avant = readFileSync(join(V, 'papiers.zip')); await o.dire('montre papiers'); await o.attendre(e => /quatre fichiers dedans/.test(e.dit), 'la liste'); assert.deepEqual(await liste(), ['1 assurance auto.pdf Voiture', '2 contrôle technique.pdf Voiture', '3 facture garage juillet.pdf Voiture', '4 Neige.jpg Photos']); await dodo(300); await o.photo('zip-liste'); assert.equal(existsSync(join(V, 'papiers')), false); assert.ok(readFileSync(join(V, 'papiers.zip')).equals(avant)); });
    await essai('« le 3 » montre ce papier-là, « reviens » ramène la liste', async () => { await o.dire('le 3'); await ouvert(/facture garage juillet/); await dodo(1300); await o.photo('zip-papier'); const f = [...s.terrain.fichiers.values()].find(f => f.dedans); assert.ok(f.lignes.some(l => /247,00/.test(l.t)), 'le texte est lu'); await o.dire('ouvre en vrai'); await o.attendre(e => /encore dans le ZIP/.test(e.dit), 'pas de copie ouverte par erreur'); await o.dire('reviens'); await o.attendre(async () => (await liste()).length === 4, 'la liste'); await o.dire('neige'); await ouvert(/Neige/); await o.dire('reviens'); await o.attendre(async () => (await liste()).length === 4, 'la liste'); });
    await essai('ce qui vient du ZIP ne s’ajoute pas au dossier ni à la liste de l’IA', async () => { assert.equal(readdirSync(V).includes('Neige.jpg'), false); assert.doesNotMatch((await s.outils.appeler('terrain', {}, 'Essai')).texte, /z2\b/); await s.terrain.rafraichir(); assert.ok([...s.terrain.fichiers.values()].some(f => f.dedans), 'toujours lisible après une relecture du dossier'); });
    await essai('« déballe tout » le sort à côté, avec sa marque d’Internet ; « annule » le jette', async () => {
      await o.dire('déballe tout'); await o.attendre(e => /C’est déballé dans « papiers »/.test(e.dit), 'le déballage'); assert.deepEqual(readdirSync(join(V, 'papiers')).sort(), ['Photos', 'Voiture']); assert.ok(readFileSync(join(V, 'papiers/Photos/Neige.jpg')).equals(readFileSync(join(D, 'Photos/Neige.jpg')))); assert.match(execFileSync('/usr/bin/xattr', ['-p', 'com.apple.quarantine', join(V, 'papiers/Photos/Neige.jpg')]).toString(), /Essai/);
      await o.dire('déballe tout'); await o.attendre(e => /« papiers 2 »/.test(e.dit), 'rien n’est écrasé'); await o.dire('annule'); await o.attendre(e => /à la corbeille. Le ZIP n’a pas bougé/.test(e.dit), 'annuler'); assert.equal(existsSync(join(V, 'papiers 2')), false); assert.equal(existsSync(join(V, 'papiers')), true); assert.ok(readdirSync(join(tmp, 'corbeille')).some(x => /papiers 2/.test(x))); assert.ok(existsSync(join(V, 'papiers.zip')));
      await dodo(900); assert.deepEqual(await n.js(`[...eclaireur.toile.feuilles.values()].filter(s => ![s.x, s.y, s.w].every(Number.isFinite) || !eclaireur.toile.pieces.has(s.f.piece)).map(s => s.f.r)`), [], 'aucune feuille fantôme');
    });
    await essai('un long ZIP se lit page par page', async () => { await o.dire('montre douze'); await o.attendre(async () => (await liste()).length === 8, 'huit lignes'); await o.dire('la suite'); await o.attendre(async e => (await liste())[0]?.startsWith('9 ') && /9 à 12 sur 12/.test(e.dit), 'la suite'); await o.dire('le 11'); await ouvert(/note 11/); });
    await essai('application, mot de passe, ZIP cassé : c’est dit simplement', async () => { for (const [t, r] of [['montre logiciel', /contient une application/], ['montre secret', /protégé par un mot de passe/], ['montre casse', /ce ZIP est abîmé/]]) { await o.dire(t); await o.attendre(e => r.test(e.dit), t); } await o.dire('montre secret'); await o.attendre(async () => (await liste()).length === 1, 'la liste du ZIP protégé'); await o.dire('le 1'); await o.attendre(e => /^Ce ZIP est protégé/.test(e.dit), 'le refus'); });
    await essai('un ZIP piégé ne sort rien de son dossier', async () => {
      for (const z of ['piege', 'raccourci']) { await o.dire('montre ' + z); await o.attendre(async e => (await liste()).length > 0 && e.dit.includes('dedans'), z); await o.dire('déballe tout'); await o.attendre(e => /Par prudence/.test(e.dit), 'le refus de ' + z); assert.equal(existsSync(join(V, z)), false); } assert.equal(existsSync(join(D, 'dehors.txt')) || existsSync(join(tmp, 'dehors.txt')), false);
      await o.dire('montre menteur'); await o.attendre(async e => (await liste()).length === 1, 'menteur'); await o.dire('le 1'); await o.attendre(e => /abîmé/.test(e.dit), 'la taille annoncée est tenue');
    });
    await essai('un fichier inconnu : il le dit, et dit quoi faire', async () => { for (const [t, f, r] of [['montre maquette', /maquette/, /Je ne sais pas lire ce fichier\. Dis « ouvre en vrai »/], ['montre collection', /rar/, /Je ne sais pas ouvrir cette archive/], ['montre pilote', /pkg/, /C’est un installateur/]]) { await o.dire(t); await ouvert(f); await o.attendre(e => r.test(e.dit), t); } await dodo(900); await o.photo('zip-inconnu'); });
    n.erreurs.splice(0, Infinity, ...n.erreurs.filter(x => !/api\/(?:zip|dedans)/.test(x))); // un ZIP cassé répond « erreur » : c'est attendu
  }),
};

const voulues = process.argv[2] ? [process.argv[2]] : Object.keys(PARTIES); if (!voulues.every(v => PARTIES[v])) { console.log(`Parties : ${Object.keys(PARTIES).join(', ')}`); process.exit(2); }
await Promise.all(voulues.map(v => PARTIES[v]())); console.log(rates ? `${rates} essai(s) raté(s)` : 'tout est bon'); process.exit(rates ? 1 : 0);
