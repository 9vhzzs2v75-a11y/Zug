// RegioDrive – PC-Server
// Startet das Spiel und den Mehrspieler-Server auf deinem PC. Braucht nur Node.js (ab Version 18), keine weiteren Pakete.
// Aufruf: node server.js   (Optionen: --port 8080  --no-browser)
'use strict';
const http = require('http'), crypto = require('crypto'), fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const arg = n => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
let PORT = +(arg('--port') || process.env.PORT || 8080);
const CLOUD = !!(process.env.RENDER || process.env.FLY_APP_NAME || process.env.RAILWAY_ENVIRONMENT || process.env.CLOUD);
const OPEN = !process.argv.includes('--no-browser') && !CLOUD;
const DIR = __dirname;
const rooms = new Map();
const SAVES = new Map(), SDIR = path.join(process.env.SAVE_DIR || __dirname, 'saves');
const EPOCH = '4';
try { fs.mkdirSync(SDIR, { recursive: true }); const ef = path.join(SDIR, 'epoch.txt'); let cur = ''; try { cur = fs.readFileSync(ef, 'utf8').trim(); } catch (e) {} if (cur !== EPOCH) { let n = 0; for (const f of fs.readdirSync(SDIR)) if (/^[a-z0-9]{10}\.txt$|^coop-.*\.json$|^g-.*\.json$/.test(f)) { try { fs.unlinkSync(path.join(SDIR, f)); n++; } catch (e) {} } fs.writeFileSync(ef, EPOCH); console.log('  Neustart (Epoche ' + EPOCH + '): ' + n + ' Spielstände gelöscht'); } } catch (e) { console.log('  Epoche-Prüfung fehlgeschlagen', e.message); }
const online = () => [...rooms.values()].reduce((a, r) => a + r.size, 0);

