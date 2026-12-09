import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const PRUNE_TARGETS = [
  'out/tu-dien',
  'out/tu-vung',
  'out/tro-choi',
  'out/chuong-trinh',
  'out/sitemap.xml',
  'out/sw.js',
];

let prunedCount = 0;

for (const relPath of PRUNE_TARGETS) {
  const absPath = path.join(ROOT_DIR, relPath);
  if (fs.existsSync(absPath)) {
    fs.rmSync(absPath, { recursive: true, force: true });
    console.log(`[prune-tauri-out] Pruned ${relPath}`);
    prunedCount++;
  } else {
    console.log(`[prune-tauri-out] Skipped ${relPath} (not found)`);
  }
}

console.log(`[prune-tauri-out] Done. Pruned ${prunedCount}/${PRUNE_TARGETS.length} paths.`);
