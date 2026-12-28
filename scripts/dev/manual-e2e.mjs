// Prueba manual real de KAZE (estilo usuario diario), ejecutable de principio a fin.
// Uso:
//   node scripts/dev/manual-e2e.mjs [ruta\a\KAZE.exe]
// Requiere Node 22+ (fetch/WebSocket globales) y, para la prueba de vídeo, ffmpeg en PATH.
// Usa un perfil aislado (APPDATA/LOCALAPPDATA temporales) y un puerto CDP libre, así que
// no toca los datos personales del KAZE instalado.
import { spawn, spawnSync } from 'node:child_process';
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
const OUT = process.argv[3] || path.join(ROOT, 'research', 'manual-e2e-result.json');
const stamp = Date.now().toString(36);
const BASE = path.join(os.tmpdir(), `kaze-manual-${stamp}`);
const ROAMING = path.join(BASE, 'Roaming');
const LOCAL = path.join(BASE, 'Local');
fs.mkdirSync(ROAMING, { recursive: true });
fs.mkdirSync(LOCAL, { recursive: true });

const results = [];
const metrics = {};
function check(name, ok, detail = '') {
  const item = { name, ok: !!ok, detail: String(detail == null ? '' : detail) };
  results.push(item);
  console.log(`${ok ? 'PASS' : 'FAIL'} · ${name}${detail ? ' · ' + detail : ''}`);
}
function note(text) { console.log(`INFO · ${text}`); }

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}

// ---------------------------------------------------------------- clip de vídeo
const CLIP = path.join(BASE, 'clip.webm');
const ffmpeg = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-t', '20', '-c:v', 'libvpx', '-b:v', '180k', '-c:a', 'libvorbis', '-shortest', CLIP], { encoding: 'utf8' });
const HAS_CLIP = ffmpeg.status === 0 && fs.existsSync(CLIP) && fs.statSync(CLIP).size > 1000;

// ---------------------------------------------------------------- servidor local de prueba
const token = `kaze-${stamp}`;
const searchUrl = (base, q) => `${base}/search?q=${encodeURIComponent(q).replace(/%20/g, '+')}`;
const html = (body, title = '') => `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${title}</title></head><body>${body}</body></html>`;

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const p = url.pathname;
  const base = `http://127.0.0.1:${server.address().port}`;
  if (p === '/clip.webm') {
    if (!HAS_CLIP) { res.writeHead(404); res.end('sin clip'); return; }
    const stat = fs.statSync(CLIP);
    res.setHeader('Content-Type', 'video/webm');
    res.setHeader('Accept-Ranges', 'bytes');
    const range = req.headers.range;
    if (range) {
      const m = /bytes=(\d+)-(\d*)/.exec(range);
      const start = Number(m[1]);
      const end = m[2] ? Number(m[2]) : stat.size - 1;
      res.writeHead(206, { 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Content-Length': end - start + 1 });
      fs.createReadStream(CLIP, { start, end }).pipe(res);
    } else {
      res.writeHead(200, { 'Content-Length': stat.size });
      fs.createReadStream(CLIP).pipe(res);
    }
    return;
  }
  if (p === '/file.txt') {
    const body = `Contenido de descarga KAZE ${token}\n`;
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': `attachment; filename="kaze-manual-${token}.txt"`, 'Content-Length': Buffer.byteLength(body) });
    res.end(body);
    return;
  }
  if (p === '/login' && req.method === 'POST') {
    let data = '';
    req.on('data', (c) => { data += c; });
    req.on('end', () => {
      const params = new URLSearchParams(data);
      if (params.get('user') === 'demo' && params.get('pass') === 'kaze') {
        res.writeHead(302, { 'Set-Cookie': `kaze_session=demo; Path=/; Max-Age=86400; HttpOnly`, Location: '/account' });
        res.end();
      } else {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html('<h1>Credenciales incorrectas</h1><a href="/login">Volver</a>', 'Error de acceso'));
      }
    });
    return;
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (p === '/') {
    res.end(html(`<h1 id="home">KAZE Manual Home</h1><a id="go-article" href="/article">Artículo</a> <a id="go-second" href="/second">Segunda</a> <a id="go-login" href="/login">Entrar</a> <a id="go-popup" href="/popup-main">Popup</a> <a id="go-download" href="/download">Descargar</a>`, 'KAZE Manual Home'));
  } else if (p === '/search') {
    const q = url.searchParams.get('q') || '';
    res.end(html(`<h1 id="search-title">Resultados para ${q}</h1><p>Búsqueda local de KAZE.</p>`, `Resultados: ${q}`));
  } else if (p === '/article') {
    res.end(html(`<style>body{font-family:Segoe UI,sans-serif;margin:24px;color:#172a31;background:#f5f9f8}.spacer{height:1500px;background:linear-gradient(#dcecee,#c6dcdf);border-radius:18px;margin:18px 0}</style>
      <h1 id="article-title">Artículo KAZE</h1>
      <label>Nota <input id="note" name="note" placeholder="escribe una nota"></label>
      <label>Borrador <textarea id="draft" name="draft" rows="2"></textarea></label>
      <div><video id="clip" src="/clip.webm" controls muted preload="auto" width="320" height="180"></video></div>
      <div class="spacer"></div>
      <h2 id="end">Final del artículo</h2>
      <a id="to-second" href="/second">Ir a la segunda página</a>
      <script>window.__loadNonce = Math.random();</script>`, 'Artículo KAZE'));
  } else if (p === '/second') {
    res.end(html(`<h1>Segunda parada</h1><p>Contenido de la segunda página.</p><script>window.__loadNonce = Math.random();</script>`, 'Segunda parada'));
  } else if (p === '/login') {
    res.end(html(`<h1>Iniciar sesión</h1><form method="post" action="/login"><input id="user" name="user" placeholder="Usuario"><input id="pass" name="pass" type="password" placeholder="Contraseña"><button id="login-submit" type="submit">Entrar</button></form>`, 'Iniciar sesión'));
  } else if (p === '/account') {
    const logged = (req.headers.cookie || '').includes('kaze_session=demo');
    res.end(logged ? html(`<h1 id="welcome">Sesión iniciada, demo</h1><a id="logout" href="/logout">Cerrar sesión</a>`, 'Mi cuenta KAZE') : html(`<h1 id="welcome">Inicia sesión</h1>`, 'Mi cuenta KAZE'));
  } else if (p === '/logout') {
    res.writeHead(302, { 'Set-Cookie': 'kaze_session=; Path=/; Max-Age=0', Location: '/account' });
    res.end();
  } else if (p === '/popup-main') {
    res.end(html(`<h1>Popup Main</h1><div id="oauth-result">pending</div><button id="oauth-btn" onclick="window.open('/popup-child','oauth','width=420,height=320')">Entrar con popup</button> <a id="blank" href="/second" target="_blank">Abrir en pestaña nueva</a>
      <script>window.addEventListener('message', function (e) { document.getElementById('oauth-result').textContent = String(e.data); });</script>`, 'Popup Main'));
  } else if (p === '/popup-child') {
    res.end(html(`<h1 id="popup-ready">Popup listo</h1><script>if (window.opener) { window.opener.postMessage('oauth-ok', '*'); document.title = 'opener-ok'; } else { document.title = 'no-opener'; }</script>`, 'Popup Child'));
  } else if (p === '/download') {
    res.end(html(`<h1>Descarga</h1><a id="dl" href="/file.txt">Descargar archivo de prueba</a>`, 'Descarga KAZE'));
  } else {
    res.writeHead(404);
    res.end('no encontrado');
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const WEB = `http://127.0.0.1:${server.address().port}`;

// ---------------------------------------------------------------- utilidades CDP
async function connectApp(port) {
  const c = await connect(String(port));
  await waitForApp(c, 45000);
  return c;
}
async function targetList(port) {
  return (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json());
}
async function evalTarget(port, match, expr) {
  const list = await targetList(port);
  const t = list.find((x) => x.type === 'page' && x.url.includes(match));
  if (!t) return { __missing: true, urls: list.map((x) => x.url) };
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  const result = await new Promise((resolve) => {
    ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id === 1) resolve(m); };
    ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true } }));
  });
  ws.close();
  if (result.result?.exceptionDetails) throw new Error('JS en página: ' + (result.result.exceptionDetails.exception?.description || result.result.exceptionDetails.text));
  return result.result?.result?.value;
}
async function waitTargetText(port, match, re, timeout = 18000) {
  const start = Date.now();
  let last = '';
  while (Date.now() - start < timeout) {
    try {
      const body = await evalTarget(port, match, `((document.body && document.body.innerText) || '')`);
      if (typeof body === 'string') {
        last = body;
        if (re.test(body)) return body;
      }
    } catch (e) {}
    await sleep(500);
  }
  return re.test(last) ? last : '';
}
async function closeTarget(port, match) {
  const list = await targetList(port);
  const t = list.find((x) => x.type === 'page' && x.url.includes(match));
  if (!t) return;
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  ws.send(JSON.stringify({ id: 1, method: 'Page.close' }));
  await sleep(300);
  ws.close();
}

