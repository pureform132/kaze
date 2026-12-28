// Pruebas E2E de KAZE 0.3.0 sobre el ejecutable real (Rust + WebView2 + interfaz).
// Uso: node scripts/dev/v03-check.mjs [ruta\a\KAZE.exe]
// Usa un perfil aislado (APPDATA/LOCALAPPDATA temporales) y perfiles sintéticos
// de Chrome y Firefox para importar. No toca los datos personales del equipo.
import { spawn } from 'node:child_process';
import { connect, sleep, exceptions, waitForApp } from '../cdp-client.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const EXE = path.resolve(process.argv[2] || process.env.KAZE_EXE || path.join(ROOT, 'dist', 'KAZE.exe'));
const OUT = process.argv[3] || path.join(ROOT, 'research', 'v03-check-result.json');
const stamp = Date.now().toString(36);
const BASE = path.join(os.tmpdir(), `kaze-v03-${stamp}`);
const ROAMING = path.join(BASE, 'Roaming');
const LOCAL = path.join(BASE, 'Local');
const IMP_LOCAL = path.join(BASE, 'ImportLocal');
const IMP_ROAMING = path.join(BASE, 'ImportRoaming');
const FIX = path.join(BASE, 'fixtures');
for (const d of [ROAMING, LOCAL, IMP_LOCAL, IMP_ROAMING, FIX]) fs.mkdirSync(d, { recursive: true });

const results = [];
function check(name, ok, detail = '') {
  const item = { name, ok: !!ok, detail: String(detail == null ? '' : detail) };
  results.push(item);
  console.log(`${ok ? 'PASS' : 'FAIL'} · ${name}${detail ? ' · ' + detail : ''}`);
}
function note(text) { console.log(`INFO · ${text}`); }
const J = (v) => JSON.stringify(v);

// ---------------------------------------------------------------- servidor local
const requests = [];
const html = (body, title = '') => `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${title}</title></head><body>${body}</body></html>`;
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  requests.push({ path: url.pathname + url.search, time: Date.now(), headers: req.headers });
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (url.pathname === '/ext-test') res.end(html(`<h1 id="ext-test-title">Ext Test</h1>`, 'Ext Test'));
  else if (url.pathname === '/ext-target') res.end(html(`<h1 id="ext-target-title">Destino abierto por la extensión</h1>`, 'Ext Target'));
  else if (url.pathname === '/drop') res.end(html(`<h1 id="drop-title">Drop ${url.searchParams.get('n') || ''}</h1>`, 'Drop ' + (url.searchParams.get('n') || '')));
  else if (url.pathname === '/headers') res.end(html(`<h1 id="headers-title">Cabeceras ${url.searchParams.get('case') || ''}</h1>`, 'Headers'));
  else if (url.pathname === '/ping') res.end(html(`<h1 id="ping">pong</h1>`, 'Ping'));
  else { res.statusCode = 404; res.end('no'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const WEB = `http://127.0.0.1:${server.address().port}`;

// ---------------------------------------------------------------- utilidades ZIP/CRX
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function zipFiles(files) {
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const nameBuf = Buffer.from(f.name, 'utf8');
    const data = Buffer.isBuffer(f.data) ? f.data : Buffer.from(String(f.data), 'utf8');
    const comp = zlib.deflateRawSync(data);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(0, 10);
    local.writeUInt32LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    chunks.push(local, nameBuf, comp);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(8, 10);
    cen.writeUInt16LE(0, 12);
    cen.writeUInt16LE(0, 14);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(comp.length, 20);
    cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28);
    cen.writeUInt16LE(0, 30);
    cen.writeUInt16LE(0, 32);
    cen.writeUInt16LE(0, 34);
    cen.writeUInt16LE(0, 36);
    cen.writeUInt32LE(0, 38);
    cen.writeUInt32LE(offset, 42);
    central.push(cen, nameBuf);
    offset += local.length + nameBuf.length + comp.length;
  }
  const cenBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cenBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([...chunks, cenBuf, end]);
}
function makeCrx3(zipBuf) {
  const header = Buffer.from([0x0a, 0x04, 0x08, 0x01, 0x10, 0x01]);
  const hdr = Buffer.alloc(12);
  hdr.write('Cr24', 0, 'ascii');
  hdr.writeUInt32LE(3, 4);
  hdr.writeUInt32LE(header.length, 8);
  return Buffer.concat([hdr, header, zipBuf]);
}
function writeFolder(dir, files) {
  fs.rmSync(dir, { recursive: true, force: true });
  for (const [name, data] of Object.entries(files)) {
    const p = path.join(dir, name);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, data);
  }
}

