// Sonda de filtros WebResourceRequested: mide carga de página con 190 recursos y bloqueo de dominios.
// Uso: node research/filter-probe.mjs <exe> [envKEY=value ...]
import { spawn } from 'node:child_process';
import { connect, sleep, waitForApp } from '../scripts/cdp-client.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';

const EXE = process.argv[2];
const EXTRA_ENV = {};
for (const kv of process.argv.slice(3)) { const i = kv.indexOf('='); EXTRA_ENV[kv.slice(0, i)] = kv.slice(i + 1); }
const BASE = path.join(os.tmpdir(), 'kaze-fp-' + Date.now().toString(36));
const ROAMING = path.join(BASE, 'Roaming');
const LOCAL = path.join(BASE, 'Local');
fs.mkdirSync(ROAMING, { recursive: true });
fs.mkdirSync(LOCAL, { recursive: true });
const PIXEL = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64');
const heavyHtml = `<!doctype html><html><head><meta charset="utf-8"><title>Heavy local page</title></head><body><h1>Carga local</h1>${Array.from({ length: 150 }, (_, i) => `<img src="/px?i=${i}" width="2" height="2">`).join('')}${Array.from({ length: 40 }, (_, i) => `<script src="/s.js?i=${i}"></script>`).join('')}</body></html>`;
const adHtml = `<!doctype html><html><head><meta charset="utf-8"><title>Ad test</title></head><body>
<h1>Ad test</h1>
<img src="https://doubleclick.net/a.png" width="1" height="1">
<img src="https://ads.doubleclick.net/b.png" width="1" height="1">
<script src="https://www.google-analytics.com/c.js"></script>
<img src="http://doubleclick.net/d.png" width="1" height="1">
<script src="https://example.com/ok.js"></script>
</body></html>`;
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === '/px') { res.setHeader('Content-Type', 'image/gif'); res.setHeader('Cache-Control', 'no-store'); res.end(PIXEL); return; }
  if (url.pathname === '/s.js') { res.setHeader('Content-Type', 'application/javascript'); res.setHeader('Cache-Control', 'no-store'); res.end('window.__s = (window.__s || 0) + 1;'); return; }
  if (url.pathname === '/heavy') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(heavyHtml); return; }
  if (url.pathname === '/adtest') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(adHtml); return; }
  res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end('<!doctype html><title>Local</title><h1>Local</h1>');
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const WEB = `http://127.0.0.1:${server.address().port}`;
function freePort() { return new Promise((res, rej) => { const s = net.createServer(); s.on('error', rej); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); }); }
async function targetList(port) { return (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()); }
const port = await freePort();
const child = spawn(EXE, [], { env: { ...process.env, ...EXTRA_ENV, APPDATA: ROAMING, LOCALAPPDATA: LOCAL, KAZE_USAGE_FORCE_FOCUS: '1', WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`, KAZE_DEBUG: '1' }, stdio: 'ignore', windowsHide: false });
let c = null; const t0 = Date.now();
while (Date.now() - t0 < 60000 && !c) { try { const list = await targetList(port); if (list.some((x) => x.type === 'page')) c = await connect(String(port)); } catch (e) { c = null; } if (!c) await sleep(150); }
await waitForApp(c, 45000);
const ev = (x) => c.evaluate(x);
const heavyRuns = [];
let ok = true;
for (let round = 1; round <= 3; round++) {
  const t1 = Date.now();
  const url = `${WEB}/heavy?run=${round}`;
  await ev(`Kaze.send('tab_new', {url: ${JSON.stringify(url)}, activate: true})`);
  let rOk = false;
  while (Date.now() - t1 < 40000) {
    const snap = JSON.parse(await ev(`JSON.stringify({ active: Kaze.state.active_tab, tabs: Kaze.state.tabs })`));
    const tab = snap.tabs.find((t) => t.id === snap.active);
    if (tab && tab.url === url && !tab.loading && tab.title === 'Heavy local page') { rOk = true; break; }
    await sleep(25);
  }
  heavyRuns.push(Date.now() - t1);
  if (!rOk) ok = false;
  await ev(`Kaze.send('tab_close', {id: Kaze.state.active_tab})`).catch(() => {});
  await sleep(400);
}
const heavyMs = Math.min(...heavyRuns);
// Página con anuncios/rastreadores
const t2 = Date.now();
await ev(`Kaze.send('tab_new', {url: ${JSON.stringify(WEB + '/adtest')}, activate: true})`);
let adTab = null;
while (Date.now() - t2 < 20000) {
  const snap = JSON.parse(await ev(`JSON.stringify({ active: Kaze.state.active_tab, tabs: Kaze.state.tabs })`));
  const tab = snap.tabs.find((t) => t.id === snap.active);
  if (tab && tab.url === `${WEB}/adtest` && !tab.loading && tab.title === 'Ad test') { adTab = tab; break; }
  await sleep(50);
}
await sleep(1200);
const adTab2 = JSON.parse(await ev(`JSON.stringify(Kaze.activeTab())`));
const stats = JSON.parse(await ev(`JSON.stringify(Kaze.state.stats)`));
let counters = null;
try { counters = JSON.parse(await ev(`Kaze.send('debug_counters').then(r => JSON.stringify(r))`)); } catch (e) { counters = { error: String(e).slice(0, 80) }; }
const klog = fs.readFileSync(path.join(ROAMING, 'KAZE', 'kaze.log'), 'utf8');
const testLines = klog.split(/\r?\n/).filter((l) => l.includes('test filter'));
console.log(JSON.stringify({ env: EXTRA_ENV, heavyOk: ok, heavyRuns, heavyMs, adBlocked: adTab2?.blocked, adTabError: adTab2?.error || null, stats, counters, testLines }));
try { await ev(`document.getElementById('win-close').click(); 1`); } catch (e) {}
await sleep(1500);
if (child.exitCode === null) child.kill();
c.close();
server.close();
process.exit(0);
