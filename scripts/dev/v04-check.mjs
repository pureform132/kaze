// Pruebas E2E de KAZE 0.4.0 sobre el ejecutable real (Rust + WebView2 + interfaz).
// Uso: node scripts/dev/v04-check.mjs [ruta\a\KAZE.exe]
// Cubre: limpieza de funciones retiradas, Monte Fuji en la barra, sitios anclados y
// extensiones en el riel, instalar desde Chrome Web Store, estadísticas de uso,
// modo incógnito y persistencia. Usa un perfil aislado (APPDATA/LOCALAPPDATA temporales).
import { spawn } from 'node:child_process';
import { connect, sleep, exceptions, waitForApp } from '../cdp-client.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const EXE = path.resolve(process.argv[2] || process.env.KAZE_EXE || path.join(ROOT, 'dist', 'KAZE.exe'));
const OUT = process.argv[3] || path.join(ROOT, 'research', 'v04-check-result.json');
const stamp = Date.now().toString(36);
const BASE = path.join(os.tmpdir(), `kaze-v04-${stamp}`);
const ROAMING = path.join(BASE, 'Roaming');
const LOCAL = path.join(BASE, 'Local');
const FIX = path.join(BASE, 'fixtures');
for (const d of [ROAMING, LOCAL, FIX]) fs.mkdirSync(d, { recursive: true });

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
  const p = url.pathname;
  requests.push({ path: p + url.search, time: Date.now(), headers: req.headers });
  const cookie = req.headers.cookie || '';
  const userMatch = /kaze_sesion=([^;]+)/.exec(cookie);
  const currentUser = userMatch ? decodeURIComponent(userMatch[1]) : '';
  if (p === '/login' && req.method === 'POST') {
    let data = '';
    req.on('data', (c) => { data += c; });
    req.on('end', () => {
      const params = new URLSearchParams(data);
      const user = params.get('user') || 'demo';
      res.writeHead(302, { 'Set-Cookie': `kaze_sesion=${encodeURIComponent(user)}; Path=/; Max-Age=86400; HttpOnly`, Location: '/account' });
      res.end();
    });
    return;
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (p === '/account') {
    res.end(html(currentUser ? `<h1 id="welcome">Sesión iniciada, ${currentUser}</h1>` : `<h1 id="welcome">Inicia sesión</h1>`, 'Mi cuenta'));
  } else if (p === '/login') {
    res.end(html(`<h1>Iniciar sesión</h1><form method="post" action="/login"><input id="user" name="user" placeholder="Usuario"><input id="pass" name="pass" type="password" placeholder="Contraseña"><button id="login-submit" type="submit">Entrar</button></form>`, 'Iniciar sesión'));
  } else if (p === '/uso') {
    res.end(html(`<h1 id="uso-title">Página de uso</h1><p>Contenido local para medir tiempo.</p>`, 'Página de uso'));
  } else if (p === '/privada') {
    res.end(html(`<h1 id="privada-title">Página privada</h1>`, 'Página privada'));
  } else if (p === '/adblock') {
    res.end(html(`<h1 id="adblock-title">Página con anuncios</h1>
      <img src="https://doubleclick.net/pixel.png" width="1" height="1" alt="">
      <script src="https://www.googletagmanager.com/gtm.js"></script>
      <script src="https://www.google-analytics.com/analytics.js"></script>
      <script src="https://static.hotjar.com/c/hotjar.js"></script>`, 'Adblock test'));
  } else if (p === '/target') {
    res.end(html(`<h1 id="target-title">Destino de la extensión</h1>`, 'Destino'));
  } else if (p === '/headers') {
    res.end(html(`<h1 id="headers-title">Cabeceras</h1>`, 'Cabeceras'));
  } else {
    res.end(html(`<h1 id="home">KAZE v0.4</h1>`, 'KAZE v0.4'));
  }
});
await new Promise((r) => server.listen(0, r));
const WEB = `http://127.0.0.1:${server.address().port}`;
const LOCALHOST_WEB = `http://localhost:${server.address().port}`;