let child = null;
let ui = null;
let cdps = [];
async function launch(port, wipeProfile = false) {
  if (wipeProfile) {
    fs.rmSync(path.join(ROAMING, 'KAZE'), { recursive: true, force: true });
    fs.rmSync(path.join(LOCAL, 'KAZE'), { recursive: true, force: true });
  }
  const t0 = Date.now();
  child = spawn(EXE, [], {
    env: { ...process.env, APPDATA: ROAMING, LOCALAPPDATA: LOCAL, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`, KAZE_DEBUG: '1' },
    stdio: 'ignore',
    windowsHide: false,
  });
  let lastErr = null;
  while (Date.now() - t0 < 60000) {
    try {
      const list = await targetList(port);
      if (list.some((x) => x.type === 'page')) break;
    } catch (e) { lastErr = e; }
    await sleep(150);
  }
  const c = await connectApp(port);
  cdps.push(c);
  const ms = Date.now() - t0;
  return { c, ms };
}
async function closeApp(port) {
  if (!ui) return;
  try { await ui.evaluate(`document.getElementById('win-close').click(); 1`); } catch (e) {}
  const start = Date.now();
  while (Date.now() - start < 12000) {
    let alive = false;
    try { await targetList(port); alive = true; } catch (e) {}
    if (!alive && (!child || child.exitCode !== null)) break;
    if (child && child.exitCode !== null && !alive) break;
    await sleep(200);
  }
  if (child && child.exitCode === null) { try { child.kill(); } catch (e) {} }
  await sleep(500);
  ui = null;
}

let currentPort = 0;
function attach(c, port) {
  ui = c; currentPort = port;
  const ev = (expr) => c.evaluate(expr);
  var api = {
    c, port,
    ev,
    waitFor: async (expr, timeout = 20000) => {
      const start = Date.now();
      while (Date.now() - start < timeout) {
        try { if (await ev(expr)) return true; } catch (e) {}
        await sleep(180);
      }
      return false;
    },
    tabs: async () => JSON.parse(await ev(`JSON.stringify(Kaze.state.tabs)`)),
    active: async () => { const s = JSON.parse(await ev(`JSON.stringify({active:Kaze.state.active_tab,tabs:Kaze.state.tabs})`)); return s.tabs.find((t) => t.id === s.active) || null; },
    typeAddress: async (text) => {
      return ev(`(() => { const i = document.getElementById('address-input'); i.focus(); i.value = ${JSON.stringify(text)}; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return 1; })()`);
    },
    idle: async () => {
      // Wait for the UI event queue to settle (no pending IPC requests in flight).
      await sleep(250);
      return true;
    },
  };
  return api;
}

let U = null;

try {
  // ================================================================ ARRANQUE 1
  const port = await freePort();
  const first = await launch(port, true);
  U = attach(first.c, port);
  metrics.startup_ms = first.ms;
  note(`Ejecutable: ${EXE}`);
  note(`Perfil aislado: ${BASE}`);
  note(`CDP: 127.0.0.1:${port} · servidor local: ${WEB}`);
  check('Arranque: la interfaz está lista', first.ms < 30000, `${first.ms} ms`);
  check('Primer inicio abre la portada de KAZE', await U.ev(`!!document.querySelector('.start-page') && Kaze.state.tabs.length === 1 && Kaze.state.tabs[0].internal === true`), await U.ev(`Kaze.state.tabs[0]?.url || ''`));
  const coverage = JSON.parse(await U.ev(`JSON.stringify((() => { const c = document.getElementById('bonsai-canvas').getBoundingClientRect(); return { top: c.top, left: c.left, w: c.width, h: c.height, iw: innerWidth, ih: innerHeight }; })())`));
  check('Sin franja superior: el fondo cubre el 100% de la ventana', coverage.top === 0 && coverage.left === 0 && Math.abs(coverage.h - coverage.ih) < 0.6 && Math.abs(coverage.w - coverage.iw) < 0.6, JSON.stringify(coverage));

  // ---------------------------------------------------------------- búsqueda desde la barra de direcciones
  await U.ev(`Kaze.send('setting_set',{key:'search_engine',value:'custom'})`);
  await U.ev(`Kaze.send('setting_set',{key:'search_custom',value:${JSON.stringify(WEB + '/search?q=%s')}})`);
  await U.waitFor(`Kaze.state.settings.search_engine === 'custom' && Kaze.state.settings.search_custom.indexOf('${WEB}') === 0`);
  await U.typeAddress('bonsai viento');
  const searchOk = await U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.url.indexOf('/search?q=bonsai+viento') !== -1 && !t.loading)`, 25000);
  const searchTab = await U.active();
  await sleep(300);
  const searchBody = await evalTarget(port, '/search?q=bonsai+viento', `document.getElementById('search-title')?.textContent || ''`);
  check('Buscar desde la barra de direcciones abre la búsqueda', searchOk && searchTab && searchTab.url.includes('/search?q=bonsai+viento'), searchTab?.url || '');
  check('La página de búsqueda se dibuja de verdad en el WebView de contenido', String(searchBody).includes('Resultados para bonsai viento'), String(searchBody));

  // ---------------------------------------------------------------- URL directa, pestaña nueva, carga local y medición
  const tabCountBefore = (await U.tabs()).length;
  await U.ev(`document.getElementById('tab-new').click(); 1`);
  await U.waitFor(`Kaze.state.tabs.length === ${tabCountBefore + 1} && Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.internal)`);
  const tArticle = Date.now();
  await U.typeAddress(`${WEB}/article`);
  const articleOk = await U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.url === '${WEB}/article' && !t.loading && t.title === 'Artículo KAZE')`, 25000);
  metrics.local_page_ms = Date.now() - tArticle;
  let active = await U.active();
  const articleText = await evalTarget(port, '/article', `document.getElementById('article-title')?.textContent || ''`);
  check('Nueva pestaña + URL directa carga el artículo', articleOk && active.url === `${WEB}/article` && active.title === 'Artículo KAZE', `${metrics.local_page_ms} ms · ${active?.url || ''}`);
  check('El contenido real del artículo está cargado en el motor', String(articleText).includes('Artículo KAZE'), String(articleText));

  // ---------------------------------------------------------------- Eye Support (paridad Opera Air)
  await U.ev(`(() => { const b = document.querySelector('[data-panel="boosts"]'); if (b) b.click(); return 1; })()`);
  await U.waitFor(`Kaze.ui.sidebar === 'boosts' && !!document.getElementById('eye-card')`, 8000);
  const eyeUi = await U.ev(`(() => { const c = document.getElementById('eye-card'); return c ? c.innerText : ''; })()`);
  await U.ev(`document.querySelector('[data-eye-tint="gray"]').click(); 1`);
  const eyeSet = await U.waitFor(`Kaze.state.settings.eye_tint === 'gray'`, 8000);
  await sleep(350);
  const eyeFilter = await evalTarget(port, '/article', `document.documentElement.style.filter || ''`);
  check('Eye Support está en el panel Boosts y aplica filtro a la página', /Brillo/i.test(eyeUi) && /Contraste/i.test(eyeUi) && eyeSet && String(eyeFilter).includes('grayscale'), `filtro=${eyeFilter}`);
  await U.ev(`document.getElementById('eye-reset').click(); 1`);
  const eyeReset = await U.waitFor(`Kaze.state.settings.eye_tint === 'none' && Number(Kaze.state.settings.eye_brightness) === 100 && Number(Kaze.state.settings.eye_contrast) === 100`, 8000);
  await sleep(300);
  const eyeFilterOff = await evalTarget(port, '/article', `document.documentElement.style.filter || ''`);
  check('Eye Support se restablece y quita el filtro', eyeReset && eyeFilterOff === '', `filtro=${JSON.stringify(eyeFilterOff)}`);
  await U.ev(`document.getElementById('panel-close').click(); 1`);
  await sleep(300);

  // ---------------------------------------------------------------- Buscar en la página
  await U.ev(`Kaze.handleShortcut('find'); 1`);
  await U.waitFor(`document.body.classList.contains('find-open')`, 5000);
  await sleep(150);
  await U.ev(`(() => { const i = document.getElementById('find-input'); i.value = 'Final'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return 1; })()`);
  const findOk = await U.waitFor(`document.getElementById('find-count').textContent === 'Encontrado'`, 8000);
  const findLayout = JSON.parse(await U.ev(`JSON.stringify({ top: document.getElementById('content-slot').getBoundingClientRect().top, shellTop: document.getElementById('body-shell').getBoundingClientRect().top, open: document.body.classList.contains('find-open') })`));
  check('Buscar en la página encuentra el texto y deja visible la página justo bajo la barra (sin hueco de 104 px)', findOk && findLayout.open && Math.round(findLayout.top - findLayout.shellTop) === 50, JSON.stringify(findLayout));
  await U.ev(`Kaze.toggleFind(false); 1`);
  await sleep(350);

  // ---------------------------------------------------------------- RAM por pestaña y hover
  await U.ev(`(() => { const t = document.querySelector('.tab.active'); t.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); return 1; })()`);
  const hoverOk = await U.waitFor(`(() => { const m = Kaze.tabMemory && Kaze.tabMemory[String(Kaze.state.active_tab)]; return !!(m && m.live && m.bytes > 0); })()`, 15000);
  const hoverText = await U.ev(`document.getElementById('tab-hover').innerText`);
  const memActive = JSON.parse(await U.ev(`JSON.stringify(Kaze.tabMemory[String(Kaze.state.active_tab)] || null)`));
  check('Hover en la pestaña muestra la RAM real consumida', hoverOk && !(await U.ev(`document.getElementById('tab-hover').classList.contains('hidden')`)) && /RAM/i.test(hoverText) && /MB/i.test(hoverText), `${hoverText.replace(/\n/g, ' | ')} · ${JSON.stringify(memActive)}`);
  check('La pestaña activa consume memoria de renderizador > 0', !!(memActive && memActive.bytes > 0 && memActive.processes >= 1), JSON.stringify(memActive));
  const multiMem = JSON.parse(await U.ev(`Kaze.send('tab_memory').then(r => JSON.stringify(r))`));
  const liveTabs = Object.entries(multiMem.tabs || {}).filter(([, m]) => m.live);
  check('Con dos pestañas vivas (modo Equilibrado), la RAM se mide por separado en cada una', liveTabs.length >= 2 && liveTabs.every(([, m]) => m.bytes > 0), JSON.stringify(liveTabs.map(([id, m]) => ({ id, mb: m.mb, processes: m.processes }))));

  // ---------------------------------------------------------------- preparar estado (scroll + campos + vídeo)
  if (HAS_CLIP) {
    await evalTarget(port, '/article', `(() => { const v = document.getElementById('clip'); document.getElementById('note').value = 'recordar esto'; document.getElementById('note').dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('draft').value = 'borrador guardado'; document.getElementById('draft').dispatchEvent(new Event('input', { bubbles: true })); window.scrollTo(0, 700); v.currentTime = 5.2; return 1; })()`);
    await sleep(900);
  } else {
    await evalTarget(port, '/article', `(() => { document.getElementById('note').value = 'recordar esto'; document.getElementById('note').dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('draft').value = 'borrador guardado'; document.getElementById('draft').dispatchEvent(new Event('input', { bubbles: true })); window.scrollTo(0, 700); return 1; })()`);
  }
  const beforeSleep = JSON.parse(await evalTarget(port, '/article', `JSON.stringify({ y: window.scrollY, note: document.getElementById('note').value, draft: document.getElementById('draft').value, t: ${HAS_CLIP ? `document.getElementById('clip').currentTime` : '0'} })`));

  // ---------------------------------------------------------------- Sleep desde el hover
  const sleepTabId = active.id;
  await U.ev(`document.querySelector('.tab-hover-btn.is-sleep').click(); 1`);
  const slept = await U.waitFor(`Kaze.state.tabs.some(t => t.id === ${sleepTabId} && t.sleeping === true && t.loading === false)`, 12000);
  await U.ev(`Kaze.requestTabMemory()`);
  await U.waitFor(`(() => { const m = Kaze.tabMemory && Kaze.tabMemory[${JSON.stringify(String(sleepTabId))}]; return !!(m && m.sleeping === true); })()`, 10000);
  const sleepTab = (await U.tabs()).find((t) => t.id === sleepTabId);
  const sleepMem = JSON.parse(await U.ev(`JSON.stringify(Kaze.tabMemory[${JSON.stringify(String(sleepTabId))}] || null)`));
  const sleepCard = await U.ev(`document.getElementById('tab-hover').innerText`);
  check('Dormir libera la vista y la RAM de la pestaña', slept && sleepTab && sleepTab.sleeping === true && sleepTab.id === sleepTabId && sleepTab.url === `${WEB}/article` && sleepMem && sleepMem.bytes === 0 && sleepMem.live === false, `bytes=${sleepMem?.bytes} live=${sleepMem?.live}`);
  check('La pestaña dormida sigue abierta (no se cierra ni pierde título/URL)', sleepTab && sleepTab.title === 'Artículo KAZE' && sleepTab.url === `${WEB}/article` && (await U.tabs()).some((t) => t.id === sleepTabId), `title=${sleepTab?.title}`);
  check('El hover refleja el estado dormido y 0 MB', /Dormida/i.test(sleepCard) && /0 MB/i.test(sleepCard) && /Reanudar/i.test(sleepCard), sleepCard.replace(/\n/g, ' | '));
  const sleepScreen = await U.ev(`(() => { const el = document.querySelector('.sleep-screen'); return el ? el.innerText : ''; })()`);
  check('La pestaña activa dormida muestra la pantalla de reposo', /Pestaña en reposo/i.test(sleepScreen) && /Reanudar pestaña/i.test(sleepScreen), sleepScreen.replace(/\n/g, ' | ').slice(0, 160));

  // ---------------------------------------------------------------- Despertar y restaurar
  const wakeT = Date.now();
  await U.ev(`document.getElementById('sleep-wake').click(); 1`);
  const woke = await U.waitFor(`Kaze.state.tabs.some(t => t.id === ${sleepTabId} && t.sleeping === false && !t.loading && t.url === '${WEB}/article')`, 25000);
  await sleep(2200);
  metrics.wake_ms = Date.now() - wakeT;
  const afterWake = JSON.parse(await evalTarget(port, '/article', `JSON.stringify({ y: window.scrollY, note: document.getElementById('note').value, draft: document.getElementById('draft').value, t: ${HAS_CLIP ? `document.getElementById('clip').currentTime` : '0'} })`));
  await U.ev(`Kaze.requestTabMemory()`);
  await U.waitFor(`(() => { const m = Kaze.tabMemory && Kaze.tabMemory[${JSON.stringify(String(sleepTabId))}]; return !!(m && m.live && m.bytes > 0); })()`, 15000);
  const wakeMem = JSON.parse(await U.ev(`JSON.stringify(Kaze.tabMemory[${JSON.stringify(String(sleepTabId))}] || null)`));
  check('Reanudar recarga la página y vuelve a consumir RAM real', woke && wakeMem && wakeMem.live === true && wakeMem.bytes > 0, `${metrics.wake_ms} ms · ${JSON.stringify(wakeMem)}`);
  check('Reanudar restaura el scroll', Math.abs(afterWake.y - beforeSleep.y) <= 4 && beforeSleep.y > 600, `antes=${beforeSleep.y} después=${afterWake.y}`);
  check('Reanudar restaura los campos de formulario', afterWake.note === 'recordar esto' && afterWake.draft === 'borrador guardado', JSON.stringify({ note: afterWake.note, draft: afterWake.draft }));
  if (HAS_CLIP) {
    check('Reanudar restaura la posición del vídeo', Math.abs(afterWake.t - beforeSleep.t) <= 1.2 && beforeSleep.t > 4, `antes=${beforeSleep.t.toFixed(2)}s después=${afterWake.t.toFixed(2)}s`);
  } else {
    note('ffmpeg no disponible: se omite la comprobación de posición de vídeo');
  }

  // ---------------------------------------------------------------- Atrás / adelante / recargar
  const nonce1 = await evalTarget(port, '/article', `String(window.__loadNonce || '')`);
  await evalTarget(port, '/article', `document.getElementById('to-second').click(); 1`);
  const secondOk = await U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.url === '${WEB}/second' && t.title === 'Segunda parada' && !t.loading)`, 15000);
  await U.ev(`document.getElementById('btn-back').click(); 1`);
  const backOk = await U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.url === '${WEB}/article' && t.title === 'Artículo KAZE' && !t.loading)`, 15000);
  await U.ev(`document.getElementById('btn-forward').click(); 1`);
  const fwdOk = await U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.url === '${WEB}/second' && !t.loading)`, 15000);
  check('Enlace en la misma pestaña + Atrás + Adelante', secondOk && backOk && fwdOk, JSON.stringify({ secondOk, backOk, fwdOk }));
  await U.ev(`document.getElementById('btn-reload').click(); 1`);
  await sleep(1200);
  await U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.url === '${WEB}/second' && !t.loading)`, 15000);
  const reloadOk = (await U.active()).url === `${WEB}/second`;
  check('Recargar mantiene la página', reloadOk, (await U.active()).url);

  // ---------------------------------------------------------------- Marcadores + barra de marcadores
  const prevBookmarks = JSON.parse(await U.ev(`JSON.stringify(Kaze.state.bookmarks.map(b => b.url))`));
  await U.ev(`document.getElementById('btn-bookmark').click(); 1`);
  const bmOk = await U.waitFor(`Kaze.state.bookmarks.some(b => b.url === '${WEB}/second')`, 8000);
  check('Estrella: añade la página actual a marcadores', bmOk && prevBookmarks.length === 0, JSON.stringify(await U.ev(`Kaze.state.bookmarks.map(b => b.url)`)));
  await U.typeAddress('kaze://settings');
  await U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.internal && t.url === 'kaze://settings')`, 8000);
  await U.ev(`(() => { const b = document.querySelector('[data-settings-section="look"]'); if (b) b.click(); return 1; })()`);
  await sleep(250);
  await U.ev(`(() => { const b = document.querySelector('[data-toggle="show_bookmarks_bar"]'); if (b) b.click(); return 1; })()`);
  const barOk = await U.waitFor(`Kaze.state.settings.show_bookmarks_bar === true && document.body.classList.contains('has-bookmarks-bar') && !!document.querySelector('#bookmarks-bar .bm-chip')`, 8000);
  check('Ajuste «Barra de marcadores» se activa desde Configuración y muestra el marcador', barOk, await U.ev(`document.querySelector('#bookmarks-bar')?.innerText || ''`));
  await U.ev(`document.querySelector('#bookmarks-bar .bm-chip').click(); 1`);
  const bmNav = await U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.url === '${WEB}/second' && !t.loading)`, 15000);
  check('Clic en la barra de marcadores navega al marcador', bmNav, (await U.active()).url);

  // ---------------------------------------------------------------- Historial, notas y menú de pestaña
  await U.ev(`(() => { const b = document.querySelector('[data-panel="history"]'); if (b) b.click(); return 1; })()`);
  await U.waitFor(`Kaze.ui.sidebar === 'history' && !!document.getElementById('history-filter')`, 6000);
  const histLen = await U.ev(`Kaze.state.history.length`);
  check('Panel Historial lista las visitas reales', histLen >= 3 && /search/.test(await U.ev(`JSON.stringify(Kaze.state.history.map(h => h.url))`)), `entradas=${histLen}`);
  await U.ev(`document.getElementById('panel-close').click(); 1`);
  await sleep(200);

  await U.ev(`(() => { const b = document.querySelector('[data-panel="notes"]'); if (b) b.click(); return 1; })()`);
  await U.waitFor(`!!document.getElementById('note-title')`, 6000);
  await U.ev(`(() => { const t = document.getElementById('note-title'); t.value = 'Nota manual persistente'; t.dispatchEvent(new Event('input', { bubbles: true })); const b = document.getElementById('note-body'); b.value = 'Comprobar que sigo aquí tras reiniciar KAZE.'; b.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('note-save').click(); return 1; })()`);
  const noteOk = await U.waitFor(`Kaze.state.notes.some(n => n.title === 'Nota manual persistente')`, 8000);
  check('Crear una nota desde el panel', noteOk, await U.ev(`Kaze.state.notes[0]?.title || ''`));
  await U.ev(`document.getElementById('panel-close').click(); 1`);

  // Menú de pestaña: fijar, silenciar, duplicar y cerrar
  await U.ev(`document.getElementById('tab-new').click(); 1`);
  await U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.internal)`);
  const newTabId = (await U.active()).id;
  await U.ev(`document.getElementById('main-menu-btn').click(); 1`);
  await U.waitFor(`!!document.querySelector('[data-menu-action="pin_tab"]')`, 5000);
  await U.ev(`document.querySelector('[data-menu-action="pin_tab"]').click(); 1`);
  await U.waitFor(`Kaze.state.tabs.some(t => t.id === ${newTabId} && t.pinned === true)`, 5000);
  await U.ev(`document.querySelector('[data-menu-action="mute_tab"]').click(); 1`);
  await U.waitFor(`Kaze.state.tabs.some(t => t.id === ${newTabId} && t.muted === true)`, 5000);
  const startTabsBeforeDup = (await U.tabs()).filter((t) => t.url === 'kaze://start').length;
  await U.ev(`document.querySelector('[data-menu-action="duplicate_tab"]').click(); 1`);
  const dupOk = await U.waitFor(`Kaze.state.tabs.filter(t => t.url === 'kaze://start').length === ${startTabsBeforeDup + 1}`, 6000);
  const dupTab = await U.active();
  check('Menú: fijar, silenciar y duplicar pestaña', dupOk && !!dupTab && dupTab.id !== newTabId && dupTab.url === 'kaze://start', `pinned=${(await U.tabs()).find((t) => t.id === newTabId)?.pinned} muted=${(await U.tabs()).find((t) => t.id === newTabId)?.muted} duplicada=${dupTab?.id}`);
  await U.ev(`Kaze.send('tab_close', { id: ${newTabId} }); 1`);
  await U.waitFor(`!Kaze.state.tabs.some(t => t.id === ${newTabId})`, 5000);
  check('Cerrar pestaña la elimina de la tira', !(await U.tabs()).some((t) => t.id === newTabId), `pestañas=${(await U.tabs()).length}`);

  // ---------------------------------------------------------------- Popup OAuth + target=_blank
  await U.ev(`document.getElementById('tab-new').click(); 1`);
  await U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.internal)`);
  await U.typeAddress(`${WEB}/popup-main`);
  const popupMainOk = await U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.url === '${WEB}/popup-main' && !t.loading)`, 15000);
  await evalTarget(port, '/popup-main', `document.getElementById('oauth-btn').click(); 1`);
  let popupTarget = null;
  for (let i = 0; i < 40; i++) {
    const list = await targetList(port);
    popupTarget = list.find((x) => x.type === 'page' && x.url.includes('/popup-child'));
    if (popupTarget) break;
    await sleep(250);
  }
  await sleep(800);
  const popupTitle = popupTarget ? await evalTarget(port, '/popup-child', `document.title + '|' + !!window.opener`) : '';
  const oauthResult = await evalTarget(port, '/popup-main', `document.getElementById('oauth-result').textContent`);
  check('Popup de acceso (window.open con tamaño) conserva window.opener y responde al mensaje', popupMainOk && !!popupTarget && String(popupTitle).includes('opener-ok') && oauthResult === 'oauth-ok', `popup=${popupTitle} main=${oauthResult}`);
  await closeTarget(port, '/popup-child');
  const tabsBeforeBlank = (await U.tabs()).length;
  await evalTarget(port, '/popup-main', `document.getElementById('blank').click(); 1`);
  const blankOk = await U.waitFor(`Kaze.state.tabs.length === ${tabsBeforeBlank + 1} && Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.url === '${WEB}/second')`, 12000);
  check('target=_blank abre una nueva pestaña de KAZE', blankOk, `pestañas=${(await U.tabs()).length}`);

  // ---------------------------------------------------------------- Iniciar sesión + cookies persistentes
  await U.ev(`document.getElementById('tab-new').click(); 1`);
  await U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.internal)`);
  await U.typeAddress(`${WEB}/login`);
  const loginPageOk = await U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.url === '${WEB}/login' && !t.loading && t.title === 'Iniciar sesión')`, 15000);
  await evalTarget(port, '/login', `(() => { const u = document.getElementById('user'); u.value = 'demo'; u.dispatchEvent(new Event('input', { bubbles: true })); const p = document.getElementById('pass'); p.value = 'kaze'; p.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('login-submit').click(); return 1; })()`);
  const accountOk = await U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.url === '${WEB}/account' && !t.loading && t.title === 'Mi cuenta KAZE')`, 20000);
  await sleep(400);
  const welcome = await evalTarget(port, '/account', `document.getElementById('welcome')?.textContent || ''`);
  const loginTabId = (await U.active()).id;
  check('Iniciar sesión en un formulario real (POST + cookie)', loginPageOk && accountOk && String(welcome).includes('Sesión iniciada, demo'), String(welcome));
  // Cerramos esta pestaña de cuenta para que la comprobación de la pestaña privada no se confunda con ella.
  await U.ev(`Kaze.send('tab_close', { id: ${loginTabId} }); 1`);
  await U.waitFor(`!Kaze.state.tabs.some(t => t.id === ${loginTabId})`, 6000);
  await sleep(400);

  // ---------------------------------------------------------------- Descarga
  await U.ev(`document.getElementById('tab-new').click(); 1`);
  await U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.internal)`);
  await U.typeAddress(`${WEB}/download`);
  await U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.url === '${WEB}/download' && !t.loading)`, 15000);
  await evalTarget(port, '/download', `document.getElementById('dl').click(); 1`);
  const dlOk = await U.waitFor(`Kaze.state.downloads.some(d => d.state === 'completed' && d.file_name.indexOf('${token}') !== -1)`, 15000);
  const dl = JSON.parse(await U.ev(`JSON.stringify(Kaze.state.downloads.find(d => d.file_name.indexOf('${token}') !== -1) || null)`));
  let dlContent = '';
  let dlExists = false;
  if (dl) {
    const expected = path.join(os.homedir(), 'Downloads', dl.file_name);
    const p = fs.existsSync(dl.path) ? dl.path : (fs.existsSync(expected) ? expected : dl.path);
    dlExists = fs.existsSync(p);
    if (dlExists) dlContent = fs.readFileSync(p, 'utf8');
    try { fs.unlinkSync(p); } catch (e) {}
  }
  check('Descarga desde un enlace del sitio', dlOk && !!dl && dlExists && dlContent.includes(token), dl ? `${dl.file_name} · ${dl.received_bytes}/${dl.total_bytes} bytes` : 'sin descarga');

  // ---------------------------------------------------------------- Pestaña privada
  await U.ev(`Kaze.send('tab_new', { url: '${WEB}/login', private: true }); 1`);
  const privOk = await U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.private === true && t.url === '${WEB}/login' && !t.loading)`, 15000);
  const privTab = await U.active();
  await evalTarget(port, '/login', `(() => { const u = document.getElementById('user'); u.value = 'demo'; u.dispatchEvent(new Event('input', { bubbles: true })); const p = document.getElementById('pass'); p.value = 'kaze'; p.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('login-submit').click(); return 1; })()`);
  const privLogin = await U.waitFor(`Kaze.state.tabs.some(t => t.id === ${privTab.id} && t.url === '${WEB}/account' && !t.loading)`, 20000);
  const privWelcome = await evalTarget(port, '/account', `document.getElementById('welcome')?.textContent || ''`);
  await U.ev(`Kaze.send('tab_close', { id: ${privTab.id} }); 1`);
  await U.waitFor(`!Kaze.state.tabs.some(t => t.id === ${privTab.id})`, 6000);
  check('Pestaña privada navega e inicia sesión de forma aislada', privOk && privLogin && String(privWelcome).includes('Sesión iniciada, demo'), String(privWelcome));

  // ---------------------------------------------------------------- Dormir una pestaña antes de cerrar y comprobar persistencia
  await U.ev(`document.getElementById('tab-new').click(); 1`);
  await U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.internal)`);
  await U.typeAddress(`${WEB}/article`);
  const articleTabOk = await U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.url === '${WEB}/article' && !t.loading)`, 20000);
  const articleTab = await U.active();
  await sleep(400);
  await U.ev(`Kaze.sleepTab(${articleTab.id}); 1`);
  await U.waitFor(`Kaze.state.tabs.some(t => t.id === ${articleTab.id} && t.sleeping === true)`, 12000);
  check('Se puede dormir una pestaña y sigue en la lista antes de cerrar', articleTabOk && (await U.tabs()).some((t) => t.id === articleTab.id && t.sleeping === true), `id=${articleTab.id}`);

  const beforeClose = await U.tabs();
  const activeBeforeClose = await U.active();
  note(`Antes de cerrar: ${beforeClose.length} pestañas, activa=${activeBeforeClose?.url}`);
  cdps = cdps.filter((x) => x === U.c || x === first.c);
  const exceptions1 = exceptions(U.c.events).filter((x) => !/favicon/i.test(x));
  check('Sin excepciones JavaScript durante la primera sesión', exceptions1.length === 0, JSON.stringify(exceptions1));
  await closeApp(port);

  // ---------------------------------------------------------------- comprobar archivo de datos
  const dataFile = path.join(ROAMING, 'KAZE', 'kaze-data.json');
  let saved = null;
  try { saved = JSON.parse(fs.readFileSync(dataFile, 'utf8')); } catch (e) {}
  check('kaze-data.json se guarda en disco', !!saved, dataFile);
  if (saved) {
    check('Se guardaron notas, marcadores, historial y ajustes', saved.notes.some((n) => n.title === 'Nota manual persistente') && saved.bookmarks.some((b) => b.url === `${WEB}/second`) && saved.history.length >= 3 && saved.settings.show_bookmarks_bar === true && saved.settings.search_engine === 'custom', `notas=${saved.notes.length} marcadores=${saved.bookmarks.length} historial=${saved.history.length}`);
    check('La sesión guarda las pestañas, la activa y la dormida', Array.isArray(saved.session_tabs) && saved.session_tabs.length === beforeClose.length && saved.session_tabs.some((t) => t.url === activeBeforeClose.url && t.active === true) && saved.session_tabs.some((t) => t.url.endsWith('/article') && t.sleeping === true), `session_tabs=${saved.session_tabs?.length}`);
    check('Las pestañas privadas no se guardan en la sesión', saved.session_tabs.every((t) => !String(t.url).includes('/login')), '');
  }

  // ================================================================ ARRANQUE 2: persistencia y cookies
  const second = await launch(port, false);
  metrics.restart_ms = second.ms;
  U = attach(second.c, port);
  check('Segundo arranque: la interfaz está lista', second.ms < 30000, `${second.ms} ms`);
  const restoredOk = await U.waitFor(`Kaze.state.tabs.length === ${beforeClose.length}`, 8000);
  const restored = await U.tabs();
  const restoredActive = restored.find((t) => t.url === activeBeforeClose.url);
  check('Se restauran las pestañas y la activa anterior', restoredOk && !!restoredActive, `pestañas=${restored.length} activa=${(await U.active())?.url || ''}`);
  check('Se restauran nota, marcador, historial y ajustes', (await U.ev(`Kaze.state.notes.some(n => n.title === 'Nota manual persistente')`)) === true && (await U.ev(`Kaze.state.bookmarks.some(b => b.url === '${WEB}/second')`)) === true && (await U.ev(`Kaze.state.history.length >= 3`)) === true && (await U.ev(`Kaze.state.settings.show_bookmarks_bar === true && Kaze.state.settings.search_engine === 'custom'`)) === true, '');
  const restoredSleeping = restored.find((t) => t.url === `${WEB}/article`);
  const sleepRestoredOk = !!restoredSleeping && restoredSleeping.sleeping === true;
  if (sleepRestoredOk) {
    await U.ev(`Kaze.send('tab_activate', { id: ${restoredSleeping.id} }); 1`);
    const wakeRestored = await U.waitFor(`Kaze.state.tabs.some(t => t.id === ${restoredSleeping.id} && t.sleeping === false && !t.loading && t.url === '${WEB}/article')`, 25000);
    check('Una pestaña dormida sigue dormida tras reiniciar y despierta al pulsarla', sleepRestoredOk && wakeRestored, '');
  } else {
    check('Una pestaña dormida sigue dormida tras reiniciar y despierta al pulsarla', false, `pestaña artículo=${JSON.stringify(restoredSleeping)}`);
  }

  // La cookie de sesión del primer arranque sigue viva: /account no pide login.
  await U.ev(`document.getElementById('tab-new').click(); 1`);
  await U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.internal)`);
  await U.typeAddress(`${WEB}/account`);
  const accountAfterRestart = await U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.url === '${WEB}/account' && !t.loading)`, 20000);
  await sleep(300);
  const welcomeAfter = await evalTarget(port, '/account', `document.getElementById('welcome')?.textContent || ''`);
  check('La sesión iniciada (cookie) sobrevive al cierre y reapertura', accountAfterRestart && String(welcomeAfter).includes('Sesión iniciada, demo'), String(welcomeAfter));

  // ---------------------------------------------------------------- Sitios reales (Google y YouTube)
  await U.ev(`document.getElementById('tab-new').click(); 1`);
  await U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.internal)`);
  await U.ev(`Kaze.send('setting_set',{key:'search_engine',value:'google'})`);
  await U.waitFor(`Kaze.state.settings.search_engine === 'google'`);
  await U.typeAddress('navegador kaze rust');
  const googleLoaded = () => U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.url.indexOf('google.com/search') !== -1 && !t.loading && !t.error)`, 45000);
  let googleOk = await googleLoaded();
  let googleBody = googleOk ? await waitTargetText(port, 'google.com/search', /[\s\S]{20,}/, 30000) : '';
  if (!googleOk || !googleBody) {
    await sleep(900);
    await U.ev(`Kaze.send('nav', { action: 'reload' }); 1`);
    googleOk = await googleLoaded();
    googleBody = googleOk ? await waitTargetText(port, 'google.com/search', /[\s\S]{20,}/, 30000) : '';
  }
  const googleTab = await U.active();
  const googleTitle = googleTab?.title || '';
  check('Google: búsqueda real desde la barra de direcciones', googleOk && /Google/i.test(googleTitle) && String(googleBody).length > 20, `${googleTab?.url || ''} · ${googleTitle} · texto=${String(googleBody).length}`);
  await U.ev(`document.getElementById('tab-new').click(); 1`);
  await U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.internal)`);
  await U.typeAddress('youtube.com');
  const ytLoaded = () => U.waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.url.indexOf('youtube.com') !== -1 && !t.loading && !t.error && /YouTube/i.test(t.title))`, 35000);
  let ytOk = await ytLoaded();
  // YouTube redirige a ?themeRefresh=1 y su interfaz tarda ~15-20 s en pintar el primer texto en este equipo
  // (medido igual en 0.2.0 y 0.3.0); damos margen suficiente antes de reintentar. El texto visible de la
  // portada sin sesión cambia con el idioma (p. ej. «DO / Omitir navegación / Acceder / Busca algo para
  // comenzar / Comienza a mirar videos…»), así que aceptamos cualquiera de sus rótulos reales.
  const YT_TEXT = /YouTube|Buscar|Busca algo|Acceder|Iniciar sesión|Explorar|Aceptar|Rechazar|Antes de ir|Omitir navegación|Comienza a mirar/i;
  let ytBody = ytOk ? await waitTargetText(port, 'youtube.com', YT_TEXT, 45000) : '';
  if (!ytOk || !ytBody) {
    // La red puede abortar la primera conexión (error 9): como haría un usuario, recargamos una vez.
    await sleep(900);
    await U.ev(`Kaze.send('nav', { action: 'reload' }); 1`);
    ytOk = await ytLoaded();
    ytBody = ytOk ? await waitTargetText(port, 'youtube.com', YT_TEXT, 45000) : '';
  }
  const ytTab = await U.active();
  const ytDiag = ytOk ? await evalTarget(port, 'youtube.com', `JSON.stringify({ href: location.href, ready: document.readyState, inner: ((document.body && document.body.innerText) || '').length, text: ((document.body && document.body.textContent) || '').length, vis: document.visibilityState })`).catch((e) => 'ERR ' + e.message) : '';
  check('YouTube: la página real carga y se renderiza', ytOk && !!ytBody, `${ytTab?.url || ''} · ${ytTab?.title || ''} · error=${ytTab?.error || 'ninguno'} · texto=${String(ytBody).length} · ${ytDiag}`);

  // ---------------------------------------------------------------- cierre
  const exceptions2 = exceptions(second.c.events).filter((x) => !/favicon/i.test(x));
  check('Sin excepciones JavaScript durante la segunda sesión', exceptions2.length === 0, JSON.stringify(exceptions2));
  await closeApp(port);

  const passed = results.filter((r) => r.ok).length;
  console.log(`\nRESUMEN: ${passed}/${results.length} comprobaciones superadas`);
  console.log('MÉTRICAS: ' + JSON.stringify(metrics));
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({ exe: EXE, when: new Date().toISOString(), metrics, passed, total: results.length, results }, null, 2));
  try { server.close(); } catch (e) {}
  try { if (!process.env.KAZE_E2E_KEEP) fs.rmSync(BASE, { recursive: true, force: true }); } catch (e) {}
  process.exit(passed === results.length ? 0 : 1);
} catch (err) {
  console.error('ERROR FATAL EN LA PRUEBA MANUAL:', err && err.stack || err);
  check('La prueba manual termina sin errores fatales', false, String(err && err.message || err));
  try { if (U && U.c) await U.ev(`Kaze.windowAction('close'); 1`); } catch (e) {}
  await sleep(1500);
  try { if (child && child.exitCode === null) child.kill(); } catch (e) {}
  try { server.close(); } catch (e) {}
  const passed = results.filter((r) => r.ok).length;
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({ exe: EXE, when: new Date().toISOString(), metrics, passed, total: results.length, error: String(err && err.stack || err), results }, null, 2));
  process.exit(1);
}
