// Trang duyệt đề chạy trên máy (docs/v3/03-content-pipeline.md, bước 4).
// Chạy: node tools/exam-review/server.mjs  rồi mở http://localhost:4317
// Ghi kết quả duyệt thẳng vào content/exams/<đề>/paper.json (trường item.review).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { flagsFor } from '../exam-check/flags.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../public/exams');
const PORT = Number(process.env.PORT ?? 4317);
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8', '.ogg': 'audio/ogg', '.jpg': 'image/jpeg', '.png': 'image/png' };

/** Đường dẫn an toàn bên trong thư mục đề; null nếu cố thoát ra ngoài */
function inside(rel) {
  const p = path.resolve(ROOT, rel);
  return p === ROOT || p.startsWith(ROOT + path.sep) ? p : null;
}

function listPapers() {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name === 'paper.json') out.push(path.relative(ROOT, path.dirname(p)).replaceAll('\\', '/'));
    }
  };
  if (fs.existsSync(ROOT)) walk(ROOT);
  return out;
}

const send = (res, code, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  try {
    if (req.method === 'GET' && url.pathname === '/') return send(res, 200, fs.readFileSync(path.join(HERE, 'index.html')), TYPES['.html']);
    if (req.method === 'GET' && url.pathname === '/api/papers') return send(res, 200, listPapers());
    if (req.method === 'GET' && url.pathname === '/api/paper') {
      const p = inside(path.join(url.searchParams.get('p') ?? '', 'paper.json'));
      if (!p || !fs.existsSync(p)) return send(res, 404, { error: 'không có đề' });
      return send(res, 200, fs.readFileSync(p, 'utf8'));
    }
    if (req.method === 'GET' && url.pathname === '/api/flags') {
      const rel = url.searchParams.get('p') ?? '';
      const p = inside(path.join(rel, 'paper.json'));
      if (!p || !fs.existsSync(p)) return send(res, 404, { error: 'không có đề' });
      return send(res, 200, flagsFor(rel, JSON.parse(fs.readFileSync(p, 'utf8'))));
    }
    if (req.method === 'GET' && url.pathname.startsWith('/content/')) {
      const p = inside(decodeURIComponent(url.pathname.slice('/content/'.length)));
      if (!p || !fs.existsSync(p) || !fs.statSync(p).isFile()) return send(res, 404, 'not found', 'text/plain');
      const data = fs.readFileSync(p);
      const type = TYPES[path.extname(p)] ?? 'application/octet-stream';
      // Trình duyệt cần tải từng đoạn (Range) để biết độ dài tệp Ogg và tua được
      const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
      if (range) {
        const start = range[1] ? Number(range[1]) : Math.max(0, data.length - Number(range[2]));
        const end = range[1] && range[2] ? Math.min(Number(range[2]), data.length - 1) : data.length - 1;
        if (start > end || start >= data.length) {
          res.writeHead(416, { 'Content-Range': `bytes */${data.length}` });
          return res.end();
        }
        res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${data.length}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, 'Cache-Control': 'no-store' });
        return res.end(data.subarray(start, end + 1));
      }
      res.writeHead(200, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': data.length, 'Cache-Control': 'no-store' });
      return res.end(data);
    }
    if (req.method === 'POST' && url.pathname === '/api/review') {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        try {
          const { p, itemId, status, note, seconds } = JSON.parse(raw);
          if (!['approved', 'needs-fix', 'rejected'].includes(status)) return send(res, 400, { error: 'trạng thái lạ' });
          const file = inside(path.join(p, 'paper.json'));
          if (!file || !fs.existsSync(file)) return send(res, 404, { error: 'không có đề' });
          const paper = JSON.parse(fs.readFileSync(file, 'utf8'));
          const item = paper.sections.flatMap((s) => s.parts.flatMap((pt) => pt.groups.flatMap((g) => g.items))).find((it) => it.id === itemId);
          if (!item) return send(res, 404, { error: 'không có câu' });
          item.review = { status, at: new Date().toISOString(), seconds: Math.max(0, Math.round(Number(seconds) || 0)), ...(note ? { note: String(note).slice(0, 2000) } : {}) };
          fs.writeFileSync(file, JSON.stringify(paper, null, 2) + '\n');
          send(res, 200, { ok: true, review: item.review });
        } catch (e) {
          send(res, 400, { error: String(e) });
        }
      });
      return;
    }
    send(res, 404, 'not found', 'text/plain');
  } catch (e) {
    send(res, 500, { error: String(e) });
  }
});

// Chỉ nghe trên máy này
server.listen(PORT, '127.0.0.1', () => console.log(`Trang duyệt đề: http://localhost:${PORT}`));