function lanUrls() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || [])
    if (a.family === 'IPv4' && !a.internal) out.push(`http://${a.address}:${PORT}`);
  return out;
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };
// Sicherheits-Header für jede Antwort
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/client https://unpkg.com https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; img-src 'self' data: blob: https://*.googleusercontent.com https://*.gstatic.com; font-src 'self' data:; connect-src 'self' ws: wss: https://accounts.google.com; frame-src https://accounts.google.com; media-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";
function secHead(res) { res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin'); res.setHeader('X-Frame-Options', 'SAMEORIGIN'); res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()'); res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups'); res.setHeader('Content-Security-Policy', CSP); if (CLOUD) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains'); }
// Nur diese Dateien werden ausgeliefert (keine Spielstände, kein Server-Code, keine Konfiguration)
const PUB = new Set(['/index.html', '/datenschutz.html', '/nutzungsbedingungen.html', '/impressum.html', '/manifest.json', '/icon-180.png', '/icon-192.png', '/icon-512.png', '/icon-1024.png', '/favicon.ico']);
const badOrigin = req => { const o = req.headers.origin; if (!o) return false; try { return new URL(o).host !== req.headers.host; } catch (e) { return true; } };
const srv = http.createServer((req, res) => {
  secHead(res);
  let u = '/';
  try { u = decodeURIComponent((req.url || '/').split('?')[0]); } catch (e) {}
  if (u === '/datenschutz' || u === '/nutzungsbedingungen') u = u + '.html';
  if (u === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok'); }
  if (u.startsWith('/api/') && req.method === 'POST' && badOrigin(req)) { res.writeHead(403, { 'content-type': 'application/json' }); return res.end('{"err":"Nicht erlaubt"}'); }
  if ((u === '/api/coop' || u === '/api/save') && req.method === 'POST' && rateHit(req)) { res.writeHead(429, { 'content-type': 'application/json' }); res.end('{"err":"Zu viele Anfragen, kurz warten."}'); return; }
  if (u === '/api/load' && rateHit(req, 120)) { res.writeHead(429, { 'content-type': 'application/json' }); return res.end('{}'); }
  if (u === '/api/save' && req.method === 'POST') {
    let body = ''; req.on('data', d => { body += d; if (body.length > 300000) req.destroy(); });
    req.on('end', () => { try { const j = JSON.parse(body); if (!/^[a-z0-9]{10}$/.test(j.k) || typeof j.d !== 'string' || !j.d.startsWith('BUS1:') || j.d.length > 250000) throw 0;
      SAVES.set(j.k, j.d); try { fs.mkdirSync(SDIR, { recursive: true }); fs.writeFileSync(path.join(SDIR, j.k + '.txt'), j.d); } catch (e) {}
      res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":1}'); } catch (e) { res.writeHead(400); res.end('{}'); } });
    return;
  }
  if ((u === '/api/gauth' || u === '/api/gsave' || u === '/api/gload') && req.method === 'POST') {
    if (rateHit(req)) { res.writeHead(429, { 'content-type': 'application/json' }); res.end('{"err":"Zu viele Anfragen, kurz warten."}'); return; }
    let body = ''; req.on('data', d => { body += d; if (body.length > 600000) req.destroy(); });
    req.on('end', async () => { let out; try { out = await gOp(u, JSON.parse(body)); } catch (e) { out = { err: 'Anmeldung fehlgeschlagen' }; }
      res.writeHead(out.err ? 400 : 200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(out)); });
    return;
  }
  if (u === '/api/coop' && req.method === 'POST') {
    let body = ''; req.on('data', d => { body += d; if (body.length > 8000) req.destroy(); });
    req.on('end', () => { let out; try { out = coopOp(JSON.parse(body)); } catch (e) { out = { err: 'Ungültige Anfrage' }; }
      res.writeHead(out.err ? 400 : 200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(out)); });
    return;
  }
  if (u === '/api/load') {
    const k = String(new URL(req.url, 'http://x').searchParams.get('k') || '');
    let d = /^[a-z0-9]{10}$/.test(k) ? SAVES.get(k) : null;
    if (!d && /^[a-z0-9]{10}$/.test(k)) try { d = fs.readFileSync(path.join(SDIR, k + '.txt'), 'utf8'); } catch (e) {}
    if (!d) { res.writeHead(404, { 'content-type': 'application/json' }); return res.end('{}'); }
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify({ d }));
  }
  if (u === '/bus-server.json') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    return res.end(JSON.stringify({ bus: 1, urls: CLOUD ? [] : lanUrls(), online: online() }));
  }
  if (u === '/impressum') u = '/impressum.html';
  const pu = u === '/' ? '/index.html' : u;
  if (!PUB.has(pu)) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('Nicht gefunden'); }
  const file = path.join(DIR, pu.slice(1));
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Nicht gefunden'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(data);
  });
});

const WSIP = new Map();
srv.on('upgrade', (req, sock) => {
  const ip = ipOf(req); if ((WSIP.get(ip) || 0) >= 8) { sock.destroy(); return; }
  if (badOrigin(req)) { sock.destroy(); return; }
  WSIP.set(ip, (WSIP.get(ip) || 0) + 1); let gone = false; const dec = () => { if (gone) return; gone = true; const n = (WSIP.get(ip) || 1) - 1; if (n > 0) WSIP.set(ip, n); else WSIP.delete(ip); };
  sock.on('close', dec); sock.on('error', dec);
  const key = req.headers['sec-websocket-key'];
  if (!key || String(req.headers.upgrade || '').toLowerCase() !== 'websocket') { sock.destroy(); return; }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  sock.setNoDelay(true);
  const c = { sock, id: crypto.randomBytes(5).toString('hex'), room: null, buf: Buffer.alloc(0), last: Date.now(), n: 0, win: Date.now() };
  sock.on('data', d => { c.buf = Buffer.concat([c.buf, d]); if (c.buf.length > 1 << 20) return sock.destroy(); parse(c); });
  sock.on('close', () => leave(c));
  sock.on('error', () => leave(c));
});

