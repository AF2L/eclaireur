// Les phrases enregistrées qui servent d'humain aux essais : fabriquées une fois sur ce Mac (essais/sons.py), gardées dans donnees/sons.noindex.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ICI = dirname(fileURLToPath(import.meta.url)), OU = join(ICI, '../donnees/sons.noindex'); // ce nom les cache à Spotlight : un essai ne doit pas se retrouver dans les recherches de l'humain
export const son = (voix, phrase) => join(OU, `${voix}-${phrase.normalize('NFD').replace(/\W/g, '')}.wav`);
/** Fabrique celles qui manquent. Liste : [[voix, phrase], …] */
export function sons(liste) {
  mkdirSync(OU, { recursive: true }); const l = liste.map(([v, p]) => [v, p + (/^Est-ce/.test(p) ? ' ?' : '.'), son(v, p)]).filter(x => !existsSync(x[2]));
  if (l.length) execFileSync(process.env.ECLAIREUR_VOIX || join(homedir(), '.local/share/eclaireur/voix/bin/python'), ['-I', join(ICI, 'sons.py')], { input: JSON.stringify(l), stdio: ['pipe', 'ignore', 'ignore'] });
}
