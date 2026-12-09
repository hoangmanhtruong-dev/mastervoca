#!/usr/bin/env node
/**
 * tools/validate-dataset.mjs
 *
 * Kiểm định toàn bộ dataset 2 Band (0–3.0 & 3.5–4.5) và 3 file JSON trong public/data/:
 *   - 100% coverage wordId (0 thiếu, 0 thừa, 0 trùng)
 *   - 100% sentenceBuilder.chunks khớp sentence (bỏ dấu câu cuối) & 3–9 chips
 *   - 100% visualCue.imageUrl trỏ tới file có thật trong public/
 *   - 100% wordWeb.relatedIds trỏ tới wordId có thật
 *   - 100% mnemonic.soundBridge & visualStory đầy đủ, không chứa nội dung nhạy cảm
 *   - 100% roots-index.json hợp lệ, không trùng ID, mọi wordId đều có thật trong 2 Band
 *
 * Chạy: node tools/validate-dataset.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const Module = require('node:module');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const tsModuleCache = new Map();

function loadTsModule(filePath) {
  const abs = path.resolve(filePath);
  if (tsModuleCache.has(abs)) return tsModuleCache.get(abs);

  const src = fs.readFileSync(abs, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: abs,
  }).outputText;

  const mod = new Module(abs, null);
  mod.filename = abs;
  mod.paths = Module._nodeModulePaths(path.dirname(abs));
  tsModuleCache.set(abs, mod.exports);

  const origRequire = mod.require.bind(mod);
  mod.require = (id) => {
    let target = id;
    if (id.startsWith('@/')) {
      target = path.resolve(ROOT_DIR, 'src', id.slice(2));
    } else if (id.startsWith('.')) {
      target = path.resolve(path.dirname(abs), id);
    } else {
      return origRequire(id);
    }

    if (fs.existsSync(`${target}.ts`)) return loadTsModule(`${target}.ts`);
    if (fs.existsSync(path.join(target, 'index.ts'))) return loadTsModule(path.join(target, 'index.ts'));
    if (fs.existsSync(target) && target.endsWith('.ts')) return loadTsModule(target);
    return origRequire(id);
  };

  mod._compile(transpiled, abs);
  tsModuleCache.set(abs, mod.exports);
  return mod.exports;
}

const VALID_ORIGINS = new Set(['Latin', 'Greek', 'Old English', 'French']);
const UNSAFE_WORDS_RE = /\b(porn|sex|drug|cocaine|heroin|suicide|murder|kill yourself|fuck|shit|bitch)\b/i;

function main() {
  const errors = [];
  const fail = (msg) => errors.push(msg);

  // 1. Tải dữ liệu nguồn 2 Band
  const { VOCABULARY_TOPICS } = loadTsModule(path.join(ROOT_DIR, 'src/data/vocabData.ts'));
  const allWords = VOCABULARY_TOPICS.flatMap((t) => t.words);
  const allIdSet = new Set();

  for (const w of allWords) {
    if (allIdSet.has(w.id)) {
      fail(`Trùng wordId trong vocabData: ${w.id}`);
    }
    allIdSet.add(w.id);

    if (!w.vietnamese || !w.vietnamese.trim()) fail(`Thiếu nghĩa tiếng Việt: ${w.id}`);
    if (!w.ipa || !w.ipa.trim().startsWith('/')) fail(`IPA không hợp lệ ở ${w.id}: ${w.ipa}`);
    if (!w.example || !w.example.trim()) fail(`Thiếu câu ví dụ: ${w.id}`);
    if (!w.exampleVi || !w.exampleVi.trim()) fail(`Thiếu dịch câu ví dụ: ${w.id}`);
  }

  const band0Words = allWords.filter((w) => w.band === '0-3.0');
  const band35Words = allWords.filter((w) => w.band === '3.5-5.0');

  // 2. Đọc 3 file JSON
  const dataDir = path.join(ROOT_DIR, 'public/data');
  const band0Json = JSON.parse(fs.readFileSync(path.join(dataDir, 'enrichment-band-0.json'), 'utf8'));
  const band35Json = JSON.parse(fs.readFileSync(path.join(dataDir, 'enrichment-band-35.json'), 'utf8'));
  const rootsJson = JSON.parse(fs.readFileSync(path.join(dataDir, 'roots-index.json'), 'utf8'));

  // 3. Kiểm tra 100% coverage & từng bản ghi Enrichment
  let band35CuratedCount = 0;
  let band35RichWebCount = 0;

  function validateBand(label, words, jsonMap, requireCurated = false) {
    const expectedIds = new Set(words.map((w) => w.id));
    const actualIds = new Set(Object.keys(jsonMap));

    for (const id of expectedIds) {
      if (!actualIds.has(id)) fail(`[${label}] Thiếu enrichment cho wordId: ${id}`);
    }
    for (const id of actualIds) {
      if (!expectedIds.has(id)) fail(`[${label}] Thừa wordId không thuộc band: ${id}`);
    }

    for (const [id, rec] of Object.entries(jsonMap)) {
      if (!rec || typeof rec !== 'object') {
        fail(`[${label}] Bản ghi không hợp lệ: ${id}`);
        continue;
      }
      if (rec.wordId !== id) {
        fail(`[${label}] wordId không khớp key: key=${id}, rec.wordId=${rec.wordId}`);
      }

      // visualCue
      if (!rec.visualCue || typeof rec.visualCue.emoji !== 'string' || !rec.visualCue.emoji.trim()) {
        fail(`[${label}] Thiếu visualCue.emoji ở ${id}`);
      }
      if (rec.visualCue?.imageUrl) {
        const rel = rec.visualCue.imageUrl.replace(/^\/+/, '');
        const imgAbs = path.join(ROOT_DIR, 'public', rel);
        if (!fs.existsSync(imgAbs)) {
          fail(`[${label}] visualCue.imageUrl không tồn tại trên đĩa: ${id} -> ${rec.visualCue.imageUrl}`);
        }
      }

      // sentenceBuilder
      const sb = rec.sentenceBuilder;
      if (!sb || !sb.sentence || !sb.vi || !Array.isArray(sb.chunks)) {
        fail(`[${label}] Thiếu sentenceBuilder hợp lệ ở ${id}`);
      } else {
        if (sb.chunks.length < 3 || sb.chunks.length > 9) {
          fail(`[${label}] sentenceBuilder.chunks ngoài khoảng 3..9 (${sb.chunks.length}) ở ${id}`);
        }
        const expectedCore = sb.sentence.trim().replace(/[.!?]+$/, '').trim();
        const joined = sb.chunks.join(' ').trim();
        if (joined !== expectedCore) {
          fail(`[${label}] chunks.join(' ') không khớp sentence ở ${id}: "${joined}" !== "${expectedCore}"`);
        }
      }

      // wordWeb
      if (!rec.wordWeb || !Array.isArray(rec.wordWeb.relatedIds) || rec.wordWeb.relatedIds.length < 3) {
        fail(`[${label}] wordWeb.relatedIds phải có ít nhất 3 ID ở ${id}`);
      } else {
        for (const relId of rec.wordWeb.relatedIds) {
          if (relId === id) fail(`[${label}] relatedIds chứa chính nó ở ${id}`);
          if (!allIdSet.has(relId)) fail(`[${label}] relatedId không tồn tại: ${id} -> ${relId}`);
        }
      }

      // mnemonic
      if (!rec.mnemonic || !rec.mnemonic.soundBridge?.trim() || !rec.mnemonic.visualStory?.trim()) {
        fail(`[${label}] Thiếu mnemonic ở ${id}`);
      } else {
        const combined = `${rec.mnemonic.soundBridge} ${rec.mnemonic.visualStory} ${sb?.sentence || ''}`;
        if (UNSAFE_WORDS_RE.test(combined)) {
          fail(`[${label}] Phát hiện từ nhạy cảm ở ${id}`);
        }
        if (requireCurated) {
          if (rec.mnemonic.curated === true) {
            band35CuratedCount++;
          } else {
            fail(`[${label}] Thiếu cờ curated: true cho mnemonic ở ${id}`);
          }
          const webRichGroups = [
            rec.wordWeb?.synonyms?.length,
            rec.wordWeb?.antonyms?.length,
            rec.wordWeb?.wordFamily?.length,
            rec.wordWeb?.collocations?.length,
          ].filter((n) => (n ?? 0) > 0).length;
          if (webRichGroups >= 2) {
            band35RichWebCount++;
          } else {
            fail(`[${label}] wordWeb cần tối thiểu 2 nhóm liên kết học thuật ở ${id}`);
          }
        }
      }

      // etymology (optional)
      if (rec.etymology) {
        if (!rec.etymology.root?.trim() || !VALID_ORIGINS.has(rec.etymology.origin) || !rec.etymology.rootMeaning?.trim() || !rec.etymology.breakdown?.trim()) {
          fail(`[${label}] etymology không hợp lệ ở ${id}`);
        }
      }
    }
  }

  validateBand('band-0', band0Words, band0Json, false);
  validateBand('band-35', band35Words, band35Json, true);

  // Kiểm tra không trùng key giữa 2 file JSON
  for (const id of Object.keys(band0Json)) {
    if (Object.prototype.hasOwnProperty.call(band35Json, id)) {
      fail(`Trùng wordId giữa enrichment-band-0.json và enrichment-band-35.json: ${id}`);
    }
  }

  // 4. Kiểm tra roots-index.json
  if (!Array.isArray(rootsJson) || rootsJson.length < 45) {
    fail(`roots-index.json phải là mảng có ít nhất 45 gốc từ, hiện có: ${Array.isArray(rootsJson) ? rootsJson.length : 'invalid'}`);
  } else {
    const rootIds = new Set();
    for (const r of rootsJson) {
      if (!r.id || rootIds.has(r.id)) {
        fail(`roots-index.json trùng hoặc thiếu id: ${r.id}`);
      }
      rootIds.add(r.id);

      if (!r.root?.trim() || !VALID_ORIGINS.has(r.origin) || !r.meaningVi?.trim() || !r.description?.trim()) {
        fail(`roots-index.json mục không đầy đủ: ${r.id}`);
      }
      if (!Array.isArray(r.wordIds) || r.wordIds.length === 0) {
        fail(`roots-index.json gốc "${r.id}" không có wordId nào`);
      } else {
        const seen = new Set();
        for (const wid of r.wordIds) {
          if (seen.has(wid)) fail(`roots-index.json gốc "${r.id}" lặp wordId: ${wid}`);
          seen.add(wid);
          if (!allIdSet.has(wid)) {
            fail(`roots-index.json gốc "${r.id}" trỏ tới wordId không tồn tại: ${wid}`);
          }
        }
      }
    }
  }

  if (errors.length > 0) {
    console.error(`❌ Kiểm định thất bại với ${errors.length} lỗi:`);
    for (const err of errors.slice(0, 30)) {
      console.error(`   - ${err}`);
    }
    if (errors.length > 30) {
      console.error(`   ... và ${errors.length - 30} lỗi khác.`);
    }
    process.exit(1);
  }

  const totalRootsWords = new Set(rootsJson.flatMap((r) => r.wordIds)).size;
  console.log('✅ Kiểm định Dataset Pha 3 PASS 100%!');
  console.log(`   - Tổng từ kiểm định : ${allWords.length} (Band 0-3.0: ${band0Words.length}, Band 3.5-5.0: ${band35Words.length})`);
  console.log(`   - Coverage JSON     : 100% (0 thiếu, 0 thừa, 0 trùng ID)`);
  console.log(`   - Band 3.5 Curated  : ${band35CuratedCount}/${band35Words.length} (100% Keyword Method), ${band35RichWebCount}/${band35Words.length} (100% Word Web chuẩn hóa)`);
  console.log(`   - SentenceBuilder   : 100% chunks khớp sentence gốc (3–9 chips)`);
  console.log(`   - Roots Index       : ${rootsJson.length} gốc từ hợp lệ, phủ ${totalRootsWords} từ thật trong 2 Band`);
  process.exit(0);
}

main();