// ---------------------------------------------------------------- extensiones de prueba
function makeExtFiles({ name, version, marker, popup, targetUrl }) {
  const manifest = {
    manifest_version: 3,
    name,
    version,
    description: `${name}: extensión de prueba para KAZE`,
    permissions: ['storage'],
    action: { default_title: name },
  };
  const files = {};
  if (marker) {
    manifest.content_scripts = [{ matches: ['http://127.0.0.1/*'], js: ['content.js'], css: ['content.css'] }];
    files['content.js'] = `document.documentElement.setAttribute('data-kaze-ext', ${J(marker)});\n(function(){ var d = document.createElement('div'); d.id = 'kaze-ext-marker'; d.setAttribute('data-kaze-ext-marker', ${J(marker)}); d.textContent = 'ext:' + ${J(marker)}; document.body.appendChild(d); })();\n`;
    files['content.css'] = `#kaze-ext-marker { color: rgb(1, 2, 3); font-weight: 700; }`;
  }
  if (popup) {
    manifest.action.default_popup = 'popup.html';
    files['popup.html'] = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${name}</title></head><body>
<h1 id="popup-title">${name}</h1><div id="count">0</div><button id="open" type="button">Abrir destino</button>
<script>
(function () {
  var el = document.getElementById('count');
  chrome.storage.local.get('count', function (res) {
    var n = Number(res.count || 0) + 1;
    chrome.storage.local.set({ count: n }, function () {
      el.textContent = String(n);
      window.parent.postMessage({ source: 'kaze-ext-popup', type: 'probe', event: 'loaded', count: n, extId: chrome.runtime.id, manifestName: chrome.runtime.getManifest().name }, '*');
    });
  });
  document.getElementById('open').addEventListener('click', function () {
    window.parent.postMessage({ source: 'kaze-ext-popup', type: 'probe', event: 'click' }, '*');
    chrome.tabs.create({ url: ${J(targetUrl || 'https://example.com/')} });
  });
  window.addEventListener('message', function (e) { if (e.data && e.data.type === 'kaze-test-click') { document.getElementById('open').click(); } });
})();
</script></body></html>`;
  }
  files['manifest.json'] = JSON.stringify(manifest, null, 2);
  return files;
}

const folderExtFiles = makeExtFiles({ name: 'KAZE Test Ext', version: '1.2.3', marker: 'kaze-test-ext', popup: true, targetUrl: `${WEB}/ext-target` });
const FOLDER_EXT = path.join(FIX, 'folder-ext');
writeFolder(FOLDER_EXT, folderExtFiles);

const zipExtFiles = makeExtFiles({ name: 'KAZE Zip Ext', version: '2.0.0', marker: 'kaze-zip-ext', popup: false });
const ZIP_EXT = path.join(FIX, 'zip-ext.zip');
fs.writeFileSync(ZIP_EXT, zipFiles(Object.entries(zipExtFiles).map(([name, data]) => ({ name, data }))));

const crxExtFiles = makeExtFiles({ name: 'KAZE CRX Ext', version: '3.1.0', marker: null, popup: true, targetUrl: `${WEB}/ext-target` });
const CRX_EXT = path.join(FIX, 'crx-ext.crx');
fs.writeFileSync(CRX_EXT, makeCrx3(zipFiles(Object.entries(crxExtFiles).map(([name, data]) => ({ name, data })))));

const BAD_EXT_INPUT = path.join(FIX, 'no-existe-extension');

// ---------------------------------------------------------------- perfiles sintéticos para importar
const CHROME_PROFILE = path.join(IMP_LOCAL, 'Google', 'Chrome', 'User Data', 'Default');
fs.mkdirSync(CHROME_PROFILE, { recursive: true });
{
  const db = new DatabaseSync(path.join(CHROME_PROFILE, 'History'));
  db.exec('CREATE TABLE urls (id INTEGER PRIMARY KEY AUTOINCREMENT, url LONGVARCHAR, title LONGVARCHAR, visit_count INTEGER DEFAULT 0, typed_count INTEGER DEFAULT 0, last_visit_time INTEGER NOT NULL, hidden INTEGER DEFAULT 0)');
  const ins = db.prepare('INSERT INTO urls (url, title, visit_count, typed_count, last_visit_time, hidden) VALUES (?, ?, ?, ?, ?, 0)');
  const wk = (ms) => (ms + 11644473600000) * 1000;
  ins.run('https://example.com/importado-chrome-1', 'Chrome importado 1', 3, 1, wk(Date.now()));
  ins.run('https://example.com/importado-chrome-2', 'Chrome importado 2', 1, 0, wk(Date.now() - 3600000));
  db.close();
}
fs.writeFileSync(path.join(CHROME_PROFILE, 'Bookmarks'), JSON.stringify({
  roots: {
    bookmark_bar: {
      type: 'folder', name: 'Barra de marcadores', children: [
        { type: 'url', name: 'Marcador Chrome 1', url: 'https://example.com/marcador-chrome-1', date_added: '13350000000000000' },
        { type: 'folder', name: 'Carpeta', children: [
          { type: 'url', name: 'Marcador Chrome 2', url: 'https://example.com/marcador-chrome-2', date_added: '13350000000000000' },
        ] },
      ],
    },
    other: { type: 'folder', name: 'Otros marcadores', children: [] },
    synced: { type: 'folder', name: 'Marcadores móviles', children: [] },
  },
}, null, 2));
writeFolder(path.join(CHROME_PROFILE, 'Extensions', 'chromeimportlocal', '1.0.0'), {
  'manifest.json': JSON.stringify({ manifest_version: 3, name: 'Chrome Import Ext', version: '1.0.0', description: 'Extensión importada de Chrome', content_scripts: [{ matches: ['http://127.0.0.1/*'], js: ['content.js'] }] }),
  'content.js': `document.documentElement.setAttribute('data-chrome-import-ext', '1');`,
});
writeFolder(path.join(CHROME_PROFILE, 'Extensions', 'abcdefghijklmnopabcdefghijklmnop', '2.0.0'), {
  'manifest.json': JSON.stringify({ manifest_version: 3, name: 'Chrome Store Folder Ext', version: '2.0.0', description: 'Extensión empaquetada de Chrome', action: { default_title: 'Store Folder', default_popup: 'popup.html' } }),
  'popup.html': `<!doctype html><html><body><p id="sf">Store folder popup</p></body></html>`,
});

const FIREFOX_PROFILE = path.join(IMP_ROAMING, 'Mozilla', 'Firefox', 'Profiles', 'kaze-test.default');
fs.mkdirSync(FIREFOX_PROFILE, { recursive: true });
{
  const db = new DatabaseSync(path.join(FIREFOX_PROFILE, 'places.sqlite'));
  db.exec('CREATE TABLE moz_places (id INTEGER PRIMARY KEY, url LONGVARCHAR, title LONGVARCHAR, hidden INTEGER DEFAULT 0, last_visit_date INTEGER)');
  db.exec('CREATE TABLE moz_bookmarks (id INTEGER PRIMARY KEY, type INTEGER, fk INTEGER, parent INTEGER, position INTEGER, title LONGVARCHAR, dateAdded INTEGER)');
  const insP = db.prepare('INSERT INTO moz_places (id, url, title, hidden, last_visit_date) VALUES (?, ?, ?, 0, ?)');
  const insB = db.prepare('INSERT INTO moz_bookmarks (id, type, fk, parent, position, title, dateAdded) VALUES (?, 1, ?, 2, ?, ?, ?)');
  const nowUs = Date.now() * 1000;
  insP.run(1, 'https://example.com/importado-firefox-1', 'Firefox importado 1', nowUs);
  insP.run(2, 'https://example.com/importado-firefox-2', 'Firefox importado 2', nowUs - 5000000);
  insB.run(10, 1, 0, 'Marcador Firefox 1', nowUs);
  insB.run(11, 2, 1, 'Marcador Firefox 2', nowUs);
  db.close();
}
const FF_EXT_DIR = path.join(FIREFOX_PROFILE, 'kaze-ext', 'firefox-test@kaze');
writeFolder(FF_EXT_DIR, {
  'manifest.json': JSON.stringify({ manifest_version: 2, name: 'Firefox Import Ext', version: '1.0.0', description: 'Extensión importada de Firefox', content_scripts: [{ matches: ['http://127.0.0.1/*'], js: ['content.js'] }] }),
  'content.js': `document.documentElement.setAttribute('data-firefox-import-ext', '1');`,
});
fs.writeFileSync(path.join(FIREFOX_PROFILE, 'extensions.json'), JSON.stringify({
  addons: [
    { id: 'firefox-test@kaze', active: true, location: 'app-profile', path: FF_EXT_DIR, defaultLocale: { name: 'Firefox Import Ext' } },
  ],
}));

// ---------------------------------------------------------------- lanzamiento / CDP
function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}
let child = null;
let U = null;
const ev = (expr) => U.c.evaluate(expr);

async function launch(port) {
  const t0 = Date.now();
  child = spawn(EXE, [], {
    env: {
      ...process.env,
      APPDATA: ROAMING,
      LOCALAPPDATA: LOCAL,
      KAZE_IMPORT_LOCALAPPDATA: IMP_LOCAL,
      KAZE_IMPORT_APPDATA: IMP_ROAMING,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`,
      KAZE_DEBUG: '1',
    },
    stdio: 'ignore',
    windowsHide: false,
  });
  let c = null;
  while (Date.now() - t0 < 60000 && !c) {
    try {
      c = await connect(String(port));
      await waitForApp(c, 45000);
    } catch (e) { c = null; await sleep(250); }
  }
  if (!c) throw new Error('KAZE no arrancó a tiempo');
  U = { c, port, ev: (expr) => c.evaluate(expr) };
  return { c, ms: Date.now() - t0 };
}

async function closeApp() {
  const port = U.port;
  try { await ev(`document.getElementById('win-close').click(); 1`); } catch (e) {}
  const start = Date.now();
  while (Date.now() - start < 15000) {
    let alive = false;
    try { await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); alive = true; } catch (e) {}
    if (!alive && child && child.exitCode !== null) break;
    await sleep(250);
  }
  if (child && child.exitCode === null) { try { child.kill(); } catch (e) {} }
  await sleep(700);
}

async function waitFor(expr, timeout = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try { if (await ev(expr)) return true; } catch (e) {}
    await sleep(150);
  }
  return false;
}
const tabs = async () => JSON.parse(await ev(`JSON.stringify(Kaze.state.tabs)`));
const active = async () => JSON.parse(await ev(`JSON.stringify(Kaze.activeTab() || null)`));
const exts = async () => JSON.parse(await ev(`JSON.stringify(Kaze.state.extensions)`));
const settings = async () => JSON.parse(await ev(`JSON.stringify(Kaze.state.settings)`));
const bookmarks = async () => JSON.parse(await ev(`JSON.stringify(Kaze.state.bookmarks)`));
const history = async () => JSON.parse(await ev(`JSON.stringify(Kaze.state.history)`));
const imports = async () => JSON.parse(await ev(`JSON.stringify(Kaze.state.imports)`));

async function targetList(port) {
  return (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json());
}
async function evalOnTarget(t, expr) {
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  const result = await new Promise((resolve) => {
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id === 1) resolve(m); };
    ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true } }));
  });
  ws.close();
  if (result.result?.exceptionDetails) throw new Error('JS en página: ' + (result.result.exceptionDetails.exception?.description || result.result.exceptionDetails.text));
  return result.result?.result?.value;
}
async function evalTarget(port, match, expr) {
  const list = await targetList(port);
  const matches = list.filter((x) => x.type === 'page' && x.url.includes(match));
  if (!matches.length) return undefined;
  return evalOnTarget(matches[matches.length - 1], expr);
}
async function waitTarget(port, match, expr, ok = (v) => !!v, timeout = 18000) {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeout) {
    try {
      const list = await targetList(port);
      const matches = list.filter((x) => x.type === 'page' && x.url.includes(match));
      if (matches.length) {
        last = await evalOnTarget(matches[matches.length - 1], expr);
        if (ok(last)) return last;
      }
    } catch (e) {}
    await sleep(300);
  }
  return last;
}

async function openTab(url, extra = {}) {
  const args = { url, activate: true, ...extra };
  const res = JSON.parse(await ev(`Kaze.send('tab_new', ${J(args)}).then(r => JSON.stringify(r))`));
  return res;
}
async function waitTabLoaded(port, url, timeout = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const list = await tabs();
    const t = list.find((x) => x.url === url && !x.loading);
    if (t) return t;
    await sleep(200);
  }
  return null;
}

