// Pruebas de navegación real: historial atrás/adelante, target=_blank, descarga, overlay de dirección.
import { connect, sleep, exceptions, waitForApp } from '../cdp-client.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const c = await connect();
await waitForApp(c);
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS' : 'FAIL') + ' · ' + name + (detail ? ' · ' + detail : '')); };
const evalv = (expr) => c.evaluate(expr);
const wait = (ms) => sleep(ms);
const activeTab = async () => { const s = JSON.parse(await evalv(`JSON.stringify({active:Kaze.state.active_tab, tabs:Kaze.state.tabs})`)); return s.tabs.find((t) => t.id === s.active); };
async function waitFor(expr, timeout = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await evalv(expr)) return true;
    await wait(150);
  }
  return false;
}

const token = Date.now().toString(36);
const payload = 'KAZE download test ' + token + '\n';
const server = http.createServer((req, res) => {
  if (req.url === '/page1') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><meta charset="utf-8"><title>Página Uno</title><h1>Página Uno</h1><a id="blank" href="/page2" target="_blank">abrir dos</a> <a id="same" href="/page2">misma pestaña</a> <a id="dl" href="/file-${token}.txt">descargar</a>`);
  } else if (req.url === '/page2') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><meta charset="utf-8"><title>Página Dos</title><h1>Página Dos</h1>`);
  } else if (req.url === `/file-${token}.txt`) {
    res.writeHead(200, { 'Content-Type': 'text/plain', 'Content-Disposition': `attachment; filename="kaze-test-${token}.txt"`, 'Content-Length': Buffer.byteLength(payload) });
    res.end(payload);
  } else { res.writeHead(404); res.end('no'); }
});
await new Promise((r) => server.listen(8765, '127.0.0.1', r));

async function targetList() { return (await (await fetch('http://127.0.0.1:9223/json/list')).json()); }
async function evalInTarget(matchUrl, expr) {
  const list = await targetList();
  const t = list.find((x) => x.type === 'page' && x.url.startsWith(matchUrl));
  if (!t) return { error: 'target not found', urls: list.map((x) => x.url).filter((u) => !u.startsWith('data:')) };
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  const res = await new Promise((resolve) => {
    ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id === 1) resolve(m.result); };
    ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true, awaitPromise: true } }));
  });
  ws.close();
  return res?.result?.value;
}

// 1. Navigate to local page1
await evalv(`Kaze.closeSidebar(); Kaze.navigate('kaze://start'); 1`);
await wait(500);
await evalv(`Kaze.navigate('http://127.0.0.1:8765/page1'); 1`);
await waitFor(`Kaze.state.tabs.some(t=>t.id===Kaze.state.active_tab && t.url==='http://127.0.0.1:8765/page1' && !t.loading && t.title==='Página Uno')`);
await wait(250);
let tab = await activeTab();
check('carga página local 1', tab.url === 'http://127.0.0.1:8765/page1' && tab.title === 'Página Uno' && !tab.loading, JSON.stringify({ url: tab.url, title: tab.title, err: tab.error }));

// 2. Same-tab link → back → forward
const clicked = await evalInTarget('http://127.0.0.1:8765/page1', `document.getElementById('same').click(); 1`);
await waitFor(`Kaze.state.tabs.some(t=>t.id===Kaze.state.active_tab && t.url==='http://127.0.0.1:8765/page2' && !t.loading)`);
await wait(200);
tab = await activeTab();
check('clic en enlace en la misma pestaña', clicked === 1 && tab.url === 'http://127.0.0.1:8765/page2' && tab.title === 'Página Dos', JSON.stringify({ url: tab.url, title: tab.title }));
check('botón atrás habilitado', tab.can_go_back === true, '');
await evalv(`Kaze.navAction('back'); 1`);
await waitFor(`Kaze.state.tabs.some(t=>t.id===Kaze.state.active_tab && t.url==='http://127.0.0.1:8765/page1' && !t.loading)`);
await wait(200);
tab = await activeTab();
check('atrás vuelve a página 1', tab.url === 'http://127.0.0.1:8765/page1', tab.url);
check('botón adelante habilitado', tab.can_go_forward === true, '');
await evalv(`Kaze.navAction('forward'); 1`);
await waitFor(`Kaze.state.tabs.some(t=>t.id===Kaze.state.active_tab && t.url==='http://127.0.0.1:8765/page2' && !t.loading)`);
await wait(200);
tab = await activeTab();
check('adelante vuelve a página 2', tab.url === 'http://127.0.0.1:8765/page2', tab.url);

