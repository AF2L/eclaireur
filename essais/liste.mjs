// La liste d'essais donnée au premier utilisateur, jouée phrase par phrase au micro (de théâtre) sur une copie de demo/Essai, avec la voix d'Ana (volume à zéro).
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { demarrer } from '../moteur/serveur.mjs';
import { ouvrir, dodo, MICRO } from './pilote.mjs';
const BASE = join(dirname(fileURLToPath(import.meta.url)), '..'), tmp = realpathSync(mkdtempSync(join(tmpdir(), 'ecl-liste-'))), D = join(tmp, 'Essai'); mkdirSync(join(tmp, 'corbeille')); cpSync(join(BASE, 'demo/Rangement'), D, { recursive: true, preserveTimestamps: true }); cpSync(join(BASE, 'demo/Sortes/Divers'), join(D, 'Téléchargements'), { recursive: true, preserveTimestamps: true }); // comme demo/essai.sh
const s = await demarrer({ port: 0, dossier: D, donnees: join(tmp, 'd'), corbeille: join(tmp, 'corbeille') }); await s.terrain.pret(); const n = await ouvrir({ w: 1400, h: 860 });
await n.avant(MICRO); await n.aller(s.adresse); await dodo(900); await n.js('(eclaireur.voix.volume = 0, 1)');
const disque = () => readdirSync(D, { recursive: true }).map(String).filter(r => statSync(join(D, r), { throwIfNoEntry: false })?.isFile()).map(r => r.normalize('NFC')).filter(r => !r.endsWith('.DS_Store')).sort(), depart = disque(), jetes = () => readdirSync(join(tmp, 'corbeille')).length;
const vu = () => n.js(`({ dit: document.getElementById('dit').textContent, etat: document.getElementById('etat').textContent, bouton: document.getElementById('voix').textContent, micro: eclaireur.voix.active, ana: eclaireur.voix.sonore, vues: eclaireur.etat().vues, media: eclaireur.etat().media, type: eclaireur.etat().type, mode: eclaireur.etat().mode })`);
let rates = 0, avant; const dire = async t => { await dodo(1000); avant = await vu(); await n.js(`(souffler(${JSON.stringify(t)}), 1)`); };
const voir = async (c, quoi) => { let e; for (let i = 0; i < 400; i++) { e = await vu(); if (await c(e)) return e; await dodo(60); } throw new Error(`jamais vu : ${quoi}\n   ${JSON.stringify(e)}`); };
const essai = async (nom, f) => { try { await f(); console.log('✔ ' + nom); } catch (e) { rates++; console.log(`✖ ${nom}\n   ${e.message}`); } };
const phrases = async l => { for (const [t, c] of l) { await dire(t); await voir(c, `« ${t} »`); } }, dit = r => e => r.test(e.dit);

await essai('1. le bouton allume le micro et Ana', async () => { const [x, y] = await n.js(`(() => { const r = document.getElementById('voix').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`); await n.clic(x, y); await voir(e => e.micro && e.ana && e.bouton === 'Couper micro et voix', 'les deux allumés'); });
await essai('2. « silence » fait taire Ana, « parle » la remet', () => phrases([['silence', e => e.micro && !e.ana], ['parle', e => e.micro && e.ana]]));
await essai('3. plusieurs factures : il demande laquelle, « le 2 » l’ouvre', () => phrases([['Anna montre la facture', dit(/J’en ai trouvé deux\. Lequel \?/)], ['le 2', e => /facture garage juillet/.test(e.vues[0]?.f)]]));
await essai('4. « plus grand », « descends », « montre tout »', () => phrases([['plus grand', e => e.vues[0]?.s > avant.vues[0].s * 1.2], ['descends', e => !!e.vues[0]], ['montre tout', e => !e.vues.length && /fichiers, 3 dossiers/.test(e.dit)]]));
await essai('5. la vidéo s’entend, « avance » saute dix secondes, « stop » l’arrête', () => phrases([['Anna montre vacances', e => e.media && !e.media.muet && !e.media.pause && e.media.t > .3], ['avance', e => e.media.t > avant.media.t + 8], ['stop', e => e.media.pause]]));
await essai('6. le ZIP montre ce qu’il contient, « le 1 » l’ouvre', () => phrases([['Anna montre papiers', dit(/quatre fichiers dedans/)], ['le 1', e => /assurance auto/.test(e.vues[0]?.f)]]));
await essai('7. « range mes fichiers » propose, et rien ne bouge sans réponse', async () => { await phrases([['montre tout', e => !e.vues.length], ['Anna range mes fichiers', dit(/^17 fichiers ont trouvé leur place\. Je range tout \?$/)]]); await dodo(4500); assert.deepEqual(disque(), depart); });
await essai('8. « montre le 3 », « reviens », « pas le 2 », « Ana, oui »', async () => { await phrases([['montre le 3', dit(/pour « Impôts »\. Je range ce paquet \?/)], ['reviens', dit(/Je range tout \?/)], ['pas le 2', dit(/Je range les autres \?/)], ['Anna oui', dit(/^15 fichiers rangés\..*Où je mets celui-ci \?/)]]); });
await essai('9. un par un : « Ana, le 1 », « Ana, annule », « passe », « Ana, corbeille », « Ana, dans Sport », « Ana, oui »', async () => { await phrases([['Anna le 1', dit(/^Rangé dans « .+ »\. Et celui-ci \?/)], ['Anna annule', dit(/^C’est remis comme avant/)], ['passe', dit(/^Je le laisse où il est/)], ['Anna corbeille', dit(/^C’est jeté/)], ['Anna dans Sport', dit(/pas de dossier « Sport »\. Je le crée \?/)], ['Anna oui', dit(/^Rangé dans « Sport »/)]]); assert.equal(jetes(), 1); assert.ok(disque().some(r => r.startsWith('Documents/Sport/'))); });
await essai('10. « j’ai fini », puis « Ana, annule » : tout est revenu', async () => { await phrases([['j’ai fini', dit(/^C’est fini\. 16 rangés, 1 à la corbeille/)], ['Anna annule', dit(/sont revenus à leur place/)]]); assert.deepEqual(disque(), depart); assert.equal(jetes(), 0); });
await essai('11. « coupe le micro » éteint les deux', () => phrases([['coupe le micro', e => !e.micro && !e.ana && e.bouton === 'Allumer micro et voix']]));
await essai('rien n’est parti à une IA, aucune erreur dans la page', () => { assert.equal(s.scene.boite.length, 0); assert.deepEqual(n.erreurs, []); });
await n.fermer(); await s.arreter(); rmSync(tmp, { recursive: true, force: true }); console.log(rates ? `\n${rates} raté(s)` : '\nTout est bon'); process.exit(rates ? 1 : 0);