// ---------------------------------------------------------------- extensiones de prueba
function writeFolder(dir, files) {
  fs.rmSync(dir, { recursive: true, force: true });
  for (const [name, data] of Object.entries(files)) {
    const p = path.join(dir, name);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, data);
  }
}
function makeExtFiles({ name, version, marker, popup, targetUrl }) {
  const manifest = {
    manifest_version: 3,
    name,
    version,
    description: `${name}: extensión de prueba para KAZE`,
    permissions: ['storage'],
    action: { default_title: name },
    content_scripts: [{ matches: ['http://*/*'], js: ['content.js'], css: ['content.css'] }],
  };
  const files = {};
  files['content.js'] = `document.documentElement.setAttribute('data-kaze-ext', ${J(marker)});\n(function(){ var d = document.createElement('div'); d.id = 'kaze-ext-marker'; d.setAttribute('data-kaze-ext-marker', ${J(marker)}); d.textContent = 'ext:' + ${J(marker)}; if (document.body) document.body.appendChild(d); })();\n`;
  files['content.css'] = `#kaze-ext-marker { color: rgb(1, 2, 3); font-weight: 700; }`;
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
      window.parent.postMessage({ source: 'kaze-ext-popup', type: 'probe', event: 'loaded', count: n, extId: chrome.runtime.id, name: chrome.runtime.getManifest().name, msg: chrome.i18n.getMessage('extensionName') }, '*');
    });
  });
  document.getElementById('open').addEventListener('click', function () { chrome.tabs.create({ url: ${J(targetUrl)} }); });
})();
</script></body></html>`;
  }
  files['manifest.json'] = JSON.stringify(manifest, null, 2);
  return files;
}
const EXT_MAIN = path.join(FIX, 'ext-main');
writeFolder(EXT_MAIN, makeExtFiles({ name: 'KAZE Test Ext', version: '1.2.3', marker: 'kaze-test-ext', popup: true, targetUrl: `${WEB}/target` }));
const EXT_NOPOPUP = path.join(FIX, 'ext-nopopup');
writeFolder(EXT_NOPOPUP, makeExtFiles({ name: 'KAZE Sin Popup', version: '1.0.0', marker: 'kaze-no-popup', popup: false }));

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
      KAZE_USAGE_FORCE_FOCUS: '1',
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
  U = { c, port, exePid: child.pid };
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
const pinned = async () => JSON.parse(await ev(`JSON.stringify(Kaze.state.pinned_sites)`));
const usage = async () => JSON.parse(await ev(`JSON.stringify(Kaze.state.usage)`));

async function targetList(port) { return (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()); }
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
  return JSON.parse(await ev(`Kaze.send('tab_new', ${J(args)}).then(r => JSON.stringify(r))`));
}
async function waitTabLoaded(url, timeout = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const t = (await tabs()).find((x) => x.url === url && !x.loading);
    if (t) return t;
    await sleep(200);
  }
  return null;
}
async function loginOnTarget(port, match, user) {
  return evalTarget(port, match, `(() => { const u = document.getElementById('user'); u.value = ${J(user)}; u.dispatchEvent(new Event('input', { bubbles: true })); const p = document.getElementById('pass'); p.value = 'kaze'; p.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('login-submit').click(); return 1; })()`);
}

let port = 0;
let exitCode = 1;
try {
  port = await freePort();
  const first = await launch(port);
  note(`Ejecutable: ${EXE}`);
  note(`Perfil aislado: ${BASE}`);
  note(`CDP: 127.0.0.1:${port} · servidor local: ${WEB}`);
  check('0.4.0: arranque con la interfaz lista', first.ms < 40000, `${first.ms} ms`);
  check('0.4.0: versión mostrada por el backend', (await ev(`Kaze.state.version`)) === '0.4.0', String(await ev(`Kaze.state.version`)));

  // ---------------------------------------------------------------- 1. Limpieza de funciones
  const catalog = JSON.parse(await ev(`JSON.stringify(Kaze.state.micro_functions)`));
  check('micro-funciones: catálogo reducido a 21 elementos', catalog.total === 21 && catalog.items.length === 21, `total=${catalog.total}`);
  check('micro-funciones: 21 implementadas y 3 categorías (Sonido 1, Pestañas 10, Privacidad 10)', catalog.implemented === 21 && catalog.categories['Sonido'] === 1 && catalog.categories['Pestañas'] === 10 && catalog.categories['Privacidad'] === 10, J(catalog.categories));
  const removedIds = ['break_reminder', 'breath_guide', 'head_cleanse', 'binaural_beats', 'light_mute', 'noise_mute', 'eye_support', 'bonsai_calm', 'focus_mode'];
  const removedNames = ['Pausa consciente programada', 'Respiración guiada', 'Head Cleanse', 'Binaural Beats', 'Light Mute', 'Noise Mute', 'Eye Support', 'Bonsái y viento', 'Modo enfoque'];
  check('micro-funciones: retiradas respiración, Head Cleanse, binaurales, Eye Support, Light/Noise Mute, pausa y enfoque', catalog.items.every((i) => !removedIds.includes(i.id) && !removedNames.includes(i.name)), catalog.items.map((i) => i.name).join(' | '));
  check('micro-funciones: se conserva Sonidos de fondo', catalog.items.some((i) => i.id === 'soundscapes' && i.name === 'Sonidos de fondo'), '');
  const metaKeys = JSON.parse(await ev(`JSON.stringify(Object.keys(Kaze.sidebarMeta))`));
  check('paneles retirados: Air, Boosts, Respiro y Notas ya no existen en la interfaz', !['air', 'boosts', 'break', 'notes'].some((k) => metaKeys.includes(k)), J(metaKeys));
  check('paneles nuevos: Uso de KAZE y Sitios anclados presentes', metaKeys.includes('usage') && metaKeys.includes('pinned') && metaKeys.includes('soundscapes') && metaKeys.includes('extensions'), '');
  const railItems = JSON.parse(await ev(`JSON.stringify(Kaze.railItems())`));
  check('riel por defecto: sin Air, Boosts, Respiro ni Notas', !['air', 'boosts', 'break', 'notes'].some((k) => railItems.includes(k)), J(railItems));
  check('riel por defecto: Sonidos, Uso, Anclados y Extensiones visibles', ['soundscapes', 'usage', 'pinned', 'extensions'].every((k) => railItems.includes(k)), '');
  const railDom = JSON.parse(await ev(`JSON.stringify(Array.from(document.querySelectorAll('#rail-scroll [data-panel]')).map(b => b.getAttribute('data-panel')))`));
  check('riel DOM: no hay botones de paneles retirados', !['air', 'boosts', 'break', 'notes'].some((k) => railDom.includes(k)), J(railDom));
  const chips = JSON.parse(await ev(`JSON.stringify(Array.from(document.querySelectorAll('.quick-chips .quick-chip')).map(b => b.innerText.trim()))`));
  check('portada: accesos directos útiles (Sonidos de fondo, Anclar web actual, Mi uso)', chips.length === 3 && chips.includes('Sonidos de fondo') && chips.includes('Anclar web actual') && chips.includes('Mi uso'), J(chips));
  await ev(`Kaze.openSidebar('menu'); 1`);
  await sleep(400);
  const menuText = String(await ev(`(document.getElementById('panel-body')?.innerText || '')`));
  check('menú: sin Air, Boosts, Respiro ni Notas', !/Tomar un respiro|Head Cleanse|Binaural|Respiro|\bNotas\b|\bAir\b|\bBoosts\b/.test(menuText), menuText.replace(/\s+/g, ' ').slice(0, 140));
  check('menú: incluye Sonidos de fondo, Sitios anclados y Uso de KAZE', menuText.includes('Sonidos de fondo') && menuText.includes('Sitios anclados') && menuText.includes('Uso de KAZE'), '');
  await ev(`Kaze.closeSidebar(); 1`);
  await ev(`Kaze.ui.settingsSection = 'sidebar'; Kaze.goInternal('settings'); 1`);
  await waitFor(`(document.getElementById('internal-view')?.innerText || '').includes('Herramientas visibles')`, 6000);
  const sideLabels = JSON.parse(await ev(`JSON.stringify(Array.from(document.querySelectorAll('.checklist-grid [data-sidebar-item]')).map(b => b.getAttribute('data-sidebar-item')))`));
  check('Configuración → Barra lateral: solo herramientas vigentes', sideLabels.includes('usage') && sideLabels.includes('pinned') && sideLabels.includes('soundscapes') && !['air', 'boosts', 'break', 'notes'].some((k) => sideLabels.includes(k)), J(sideLabels));
  await ev(`Kaze.ui.settingsSection = 'look'; Kaze.renderInternal(); 1`);
  await sleep(300);
  check('Configuración → Apariencia: interruptor del Monte Fuji y sin modo enfoque', (await ev(`!!document.querySelector('[data-toggle="fuji"]') && !document.querySelector('[data-toggle="focus_mode"]') && !document.querySelector('[data-toggle="break_reminder"]')`)) === true, '');
  const sidebarSettingsText = String(await ev(`(document.getElementById('internal-view')?.innerText || '')`));
  check('Configuración → Apariencia: textos sin respiración ni bienestar', !/respiraci|respiro|bienestar|Head Cleanse|binaural/i.test(sidebarSettingsText), '');

  // Sonidos de fondo siguen funcionando
  await ev(`Kaze.openSidebar('soundscapes'); 1`);
  await waitFor(`document.querySelectorAll('.sound-card').length === 9`, 6000);
  check('panel Sonidos de fondo: 9 sonidos disponibles', (await ev(`document.querySelectorAll('.sound-card').length`)) === 9, String(await ev(`document.querySelectorAll('.sound-card').length`)));
  await ev(`document.querySelector('[data-sound="rain"]').click(); 1`);
  const rainOn = await waitFor(`window.KazeAudio && KazeAudio.getSoundscape() && KazeAudio.getSoundscape().id === 'rain' && Kaze.ui.soundscape.id === 'rain'`, 6000);
  check('sonido de fondo: Lluvia suena', rainOn, JSON.stringify(await ev(`window.KazeAudio && KazeAudio.getSoundscape() ? KazeAudio.getSoundscape().id : null`)));
  await ev(`document.getElementById('sound-stop').click(); 1`);
  const rainOff = await waitFor(`window.KazeAudio && KazeAudio.getSoundscape() === null && Kaze.ui.soundscape.id === null`, 6000);
  check('sonido de fondo: se detiene', rainOff, '');
  await ev(`Kaze.closeSidebar(); document.getElementById('air-quick-btn').click(); 1`);
  const quickSound = await waitFor(`Kaze.ui.sidebar === 'soundscapes'`, 5000);
  check('botón de la barra superior abre Sonidos de fondo', quickSound, `sidebar=${await ev(`Kaze.ui.sidebar`)}`);
  await ev(`Kaze.closeSidebar(); 1`);

  // ---------------------------------------------------------------- 2. Monte Fuji
  const fuji1 = JSON.parse(await ev(`JSON.stringify(window.KazeFuji ? KazeFuji.getInfo() : null)`));
  check('Monte Fuji: lienzo montado y visible en la barra de pestañas', !!fuji1 && fuji1.mounted && fuji1.enabled && fuji1.visible && fuji1.width >= 72 && fuji1.height >= 12, J(fuji1));
  check('Monte Fuji: dentro del hueco libre de la barra y sin capturar el ratón', (await ev(`(() => { const c = document.getElementById('fuji-canvas'); return !!c && c.parentElement.id === 'drag-region' && getComputedStyle(c).pointerEvents === 'none'; })()`)) === true, '');
  const framesBefore = (await ev(`KazeFuji.getInfo().frames`));
  await sleep(1000);
  const framesAfter = (await ev(`KazeFuji.getInfo().frames`));
  check('Monte Fuji: animación en marcha (frames avanzan)', framesAfter > framesBefore, `${framesBefore} → ${framesAfter}`);
  await ev(`Kaze.openCommandPalette(); Kaze.openModal({title: 'Prueba', text: 'z-index'}); 1`);
  await sleep(200);
  const zInfo = JSON.parse(await ev(`JSON.stringify({ top: getComputedStyle(document.getElementById('chrome-top')).zIndex, palette: getComputedStyle(document.getElementById('command-palette')).zIndex, modal: getComputedStyle(document.querySelector('.modal-scrim')).zIndex, toast: getComputedStyle(document.getElementById('toast-stack')).zIndex })`));
  await ev(`Kaze.closeModal(); Kaze.closeCommandPalette(); 1`);
  check('Monte Fuji: las ventanas/overlays quedan por encima de la animación', Number(zInfo.top) === 40 && Number(zInfo.palette) > 40 && Number(zInfo.modal) > 40 && Number(zInfo.toast) > 40, J(zInfo));
  await ev(`Kaze.send('setting_set', {key: 'fuji', value: false})`);
  const fujiOff = await waitFor(`document.body.classList.contains('no-fuji') && KazeFuji.getInfo().enabled === false && getComputedStyle(document.getElementById('fuji-canvas')).display === 'none'`, 5000);
  check('Monte Fuji: el ajuste lo apaga y oculta', fujiOff, `enabled=${await ev(`KazeFuji.getInfo().enabled`)}`);
  await ev(`Kaze.send('setting_set', {key: 'fuji', value: true})`);
  const fujiOn = await waitFor(`!document.body.classList.contains('no-fuji') && KazeFuji.getInfo().enabled === true && getComputedStyle(document.getElementById('fuji-canvas')).display !== 'none'`, 5000);
  check('Monte Fuji: el ajuste lo vuelve a encender', fujiOn, '');
  await ev(`Kaze.send('setting_set', {key: 'reduce_motion', value: true})`);
  const fujiStill = await waitFor(`KazeFuji.getInfo().motion === false && KazeFuji.getInfo().running === false`, 5000);
  check('Monte Fuji: con «Reducir movimiento» se detiene', fujiStill, J(await ev(`JSON.stringify(KazeFuji.getInfo())`)));
  await ev(`Kaze.send('setting_set', {key: 'reduce_motion', value: false})`);
  await waitFor(`KazeFuji.getInfo().motion === true`, 5000);
  await ev(`Kaze.send('setting_set', {key: 'theme', value: 'dark'})`);
  const themeDark = await waitFor(`KazeFuji.getInfo().theme === 'dark' && document.documentElement.getAttribute('data-theme') === 'dark'`, 5000);
  check('Monte Fuji: cambia con el tema oscuro', themeDark, `theme=${await ev(`KazeFuji.getInfo().theme`)}`);
  await ev(`Kaze.send('setting_set', {key: 'theme', value: 'light'})`);
  await waitFor(`KazeFuji.getInfo().theme === 'light'`, 5000);

  // ---------------------------------------------------------------- 3. Sitios anclados
  await openTab(`${WEB}/uso`);
  const usoTab = await waitTabLoaded(`${WEB}/uso`);
  check('página local /uso cargada', !!usoTab, usoTab ? String(usoTab.title) : '');
  await ev(`Kaze.openSidebar('pinned'); 1`);
  await waitFor(`!!document.getElementById('pin-site-current') && !document.getElementById('pin-site-current').disabled`, 6000);
  await ev(`document.getElementById('pin-site-current').click(); 1`);
  const pinned1 = await waitFor(`Kaze.state.pinned_sites.length === 1 && Kaze.state.pinned_sites[0].url === ${J(WEB + '/uso')}`, 8000);
  let plist = await pinned();
  check('anclar la pestaña actual desde el panel', pinned1 && plist[0].title === 'Página de uso', J(plist));
  const railSite = await waitFor(`!!document.querySelector('#rail-scroll [data-rail-site="${WEB}/uso"]')`, 5000);
  check('la web anclada aparece en el riel lateral', railSite, String(await ev(`document.querySelector('#rail-scroll [data-rail-site="${WEB}/uso"]')?.getAttribute('data-tip') || ''`)));
  await ev(`(() => { document.getElementById('pin-site-title').value = 'Ejemplo'; document.getElementById('pin-site-url').value = 'example.com'; document.getElementById('pin-site-add').click(); return 1; })()`);
  const pinned2 = await waitFor(`Kaze.state.pinned_sites.length === 2 && Kaze.state.pinned_sites.some(p => p.url === 'https://example.com')`, 8000);
  plist = await pinned();
  check('añadir un sitio anclado manualmente (normaliza https://)', pinned2 && plist.some((p) => p.url === 'https://example.com' && p.title === 'Ejemplo'), J(plist.map((p) => p.title + '|' + p.url)));
  const tabsBefore = (await tabs()).length;
  await ev(`document.querySelector('#rail-scroll [data-rail-site="${WEB}/uso"]').click(); 1`);
  const openedFromRail = await waitFor(`Kaze.state.tabs.length === ${tabsBefore + 1} && Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.url === ${J(WEB + '/uso')})`, 10000);
  check('pulsar un sitio anclado del riel lo abre en una pestaña nueva', openedFromRail, `pestañas=${(await tabs()).length}`);
  const exId = plist.find((p) => p.url === 'https://example.com').id;
  await ev(`document.querySelector('[data-pinned-del="${exId}"]').click(); 1`);
  const removedPin = await waitFor(`Kaze.state.pinned_sites.length === 1 && Kaze.state.pinned_sites[0].url === ${J(WEB + '/uso')}`, 8000);
  check('quitar un sitio anclado desde el panel', removedPin, J((await pinned()).map((p) => p.url)));

  // ---------------------------------------------------------------- 4. Extensiones en el riel + Chrome Web Store
  const extMain = JSON.parse(await ev(`Kaze.send('extension_install', {input: ${J(EXT_MAIN)}}).then(r => JSON.stringify(r))`));
  check('instalar extensión local (carpeta) con content script y popup', extMain && extMain.name === 'KAZE Test Ext' && extMain.has_popup === true && extMain.content_blocks === 1, J({ name: extMain?.name, popup: extMain?.has_popup, blocks: extMain?.content_blocks }));
  const extNoPopup = JSON.parse(await ev(`Kaze.send('extension_install', {input: ${J(EXT_NOPOPUP)}}).then(r => JSON.stringify(r))`));
  check('instalar segunda extensión local sin popup', extNoPopup && extNoPopup.name === 'KAZE Sin Popup' && extNoPopup.has_popup === false, J({ name: extNoPopup?.name, popup: extNoPopup?.has_popup }));
  const railExts = await waitFor(`document.querySelectorAll('#rail-scroll [data-rail-ext]').length === 2`, 5000);
  check('las extensiones aparecen como botones en el riel lateral', railExts, J(JSON.parse(await ev(`JSON.stringify(Array.from(document.querySelectorAll('#rail-scroll [data-rail-ext]')).map(b => b.getAttribute('data-rail-ext') + '|' + b.getAttribute('data-tip')))`))));
  await ev(`window.__popupMsgs = []; window.addEventListener('message', (e) => { if (e.data && e.data.source === 'kaze-ext-popup') window.__popupMsgs.push(e.data); }); 1`);
  await ev(`document.querySelector('#rail-scroll [data-rail-ext="${extMain.id}"]').click(); 1`);
  const popupOpen = await waitFor(`!!document.getElementById('ext-popup-frame') && !document.getElementById('ext-popup-root').classList.contains('hidden')`, 6000);
  const popupProbe = await waitFor(`(window.__popupMsgs || []).some(m => m.type === 'probe' && m.event === 'loaded' && m.count === 1 && m.extId === ${J(extMain.id)})`, 15000);
  check('pulsar la extensión en el riel abre su popup y ejecuta su JS', popupOpen && popupProbe, J(JSON.parse(await ev(`JSON.stringify((window.__popupMsgs || []).find(m => m.type === 'probe' && m.event === 'loaded') || {})`))));
  await ev(`document.getElementById('ext-popup-close').click(); 1`);
  await waitFor(`Kaze.ui.extPopupOpen === false`, 4000);
  await ev(`window.__popupMsgs = []; document.querySelector('#rail-scroll [data-rail-ext="${extNoPopup.id}"]').click(); 1`);
  await sleep(600);
  const noPopupToast = String(await ev(`(document.getElementById('toast-stack')?.innerText || '')`));
  check('extensión sin popup: avisa en lugar de abrir una ventana vacía', noPopupToast.includes('no tiene popup') && (await ev(`Kaze.ui.extPopupOpen === false`)) === true, noPopupToast.replace(/\s+/g, ' ').slice(0, 120));
  // Desactivar la oculta del riel
  await ev(`Kaze.send('extension_toggle', {id: ${J(extMain.id)}, enabled: false})`);
  const railHidden = await waitFor(`!document.querySelector('#rail-scroll [data-rail-ext="${extMain.id}"]')`, 5000);
  check('desactivar una extensión la quita del riel', railHidden, '');
  await ev(`Kaze.send('extension_toggle', {id: ${J(extMain.id)}, enabled: true})`);
  await waitFor(`!!document.querySelector('#rail-scroll [data-rail-ext="${extMain.id}"]')`, 5000);

  // Contenido de la extensión en página local vs privada
  await openTab(`${WEB}/uso?ext=1`);
  await waitTabLoaded(`${WEB}/uso?ext=1`);
  const extMarker = await waitTarget(port, '/uso?ext=1', `document.querySelectorAll('[data-kaze-ext-marker="kaze-test-ext"]').length`, (v) => v >= 1);
  check('content script de la extensión se ejecuta en páginas locales', extMarker >= 1, `marcadores=${extMarker}`);

  // Chrome Web Store: chip «Añadir a KAZE» en la barra de direcciones e instalación real
  const CWS_ID = 'fihnjjcciajhdojfnbdddfaoknhalnja';
  await openTab(`https://chromewebstore.google.com/detail/i-dont-care-about-cookies/${CWS_ID}`);
  const cwsUrl = await waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && /chromewebstore\\.google\\.com/.test(t.url || ''))`, 20000);
  const cwsChip = await waitFor(`(() => { const b = document.getElementById('cws-install-btn'); return !!b && !b.classList.contains('hidden') && !b.disabled; })()`, 15000);
  check('Chrome Web Store: al entrar en la ficha aparece «Añadir a KAZE» en la barra', cwsUrl && cwsChip, `url=${(await active())?.url || ''}`);
  await ev(`document.getElementById('cws-install-btn').click(); 1`);
  const cwsInstalled = await waitFor(`Kaze.state.extensions.some(e => e.id === ${J(CWS_ID)} && e.name === "I don't care about cookies")`, 120000);
  const cwsExt = (await exts()).find((e) => e.id === CWS_ID) || {};
  check('Chrome Web Store: pulsar «Añadir a KAZE» descarga e instala la extensión real', cwsInstalled && cwsExt.source === 'store' && cwsExt.version === '3.7.1', J({ name: cwsExt.name, version: cwsExt.version, source: cwsExt.source }));
  check('Chrome Web Store: la compatibilidad se indica honestamente (Parcial por service worker/reglas de red)', String(cwsExt.compatibility_note || '').startsWith('Parcial:') && /background\/service worker/.test(String(cwsExt.compatibility_note || '')), String(cwsExt.compatibility_note || '').slice(0, 160));
  await ev(`Kaze.openSidebar('extensions'); 1`);
  await waitFor(`!!document.getElementById('ext-open-cws')`, 6000);
  const tabsBeforeCws = (await tabs()).length;
  await ev(`document.getElementById('ext-open-cws').click(); 1`);
  const cwsOpened = await waitFor(`Kaze.state.tabs.length === ${tabsBeforeCws + 1} && Kaze.state.tabs.some(t => /chromewebstore\\.google\\.com/.test(t.url || ''))`, 10000);
  check('panel Extensiones: «Abrir Chrome Web Store» abre la tienda en una pestaña', cwsOpened, '');
  check('panel Extensiones: explica cómo instalar desde la tienda y los límites reales', (await ev(`document.getElementById('panel-body').innerText.includes('Añadir a KAZE') && document.getElementById('panel-body').innerText.includes('No se ejecutan service workers/background')`)) === true, '');

  // ---------------------------------------------------------------- 5. Estadísticas de uso
  const usageReady = await waitFor(`Kaze.state.usage.total_seconds >= 10 && Kaze.state.usage.today_seconds >= 10`, 30000);
  let u1 = await usage();
  const today = new Date();
  const todayKey = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
  check('uso: mide tiempo en KAZE y hoy mientras el navegador está activo', usageReady && u1.total_seconds >= 10 && u1.today_key === todayKey && u1.days.some((d) => d.day === todayKey && d.seconds >= 10), J({ total: u1.total_seconds, today: u1.today_seconds, key: u1.today_key }));
  const usageSite = await waitFor(`Kaze.state.usage.sites.some(s => s.host === '127.0.0.1' && s.seconds >= 5)`, 20000);
  let u2 = await usage();
  const site = u2.sites.find((s) => s.host === '127.0.0.1') || {};
  check('uso: registra la web activa y su tiempo', usageSite && site.seconds >= 5 && site.title.length > 0, J({ host: site.host, seconds: site.seconds, title: site.title }));
  await ev(`Kaze.openSidebar('usage'); 1`);
  await waitFor(`!!document.getElementById('usage-total')`, 6000);
  await sleep(300);
  const usageUi = JSON.parse(await ev(`JSON.stringify({ total: document.getElementById('usage-total')?.textContent || '', today: document.getElementById('usage-today')?.textContent || '', sites: document.querySelectorAll('.usage-site').length, days: document.querySelectorAll('.usage-day').length, siteTexts: Array.from(document.querySelectorAll('.usage-site')).map(e => e.innerText) })`));
  check('panel Uso: muestra tiempo total, hoy, 7 días y webs con barras', usageUi.total !== '0 s' && usageUi.today !== '0 s' && usageUi.sites >= 1 && usageUi.days === 7 && usageUi.siteTexts.some((t) => t.includes('127.0.0.1')), J({ total: usageUi.total, today: usageUi.today, sites: usageUi.sites, days: usageUi.days, first: usageUi.siteTexts[0] }));
  // Pestaña privada: no registra la web
  await openTab(`${LOCALHOST_WEB}/privada`, { private: true });
  let privTab = await waitTabLoaded(`${LOCALHOST_WEB}/privada`);
  if (!privTab) privTab = (await tabs()).find((t) => t.url === `${LOCALHOST_WEB}/privada`) || null;
  check('pestaña privada abierta', !!privTab && privTab.private === true, privTab ? String(privTab.title) : '');
  const totalBeforePriv = (await usage()).total_seconds;
  await sleep(7000);
  const u3 = await usage();
  check('uso: la pestaña privada no registra la web', !u3.sites.some((s) => s.host === 'localhost'), J(u3.sites.map((s) => s.host)));
  check('uso: el tiempo total en KAZE sigue contando con una pestaña privada activa', u3.total_seconds > totalBeforePriv, `${totalBeforePriv} → ${u3.total_seconds}`);

  // ---------------------------------------------------------------- 6. Modo incógnito
  const privExtMarkers = await evalTarget(port, 'localhost', `document.querySelectorAll('[data-kaze-ext-marker="kaze-test-ext"]').length`);
  check('incógnito: no ejecuta extensiones', privExtMarkers === 0, `marcadores=${privExtMarkers}`);
  const hist1 = JSON.parse(await ev(`JSON.stringify(Kaze.state.history.filter(h => (h.url || '').includes('localhost')))`));
  check('incógnito: no guarda historial de la pestaña privada', hist1.length === 0, J(hist1.map((h) => h.url)));
  // Login normal
  await openTab(`${WEB}/login`);
  await waitTabLoaded(`${WEB}/login`);
  await loginOnTarget(port, '/login', 'normal');
  const normalLogged = await waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.url === ${J(WEB + '/account')} && !t.loading)`, 15000);
  const normalWelcome = String(await evalTarget(port, WEB + '/account', `document.getElementById('welcome')?.textContent || ''`));
  check('sesión normal inicia sesión con cookie', normalLogged && normalWelcome.includes('Sesión iniciada, normal'), normalWelcome);
  // Privada no ve la cookie normal
  await ev(`Kaze.send('tab_activate', {id: ${privTab.id}})`);
  await sleep(600);
  await ev(`Kaze.send('navigate', {input: ${J(LOCALHOST_WEB + '/account')}})`);
  await waitFor(`Kaze.state.tabs.some(t => t.id === ${privTab.id} && t.url === ${J(LOCALHOST_WEB + '/account')} && !t.loading)`, 15000);
  const privWelcome1 = String(await evalTarget(port, LOCALHOST_WEB + '/account', `document.getElementById('welcome')?.textContent || ''`));
  check('incógnito: no comparte cookies con la sesión normal', privWelcome1.includes('Inicia sesión'), privWelcome1);
  // Login dentro de la privada
  await ev(`Kaze.send('navigate', {input: ${J(LOCALHOST_WEB + '/login')}})`);
  await waitFor(`Kaze.state.tabs.some(t => t.id === ${privTab.id} && t.url === ${J(LOCALHOST_WEB + '/login')} && !t.loading)`, 15000);
  await loginOnTarget(port, LOCALHOST_WEB + '/login', 'privado');
  await waitFor(`Kaze.state.tabs.some(t => t.id === ${privTab.id} && t.url === ${J(LOCALHOST_WEB + '/account')} && !t.loading)`, 15000);
  const privWelcome2 = String(await evalTarget(port, LOCALHOST_WEB + '/account', `document.getElementById('welcome')?.textContent || ''`));
  check('incógnito: la pestaña privada puede iniciar su propia sesión', privWelcome2.includes('Sesión iniciada, privado'), privWelcome2);
  // La normal sigue con su usuario
  const normalTab = (await tabs()).find((t) => t.url === `${WEB}/account`);
  await ev(`Kaze.send('tab_activate', {id: ${normalTab.id}})`);
  await sleep(600);
  const normalWelcome2 = String(await evalTarget(port, WEB + '/account', `document.getElementById('welcome')?.textContent || ''`));
  check('incógnito: la sesión normal queda intacta tras iniciar sesión en la privada', normalWelcome2.includes('Sesión iniciada, normal'), normalWelcome2);
  // Cerrar privada y comprobar que "reabrir cerrada" no la reintroduce
  await ev(`Kaze.send('tab_close', {id: ${privTab.id}})`);
  await waitFor(`!Kaze.state.tabs.some(t => t.id === ${privTab.id})`, 6000);
  // Cerrar una normal y luego la privada ya cerrada: reabrir debe traer la normal
  const extraNormal = await openTab(`${WEB}/uso?reabrir=1`);
  await waitTabLoaded(`${WEB}/uso?reabrir=1`);
  await ev(`Kaze.send('tab_close', {id: ${extraNormal.id}})`);
  await waitFor(`!Kaze.state.tabs.some(t => t.id === ${extraNormal.id})`, 6000);
  await openTab(`${LOCALHOST_WEB}/privada?cerrada=1`, { private: true });
  await waitTabLoaded(`${LOCALHOST_WEB}/privada?cerrada=1`);
  const priv2 = (await tabs()).find((t) => t.url.includes('/privada?cerrada=1'));
  await ev(`Kaze.send('tab_close', {id: ${priv2.id}})`);
  await waitFor(`!Kaze.state.tabs.some(t => t.id === ${priv2.id})`, 6000);
  await ev(`Kaze.send('tab_reopen')`);
  const reopened = await waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.url === ${J(WEB + '/uso?reabrir=1')})`, 8000);
  check('incógnito: reabrir pestaña cerrada nunca reabre una privada', reopened, `activa=${(await active())?.url || ''}`);
  // La pestaña privada cerrada no queda en el historial global
  const histPriv = JSON.parse(await ev(`JSON.stringify(Kaze.state.history.filter(h => (h.url || '').includes('localhost')))`));
  check('incógnito: ninguna visita privada acaba en el historial global', histPriv.length === 0, `privadas_abiertas=${(await tabs()).filter((t) => t.private).length}`);

  // ---------------------------------------------------------------- 7. Bloqueo nativo y privacidad
  const statsBefore = JSON.parse(await ev(`JSON.stringify(Kaze.state.stats)`));
  await openTab(`${WEB}/adblock`);
  const adTab = await waitTabLoaded(`${WEB}/adblock`);
  await sleep(1200);
  const blockedNow = (await tabs()).find((t) => t.url === `${WEB}/adblock`);
  const statsAfter = JSON.parse(await ev(`JSON.stringify(Kaze.state.stats)`));
  check('bloqueo nativo: corta anuncios y rastreadores antes de cargar (doubleclick, googletagmanager, google-analytics, hotjar)', !!blockedNow && (blockedNow.blocked || 0) >= 4, `bloqueados=${blockedNow?.blocked || 0}`);
  check('bloqueo nativo: suma en las estadísticas globales de anuncios y rastreadores', (statsAfter.blocked_ads || 0) > (statsBefore.blocked_ads || 0) && (statsAfter.blocked_trackers || 0) > (statsBefore.blocked_trackers || 0), J({ ads: statsAfter.blocked_ads, trackers: statsAfter.blocked_trackers }));
  await openTab(`${WEB}/headers`);
  await waitTabLoaded(`${WEB}/headers`);
  await sleep(300);
  const hReq = [...requests].reverse().find((r) => r.path === '/headers');
  check('privacidad: DNT: 1 y Sec-GPC: 1 en las peticiones', !!hReq && hReq.headers.dnt === '1' && hReq.headers['sec-gpc'] === '1', hReq ? J({ dnt: hReq.headers.dnt, gpc: hReq.headers['sec-gpc'] }) : 'sin petición');
  const klog = fs.readFileSync(path.join(ROAMING, 'KAZE', 'kaze.log'), 'utf8');
  check('carga rápida: argumentos de WebView2 activos (sin red de fondo, sin componentes, sin pings, sin SmartScreen)', ['--disable-background-mode', '--disable-background-networking', '--disable-component-update', '--disable-domain-reliability', '--no-pings', '--no-first-run', '--disable-features=msSmartScreenProtection'].every((a) => klog.includes(a)), (klog.split(/\r?\n/).find((l) => l.includes('browser args:')) || '').replace(/^\d+\s+/, ''));

  // ------------------------------------------------------------- uso: desactivar, reiniciar
  const totalBeforePause = (await usage()).total_seconds;
  await ev(`Kaze.send('setting_set', {key: 'usage_tracking', value: false})`);
  await waitFor(`Kaze.state.settings.usage_tracking === false`, 5000);
  await sleep(7000);
  const totalDuringPause = (await usage()).total_seconds;
  check('uso: desactivar las estadísticas congela el contador', totalDuringPause === totalBeforePause, `${totalBeforePause} → ${totalDuringPause}`);
  await ev(`Kaze.send('setting_set', {key: 'usage_tracking', value: true})`);
  await waitFor(`Kaze.state.settings.usage_tracking === true`, 5000);
  // Restablecer desde el panel
  await ev(`Kaze.openSidebar('usage'); 1`);
  await waitFor(`!!document.getElementById('usage-reset')`, 6000);
  await ev(`document.getElementById('usage-reset').click(); 1`);
  const resetModal = await waitFor(`!!document.getElementById('modal-confirm') && document.getElementById('modal-root').innerText.includes('Restablecer las estadísticas de uso')`, 4000);
  await ev(`document.getElementById('modal-confirm').click(); 1`);
  const resetDone = await waitFor(`Kaze.state.usage.total_seconds === 0 && Kaze.state.usage.sites.length === 0`, 8000);
  check('uso: «Restablecer estadísticas» pide confirmación y pone el contador a cero', resetModal && resetDone, J(await usage()));
  // Acumular de nuevo para la comprobación de persistencia
  await openTab(`${WEB}/uso?persist=1`);
  await waitTabLoaded(`${WEB}/uso?persist=1`);
  const accum = await waitFor(`Kaze.state.usage.total_seconds >= 5 && Kaze.state.usage.sites.some(s => s.host === '127.0.0.1' && s.seconds >= 5)`, 25000);
  const beforeClose = { usageTotal: (await usage()).total_seconds, pinned: (await pinned()).length, exts: (await exts()).length };
  check('uso: vuelve a medir después de restablecer', accum && beforeClose.usageTotal >= 5, J(beforeClose));
  check('sin excepciones JavaScript en la primera sesión', exceptions(U.c.events).length === 0, J(exceptions(U.c.events)));
  await closeApp();
  const dataFile = path.join(ROAMING, 'KAZE', 'kaze-data.json');
  const savedJson = JSON.parse(fs.readFileSync(dataFile, 'utf8').replace(/^\uFEFF/, ''));
  check('kaze-data.json guarda pinned_sites y usage', Array.isArray(savedJson.pinned_sites) && savedJson.pinned_sites.length === 1 && savedJson.usage && savedJson.usage.total_seconds >= 5, J({ pinned: savedJson.pinned_sites?.length, usageTotal: savedJson.usage?.total_seconds }));
  check('kaze-data.json no guarda pestañas privadas', (savedJson.session_tabs || []).every((t) => !String(t.url || '').includes('/privada')), '');

  // ================================================================ SESIÓN 2
  const second = await launch(port);
  note(`Segundo arranque: ${second.ms} ms`);
  check('0.4.0: segundo arranque con la misma interfaz', second.ms < 40000 && (await ev(`Kaze.state.version`)) === '0.4.0', `${second.ms} ms`);
  check('persistencia: los sitios anclados siguen tras reiniciar', (await pinned()).length === 1 && (await pinned())[0].url === `${WEB}/uso`, J(await pinned()));
  check('persistencia: las 3 extensiones siguen instaladas tras reiniciar', (await exts()).length === 3 && (await exts()).some((e) => e.id === 'fihnjjcciajhdojfnbdddfaoknhalnja'), J((await exts()).map((e) => e.name)));
  const rail2 = await waitFor(`document.querySelectorAll('#rail-scroll [data-rail-site]').length === 1 && document.querySelectorAll('#rail-scroll [data-rail-ext]').length === 3`, 6000);
  check('persistencia: el riel muestra el sitio anclado y las 3 extensiones tras reiniciar', rail2, '');
  const u4 = await waitFor(`Kaze.state.usage.total_seconds >= 5`, 25000) ? await usage() : await usage();
  check('persistencia: las estadísticas de uso siguen y vuelven a contar tras reiniciar', u4.total_seconds >= 5, J({ total: u4.total_seconds, sites: u4.sites.map((s) => s.host + ':' + s.seconds) }));
  const cat2 = JSON.parse(await ev(`JSON.stringify(Kaze.state.micro_functions)`));
  check('persistencia: micro-funciones siguen en 21', cat2.total === 21, `total=${cat2.total}`);
  // Cookies: la sesión normal persiste y la privada arranca limpia tras reiniciar
  await openTab(`${WEB}/account?after=restart`);
  await waitTabLoaded(`${WEB}/account?after=restart`);
  const normalAfterRestart = String(await evalTarget(port, WEB + '/account?after=restart', `document.getElementById('welcome')?.textContent || ''`));
  check('persistencia: la cookie de la sesión normal sobrevive al reinicio', normalAfterRestart.includes('Sesión iniciada, normal'), normalAfterRestart);
  await openTab(`${LOCALHOST_WEB}/account?after=restart`, { private: true });
  await waitTabLoaded(`${LOCALHOST_WEB}/account?after=restart`);
  await sleep(500);
  const privAfterRestart = String(await evalTarget(port, LOCALHOST_WEB + '/account?after=restart', `document.getElementById('welcome')?.textContent || ''`));
  check('incógnito: tras reiniciar, la pestaña privada no conserva cookies', privAfterRestart.includes('Inicia sesión'), privAfterRestart);
  check('sin excepciones JavaScript en la segunda sesión', exceptions(U.c.events).length === 0, J(exceptions(U.c.events)));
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
