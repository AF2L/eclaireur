// Compile et lance essais/porte/main.swift : la mise en sourdine du bruit, sans micro ni fenêtre. Environ dix secondes.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const B = join(dirname(fileURLToPath(import.meta.url)), '..'), d = mkdtempSync(join(tmpdir(), 'ecl-porte-')); let code = 1;
try { execFileSync('/usr/bin/xcrun', ['swiftc', '-O', join(B, 'app/Porte.swift'), join(B, 'essais/porte/main.swift'), '-o', join(d, 'porte')], { stdio: ['ignore', 'inherit', 'inherit'] }); code = spawnSync(join(d, 'porte'), { stdio: 'inherit' }).status ?? 1; } finally { rmSync(d, { recursive: true, force: true }); }
process.exit(code);
