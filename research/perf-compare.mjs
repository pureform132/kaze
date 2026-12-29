// Comparativa de rendimiento entre dos ejecutables de KAZE (p. ej. 0.3.0 vs 0.4.0).
// Uso: node research/perf-compare.mjs <exe> [label]
// Mide: arranque (Rust main enter -> ui ready), creación de vista, carga de una página
// local con 150 imágenes + 40 scripts y carga de una búsqueda real en Google.
import { spawn } from 'node:child_process';
import { connect, sleep, exceptions, waitForApp } from '../scripts/cdp-client.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';

const EXE = process.argv[2];
const LABEL = process.argv[3] || path.basename(EXE);
const BASE = path.join(os.tmpdir(), 'kaze-perf-cmp-' + Date.now().toString(36));
const ROAMING = path.join(BASE, 'Roaming');
const LOCAL = path.join(BASE, 'Local');
fs.mkdirSync(ROAMING, { recursive: true });
fs.mkdirSync(LOCAL, { recursive: true });

const PIXEL = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64');
const heavyHtml = `<!doctype html><html><head><meta charset="utf-8"><title>Heavy local page</title></head><body><h1>Carga local</h1>${Array.from({ length: 150 }, (_, i) => `<img src="/px?i=${i}" width="2" height="2">`).join('')}${Array.from({ length: 40 }, (_, i) => `<script src="/s.js?i=${i}"></script>`).join('')}</body></html>`;
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === '/px') { res.setHeader('Content-Type', 'image/gif'); res.setHeader('Cache-Control', 'no-store'); res.end(PIXEL); return; }
  if (url.pathname === '/s.js') { res.setHeader('Content-Type', 'application/javascript'); res.setHeader('Cache-Control', 'no-store'); res.end('window.__s = (window.__s || 0) + 1;'); return; }
  if (url.pathname === '/heavy') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(heavyHtml); return; }
  res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end('<!doctype html><title>Local</title><h1>Local</h1>');
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const WEB = `http://127.0.0.1:${server.address().port}`;

function freePort() { return new Promise((res, rej) => { const s = net.createServer(); s.on('error', rej); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); }); }
async function targetList(port) { return (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()); }

const port = await freePort();
const t0 = Date.now();
const child = spawn(EXE, [], {
  env: { ...process.env, APPDATA: ROAMING, LOCALAPPDATA: LOCAL, KAZE_USAGE_FORCE_FOCUS: '1', WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`, KAZE_DEBUG: '1' },
  stdio: 'ignore', windowsHide: false,
});
let c = null;
while (Date.now() - t0 < 60000 && !c) { try { const list = await targetList(port); if (list.some((x) => x.type === 'page')) c = await connect(String(port)); } catch (e) { c = null; } if (!c) await sleep(150); }
await waitForApp(c, 45000);
const readyMs = Date.now() - t0;
const ev = (x) => c.evaluate(x);

// Página local pesada (150 imágenes + 40 scripts)
const t1 = Date.now();
await ev(`Kaze.send('tab_new', {url: ${JSON.stringify(WEB + '/heavy')}, activate: true})`);
let heavyOk = false;
while (Date.now() - t1 < 30000) {
  const snap = JSON.parse(await ev(`JSON.stringify({ active: Kaze.state.active_tab, tabs: Kaze.state.tabs })`));
  const tab = snap.tabs.find((t) => t.id === snap.active);
  if (tab && tab.url === `${WEB}/heavy` && !tab.loading && tab.title === 'Heavy local page') { heavyOk = true; break; }
  await sleep(25);
}
const heavyMs = Date.now() - t1;

// Google real
const t2 = Date.now();
await ev(`Kaze.send('tab_new', {url: 'https://www.google.com/search?q=navegador+kaze+rust', activate: true})`);
let googleOk = false; let googleMs = 0;
while (Date.now() - t2 < 40000) {
  const snap = JSON.parse(await ev(`JSON.stringify({ active: Kaze.state.active_tab, tabs: Kaze.state.tabs })`));
  const tab = snap.tabs.find((t) => t.id === snap.active);
  if (tab && /google\.com\/search/.test(tab.url || '') && !tab.loading && /Google/i.test(tab.title || '')) { googleOk = true; googleMs = Date.now() - t2; break; }
  await sleep(50);
}

try { await ev(`document.getElementById('win-close').click(); 1`); } catch (e) {}
await sleep(1500);
if (child.exitCode === null) child.kill();
c.close();

const klog = fs.existsSync(path.join(ROAMING, 'KAZE', 'kaze.log')) ? fs.readFileSync(path.join(ROAMING, 'KAZE', 'kaze.log'), 'utf8') : '';
const lines = klog.split(/\r?\n/).filter(Boolean);
function diff(patternA, patternB) {
  // Busca la primera línea A y la siguiente B y devuelve la diferencia en ms
  for (let i = 0; i < lines.length; i++) {
    if (patternA.test(lines[i])) {
      const ta = Number(lines[i].split(' ')[0]);
      for (let j = i + 1; j < lines.length; j++) {
        if (patternB.test(lines[j])) return Number(lines[j].split(' ')[0]) - ta;
      }
    }
  }
  return null;
}
const firstUiHtml = (lines.find((l) => l.includes('perf: ui html sent')) || '').split(' ')[0];
const firstUiReady = (lines.find((l) => l.includes('perf: ui ready')) || '').split(' ')[0];
const firstMainEnter = (lines.find((l) => l.includes('perf: main enter')) || '').split(' ')[0];
server.close();
const result = {
  label: LABEL, exe: EXE, readyMs, heavyOk, heavyMs, googleOk, googleMs,
  log: {
    mainEnterToUiReadyMs: firstMainEnter && firstUiReady ? Number(firstUiReady) - Number(firstMainEnter) : null,
    uiHtmlSentToUiReadyMs: firstUiHtml && firstUiReady ? Number(firstUiReady) - Number(firstUiHtml) : null,
    viewCreateMs: diff(/perf: create content view begin/, /perf: create content view end/),
    heavyNavMs: diff(/view created tab=\d+ private=false url=.*\/heavy/, /NavigationCompleted tab=\d+ success=true err=0 url=.*\/heavy/),
  },
  exceptions: exceptions(c.events).length,
};
console.log(JSON.stringify(result));
process.exit(heavyOk ? 0 : 1);
