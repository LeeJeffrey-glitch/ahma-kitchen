// Minimal static server that mimics the Cloudflare Pages behaviour this site
// relies on: _redirects (exact paths), _headers (exact + splat), directory
// trailing-slash redirects, index.html and 404.html. Used for tests and for
// previewing the site locally (npm run serve).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json' };

function parseRedirects() {
  const f = path.join(ROOT, '_redirects');
  if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => {
    const [from, to, code = '302'] = l.split(/\s+/);
    return { from, to, code: Number(code) };
  });
}

function parseHeaders() {
  const f = path.join(ROOT, '_headers');
  if (!fs.existsSync(f)) return [];
  const rules = [];
  let cur = null;
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) { cur = { pattern: line.trim(), headers: {} }; rules.push(cur); continue; }
    const i = line.indexOf(':');
    cur.headers[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return rules;
}

const match = (pattern, p) => {
  const re = new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`);
  return re.test(p);
};

export function start(port = 0) {
  const redirects = parseRedirects();
  const headerRules = parseHeaders();
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    let p = decodeURIComponent(url.pathname);
    for (const rule of headerRules) if (match(rule.pattern, p)) for (const [k, v] of Object.entries(rule.headers)) res.setHeader(k, v);
    const r = redirects.find((x) => x.from === p);
    if (r) { res.writeHead(r.code, { Location: r.to }); return res.end(); }
    let file = path.join(ROOT, p);
    if (!file.startsWith(ROOT)) { res.writeHead(400); return res.end(); }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      if (!p.endsWith('/')) { res.writeHead(308, { Location: `${p}/` }); return res.end(); }
      file = path.join(file, 'index.html');
    }
    if (!fs.existsSync(file) || path.basename(file).startsWith('_')) {
      res.writeHead(404, { 'Content-Type': TYPES['.html'] });
      return res.end(fs.readFileSync(path.join(ROOT, '404.html')));
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 8788);
  start(port).then(() => {
    const base = `http://localhost:${port}`;
    console.log(`Ah Ma Chi Mian running locally\n  V2 Modern Heritage:           ${base}/v2/\n  V1 Interactive Noodle Wheel:  ${base}/v1/\nPress Ctrl+C to stop.`);
  });
}