// 3. target=_blank opens a KAZE tab
await evalv(`Kaze.navAction('back'); 1`);
await waitFor(`Kaze.state.tabs.some(t=>t.id===Kaze.state.active_tab && t.url==='http://127.0.0.1:8765/page1' && !t.loading)`);
await wait(200);
const tabsBefore = JSON.parse(await evalv(`JSON.stringify(Kaze.state.tabs.map(t=>t.id))`)).length;
const clickBlank = await evalInTarget('http://127.0.0.1:8765/page1', `document.getElementById('blank').click(); 1`);
await waitFor(`Kaze.state.tabs.length===${tabsBefore + 1} && Kaze.state.tabs.some(t=>t.id===Kaze.state.active_tab && t.url==='http://127.0.0.1:8765/page2' && !t.loading)`, 8000);
const tabsAfter = JSON.parse(await evalv(`JSON.stringify(Kaze.state.tabs.map(t=>t.id))`)).length;
tab = await activeTab();
check('target=_blank abre una nueva pestaña de KAZE', clickBlank === 1 && tabsAfter === tabsBefore + 1 && tab.url === 'http://127.0.0.1:8765/page2', JSON.stringify({ before: tabsBefore, after: tabsAfter, activeUrl: tab.url }));

// close the new tab and go back to page1 tab
await evalv(`Kaze.send('tab_close',{id:${tab.id}}); 1`);
await waitFor(`Kaze.state.tabs.some(t=>t.id===Kaze.state.active_tab && t.url==='http://127.0.0.1:8765/page1' && !t.loading)`);
await wait(400);
tab = await activeTab();
check('al cerrar vuelve a la pestaña anterior', tab.url === 'http://127.0.0.1:8765/page1' && !tab.loading, JSON.stringify({ url: tab.url, loading: tab.loading }));

// 4. Download via link
await evalInTarget('http://127.0.0.1:8765/page1', `document.getElementById('dl').click(); 1`);
await waitFor(`Kaze.state.downloads.some(d=>d.url.includes('/file-${token}.txt') && d.state==='completed')`, 8000);
await wait(250);
const downloads = JSON.parse(await evalv(`JSON.stringify(Kaze.state.downloads)`));
const dl = downloads.find((d) => d.url.includes(`/file-${token}.txt`));
check('descarga registrada por Rust', !!dl, JSON.stringify(dl || {}));
if (dl) {
  const expected = path.join(os.homedir(), 'Downloads', `kaze-test-${token}.txt`);
  const exists = fs.existsSync(dl.path) || fs.existsSync(expected);
  const filePath = fs.existsSync(dl.path) ? dl.path : expected;
  check('archivo descargado en disco', exists, filePath);
  check('descarga completada', dl.state === 'completed', dl.state + ' · ' + dl.path);
  if (exists) check('contenido descargado correcto', fs.readFileSync(filePath, 'utf8') === payload, fs.readFileSync(filePath, 'utf8').trim());
}

// 5. Address overlay suggestions
await evalv(`Kaze.openAddress(); 1`);
await wait(300);
const overlay = JSON.parse(await evalv(`JSON.stringify({open:Kaze.ui.addressOpen, overlayVisible:!document.getElementById('address-overlay').classList.contains('hidden'), suggestions:Kaze.ui.suggestions.map(s=>({k:s.kind,t:s.title}))})`));
check('overlay de dirección se abre con sugerencias', overlay.open && overlay.overlayVisible && overlay.suggestions.length > 0, JSON.stringify(overlay.suggestions.slice(0, 3)));
await evalv(`(() => { const i=document.getElementById('address-input'); i.value='Página'; i.dispatchEvent(new Event('input',{bubbles:true})); return 1; })()`);
await wait(250);
const sug = JSON.parse(await evalv(`JSON.stringify(Kaze.ui.suggestions.map(s=>({k:s.kind,t:s.title,u:s.url})))`));
check('sugerencias filtran historial/marcadores', sug.some((s) => s.k === 'history' && s.u && s.u.includes('127.0.0.1:8765/page')), JSON.stringify(sug.slice(0, 4)));
await evalv(`Kaze.closeAddress(); 1`);
await wait(250);
check('overlay de dirección se cierra', (await evalv(`Kaze.ui.addressOpen`)) === false, '');

// 6. Light mute affects page content
await evalv(`Kaze.send('light_mute',{enabled:true}); 1`);
await wait(500);
const filterOn = await evalInTarget('http://127.0.0.1:8765/page1', `document.documentElement.style.filter`);
check('Light Mute aplica filtro a la página', String(filterOn).includes('brightness'), String(filterOn));
await evalv(`Kaze.send('light_mute',{enabled:false}); 1`);
await wait(400);

// 7. Reopen closed tab
const beforeReopen = JSON.parse(await evalv(`JSON.stringify(Kaze.state.tabs.map(t=>t.id))`)).length;
await evalv(`Kaze.send('tab_reopen'); 1`);
await wait(1000);
const afterReopen = JSON.parse(await evalv(`JSON.stringify(Kaze.state.tabs.map(t=>t.id))`)).length;
check('reabrir pestaña cerrada', afterReopen === beforeReopen + 1, JSON.stringify({ beforeReopen, afterReopen }));

console.log('EXCEPTIONS:', JSON.stringify(exceptions(c.events).filter((x) => !/favicon/i.test(x))));
console.log(`SUMMARY: ${results.filter((r) => r.ok).length}/${results.length} passed`);
fs.writeFileSync(path.join(os.homedir(), 'Downloads', 'KAZE', 'research', 'logs-navigation-check.json'), JSON.stringify({ results, when: new Date().toISOString() }, null, 2));
c.close();
server.close();
process.exit(0);