// Google-Anmeldung: Spielstand am Google-Konto
const GCID = process.env.GOOGLE_CLIENT_ID || '686829781544-j7e8p0i1jeu3o3veatccgaubfa9app6d.apps.googleusercontent.com';
const SESS = new Map();
const https = require('https');
function tokenInfo(t) { return new Promise((ok, no) => { https.get('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(t), r => { let b = ''; r.on('data', d => b += d); r.on('end', () => { try { const j = JSON.parse(b); r.statusCode === 200 ? ok(j) : no(j); } catch (e) { no(e); } }); }).on('error', no); }); }
const SESS_MAX = 180 * 864e5;
function sessGet(s) { if (typeof s !== 'string' || !/^[a-f0-9]{48}$/.test(s)) return null; let d = SESS.get(s); if (!d) try { d = JSON.parse(fs.readFileSync(path.join(SDIR, 'sess-' + s + '.json'), 'utf8')); SESS.set(s, d); } catch (e) { return null; } if (!d || Date.now() - (+d.at || 0) > SESS_MAX) { SESS.delete(s); try { fs.unlinkSync(path.join(SDIR, 'sess-' + s + '.json')); } catch (e) {} return null; } return d; }
function gFile(sub) { return path.join(SDIR, 'g-' + sub.replace(/[^0-9a-zA-Z]/g, '') + '.json'); }
function gRead(sub) { try { return JSON.parse(fs.readFileSync(gFile(sub), 'utf8')); } catch (e) { return null; } }
async function gOp(u, q) {
  if (u === '/api/gauth') {
    if (!q || typeof q.t !== 'string' || q.t.length > 4000) return { err: 'Kein Token' };
    let i; try { i = await tokenInfo(q.t); } catch (e) { return { err: 'Google-Anmeldung ungültig' }; }
    if (i.aud !== GCID || !/accounts\.google\.com$/.test(i.iss || '') || !i.sub || +i.exp * 1000 < Date.now()) return { err: 'Google-Anmeldung ungültig' };
    const s = crypto.randomBytes(24).toString('hex'), d = { sub: String(i.sub), name: txt(i.given_name || i.name || 'Spieler', 30), at: Date.now() };
    SESS.set(s, d); try { fs.mkdirSync(SDIR, { recursive: true }); fs.writeFileSync(path.join(SDIR, 'sess-' + s + '.json'), JSON.stringify(d)); } catch (e) {}
    const g = gRead(d.sub); return { s, name: d.name, d: g ? g.d : null, at: g ? g.at : 0 };
  }
  const se = sessGet(q && q.s); if (!se) return { err: 'Bitte neu mit Google anmelden', relog: 1 };
  if (u === '/api/gsave') { if (typeof q.d !== 'string' || q.d.length > 500000 || !q.d.startsWith('BUS')) return { err: 'Spielstand ungültig' }; const at = Date.now(); try { fs.mkdirSync(SDIR, { recursive: true }); fs.writeFileSync(gFile(se.sub), JSON.stringify({ d: q.d, at })); } catch (e) { return { err: 'Speichern fehlgeschlagen' }; } return { ok: 1, at }; }
  const g = gRead(se.sub); return { d: g ? g.d : null, at: g ? g.at : 0, name: se.name };
}
// Schutz: max. 90 Schreib-Anfragen pro Minute und IP
const RL = new Map();
// Hinter dem Render-Proxy ist der letzte Eintrag von X-Forwarded-For die echte Adresse (der erste kann gefälscht sein)
function ipOf(req) { const xf = CLOUD ? String(req.headers['x-forwarded-for'] || '').split(',').map(x => x.trim()).filter(Boolean) : []; return xf.length ? xf[xf.length - 1] : String(req.socket.remoteAddress || ''); }
function rateHit(req, max = 90) { const ip = ipOf(req) + (max === 90 ? '' : '#' + max), now = Date.now(); let e = RL.get(ip); if (!e || now - e.t > 60000) { e = { t: now, n: 0 }; RL.set(ip, e); } e.n++; if (RL.size > 5000) RL.clear(); return e.n > max; }
// Firmenverbund: gemeinsame Kasse, Mitglieder, geteilter Fuhrpark
const COOPS = new Map();
const okId = v => typeof v === 'string' && /^[a-z0-9]{6,12}$/.test(v);
const okC = v => typeof v === 'string' && /^[A-Z0-9]{6}$/.test(v);
const okSk = v => typeof v === 'string' && /^[a-zA-Z0-9]{16,40}$/.test(v);
const skHash = v => crypto.createHash('sha256').update('rd-coop|' + v).digest('hex');
// Schlüssel-Hashes nie an Spieler zurückschicken
const coopOut = d => { const o = Object.assign({}, d, { m: {} }); for (const [k, x] of Object.entries(d.m || {})) { const { h, ...r } = x; o.m[k] = r; } return o; };
const txt = (v, n) => String(v || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
function coopGet(c) { if (COOPS.has(c)) return COOPS.get(c); try { const d = JSON.parse(fs.readFileSync(path.join(SDIR, 'coop-' + c + '.json'), 'utf8')); COOPS.set(c, d); return d; } catch (e) { return null; } }
function coopPut(c, d) { COOPS.set(c, d); try { fs.mkdirSync(SDIR, { recursive: true }); fs.writeFileSync(path.join(SDIR, 'coop-' + c + '.json'), JSON.stringify(d)); } catch (e) {} }
function coopLog(d, fn, a, t) { d.log.unshift({ at: Date.now(), fn, a, t }); d.log.length = Math.min(d.log.length, 30); }
function coopOp(q) {
  if (!q || !okId(q.fid)) return { err: 'Keine Firma' };
  const fn = txt(q.fn, 24) || 'Firma', lv = Math.max(1, Math.min(99, q.lv | 0));
  if (q.op === 'new') {
    let c; do { c = crypto.randomBytes(6).toString('base64').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6); } while (c.length < 6 || coopGet(c));
    const d = { c, n: txt(q.n, 28) || fn + ' Verbund', own: q.fid, k: 0, m: {}, v: {}, log: [], at: Date.now() };
    d.m[q.fid] = { fn, lv, at: Date.now(), h: okSk(q.sk) ? skHash(q.sk) : undefined }; coopLog(d, fn, 0, 'gegründet'); coopPut(c, d); return { d: coopOut(d) };
  }
  if (!okC(q.c)) return { err: 'Code ungültig' };
  let d = coopGet(q.c);
  if (!d && q.op === 'restore' && q.d && typeof q.d === 'object' && q.d.m && q.d.m[q.fid]) {
    const r = q.d, m = {}, v = {};
    for (const [f, x] of Object.entries(r.m).slice(0, 12)) if (okId(f) && x) m[f] = { fn: txt(x.fn, 24) || 'Firma', lv: Math.max(1, Math.min(99, x.lv | 0)), at: +x.at || Date.now() };
    for (const [f, L] of Object.entries(r.v || {})) if (m[f] && Array.isArray(L)) v[f] = L.filter(z => typeof z === 'string').map(z => txt(z, 32)).slice(0, 40);
    d = { c: q.c, n: txt(r.n, 28) || 'Verbund', own: okId(r.own) && m[r.own] ? r.own : q.fid, k: Math.max(0, Math.min(1e8, Math.round(+r.k || 0))), m, v, log: [], at: +r.at || Date.now() };
    coopLog(d, fn, 0, 'nach Server-Neustart wiederhergestellt'); coopPut(q.c, d); return { d: coopOut(d) };
  }
  if (!d) return { err: 'Verbund nicht gefunden', lost: 1 };
  const mem = d.m[q.fid];
  if (q.op === 'join') {
    if (!mem) { if (Object.keys(d.m).length >= 12) return { err: 'Verbund ist voll (12)' }; d.m[q.fid] = { fn, lv, at: Date.now(), h: okSk(q.sk) ? skHash(q.sk) : undefined }; coopLog(d, fn, 0, 'beigetreten'); }
    else { const h = okSk(q.sk) ? skHash(q.sk) : null; if (mem.h && mem.h !== h) return { err: 'Verbund-Zugang ungültig' }; if (!mem.h && h) mem.h = h; Object.assign(mem, { fn, lv, at: Date.now() }); }
    coopPut(q.c, d); return { d: coopOut(d) };
  }
  if (!mem) return { err: 'Du bist nicht (mehr) im Verbund', out: 1 };
  { const h = okSk(q.sk) ? skHash(q.sk) : null; if (mem.h && mem.h !== h) return { err: 'Verbund-Zugang ungültig' }; if (!mem.h && h) mem.h = h; }
  Object.assign(mem, { fn, lv, at: Date.now() });
  if (q.op === 'get') { return { d: coopOut(d) }; }
  if (q.op === 'pay') {
    const a = Math.round(+q.a || 0); if (!a || Math.abs(a) > 1e7) return { err: 'Betrag ungültig' };
    if (a < 0 && d.k + a < 0) return { err: 'Zu wenig in der Kasse' };
    if (q.auto && (a < 0 || a > 25000)) return { err: 'Bonus ungültig' };
    if (a < 0) { const day = Math.floor(Date.now() / 864e5); d.wd = d.wd || {}; const w = d.wd[q.fid] && d.wd[q.fid].day === day ? d.wd[q.fid] : { day, sum: 0 }; const cap = Math.max(5000, Math.round(d.k * .25)); if (w.sum - a > cap) return { err: `Tageslimit: heute noch höchstens ${Math.max(0, cap - w.sum)} € auszahlen` }; w.sum -= a; d.wd[q.fid] = w; }
    d.k += a; coopLog(d, fn, a, q.auto ? 'Schicht-Bonus' : a > 0 ? 'eingezahlt' : 'ausgezahlt'); coopPut(q.c, d); return { d: coopOut(d), ok: a };
  }
  if (q.op === 'veh') {
    const L = Array.isArray(q.v) ? q.v.filter(x => typeof x === 'string').map(x => txt(x, 32)).slice(0, 40) : [];
    if (L.length) d.v[q.fid] = L; else delete d.v[q.fid]; coopPut(q.c, d); return { d: coopOut(d) };
  }
  if (q.op === 'leave' || q.op === 'kick') {
    const who = q.op === 'kick' ? q.who : q.fid; if (q.op === 'kick' && d.own !== q.fid) return { err: 'Nur der Gründer darf entfernen' };
    if (!d.m[who]) return { d: coopOut(d) }; coopLog(d, d.m[who].fn, 0, q.op === 'kick' ? 'entfernt' : 'ausgetreten'); delete d.m[who]; delete d.v[who];
    if (d.own === who) d.own = Object.keys(d.m)[0] || '';
    coopPut(q.c, d); return { d: coopOut(d), left: who === q.fid };
  }
  return { err: 'Unbekannt' };
}

function frame(data, op = 1) {
  const p = Buffer.isBuffer(data) ? data : Buffer.from(data);
  const h = p.length < 126 ? Buffer.from([0x80 | op, p.length])
    : p.length < 65536 ? Buffer.from([0x80 | op, 126, p.length >> 8, p.length & 255])
    : (() => { const b = Buffer.alloc(10); b[0] = 0x80 | op; b[1] = 127; b.writeBigUInt64BE(BigInt(p.length), 2); return b; })();
  return Buffer.concat([h, p]);
}
function send(c, obj) { if (!c.sock.destroyed) try { c.sock.write(frame(JSON.stringify(obj))); } catch (e) {} }

function parse(c) {
  for (;;) {
    const b = c.buf; if (b.length < 2) return;
    const op = b[0] & 15, masked = b[1] & 128; let len = b[1] & 127, off = 2;
    if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
    else if (len === 127) { if (b.length < 10) return; len = Number(b.readBigUInt64BE(2)); off = 10; }
    if (len > 65536) return c.sock.destroy();
    const mk = masked ? 4 : 0; if (b.length < off + mk + len) return;
    let p = Buffer.from(b.subarray(off + mk, off + mk + len));
    if (masked) { const m = b.subarray(off, off + 4); for (let i = 0; i < p.length; i++) p[i] ^= m[i & 3]; }
    c.buf = b.subarray(off + mk + len);
    if (op === 8) { try { c.sock.end(frame(Buffer.alloc(0), 8)); } catch (e) {} leave(c); return; }
    if (op === 9) { try { c.sock.write(frame(p, 10)); } catch (e) {} continue; }
    if (op === 1) onMsg(c, p.toString('utf8'));
  }
}

function onMsg(c, txt) {
  const now = Date.now(); c.last = now;
  if (now - c.win > 1000) { c.win = now; c.n = 0; } if (++c.n > 40) return;
  if (txt.length > 4096) return;
  let d; try { d = JSON.parse(txt); } catch (e) { return; }
  if (!d || typeof d !== 'object') return;
  if (d.t === 'join') {
    leave(c, true);
    c.room = String(d.room || 'alle').toLowerCase().replace(/[^a-z0-9/_-]/g, '-').slice(0, 80);
    if (!rooms.has(c.room)) rooms.set(c.room, new Set());
    const r = rooms.get(c.room); if (r.size >= 32) { send(c, { t: 'full' }); c.room = null; return; }
    r.add(c); send(c, { t: 'hi', id: c.id }); status();
  } else if (d.t === 'me' && c.room && d.p && typeof d.p === 'object') {
    const msg = frame(JSON.stringify({ t: 'st', id: c.id, p: d.p }));
    for (const o of rooms.get(c.room) || []) if (o !== c && !o.sock.destroyed) try { o.sock.write(msg); } catch (e) {}
  }
}

function leave(c, keep) {
  if (c.room) {
    const r = rooms.get(c.room);
    if (r) { r.delete(c); for (const o of r) send(o, { t: 'bye', id: c.id }); if (!r.size) rooms.delete(c.room); }
    c.room = null; status();
  }
  if (!keep) try { c.sock.destroy(); } catch (e) {}
}
let lastN = -1;
function status() { const n = online(); if (n !== lastN) { lastN = n; console.log(`  Verbindungen gerade: ${n}`); } }
setInterval(() => { const now = Date.now(); for (const r of rooms.values()) for (const c of r) if (now - c.last > 20000) leave(c); }, 5000);

function openBrowser(url) {
  try {
    if (process.platform === 'win32') {
      const edge = ['ProgramFiles(x86)', 'ProgramFiles', 'LOCALAPPDATA'].map(v => process.env[v] && path.join(process.env[v], 'Microsoft', 'Edge', 'Application', 'msedge.exe')).find(p => p && fs.existsSync(p));
      if (edge) spawn(edge, ['--app=' + url, '--start-maximized'], { detached: true, stdio: 'ignore' }).unref();
      else spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
    } else spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
  } catch (e) {}
}

srv.on('error', e => {
  if (e.code === 'EADDRINUSE' && PORT < 8100 && !CLOUD) { PORT++; srv.listen(PORT, '0.0.0.0'); }
  else { console.error('Server konnte nicht starten: ' + e.message); process.exitCode = 1; }
});
srv.on('listening', () => {
  const me = `http://localhost:${PORT}`;
  console.log('');
  console.log('  ==============================================');
  console.log('   RegioDrive läuft!');
  console.log('  ==============================================');
  console.log(`   Auf diesem PC:        ${me}`);
  for (const u of lanUrls()) console.log(`   Freunde im selben WLAN: ${u}`);
  console.log('');
  console.log('   Dieses Fenster offen lassen, solange ihr spielt.');
  console.log('   Beenden: Fenster schließen oder Strg+C drücken.');
  console.log('');
  if (OPEN) openBrowser(me);
});
srv.listen(PORT, '0.0.0.0');
