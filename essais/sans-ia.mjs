// Éclaireur seul, sans aucune IA branchée, comme chez quelqu'un qui l'ouvre pour la première fois : il s'ouvre sur les disques, et chaque phrase montre quelque chose.
// La vraie fenêtre, la vraie recherche de Spotlight, sur une fausse maison posée dans le projet et effacée à la fin.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { BASE, dodo, monter } from './faux-disque.mjs';
import { ouvrir } from './pilote.mjs';
import { PHRASES, AUTRES, BRUITS, GESTES } from './phrases-naturelles.mjs';

let rates = 0; const essai = async (nom, f) => { const t = Date.now(); try { const r = await f(); console.log(`✔ ${nom} (${((Date.now() - t) / 1000).toFixed(1)} s)${r ?? ''}`); } catch (e) { rates++; console.log(`✖ ${nom}\n   ${String(e.stack).split('\n').slice(0, 24).join('\n   ')}`); } };
const PAPIERS = { 'Documents/Administratif/CV Camille Martin.txt': 'Expérience et formation', 'Documents/Maison/Facture électricité mars.txt': 'Total payé 84 euros', 'Documents/Maison/Contrat de location.txt': 'Bail de l’appartement, loyer de 720 euros', 'Documents/Maison/Devis toiture.txt': 'Réfection complète', 'Documents/Administratif/Avis d’imposition.txt': 'Montant de l’impôt', 'Documents/Voiture/Attestation assurance.txt': 'Assurance de la voiture, valable un an', 'Documents/Voyages/Billet avion Lisbonne.txt': 'Départ à 9 h 40', 'Documents/Travail/Fiche de paie janvier.txt': 'Net à payer', 'Documents/Travail/Contrat de travail.txt': 'Durée indéterminée', 'Documents/Administratif/Carte d’identité.txt': 'Scan recto verso', 'Documents/Santé/Remboursements.txt': 'Votre mutuelle vous rembourse', 'Documents/Banque/Relevé banque mars.txt': 'Solde', 'Documents/Banque/Courrier banque.txt': 'Madame, Monsieur', 'Documents/Voiture/Facture Durand.txt': 'Vidange', 'Documents/Voiture/Réparation voiture.txt': 'Embrayage, 640 euros', 'Documents/Maison/Lettre résiliation box.txt': 'Je résilie', 'Downloads/Attestation CAF.txt': 'Quotient familial', 'Downloads/Bon de livraison.txt': 'Colis', 'Documents/Administratif/Diplôme licence.txt': 'Université', 'Documents/Maison/Notice lave-linge.txt': 'Programme coton', 'Documents/Maison/Devis plombier.txt': 'Fuite', 'Documents/Voyages/Billet train Noël.txt': 'Voiture 12', 'Documents/Cuisine/Devis cuisine.txt': 'Plan de travail', 'Documents/Santé/Facture dentiste.txt': 'Réglée', 'Documents/Santé/Carte sécu.txt': 'Numéro', 'Documents/Maison/Garantie frigo.txt': 'Deux ans', 'Documents/Impôts/Taxe foncière.txt': 'À payer avant octobre', 'Documents/Animaux/Reçu vétérinaire.txt': 'Vaccin', 'Documents/Travaux salle de bain/Carrelage.txt': 'Travaux', 'Documents/Enfants/École.txt': 'Cantine', 'Documents/Mariage Julie/Invités.txt': 'Liste', 'Documents/Association/Statuts.txt': 'Objet', 'Documents/Dupont/Notes.txt': 'Chantier', 'Pictures/Vacances/Plan.txt': 'Itinéraire', 'Desktop/À lire.txt': 'Bonjour' };
function semer(o) {
  for (const [n, t] of Object.entries(PAPIERS)) { mkdirSync(dirname(join(o.maison, n)), { recursive: true }); writeFileSync(join(o.maison, n), t + '\n'); }
  const demo = readdirSync(join(BASE, 'demo'), { recursive: true }).map(String), un = r => join(BASE, 'demo', demo.find(x => r.test(x))); ['Chien plage', 'Dîner', 'Jardin'].forEach(n => cpSync(un(/\.jpe?g$/i), join(o.maison, 'Pictures', n + '.jpg'))); cpSync(un(/\.pdf$/i), join(o.maison, 'Documents/Administratif/Passeport.pdf')); writeFileSync(join(o.maison, 'Movies/Anniversaire mamie.mov'), Buffer.alloc(3e6));
}
const disque = D => readdirSync(D, { recursive: true }).map(String).filter(r => !/\.DS_Store$/.test(r)).map(r => { const s = statSync(join(D, r)); return s.isFile() ? `${r} ${s.size} ${Math.floor(s.mtimeMs)}` : r; }).sort();
const compte = (r, ou) => +execFileSync('/usr/bin/mdfind', ['-onlyin', ou, '-count', r]).toString();

