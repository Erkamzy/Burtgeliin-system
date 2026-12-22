// Зөвхөн хөгжүүлэлтэд: Supabase-ийн /rest/v1/rpc-г орлож, dist хавтсыг үзүүлнэ.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const root = path.resolve(process.argv[2] ?? 'dist');
const types = { '.html': 'text/html', '.js': 'text/javascript' };

async function rpc(fn, req, res) {
  let raw = '';
  for await (const d of req) raw += d;
  const args = JSON.parse(raw || '{}');
  const keys = Object.keys(args).filter((x) => /^[a-z_]+$/.test(x));
  const values = keys.map((x) => (args[x] && typeof args[x] === 'object' ? JSON.stringify(args[x]) : args[x]));
  const c = await db.connect();
  try {
    await c.query('set role anon');
    const r = await c.query(`select ${fn}(${keys.map((x, i) => `${x} => $${i + 1}`)}) v`, values);
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(r.rows[0].v));
  } catch (e) {
    res.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ message: e.message }));
  } finally {
    await c.query('reset role');
    c.release();
  }
}

http.createServer((req, res) => {
  const m = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(req.url);
  if (m) return rpc(m[1], req, res);
  const f = path.join(root, req.url === '/' ? 'index.html' : decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(root) || !fs.existsSync(f)) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] ?? 'application/octet-stream' }).end(fs.readFileSync(f));
}).listen(8090, () => console.log('http://localhost:8090'));