async function dispatchDrag(selector, type, dataMap, clientXOverride) {
  const args = { selector, type, data: dataMap, clientX: clientXOverride == null ? null : clientXOverride };
  return ev(`(() => {
    const a = ${J(args)};
    const el = document.querySelector(a.selector);
    if (!el) return 'NO_ELEMENT';
    const dt = new DataTransfer();
    Object.keys(a.data).forEach((k) => { try { dt.setData(k, a.data[k]); } catch (e) {} });
    const r = el.getBoundingClientRect();
    const x = a.clientX == null ? r.left + Math.min(40, r.width / 2) : a.clientX;
    const e = new DragEvent(a.type, { bubbles: true, cancelable: true, composed: true, dataTransfer: dt, clientX: x, clientY: r.top + r.height / 2 });
    el.dispatchEvent(e);
    return e.defaultPrevented;
  })()`);
}

let port = 0;
let exitCode = 1;
try {
  // ================================================================ SESIÓN 1
  port = await freePort();
  const first = await launch(port);
  note(`Ejecutable: ${EXE}`);
  note(`Perfil aislado: ${BASE}`);
  note(`CDP: 127.0.0.1:${port} · servidor local: ${WEB}`);
  check('0.3.0: arranque con la interfaz lista', first.ms < 40000, `${first.ms} ms`);
  check('0.3.0: versión mostrada por el backend', (await ev(`Kaze.state.version`)) === '0.3.0', String(await ev(`Kaze.state.version`)));

  // ---------------------------------------------------------------- 30 micro-funciones
  const catalog = JSON.parse(await ev(`JSON.stringify(Kaze.state.micro_functions)`));
  check('catálogo de micro-funciones: 30 elementos', catalog.total === 30 && catalog.items.length === 30, `total=${catalog.total} items=${catalog.items.length}`);
  check('catálogo: 30 implementadas', catalog.implemented === 30, `implemented=${catalog.implemented}`);
  check('catálogo: 10 Bienestar / 10 Pestañas / 10 Privacidad', catalog.categories['Bienestar'] === 10 && catalog.categories['Pestañas'] === 10 && catalog.categories['Privacidad'] === 10, J(catalog.categories));
  const catNames = catalog.items.map((i) => i.name);
  check('catálogo: nombres únicos y en español', new Set(catNames).size === 30 && catalog.items.every((i) => i.name.length > 3 && i.description.length > 20), catNames.join(' | '));
  note('30 micro-funciones: ' + catalog.items.map((i) => `${i.n}. ${i.name} [${i.category}]`).join(' · '));

  await ev(`Kaze.openSidebar('micro'); 1`);
  await waitFor(`document.querySelectorAll('.micro-card').length === 30`, 8000);
  check('panel Micro-funciones dibuja las 30 tarjetas', (await ev(`document.querySelectorAll('.micro-card').length`)) === 30, String(await ev(`document.querySelectorAll('.micro-card').length`)));
  check('panel Micro-funciones muestra 30/30 implementadas', /30\s*\/\s*30 implementadas/.test(String(await ev(`document.querySelector('.micro-hero-count')?.innerText || ''`)).replace(/\s+/g, ' ')), String(await ev(`document.querySelector('.micro-hero-count')?.innerText || ''`)));
  await ev(`document.querySelector('[data-micro-filter="Bienestar"]').click(); 1`);
  await sleep(200);
  check('filtro Bienestar deja 10 micro-funciones', (await ev(`document.querySelectorAll('.micro-card').length`)) === 10, String(await ev(`document.querySelectorAll('.micro-card').length`)));
  await ev(`document.querySelector('[data-micro-filter="Pestañas"]').click(); 1`);
  await sleep(200);
  check('filtro Pestañas deja 10 micro-funciones', (await ev(`document.querySelectorAll('.micro-card').length`)) === 10, String(await ev(`document.querySelectorAll('.micro-card').length`)));
  await ev(`document.querySelector('[data-micro-filter="all"]').click(); 1`);
  await sleep(200);

  // Interruptor de bloqueo de anuncios desde la tarjeta
  await ev(`document.querySelector('[data-micro-toggle="ad_block"]').click(); 1`);
  const adOff = await waitFor(`Kaze.state.settings.ad_block === false`, 8000);
  check('interruptor de micro-función: Bloq. anuncios se desactiva y persiste en el backend', adOff, `ad_block=${(await settings()).ad_block}`);
  await ev(`document.querySelector('[data-micro-toggle="ad_block"]').click(); 1`);
  const adOn = await waitFor(`Kaze.state.settings.ad_block === true`, 8000);
  check('interruptor de micro-función: Bloq. anuncios se vuelve a activar', adOn, `ad_block=${(await settings()).ad_block}`);

  // Modo enfoque
  await ev(`document.querySelector('[data-micro-toggle="focus_mode"]').click(); 1`);
  const focusOn = await waitFor(`Kaze.state.settings.focus_mode === true && document.body.classList.contains('focus-mode') && getComputedStyle(document.getElementById('sidebar-rail')).display === 'none'`, 8000);
  check('modo enfoque: oculta el riel y marca el cuerpo', focusOn, `class=${await ev(`document.body.className`)}`);
  check('modo enfoque: muestra el botón «Salir de enfoque»', (await ev(`!!document.getElementById('focus-exit-chip')`)) === true, String(await ev(`document.getElementById('focus-exit-chip')?.innerText || ''`)));
  await ev(`document.getElementById('focus-exit-chip').click(); 1`);
  const focusOff = await waitFor(`Kaze.state.settings.focus_mode === false && !document.body.classList.contains('focus-mode') && !document.getElementById('focus-exit-chip')`, 8000);
  check('modo enfoque: el botón lo desactiva y restaura el riel', focusOff, `display=${await ev(`getComputedStyle(document.getElementById('sidebar-rail')).display`)}`);

  // Aviso de pausa
  await ev(`Kaze.openSidebar('micro'); 1`);
  await waitFor(`!!document.querySelector('[data-micro-interval]')`, 6000);
  await ev(`(() => { const i = document.querySelector('[data-micro-interval]'); i.value = '5'; i.dispatchEvent(new Event('change', { bubbles: true })); return 1; })()`);
  const intervalOk = await waitFor(`Kaze.state.settings.break_interval === 5`, 6000);
  check('aviso de pausa: intervalo configurable a 5 minutos', intervalOk, `break_interval=${(await settings()).break_interval}`);
  await ev(`document.querySelector('[data-micro-toggle="break_reminder"]').click(); 1`);
  const brOn = await waitFor(`Kaze.state.settings.break_reminder === true`, 8000);
  check('aviso de pausa: interruptor activado en el backend', brOn, `break_reminder=${(await settings()).break_reminder}`);
  await ev(`Kaze.showBreakReminder(); 1`);
  await sleep(250);
  check('aviso de pausa: aparece el aviso con acciones', (await ev(`!!document.getElementById('break-banner') && document.getElementById('break-banner').innerText.includes('respiro') && document.getElementById('break-banner').innerText.includes('Respirar')`)) === true && (await ev(`document.body.classList.contains('break-banner-open')`)) === true, String(await ev(`document.getElementById('break-banner')?.innerText || ''`)).replace(/\s+/g, ' ').slice(0, 120));
  await ev(`document.getElementById('break-banner-later').click(); 1`);
  await sleep(200);
  check('aviso de pausa: «Luego» lo descarta', (await ev(`!document.getElementById('break-banner') && !document.body.classList.contains('break-banner-open')`)) === true, '');
  await ev(`document.querySelector('[data-micro-toggle="break_reminder"]')?.click(); 1`);
  const brOff = await waitFor(`Kaze.state.settings.break_reminder === false`, 8000);
  check('aviso de pausa: se puede desactivar', brOff, `break_reminder=${(await settings()).break_reminder}`);

  // Acciones de micro-funciones
  await ev(`Kaze.openSidebar('micro'); 1`);
  await waitFor(`document.querySelectorAll('.micro-card').length === 30`, 6000);
  await ev(`document.querySelector('[data-micro-id="light_mute"] [data-micro-action]').click(); 1`);
  const lightOn = await waitFor(`Kaze.state.light_mute === true`, 6000);
  check('micro-función Light Mute: atenúa la página', lightOn, `light_mute=${await ev(`Kaze.state.light_mute`)}`);
  await ev(`document.querySelector('[data-micro-id="light_mute"] [data-micro-action]').click(); 1`);
  const lightOff = await waitFor(`Kaze.state.light_mute === false`, 6000);
  check('micro-función Light Mute: se quita', lightOff, `light_mute=${await ev(`Kaze.state.light_mute`)}`);
  await ev(`document.querySelector('[data-micro-id="breath_guide"] [data-micro-action]').click(); 1`);
  const openedBreak = await waitFor(`Kaze.ui.sidebar === 'break'`, 6000);
  check('micro-función «Respiración guiada» abre el panel Respiro', openedBreak, `sidebar=${await ev(`Kaze.ui.sidebar`)}`);

  // Acción de ajustes
  await ev(`Kaze.runMicroAction('settings:privacy'); 1`);
  const privacyOpened = await waitFor(`Kaze.ui.settingsSection === 'privacy' && (document.getElementById('internal-view')?.innerText || '').includes('Do Not Track (DNT)')`, 10000);
  check('micro-función «DNT + GPC» lleva a Configuración → Privacidad', privacyOpened, `section=${await ev(`Kaze.ui.settingsSection`)}`);

  // ---------------------------------------------------------------- Paleta de comandos
  await ev(`Kaze.send('tab_new', {url: 'kaze://start', activate: true})`);
  await sleep(600);
  await ev(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'P', code: 'KeyP', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true })); 1`);
  const paletteOpen = await waitFor(`!!document.getElementById('command-palette') && !document.getElementById('command-palette').classList.contains('hidden')`, 4000);
  check('Ctrl+Shift+P abre la paleta de comandos', paletteOpen, '');
  const paletteCount = await ev(`document.querySelectorAll('#palette-list .palette-item').length`);
  check('la paleta lista pestañas y comandos', paletteCount >= 25, `items=${paletteCount}`);
  await ev(`(() => { const i = document.getElementById('palette-input'); i.value = 'micro'; i.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()`);
  await sleep(150);
  const filteredTitles = JSON.parse(await ev(`JSON.stringify(Array.from(document.querySelectorAll('#palette-list .palette-item .palette-item-title')).map(e => e.textContent))`));
  check('la paleta filtra al escribir', filteredTitles.length > 0 && filteredTitles.every((t) => /micro/i.test(t)), J(filteredTitles));
  await ev(`(() => { const i = document.getElementById('palette-input'); i.value = 'Extensiones'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); return 1; })()`);
  const paletteRan = await waitFor(`Kaze.ui.sidebar === 'extensions' && document.getElementById('command-palette').classList.contains('hidden')`, 6000);
  check('Enter ejecuta el comando seleccionado (Extensiones) y cierra la paleta', paletteRan, `sidebar=${await ev(`Kaze.ui.sidebar`)}`);
  await ev(`Kaze.closeSidebar(); Kaze.openCommandPalette(); 1`);
  await sleep(200);
  await ev(`document.getElementById('palette-input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); 1`);
  const paletteEsc = await waitFor(`document.getElementById('command-palette').classList.contains('hidden')`, 4000);
  check('Escape cierra la paleta', paletteEsc, '');
  await ev(`Kaze.openCommandPalette(); 1`);
  await sleep(150);
  await ev(`Kaze.openCommandPalette(); 1`);
  await sleep(150);
  check('Ctrl+Shift+P de nuevo (abierta) la cierra', (await ev(`document.getElementById('command-palette').classList.contains('hidden')`)) === true, '');

  // ---------------------------------------------------------------- Animaciones de pestañas
  await ev(`Kaze.closeSidebar(); 1`);
  const motionOn = await ev(`document.documentElement.getAttribute('data-tab-motion')`);
  check('animaciones de pestañas activas por defecto', motionOn === 'on', String(motionOn));
  await ev(`(() => {
    window.__tabAnimLog = [];
    if (window.__tabObs) window.__tabObs.disconnect();
    window.__tabObs = new MutationObserver((muts) => {
      muts.forEach((m) => {
        if (m.type === 'childList') m.addedNodes.forEach((n) => { if (n.nodeType === 1 && n.classList && n.classList.contains('tab')) window.__tabAnimLog.push('add:' + n.getAttribute('data-tab-id') + ':' + n.className); });
        else if (m.type === 'attributes' && m.target.classList && m.target.classList.contains('tab')) window.__tabAnimLog.push('cls:' + m.target.getAttribute('data-tab-id') + ':' + m.target.className);
      });
    });
    window.__tabObs.observe(document.getElementById('tabs'), { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    return 1;
  })()`);
  const bgTab = JSON.parse(await ev(`Kaze.send('tab_new', {url: 'kaze://start', activate: false}).then(r => JSON.stringify(r))`));
  await sleep(200);
  let animLog = JSON.parse(await ev(`JSON.stringify(window.__tabAnimLog)`));
  check('animación al abrir pestaña en segundo plano (tab-enter)', animLog.some((l) => l.startsWith(`add:${bgTab.id}:`) && l.includes('tab-enter')), J(animLog.slice(-3)));
  await ev(`Kaze.send('tab_activate', {id: ${bgTab.id}})`);
  await sleep(200);
  animLog = JSON.parse(await ev(`JSON.stringify(window.__tabAnimLog)`));
  check('animación al cambiar de pestaña (just-activated)', animLog.some((l) => l.includes(`:${bgTab.id}:`) && l.includes('just-activated')), J(animLog.slice(-4)));
  await ev(`window.__tabAnimLog = []; Kaze.closeTabAnimated(${bgTab.id}); 1`);
  await sleep(80);
  animLog = JSON.parse(await ev(`JSON.stringify(window.__tabAnimLog)`));
  check('animación al cerrar pestaña (closing)', animLog.some((l) => l.startsWith(`cls:${bgTab.id}:`) && l.includes('closing')), J(animLog.slice(0, 3)));
  const closedBg = await waitFor(`!Kaze.state.tabs.some(t => t.id === ${bgTab.id})`, 5000);
  check('la pestaña cerrada se elimina del estado tras la animación', closedBg, '');
  await ev(`Kaze.send('micro_set', {id: 'tab_animations', enabled: false})`);
  const motionOff = await waitFor(`document.documentElement.getAttribute('data-tab-motion') === 'off'`, 5000);
  check('ajuste «Animaciones de pestañas» desactivado', motionOff, `data-tab-motion=${await ev(`document.documentElement.getAttribute('data-tab-motion')`)}`);
  await ev(`window.__tabAnimLog = []; 1`);
  const bg2 = JSON.parse(await ev(`Kaze.send('tab_new', {url: 'kaze://start', activate: false}).then(r => JSON.stringify(r))`));
  await sleep(200);
  await ev(`Kaze.closeTabAnimated(${bg2.id}); 1`);
  await sleep(100);
  animLog = JSON.parse(await ev(`JSON.stringify(window.__tabAnimLog)`));
  check('sin animación: ni tab-enter ni closing', !animLog.some((l) => l.includes('tab-enter') || l.includes('closing') || l.includes('just-activated')), J(animLog.slice(-3)));
  await waitFor(`!Kaze.state.tabs.some(t => t.id === ${bg2.id})`, 5000);
  await ev(`Kaze.send('micro_set', {id: 'tab_animations', enabled: true})`);
  await waitFor(`document.documentElement.getAttribute('data-tab-motion') === 'on'`, 5000);
  await ev(`if (window.__tabObs) window.__tabObs.disconnect(); 1`);

  // ---------------------------------------------------------------- Soltar URLs en la barra de pestañas
  const beforeDrop = (await tabs()).length;
  const preventEnter = await dispatchDrag('#tabs', 'dragenter', { 'text/uri-list': `${WEB}/drop?n=1`, 'text/plain': `${WEB}/drop?n=1` });
  const dropZone = await ev(`document.getElementById('tabstrip').classList.contains('is-drop-target') && !!document.getElementById('tab-drop-hint') && document.getElementById('tab-drop-hint').innerText.includes('Suelta aquí')`);
  check('arrastrar un enlace sobre la barra muestra la zona de soltar', (preventEnter === true || preventEnter === false) && dropZone === true, `prevent=${preventEnter} hint=${await ev(`document.getElementById('tab-drop-hint')?.innerText || ''`)}`);
  const preventOver = await dispatchDrag('#tabs', 'dragover', { 'text/uri-list': `${WEB}/drop?n=1`, 'text/plain': `${WEB}/drop?n=1` });
  check('dragover se cancela para aceptar el enlace', preventOver === true, String(preventOver));
  await dispatchDrag('#tabs', 'drop', { 'text/uri-list': `${WEB}/drop?n=1`, 'text/plain': `${WEB}/drop?n=1` });
  const drop1 = await waitFor(`Kaze.state.tabs.some(t => t.url === ${J(WEB + '/drop?n=1')})`, 8000);
  check('soltar una URL (text/uri-list) la abre como pestaña nueva', drop1, `tabs=${(await tabs()).length}`);
  check('tras soltar se oculta la pista y se limpia la zona', (await ev(`(() => { const h = document.getElementById('tab-drop-hint'); return (!h || h.classList.contains('hidden')) && !document.getElementById('tabstrip').classList.contains('is-drop-target'); })()`)) === true, '');
  check('la pestaña soltada queda activa', (await active())?.url === `${WEB}/drop?n=1`, (await active())?.url || '');

  await dispatchDrag('#tabs', 'dragenter', { 'text/plain': `${WEB}/drop?n=2\n${WEB}/drop?n=3` });
  await dispatchDrag('#tabs', 'dragover', { 'text/plain': `${WEB}/drop?n=2\n${WEB}/drop?n=3` });
  await dispatchDrag('#tabs', 'drop', { 'text/plain': `${WEB}/drop?n=2\n${WEB}/drop?n=3` });
  const dropMulti = await waitFor(`Kaze.state.tabs.some(t => t.url === ${J(WEB + '/drop?n=2')}) && Kaze.state.tabs.some(t => t.url === ${J(WEB + '/drop?n=3')})`, 8000);
  check('soltar una lista de URLs abre una pestaña por enlace', dropMulti, `tabs=${(await tabs()).length} activa=${(await active())?.url}`);

  await dispatchDrag('#tabs', 'dragenter', { 'text/html': `<a href="${WEB}/drop?n=4">Drop 4</a>` });
  await dispatchDrag('#tabs', 'dragover', { 'text/html': `<a href="${WEB}/drop?n=4">Drop 4</a>` });
  await dispatchDrag('#tabs', 'drop', { 'text/html': `<a href="${WEB}/drop?n=4">Drop 4</a>` });
  const dropHtml = await waitFor(`Kaze.state.tabs.some(t => t.url === ${J(WEB + '/drop?n=4')})`, 8000);
  check('soltar un enlace HTML (<a href>) lo abre como pestaña', dropHtml, '');

  await dispatchDrag('#tabs', 'dragenter', { 'text/x-moz-url': `${WEB}/drop?n=5\nDrop 5` });
  await dispatchDrag('#tabs', 'dragover', { 'text/x-moz-url': `${WEB}/drop?n=5\nDrop 5` });
  await dispatchDrag('#tabs', 'drop', { 'text/x-moz-url': `${WEB}/drop?n=5\nDrop 5` });
  const dropMoz = await waitFor(`Kaze.state.tabs.some(t => t.url === ${J(WEB + '/drop?n=5')})`, 8000);
  check('soltar formato Firefox (text/x-moz-url) lo abre como pestaña', dropMoz, '');

  const beforeBad = (await tabs()).length;
  await dispatchDrag('#tabs', 'dragenter', { 'text/plain': 'esto no es un enlace' });
  await dispatchDrag('#tabs', 'dragover', { 'text/plain': 'esto no es un enlace' });
  await dispatchDrag('#tabs', 'drop', { 'text/plain': 'esto no es un enlace' });
  await sleep(700);
  check('soltar texto sin URL no abre pestañas', (await tabs()).length === beforeBad, `antes=${beforeBad} despues=${(await tabs()).length}`);
  check('soltar más enlaces de los previstos abre varias pestañas', (await tabs()).length === beforeDrop + 5, `antes=${beforeDrop} ahora=${(await tabs()).length}`);
  const norm = JSON.parse(await ev(`JSON.stringify(Kaze.normalizeDroppedUrls('www.example.com\\nhttp://example.com/a\\njavascript:alert(1)\\nhttp://example.com/a'))`));
  check('normalización de URLs soltadas: https, descarta javascript: y deduplica', J(norm) === J(['https://www.example.com', 'http://example.com/a']), J(norm));

  // Reordenar pestañas internas arrastrando
  const ws = await ev(`Kaze.state.active_workspace`);
  let visible = (await tabs()).filter((t) => t.workspace === ws);
  const firstTab = visible[0];
  const lastTab = visible[visible.length - 1];
  const lastRect = JSON.parse(await ev(`(() => { const r = document.querySelector('.tab[data-tab-id="${lastTab.id}"]').getBoundingClientRect(); return JSON.stringify({ right: r.right }); })()`));
  await dispatchDrag(`.tab[data-tab-id="${firstTab.id}"]`, 'dragstart', {});
  await dispatchDrag('#tabs', 'dragover', {}, lastRect.right + 6);
  const lineShown = await ev(`!!document.querySelector('#tabs .tab-drop-line')`);
  check('arrastrar una pestaña muestra la línea de inserción', lineShown === true, '');
  await dispatchDrag('#tabs', 'drop', {}, lastRect.right + 6);
  await dispatchDrag(`.tab[data-tab-id="${firstTab.id}"]`, 'dragend', {});
  const reordered = await waitFor(`(() => { const v = Kaze.state.tabs.filter(t => t.workspace === ${J(ws)}); return v[v.length - 1] && v[v.length - 1].id === ${firstTab.id}; })()`, 6000);
  check('arrastrar una pestaña la reordena en KAZE', reordered, `orden=${(await tabs()).filter((t) => t.workspace === ws).map((t) => t.id).join(',')}`);

  // ---------------------------------------------------------------- Extensiones
  await ev(`Kaze.openSidebar('extensions'); 1`);
  await waitFor(`!!document.getElementById('ext-install-input')`, 6000);
  check('panel Extensiones: estado vacío honesto', (await ev(`(document.getElementById('panel-body')?.innerText || '').includes('Aún no hay extensiones')`)) === true && (await exts()).length === 0, '');
  check('panel Extensiones: explica límites reales', (await ev(`document.getElementById('panel-body').innerText.includes('No se ejecutan service workers/background')`)) === true, '');

  // Entrada inválida
  await ev(`(() => { document.getElementById('ext-install-input').value = ${J(BAD_EXT_INPUT)}; document.getElementById('ext-install-btn').click(); return 1; })()`);
  const badStatus = await waitFor(`(() => { const s = document.getElementById('ext-install-status'); return s && s.classList.contains('is-error') && s.textContent.length > 10; })()`, 15000);
  check('extensiones: ruta inválida muestra el error en el panel', badStatus, String(await ev(`document.getElementById('ext-install-status')?.textContent || ''`)).slice(0, 140));

  // Instalar carpeta local desde la interfaz
  await ev(`(() => { document.getElementById('ext-install-input').value = ${J(FOLDER_EXT)}; document.getElementById('ext-install-btn').click(); return 1; })()`);
  const folderInstalled = await waitFor(`Kaze.state.extensions.some(e => e.name === 'KAZE Test Ext' && e.version === '1.2.3')`, 25000);
  let extList = await exts();
  const testExt = extList.find((e) => e.name === 'KAZE Test Ext') || {};
  check('extensiones: instalar carpeta desempaquetada desde el panel', folderInstalled && testExt.source === 'folder', J({ id: testExt.id, source: testExt.source, blocks: testExt.content_blocks, popup: testExt.has_popup }));
  check('extensiones: detecta content script, popup y compatibilidad', testExt.content_blocks === 1 && testExt.has_popup === true && testExt.compatible === true && /^Compatible/.test(testExt.compatibility_note || ''), `${testExt.content_blocks} · popup=${testExt.has_popup} · ${testExt.compatibility_note}`);
  check('extensiones: tarjeta dibujada en el panel', (await ev(`document.querySelectorAll('.ext-card').length`)) === 1 && (await ev(`document.querySelector('.ext-card').innerText.includes('KAZE Test Ext')`)) === true, String(await ev(`document.querySelector('.ext-card')?.innerText || ''`)).replace(/\s+/g, ' ').slice(0, 120));

  // Content script en página local
  await openTab(`${WEB}/ext-test?case=main`);
  const mainTab = await waitTabLoaded(port, `${WEB}/ext-test?case=main`);
  check('página de prueba de extensión cargada', !!mainTab, mainTab ? String(mainTab.title) : 'sin pestaña');
  const injectedAttr = await waitTarget(port, '/ext-test?case=main', `document.documentElement.getAttribute('data-kaze-ext')`, (v) => v === 'kaze-test-ext');
  check('content script JS se inyecta en la página', injectedAttr === 'kaze-test-ext', String(injectedAttr));
  const markerInfo = JSON.parse(String(await evalTarget(port, '/ext-test?case=main', `(() => { const m = document.querySelector('[data-kaze-ext-marker="kaze-test-ext"]'); return JSON.stringify({ text: m ? m.textContent : '', color: m ? getComputedStyle(m).color : '', styles: document.querySelectorAll('style[data-kaze-ext]').length }); })()`)));
  check('content script JS crea el marcador y CSS se aplica', markerInfo.text === 'ext:kaze-test-ext' && markerInfo.color === 'rgb(1, 2, 3)' && markerInfo.styles >= 1, J(markerInfo));

  // Pestaña privada: nunca ejecuta extensiones
  await openTab(`${WEB}/ext-test?case=private`, { private: true });
  await waitTabLoaded(port, `${WEB}/ext-test?case=private`);
  await sleep(1200);
  const privInfo = JSON.parse(String(await evalTarget(port, '/ext-test?case=private', `JSON.stringify({ attr: document.documentElement.getAttribute('data-kaze-ext'), marker: !!document.getElementById('kaze-ext-marker'), styles: document.querySelectorAll('style[data-kaze-ext]').length })`)));
  check('las pestañas privadas no ejecutan extensiones', privInfo.attr === null && privInfo.marker === false && privInfo.styles === 0, J(privInfo));
  const privTab = (await tabs()).find((t) => t.url === `${WEB}/ext-test?case=private`);
  if (privTab) await ev(`Kaze.send('tab_close', {id: ${privTab.id}})`);
  await sleep(300);

  // Popup de extensión
  await ev(`window.__popupMsgs = []; window.addEventListener('message', (e) => { if (e.data && e.data.source === 'kaze-ext-popup') window.__popupMsgs.push(e.data); }); 1`);
  await ev(`Kaze.openExtensionPopup(${J(testExt.id)}); 1`);
  const popupOpen = await waitFor(`!!document.getElementById('ext-popup-frame') && document.getElementById('ext-popup-root') && !document.getElementById('ext-popup-root').classList.contains('hidden')`, 6000);
  check('extensiones: el popup se abre en un diálogo con iframe aislado', popupOpen, await ev(`document.getElementById('ext-popup-frame')?.getAttribute('sandbox') || ''`));
  const popupLoaded1 = await waitFor(`(window.__popupMsgs || []).some(m => m.type === 'probe' && m.event === 'loaded' && m.count === 1)`, 15000);
  const probe1 = JSON.parse(await ev(`JSON.stringify((window.__popupMsgs || []).find(m => m.type === 'probe' && m.event === 'loaded') || {})`));
  check('extensiones: el popup ejecuta su JS con chrome.storage y recibe el primer valor', popupLoaded1 && probe1.count === 1 && probe1.extId === testExt.id && probe1.manifestName === 'KAZE Test Ext', J(probe1));
  await ev(`document.getElementById('ext-popup-frame').contentWindow.postMessage({ type: 'kaze-test-click' }, '*'); 1`);
  const targetOpened = await waitFor(`Kaze.state.tabs.some(t => t.url === ${J(WEB + '/ext-target')})`, 15000);
  check('extensiones: chrome.tabs.create del popup abre una pestaña nueva', targetOpened, `activa=${(await active())?.url || ''}`);
  check('extensiones: tras abrir la URL el popup se cierra', (await ev(`Kaze.ui.extPopupOpen === false && document.getElementById('ext-popup-root').classList.contains('hidden')`)) === true, '');
  await ev(`Kaze.openExtensionPopup(${J(testExt.id)}); 1`);
  const popupLoaded2 = await waitFor(`(window.__popupMsgs || []).filter(m => m.type === 'probe' && m.event === 'loaded').some(m => m.count === 2)`, 15000);
  check('extensiones: el almacenamiento del popup persiste al reabrirlo en la sesión', popupLoaded2, J(JSON.parse(await ev(`JSON.stringify((window.__popupMsgs || []).filter(m => m.type === 'probe').map(m => m.count))`))));
  await ev(`document.getElementById('ext-popup-close').click(); 1`);
  const popupClosed = await waitFor(`Kaze.ui.extPopupOpen === false && document.getElementById('ext-popup-root').classList.contains('hidden')`, 4000);
  check('extensiones: el botón de cerrar oculta el popup', popupClosed, '');

  // Instalar .zip desde la interfaz
  await ev(`(() => { document.getElementById('ext-install-input').value = ${J(ZIP_EXT)}; document.getElementById('ext-install-btn').click(); return 1; })()`);
  const zipInstalled = await waitFor(`Kaze.state.extensions.some(e => e.name === 'KAZE Zip Ext' && e.version === '2.0.0')`, 25000);
  extList = await exts();
  const zipExt = extList.find((e) => e.name === 'KAZE Zip Ext') || {};
  check('extensiones: instalar un .zip local', zipInstalled && zipExt.content_blocks === 1 && zipExt.has_popup === false, J({ id: zipExt.id, blocks: zipExt.content_blocks, popup: zipExt.has_popup }));
  check('extensiones: sin popup no muestra botón de popup', (await ev(`(() => { const c = document.querySelector('[data-ext-id="${zipExt.id}"]'); return !!c && !c.querySelector('[data-ext-popup]'); })()`)) === true, '');

  // Instalar .crx local
  const crxRes = JSON.parse(await ev(`Kaze.send('extension_install', {input: ${J(CRX_EXT)}}).then(r => JSON.stringify(r))`));
  check('extensiones: instalar un .crx local', crxRes && crxRes.name === 'KAZE CRX Ext' && crxRes.version === '3.1.0' && crxRes.has_popup === true && crxRes.content_blocks === 0, J({ name: crxRes?.name, version: crxRes?.version, popup: crxRes?.has_popup, blocks: crxRes?.content_blocks }));
  check('extensiones: hay 3 extensiones instaladas', (await exts()).length === 3, `total=${(await exts()).length}`);

  // Desactivar / activar
  await ev(`if (Kaze.ui.sidebar !== 'extensions') Kaze.openSidebar('extensions'); else Kaze.renderPanel(); 1`);
  await sleep(300);
  check('panel Extensiones abierto con las 3 tarjetas', (await ev(`Kaze.ui.sidebar === 'extensions' && document.querySelectorAll('.ext-card').length === 3`)) === true, `sidebar=${await ev(`Kaze.ui.sidebar`)}`);
  const toggleSelector = `document.querySelector('[data-ext-toggle="${testExt.id}"]')`;
  const clickToggle = () => ev(`(() => { const sw = ${toggleSelector}; if (!sw) return JSON.stringify({ found: false, sidebar: Kaze.ui.sidebar }); const cls = sw.className; sw.click(); return JSON.stringify({ found: true, cls, sidebar: Kaze.ui.sidebar }); })()`);
  const toggle1 = await clickToggle();
  const disabled = await waitFor(`Kaze.state.extensions.find(e => e.id === ${J(testExt.id)}).enabled === false`, 6000);
  check('extensiones: desactivar desde la tarjeta', disabled, String(toggle1));
  await openTab(`${WEB}/ext-test?case=off`);
  await waitTabLoaded(port, `${WEB}/ext-test?case=off`);
  await sleep(1000);
  const offInfo = JSON.parse(String(await evalTarget(port, '/ext-test?case=off', `JSON.stringify({ testMarkers: document.querySelectorAll('[data-kaze-ext-marker="kaze-test-ext"]').length, testStyles: document.querySelectorAll('style[data-kaze-ext="${testExt.id}"]').length, zipMarkers: document.querySelectorAll('[data-kaze-ext-marker="kaze-zip-ext"]').length })`)));
  check('extensión desactivada: no se inyecta en páginas nuevas y la otra sigue activa', offInfo.testMarkers === 0 && offInfo.testStyles === 0 && offInfo.zipMarkers >= 1, J(offInfo));
  const toggle2 = await clickToggle();
  const enabledAgain = await waitFor(`Kaze.state.extensions.find(e => e.id === ${J(testExt.id)}).enabled === true`, 6000);
  check('extensiones: reactivar desde la tarjeta', enabledAgain, String(toggle2) + ` enabled=${(await exts()).find((e) => e.id === testExt.id)?.enabled}`);
  await openTab(`${WEB}/ext-test?case=on`);
  await waitTabLoaded(port, `${WEB}/ext-test?case=on`);
  const onMarkers = await waitTarget(port, '/ext-test?case=on', `document.querySelectorAll('[data-kaze-ext-marker="kaze-test-ext"]').length`, (v) => v >= 1);
  check('extensión reactivada: vuelve a inyectarse en páginas nuevas', onMarkers >= 1, `marcadores=${onMarkers}`);

  // Quitar .zip desde la interfaz (con confirmación)
  await ev(`(() => { const b = document.querySelector('[data-ext-remove="${zipExt.id}"]'); if (b) b.click(); return !!b; })()`);
  const modalShown = await waitFor(`!!document.getElementById('modal-confirm') && document.getElementById('modal-root').innerText.includes('Quitar KAZE Zip Ext')`, 4000);
  check('extensiones: quitar pide confirmación', modalShown, '');
  await ev(`document.getElementById('modal-confirm').click(); 1`);
  const removed = await waitFor(`!Kaze.state.extensions.some(e => e.id === ${J(zipExt.id)})`, 6000);
  check('extensiones: quitar elimina la extensión', removed && (await exts()).length === 2, `total=${(await exts()).length}`);

  // ---------------------------------------------------------------- Importar datos de otro navegador
  await ev(`Kaze.openSidebar('import'); 1`);
  const scanned = await waitFor(`Kaze.ui.importState.scanned === true && Kaze.ui.importState.browsers.length >= 2`, 20000);
  const scanBrowsers = JSON.parse(await ev(`JSON.stringify(Kaze.ui.importState.browsers)`));
  check('importar: detecta los perfiles sintéticos de Chrome y Firefox', scanned && scanBrowsers.some((b) => b.label === 'Google Chrome') && scanBrowsers.some((b) => b.label === 'Mozilla Firefox'), scanBrowsers.map((b) => `${b.label}/${b.profile}/h=${b.history}/b=${b.bookmarks}/e=${b.extensions}`).join(' · '));
  check('importar: SQLite del sistema disponible', (await ev(`Kaze.ui.importState.sqlite`)) === true, '');
  check('panel Importar dibuja los perfiles detectados', (await ev(`document.querySelectorAll('.import-profile').length`)) === scanBrowsers.length && (await ev(`document.getElementById('panel-body').innerText.includes('Google Chrome') && document.getElementById('panel-body').innerText.includes('Mozilla Firefox')`)) === true, `perfiles=${await ev(`document.querySelectorAll('.import-profile').length`)}`);

  // Seleccionar Chrome y ejecutar importación
  await ev(`(() => { const b = Array.from(document.querySelectorAll('[data-import-profile]')).find(x => x.getAttribute('data-import-profile').startsWith('chrome|')); if (b) b.click(); return !!b; })()`);
  const chromeSelected = await waitFor(`String(Kaze.ui.importState.selected || '').startsWith('chrome|')`, 4000);
  check('importar: seleccionar el perfil de Chrome', chromeSelected, String(await ev(`Kaze.ui.importState.selected`)));
  await ev(`document.getElementById('import-run-btn').click(); 1`);
  const imported1 = await waitFor(`Kaze.state.imports.length >= 1`, 45000);
  await sleep(500);
  let importList = await imports();
  const rec1 = importList[0] || {};
  check('importar Chrome: historial y marcadores de Chrome llegan a KAZE', imported1 && rec1.bookmarks === 2 && rec1.history === 2, J({ browser: rec1.browser, bookmarks: rec1.bookmarks, history: rec1.history, ok: rec1.extensions_ok, queued: rec1.extensions_queued, failed: rec1.extensions_failed }));
  check('importar Chrome: se instalan sus 2 extensiones locales', rec1.extensions_ok === 2 && rec1.extensions_queued === 0 && rec1.extensions_failed === 0, `instaladas=${(await exts()).length}`);
  const bmAfter = await bookmarks();
  const histAfter = await history();
  check('importar Chrome: marcadores presentes en KAZE', bmAfter.some((b) => b.url === 'https://example.com/marcador-chrome-1') && bmAfter.some((b) => b.url === 'https://example.com/marcador-chrome-2'), `total=${bmAfter.length}`);
  check('importar Chrome: historial presente en KAZE', histAfter.some((h) => h.url === 'https://example.com/importado-chrome-1') && histAfter.some((h) => h.url === 'https://example.com/importado-chrome-2'), `total=${histAfter.length}`);
  let extNames = (await exts()).map((e) => e.name);
  check('importar Chrome: extensiones instaladas y visibles', extNames.includes('Chrome Import Ext') && extNames.includes('Chrome Store Folder Ext'), J(extNames));
  check('panel Importar muestra el registro con recuento real', (await ev(`document.querySelectorAll('.import-record').length`)) === 1 && (await ev(`document.querySelector('.import-record').innerText.includes('Google Chrome') && document.querySelector('.import-record').innerText.includes('2 marcadores')`)) === true, String(await ev(`document.querySelector('.import-record')?.innerText || ''`)).replace(/\s+/g, ' ').slice(0, 140));

  // Reimportar: sin duplicados
  await ev(`document.getElementById('import-run-btn').click(); 1`);
  const imported2 = await waitFor(`Kaze.state.imports.length >= 2`, 45000);
  await sleep(500);
  importList = await imports();
  const rec2 = importList[0] || {};
  check('reimportar el mismo perfil no duplica marcadores, historial ni extensiones', imported2 && rec2.bookmarks === 0 && rec2.history === 0 && (await exts()).length === 4 && (await bookmarks()).length === bmAfter.length, J({ bookmarks: rec2.bookmarks, history: rec2.history, exts: (await exts()).length }));

  // Firefox
  await ev(`(() => { const b = Array.from(document.querySelectorAll('[data-import-profile]')).find(x => x.getAttribute('data-import-profile').startsWith('firefox|')); if (b) b.click(); return !!b; })()`);
  await waitFor(`String(Kaze.ui.importState.selected || '').startsWith('firefox|')`, 4000);
  await ev(`document.getElementById('import-run-btn').click(); 1`);
  const imported3 = await waitFor(`Kaze.state.imports.length >= 3`, 45000);
  await sleep(600);
  importList = await imports();
  const rec3 = importList[0] || {};
  check('importar Firefox: historial, marcadores y extensión', imported3 && rec3.browser === 'Mozilla Firefox' && rec3.bookmarks === 2 && rec3.history === 2 && rec3.extensions_ok === 1, J({ browser: rec3.browser, bookmarks: rec3.bookmarks, history: rec3.history, ok: rec3.extensions_ok }));
  const bmF = await bookmarks();
  check('importar Firefox: marcadores en KAZE', bmF.some((b) => b.url === 'https://example.com/importado-firefox-1') && bmF.some((b) => b.url === 'https://example.com/importado-firefox-2'), `total=${bmF.length}`);
  extNames = (await exts()).map((e) => e.name);
  check('importar Firefox: extensión instalada', extNames.includes('Firefox Import Ext'), J(extNames));
  check('panel Importar lista las 3 importaciones', (await ev(`document.querySelectorAll('.import-record').length`)) === 3, String(await ev(`document.querySelectorAll('.import-record').length`)));

  // ---------------------------------------------------------------- Privacidad
  await openTab(`${WEB}/headers?case=on`);
  await waitTabLoaded(port, `${WEB}/headers?case=on`);
  await sleep(300);
  const reqOn = requests.find((r) => r.path === '/headers?case=on');
  check('privacidad: cabeceras DNT: 1 y Sec-GPC: 1 por defecto', !!reqOn && reqOn.headers.dnt === '1' && reqOn.headers['sec-gpc'] === '1', reqOn ? J({ dnt: reqOn.headers.dnt, gpc: reqOn.headers['sec-gpc'] }) : 'sin petición');
  await ev(`Kaze.send('micro_set', {id: 'dnt_gpc', enabled: false})`);
  await waitFor(`Kaze.state.settings.dnt === false && Kaze.state.settings.gpc === false`, 5000);
  await openTab(`${WEB}/headers?case=off`);
  await waitTabLoaded(port, `${WEB}/headers?case=off`);
  await sleep(300);
  const reqOff = requests.find((r) => r.path === '/headers?case=off');
  check('privacidad: al desactivar DNT/GPC dejan de enviarse', !!reqOff && !reqOff.headers.dnt && !reqOff.headers['sec-gpc'], reqOff ? J({ dnt: reqOff.headers.dnt, gpc: reqOff.headers['sec-gpc'] }) : 'sin petición');
  await ev(`Kaze.send('micro_set', {id: 'dnt_gpc', enabled: true})`);
  await waitFor(`Kaze.state.settings.dnt === true && Kaze.state.settings.gpc === true`, 5000);
  await openTab(`${WEB}/headers?case=on2`);
  await waitTabLoaded(port, `${WEB}/headers?case=on2`);
  await sleep(300);
  const reqOn2 = requests.find((r) => r.path === '/headers?case=on2');
  check('privacidad: al reactivar DNT/GPC vuelven las cabeceras', !!reqOn2 && reqOn2.headers.dnt === '1' && reqOn2.headers['sec-gpc'] === '1', reqOn2 ? J({ dnt: reqOn2.headers.dnt, gpc: reqOn2.headers['sec-gpc'] }) : 'sin petición');

  // Solo HTTPS
  await ev(`Kaze.send('setting_set', {key: 'https_only', value: true})`);
  await waitFor(`Kaze.state.settings.https_only === true`, 5000);
  await ev(`Kaze.send('tab_new', {url: 'http://example.com/', activate: true})`);
  const upgraded = await waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.url === 'https://example.com/')`, 12000);
  check('privacidad: «Solo HTTPS» actualiza http://example.com a https://example.com', upgraded, `url=${(await active())?.url || ''}`);
  await openTab(`${WEB}/ping?https-only=1`);
  const localLoaded = await waitTabLoaded(port, `${WEB}/ping?https-only=1`, 12000);
  check('privacidad: «Solo HTTPS» no bloquea localhost', !!localLoaded && (await ev(`Kaze.state.settings.https_only`)) === true, localLoaded ? String(localLoaded.title) : 'no cargó');
  await ev(`Kaze.send('setting_set', {key: 'https_only', value: false})`);
  await waitFor(`Kaze.state.settings.https_only === false`, 5000);

  // Borrar datos ahora (desde Configuración → Privacidad)
  await ev(`Kaze.runMicroAction('settings:privacy'); 1`);
  await waitFor(`!!document.getElementById('privacy-clear-now')`, 10000);
  check('ajustes de privacidad: muestra los controles DNT, GPC, Solo HTTPS, limpiar al salir y borrar ahora', (await ev(`(() => { const t = document.getElementById('internal-view').innerText; return t.includes('Do Not Track (DNT)') && t.includes('Global Privacy Control (GPC)') && t.includes('Solo HTTPS') && t.includes('Limpiar datos al cerrar') && !!document.getElementById('privacy-clear-now'); })()`)) === true, '');
  const bmBeforeClear = (await bookmarks()).length;
  const histBeforeClear = (await history()).length;
  await ev(`document.getElementById('privacy-clear-now').click(); 1`);
  const clearModal = await waitFor(`!!document.getElementById('modal-confirm') && document.getElementById('modal-root').innerText.includes('Borrar caché, cookies e historial')`, 4000);
  check('borrar datos: pide confirmación', clearModal, '');
  await ev(`document.getElementById('modal-confirm').click(); 1`);
  const cleared = await waitFor(`Kaze.state.last_cleared_at > 0 && Kaze.state.history.length === 0`, 30000);
  const stateClearedAt = await ev(`Kaze.state.last_cleared_at`);
  check('borrar datos: historial y descargas vaciados y last_cleared_at guardado', cleared && (await history()).length === 0 && (await ev(`Kaze.state.downloads.length`)) === 0 && stateClearedAt > 0, J({ histBefore: histBeforeClear, last_cleared_at: stateClearedAt }));
  check('borrar datos: conserva marcadores y extensiones', (await bookmarks()).length === bmBeforeClear && (await exts()).length === 5, `marcadores=${(await bookmarks()).length} extensiones=${(await exts()).length}`);
  check('ajustes de privacidad: muestra la última limpieza', (await ev(`(document.getElementById('internal-view')?.innerText || '').includes('Última limpieza')`)) === true, '');

  // Ajustes de rendimiento y aspecto
  await ev(`Kaze.ui.settingsSection = 'performance'; Kaze.renderInternal(); 1`);
  await sleep(200);
  check('ajustes de rendimiento: interruptor de Carga rápida presente y activo', (await ev(`(() => { const t = document.getElementById('internal-view').innerText; const sw = document.querySelector('[data-toggle="fast_loads"]'); return t.includes('Carga rápida de páginas') && !!sw && sw.classList.contains('on'); })()`)) === true, `fast_loads=${(await settings()).fast_loads}`);
  await ev(`Kaze.ui.settingsSection = 'look'; Kaze.renderInternal(); 1`);
  await sleep(200);
  check('ajustes de aspecto: interruptor de Animaciones de pestañas presente y activo', (await ev(`(() => { const sw = document.querySelector('[data-toggle="tab_animations"]'); return !!sw && sw.classList.contains('on'); })()`)) === true, '');
  await ev(`Kaze.ui.settingsSection = 'search'; Kaze.renderInternal(); 1`);
  await sleep(200);
  check('ajustes de búsqueda: «Restaurar sesión» sigue disponible', (await ev(`(document.getElementById('internal-view')?.innerText || '').includes('Restaurar')`)) === true, '');

  // ---------------------------------------------------------------- Preparar y comprobar persistencia
  await ev(`Kaze.send('setting_set', {key: 'break_interval', value: 15})`);
  await ev(`Kaze.send('micro_set', {id: 'break_reminder', enabled: true})`);
  await waitFor(`Kaze.state.settings.break_reminder === true && Kaze.state.settings.break_interval === 15`, 6000);
  const beforeClose = { exts: (await exts()).length, bm: (await bookmarks()).length, clearedAt: await ev(`Kaze.state.last_cleared_at`) };
  check('estado listo para reiniciar: sin limpiar al salir', (await settings()).clear_on_exit === false, J(beforeClose));
  const dataFile = path.join(ROAMING, 'KAZE', 'kaze-data.json');
  const savedJson = fs.existsSync(dataFile) ? JSON.parse(fs.readFileSync(dataFile, 'utf8')) : null;
  check('kaze-data.json guarda extensiones, micro-ajustes e importaciones', !!savedJson && Array.isArray(savedJson.installed_extensions) && savedJson.installed_extensions.length === 5 && savedJson.settings.break_reminder === true && savedJson.settings.break_interval === 15 && savedJson.last_cleared_at > 0 && savedJson.imports.length === 3, savedJson ? J({ exts: savedJson.installed_extensions.length, imports: savedJson.imports.length, cleared: savedJson.last_cleared_at, br: savedJson.settings.break_reminder }) : 'sin archivo');
  const exceptions1 = exceptions(U.c.events);
  check('sin excepciones JavaScript en la primera sesión', exceptions1.length === 0, J(exceptions1));
  await closeApp();

  // ================================================================ SESIÓN 2 (mismo perfil)
  const second = await launch(port);
  note(`Segundo arranque: ${second.ms} ms`);
  check('0.3.0: segundo arranque con la misma interfaz', second.ms < 40000 && (await ev(`Kaze.state.version`)) === '0.3.0', `${second.ms} ms`);
  const exts2 = await exts();
  check('persistencia: las 5 extensiones siguen instaladas tras reiniciar', exts2.length === 5 && ['KAZE Test Ext', 'KAZE CRX Ext', 'Chrome Import Ext', 'Chrome Store Folder Ext', 'Firefox Import Ext'].every((n) => exts2.some((e) => e.name === n)), J(exts2.map((e) => e.name)));
  const st2 = await settings();
  check('persistencia: micro-ajustes (aviso de pausa cada 15 min) tras reiniciar', st2.break_reminder === true && st2.break_interval === 15, J({ br: st2.break_reminder, iv: st2.break_interval }));
  const clearedAt2 = await ev(`Kaze.state.last_cleared_at`);
  check('persistencia: last_cleared_at se conserva', clearedAt2 === beforeClose.clearedAt && clearedAt2 > 0, `antes=${beforeClose.clearedAt} después=${clearedAt2}`);
  check('persistencia: marcadores importados siguen ahí', (await bookmarks()).length === beforeClose.bm && (await bookmarks()).some((b) => b.url === 'https://example.com/importado-firefox-1'), `total=${(await bookmarks()).length}`);
  check('persistencia: importaciones registradas tras reiniciar', (await imports()).length === 3, `total=${(await imports()).length}`);
  await openTab(`${WEB}/ext-test?case=after-restart`);
  await waitTabLoaded(port, `${WEB}/ext-test?case=after-restart`);
  const afterRestartMarkers = await waitTarget(port, '/ext-test?case=after-restart', `document.querySelectorAll('[data-kaze-ext-marker="kaze-test-ext"]').length`, (v) => v >= 1);
  check('persistencia: los content scripts de la extensión se inyectan tras reiniciar', afterRestartMarkers >= 1, `marcadores=${afterRestartMarkers}`);
  const exceptions2 = exceptions(U.c.events);
  check('sin excepciones JavaScript en la segunda sesión', exceptions2.length === 0, J(exceptions2));
  await closeApp();

  exitCode = results.every((r) => r.ok) ? 0 : 1;
} catch (err) {
  console.error('ERROR FATAL:', err && err.stack ? err.stack : err);
  check('sin errores fatales durante la prueba', false, String(err && err.message ? err.message : err));
  try { if (child && child.exitCode === null) child.kill(); } catch (e) {}
  exitCode = 1;
}

const passed = results.filter((r) => r.ok).length;
console.log(`\nRESUMEN: ${passed}/${results.length} comprobaciones superadas`);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ exe: EXE, when: new Date().toISOString(), passed, total: results.length, results }, null, 2));
try { server.close(); } catch (e) {}
try { if (!process.env.KAZE_E2E_KEEP) fs.rmSync(BASE, { recursive: true, force: true }); } catch (e) {}
process.exit(exitCode);