/** Les faux papiers, et Spotlight qui les découvre en une seconde ou deux. Sans lui, l'essai ne prouverait rien. */
async function preparer(o) {
  semer(o); await o.s.terrain.pret(); for (let i = 0; compte('kMDItemFSName == "*.txt"c', o.maison) < Object.keys(PAPIERS).length || !compte('kMDItemTextContent == "mutuelle*"cd', o.maison) || compte('kMDItemContentTypeTree == "public.image"', o.maison) < 3; i++) { if (i > 200) throw new Error('Spotlight n’a pas lu les faux papiers en 50 secondes'); await dodo(250); }
}
/** Une fenêtre, et de quoi lire l'écran comme le lirait une personne. */
async function ecran(o) {
  const n = await ouvrir({ w: 1440, h: 900 });
  const lire = () => n.js(`(() => { const vu = q => [...document.querySelectorAll(q)].filter(e => e.checkVisibility()).map(e => e.innerText.replace(/\\s+/g, ' ').trim()); return { lieu: document.getElementById('couleur').textContent, dit: document.getElementById('dit').textContent, etat: document.getElementById('etat').textContent, lignes: vu('#parcours li').slice(0, 8), tout: vu('#parcours li').length, surs: vu('#surs').join(' '), parcours: document.body.classList.contains('parcours') }; })()`);
  const ecrit = e => `${e.surs ? e.surs + ' | ' : ''}${e.lieu} | ${e.dit} | ${e.lignes.join(' | ')}`.normalize('NFC'), dire = p => n.js(`(async () => { document.getElementById('dit').textContent = ''; await eclaireur.entendre(${JSON.stringify(p)}); return 1; })()`);
  const voir = async (c, quoi, ms = 7000) => { const t = Date.now(); for (;;) { const e = await lire(); if (c(e)) return e; if (Date.now() - t > ms) throw new Error(`jamais vu : ${quoi}\nà l’écran : ${ecrit(e).slice(0, 420)}\nen petit : ${e.etat}`); await dodo(40); } };
  const debut = async () => { await o.p.agir({ faire: 'finir' }); await o.p.agir({ faire: 'commencer' }); await voir(e => e.lieu === 'Mon Mac' && /^Il te reste/.test(e.dit) && e.tout > 5, 'les disques'); };
  return { n, lire, ecrit, dire, voir, debut };
}

// Cent cinquante autres phrases, dans deux autres fenêtres en même temps : la bonne sorte de réponse, sans papier précis.
const SORTE = { disques: /^Mon Mac/, place: /^Mon Mac|libres|^Informations/, gros: /plus gros|Par taille|^Téléchargements/, aide: /Je t’entends/, bruit: /J’ai entendu|Je t’entends|rien trouvé|Rien avec/ }, REPONSE = /J’ai trouvé|Voici|rien trouvé|Rien |Tes derniers|une IA|^(?:Bureau|Documents|Téléchargements|Images|Vidéos) \|/;
const cote = Promise.all([0, 1].map(async k => {
  const o = await monter({ ou: join(BASE, 'essais'), dossier: true, accueil: true }); let n;
  try {
    await preparer(o); const E = await ecran(o), l = AUTRES.filter((_, i) => i % 2 === k), m = []; n = E.n; await n.aller(o.s.adresse); await E.voir(e => e.lieu === 'Mon Mac', 'les disques');
    await essai(`${l.length} autres phrases, écrites à l’aveugle (fenêtre ${k + 1})`, async () => { for (const [p, sorte] of l) { await E.debut(); await E.dire(p); try { await E.voir(e => (SORTE[sorte] ?? REPONSE).test(E.ecrit(e)) && !/^(?:Je cherche|$)/.test(sorte === 'disques' ? '-' : e.dit), sorte, 3000); } catch (e) { m.push(`${sorte} « ${p} » : ${e.message.split('\n')[1]}`); } } assert.deepEqual(n.erreurs, []); console.log(`   fenêtre ${k + 1} : ${l.length - m.length} sur ${l.length}`); for (const x of m) console.log('   ' + x.slice(0, 330)); assert.ok(m.length <= l.length * .06, `${m.length} ratées sur ${l.length}`); });
  } catch (e) { rates++; console.log(`✖ essai arrêté : ${e.stack}`); } finally { await n?.fermer(); await o.arreter(); }
}));

