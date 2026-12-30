// Pont vers le lecteur Swift : un seul programme reste ouvert, on lui parle ligne par ligne.
import { spawn, execFile } from 'node:child_process';
import { createInterface } from 'node:readline';
import { promisify } from 'node:util';

const executer = promisify(execFile);

export class Lecteur {
  constructor(programme, corbeille) { this.programme = programme; this.corbeille = corbeille; this.n = 0; this.attente = new Map(); }
  demarrer() {
    if (this.p) return;
    this.p = spawn(this.programme, [], { stdio: ['pipe', 'pipe', 'ignore'] });
    createInterface({ input: this.p.stdout }).on('line', l => {
      let r; try { r = JSON.parse(l); } catch { return; }
      const a = this.attente.get(r.id); if (!a) return; if (r.avance) return a.avance?.(r.avance); // un long travail dit où il en est
      this.attente.delete(r.id); r.ok ? a.ok(r) : a.ko(Object.assign(new Error(r.erreur), { code: r.code }));
    });
    const fin = () => { this.p = null; for (const a of this.attente.values()) a.ko(new Error('le lecteur s’est arrêté')); this.attente.clear(); };
    this.p.on('exit', fin); this.p.on('error', fin); this.p.stdin.on('error', () => {});
  }
  demander(quoi, d = {}, avance = null) {
    if (this.ferme) return Promise.reject(new Error('Éclaireur se ferme'));
    this.demarrer();
    const id = ++this.n;
    const p = new Promise((ok, ko) => { this.attente.set(id, { ok, ko, avance }); this.p.stdin.write(JSON.stringify({ ...d, id, quoi }) + '\n'); });
    p.arreter = () => { if (this.attente.has(id)) this.p?.stdin.write(JSON.stringify({ quoi: 'arreter', id: 0, vise: id }) + '\n'); }; return p;
  }
  /** Pendant les essais, « corbeille » est un faux dossier : la vraie n'est jamais touchée. */
  jeter(f) { return this.demander('jeter', this.corbeille ? { f, corbeille: this.corbeille } : { f }); }
  arreter() { this.ferme = true; this.p?.kill(); }
}

const entites = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const texteXML = s => s.replace(/<[^>]+>/g, '').replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (_, h, d, n) => h ? String.fromCodePoint(parseInt(h, 16)) : d ? String.fromCodePoint(+d) : entites[n] ?? '');

async function morceau(f, nom) {
  try { return (await executer('/usr/bin/unzip', ['-p', f, nom], { maxBuffer: 80e6 })).stdout; } catch { return ''; }
}

const LIGNES = 20000, COLONNES = 40;
/** Un vieux tableau Windows n'est pas en UTF-8 : sans ça, « électricité » devient introuvable. */
export function decoder(b) {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b); if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
}
const attribut = (s, n) => s.match(new RegExp(`(?:^|\\s)${n}="([^"]*)"`))?.[1];
/** Toutes les feuilles d'un classeur Excel, en lignes de texte, et ce qui n'a pas pu être pris. */
export async function lireExcel(f) {
  const [partages, styles, classeur, liens] = await Promise.all(['xl/sharedStrings.xml', 'xl/styles.xml', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels'].map(n => morceau(f, n)));
  const cibles = new Map([...liens.matchAll(/<Relationship\s[^>]*>/g)].map(m => [attribut(m[0], 'Id'), attribut(m[0], 'Target')])), avis = [], feuilles = [];
  const liste = [...classeur.matchAll(/<(?:\w+:)?sheet\s[^>]*>/g)].map(m => { const c = cibles.get(attribut(m[0], 'r:id')) ?? ''; return { nom: texteXML(attribut(m[0], 'name') ?? '') + (/state="(?:very)?hidden"/i.test(m[0]) ? ' (masquée)' : ''), ou: c.startsWith('/') ? c.slice(1) : 'xl/' + c }; });
  if (!liste.length) liste.push({ nom: 'Feuille 1', ou: 'xl/worksheets/sheet1.xml' });
  const mots = [...partages.matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => texteXML(m[1].replace(/<rPh[\s\S]*?<\/rPh>/g, '')));
  const perso = new Set([...styles.matchAll(/<numFmt [^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)].filter(m => /[dy]/i.test(m[2].replace(/\[[^\]]*\]|"[^"]*"|&quot;.*?&quot;/g, ''))).map(m => +m[1]));
  const formats = [...(styles.match(/<cellXfs[\s\S]*?<\/cellXfs>/)?.[0] ?? '').matchAll(/<xf [^>]*numFmtId="(\d+)"/g)].map(m => +m[1]);
  const estDate = s => { const n = formats[s]; return (n >= 14 && n <= 22) || perso.has(n); };
  let reste = LIGNES;
  for (const { nom, ou } of liste) {
  const feuille = /worksheets\//.test(ou) ? await morceau(f, ou) : ''; if (!feuille) { avis.push(`feuille « ${nom} » non lue`); continue; }
  const lignes = [];
  for (const l of feuille.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const cases = [];
    for (const c of l[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const lettres = c[1].match(/r="([A-Z]+)/)?.[1] ?? 'A', col = [...lettres].reduce((a, x) => a * 26 + x.charCodeAt(0) - 64, 0) - 1;
      const type = c[1].match(/t="(\w+)"/)?.[1], brut = c[2] ?? '', v = brut.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      let t = type === 's' ? mots[+v] ?? '' : type === 'inlineStr' ? texteXML(brut) : v === undefined ? '' : texteXML(v);
      if (!type && v !== undefined && estDate(+(c[1].match(/s="(\d+)"/)?.[1] ?? -1))) t = new Date(Date.UTC(1899, 11, 30) + +v * 864e5).toLocaleDateString('fr-FR', { timeZone: 'UTC' });
      else if ((!type || type === 'n') && v !== undefined && Number.isFinite(+v)) t = String(+(+v).toFixed(6)).replace('.', ',');
      if (col < COLONNES) cases[col] = t; else if (t) avis.trop = true;
    }
    lignes.push(Array.from({ length: cases.length }, (_, i) => cases[i] ?? ''));
    if (--reste <= 0) { avis.push(`lecture arrêtée à ${LIGNES} lignes, dans « ${nom} »`); break; }
  }
  feuilles.push({ nom, lignes }); if (reste <= 0) break;
  }
  if (!feuilles.length) throw new Error('classeur illisible');
  if (avis.trop) avis.push(`seules les ${COLONNES} premières colonnes sont lues`);
  return { feuilles, avis: avis.join(' ; ') };
}

export function lireCSV(texte) {
  const premiere = texte.split('\n', 1)[0], sep = [';', '\t', ','].map(s => [s, premiere.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const lignes = [[]]; let c = '', q = false, coupe = false;
  for (let i = 0; i < texte.length; i++) {
    const x = texte[i];
    if (q) { if (x === '"') { if (texte[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; }
    else if (x === '"') q = true;
    else if (x === sep) { lignes.at(-1).push(c); c = ''; }
    else if (x === '\n') { lignes.at(-1).push(c.replace(/\r$/, '')); c = ''; if (lignes.length >= LIGNES) { coupe = true; break; } lignes.push([]); }
    else c += x;
  }
  if (c || lignes.at(-1).length) lignes.at(-1).push(c); else lignes.pop();
  return { feuilles: [{ nom: '', lignes: lignes.map(l => l.slice(0, COLONNES)) }], avis: [coupe && `lecture arrêtée à ${LIGNES} lignes`, lignes.some(l => l.length > COLONNES) && `seules les ${COLONNES} premières colonnes sont lues`].filter(Boolean).join(' ; ') };
}