const o = await monter({ ou: join(BASE, 'essais'), dossier: true, accueil: true }); let n;
try {
  await preparer(o); const depart = disque(o.maison);
  const E = await ecran(o), { lire, ecrit, dire, voir, debut } = E; n = E.n;
  await n.aller(o.s.adresse);
  await essai('il s’ouvre sur les disques, sans rien dire ni toucher', async () => { const e = await voir(e => e.lieu === 'Mon Mac' && e.tout > 5, 'les disques'); assert.match(e.dit, /^Il te reste .+ sur .+\. .*Dis « Ana, mes factures »/); assert.ok(e.lignes.some(l => /libres sur/.test(l))); assert.doesNotMatch(ecrit(e), /Claude|ton IA/); });

  const manques = []; await essai(`${PHRASES.length} demandes dites comme on parle : chacune montre ce qu’il faut`, async () => {
    for (const [p, attendu] of PHRASES) { await debut(); const r = new RegExp(attendu); await dire(p); try { await voir(e => r.test(ecrit(e)) && !/^(?:Je cherche|Il te reste)/.test(e.dit) || /^\(?Mon Mac/.test(attendu) && e.lieu === 'Mon Mac' && e.tout > 5, attendu, 3000); } catch (e) { manques.push(`« ${p} » : ${e.message.split('\n').slice(0, 2).join(' ')}`); } }
    if (manques.length) throw new Error(`${manques.length} ratées\n${manques.join('\n')}`);
  });
  await essai('les mêmes, depuis le dossier ouvert, quand on a quitté les disques', async () => {
    const l = PHRASES.filter((_, i) => i % 6 === 0), m = []; for (const [p, attendu] of l) { await o.p.agir({ faire: 'finir' }); await voir(e => !e.parcours, 'le dossier'); await dire(p); try { await voir(e => e.surs || !/^(?:Je cherche|« |$)/.test(e.dit), 'une réponse', 6000); } catch (e) { m.push(`« ${p} » : ${e.message.split('\n').slice(0, 2).join(' ')}`); } } if (m.length) throw new Error(`${m.length} sur ${l.length} sans réponse\n${m.join('\n')}`);
  });
  await essai('ce qui n’est pas pour lui ne lance aucune recherche, mais se voit', async () => { for (const p of BRUITS) { await debut(); await dire(p); const e = await voir(e => /J’ai entendu|Je t’entends/.test(e.dit), p); assert.equal(e.lieu, 'Mon Mac', p); assert.equal(o.etape(), 'disques', p); } });
  await essai('un geste demandé en l’air ne touche à rien, et il dit pourquoi', async () => { for (const p of GESTES) { await debut(); await dire(p); await voir(e => !/^(?:Je cherche|$)/.test(e.dit), p); await dodo(150); assert.equal(o.p.question, null, p); assert.equal(o.p.travail ?? null, null, p); } assert.deepEqual(disque(o.maison), depart); });
  await essai('aucun disque branché : il le dit, au lieu de se taire', async () => { if (o.p.disques.some(d => d.genre !== 'mac')) return ' : un vrai disque est branché, essai passé'; await debut(); await dire('ouvre ma clé USB'); await voir(e => /Je ne vois que le disque du Mac/.test(e.dit), 'la réponse'); });
  await essai('rien trouvé : il le dit avec les mots entendus', async () => { await debut(); await dire('trouve moi le zorglubix du quoxifrage'); await voir(e => /rien trouvé avec « zorglubix quoxifrage »/.test(e.dit), 'rien'); });
  await essai('un seul mot juste suffit, et il dit lequel', async () => { await debut(); await dire('retrouve la facture du quoxifrage'); await voir(e => /Rien avec « facture quoxifrage »\. Voici \d+ fichiers avec « facture »/.test(e.dit) && e.lignes.some(l => /Facture/.test(l)), 'les factures'); });
  await essai('une photo dont le nom ne dit rien : il montre toutes les photos, et le dit', async () => { await debut(); await dire('la photo du baptême de lucas à la mer'); await voir(e => /^Aucun nom de photo avec « baptême lucas mer »\. J’ai trouvé 3 photos/.test(e.dit) && e.lignes.some(l => /Chien plage/.test(l)), 'les photos'); await debut(); await dire('le dernier scan s’il te plaît'); await voir(e => /^Rien de récent avec « scan »|J’ai trouvé/.test(e.dit) && e.lignes.length, 'les derniers fichiers'); });
  await essai('le plus gros d’abord, puis tout revient par nom dans un dossier', async () => { await debut(); await dire('c’est quoi qui prend toute la place'); const e = await voir(e => /^Tes plus gros fichiers/.test(e.dit), 'les plus gros'); assert.match(e.lignes[0], /Anniversaire mamie/); await dire('ouvre Documents'); await voir(e => e.lieu === 'Documents', 'Documents'); assert.equal(o.p.choix.par, 'nom'); });
  await essai('une IA arrive après lui : elle ne lui prend pas l’écran', async () => { await debut(); await dire('ouvre Documents'); await voir(e => e.lieu === 'Documents', 'Documents'); await o.s.outils.appeler('terrain', {}, 'Claude'); assert.equal((await lire()).lieu, 'Documents'); });
  await essai('aucune phrase n’a été gardée pour une IA, aucune erreur dans la page, rien n’a bougé', async () => { assert.doesNotMatch(JSON.stringify(o.s.scene.boite), /facture|électricité|zorglub|maman/i); assert.deepEqual(n.erreurs.filter(e => !/^introuvable : .*\/api\/vignette\?.*v=3000000-/.test(e)), []); /* « Anniversaire mamie.mov » est un faux film, vide : selon la charge du Mac, il n'a pas d'aperçu, et l'écran montre alors sa feuille « MOV » */ assert.deepEqual(disque(o.maison), depart); });
} catch (e) { rates++; console.log(`✖ essai arrêté : ${e.stack}`); } finally { await n?.fermer(); await o.arreter(); }

await cote;

// Une IA branchée dès l'ouverture : l'écran lui laisse la place tant qu'on n'a rien demandé.
const q = await monter({ dossier: true, accueil: true }); let m;
try {
  await q.s.terrain.pret(); m = await ouvrir({ w: 1440, h: 900 }); await m.aller(q.s.adresse); const lire = () => m.js(`({ dit: document.getElementById('dit').textContent, parcours: document.body.classList.contains('parcours'), etat: document.getElementById('etat').textContent })`), voir = async (c, quoi) => { for (let i = 0; i < 150; i++) { const e = await lire(); if (c(e)) return e; await dodo(40); } throw new Error(`jamais vu : ${quoi} ${JSON.stringify(await lire())}`); };
  await essai('une IA se branche : l’écran quitte les disques et l’invite', async () => { await voir(e => e.parcours, 'les disques'); const r = await q.http('/ia/outil', { nom: 'terrain', args: {}, qui: 'Claude' }); assert.equal(r.status, 200, 'l’outil répond'); const oreille = q.http('/ia/outil', { nom: 'ecouter', args: { secondes: 20 }, qui: 'Claude' }); await voir(e => !e.parcours && /Demande à ton IA/.test(e.dit), 'l’accueil avec une IA'); await m.js(`(eclaireur.entendre('combien coûte tout ça au total mon cher'),1)`); const t = await (await oreille).json(); assert.match(JSON.stringify(t), /combien coûte tout ça/); });
} catch (e) { rates++; console.log(`✖ essai arrêté : ${e.stack}`); } finally { await m?.fermer(); await q.arreter(); }
process.exit(rates ? 1 : 0);
