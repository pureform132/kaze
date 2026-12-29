// Genera las capturas de KAZE 0.4.0 con la interfaz real (CDP), en un perfil
// aislado con datos de ejemplo y perfiles sintéticos de importación.
// Uso: node scripts/dev/gallery-v04.mjs [carpeta_destino] [exe]
import { spawn } from 'node:child_process';
import { connect, sleep, waitForApp, exceptions } from '../cdp-client.mjs';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const outDir = process.argv[2] || path.join(ROOT, 'docs', 'screenshots');
const EXE = process.argv[3] || process.env.KAZE_EXE || path.join(ROOT, 'dist', 'KAZE.exe');
fs.mkdirSync(outDir, { recursive: true });

const BASE = path.join(os.tmpdir(), 'kaze-gallery-v04-' + Date.now().toString(36));
const ROAMING = path.join(BASE, 'Roaming');
const LOCAL = path.join(BASE, 'Local');
const IMP_LOCAL = path.join(BASE, 'ImportLocal');
const IMP_ROAMING = path.join(BASE, 'ImportRoaming');
for (const d of [ROAMING, LOCAL, IMP_LOCAL, IMP_ROAMING]) fs.mkdirSync(d, { recursive: true });

// Extensión de ejemplo
const EXT_DIR = path.join(BASE, 'ext-ejemplo');
fs.mkdirSync(EXT_DIR, { recursive: true });
fs.writeFileSync(path.join(EXT_DIR, 'manifest.json'), JSON.stringify({
  manifest_version: 3, name: 'Lector sereno', version: '1.0.0', description: 'Ejemplo de extensión ligera para KAZE: añade una nota de calma en cada página.',
  permissions: ['storage'], action: { default_title: 'Lector sereno', default_popup: 'popup.html' },
  content_scripts: [{ matches: ['http://*/*'], js: ['content.js'], css: ['content.css'] }],
}, null, 2));
fs.writeFileSync(path.join(EXT_DIR, 'content.js'), `document.documentElement.setAttribute('data-lector-sereno', '1');`);
fs.writeFileSync(path.join(EXT_DIR, 'content.css'), `/* Lector sereno */`);
fs.writeFileSync(path.join(EXT_DIR, 'popup.html'), `<!doctype html><html lang="es"><body style="font:13px Segoe UI,sans-serif;padding:12px"><h3 style="margin:0 0 6px">Lector sereno</h3><p style="margin:0 0 6px;color:#5c777e">Tu extensión ligera funciona en KAZE.</p></body></html>`);

// Perfil sintético de Chrome para la captura del panel Importar
const chromeDir = path.join(IMP_LOCAL, 'Google', 'Chrome', 'User Data', 'Default');
fs.mkdirSync(path.join(chromeDir, 'Extensions', 'lectorsereno', '1.0.0'), { recursive: true });
{
  const db = new DatabaseSync(path.join(chromeDir, 'History'));
  db.exec('CREATE TABLE urls (id INTEGER PRIMARY KEY AUTOINCREMENT, url LONGVARCHAR, title LONGVARCHAR, visit_count INTEGER DEFAULT 0, typed_count INTEGER DEFAULT 0, last_visit_time INTEGER NOT NULL, hidden INTEGER DEFAULT 0)');
  const ins = db.prepare('INSERT INTO urls (url, title, visit_count, typed_count, last_visit_time, hidden) VALUES (?, ?, ?, ?, ?, 0)');
  const wk = (ms) => (ms + 11644473600000) * 1000;
  for (let i = 1; i <= 12; i++) ins.run(`https://example.com/visita-${i}`, `Visita de ejemplo ${i}`, 2, 1, wk(Date.now() - i * 3600000));
  db.close();
}
fs.writeFileSync(path.join(chromeDir, 'Bookmarks'), JSON.stringify({
  roots: {
    bookmark_bar: { type: 'folder', name: 'Barra de marcadores', children: [
      { type: 'url', name: 'KAZE en GitHub', url: 'https://github.com/pureform132/kaze', date_added: '13350000000000000' },
      { type: 'url', name: 'MDN', url: 'https://developer.mozilla.org/', date_added: '13350000000000000' },
    ] },
    other: { type: 'folder', name: 'Otros marcadores', children: [] },
    synced: { type: 'folder', name: 'Marcadores móviles', children: [] },
  },
}, null, 2));
fs.writeFileSync(path.join(chromeDir, 'Extensions', 'lectorsereno', '1.0.0', 'manifest.json'), JSON.stringify({ manifest_version: 3, name: 'Lector sereno', version: '1.0.0', description: 'Ejemplo', content_scripts: [{ matches: ['http://*/*'], js: ['content.js'] }] }));
fs.writeFileSync(path.join(chromeDir, 'Extensions', 'lectorsereno', '1.0.0', 'content.js'), `document.documentElement.setAttribute('data-lector-sereno', '1');`);

const ffProf = path.join(IMP_ROAMING, 'Mozilla', 'Firefox', 'Profiles', 'ejemplo.default');
fs.mkdirSync(ffProf, { recursive: true });
{
  const db = new DatabaseSync(path.join(ffProf, 'places.sqlite'));
  db.exec('CREATE TABLE moz_places (id INTEGER PRIMARY KEY, url LONGVARCHAR, title LONGVARCHAR, hidden INTEGER DEFAULT 0, last_visit_date INTEGER)');
  db.exec('CREATE TABLE moz_bookmarks (id INTEGER PRIMARY KEY, type INTEGER, fk INTEGER, parent INTEGER, position INTEGER, title LONGVARCHAR, dateAdded INTEGER)');
  const nowUs = Date.now() * 1000;
  const insP = db.prepare('INSERT INTO moz_places (id, url, title, hidden, last_visit_date) VALUES (?, ?, ?, 0, ?)');
  const insB = db.prepare('INSERT INTO moz_bookmarks (id, type, fk, parent, position, title, dateAdded) VALUES (?, 1, ?, 2, ?, ?, ?)');
  insP.run(1, 'https://example.com/firefox-visita-1', 'Visita Firefox 1', nowUs);
  insP.run(2, 'https://example.com/firefox-visita-2', 'Visita Firefox 2', nowUs - 5000000);
  insB.run(10, 1, 0, 'Marcador Firefox 1', nowUs);
  insB.run(11, 2, 1, 'Marcador Firefox 2', nowUs);
  db.close();
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}
async function targetList(port) { return (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()); }

const port = await freePort();
const child = spawn(EXE, [], {
  env: { ...process.env, APPDATA: ROAMING, LOCALAPPDATA: LOCAL, KAZE_IMPORT_LOCALAPPDATA: IMP_LOCAL, KAZE_IMPORT_APPDATA: IMP_ROAMING, KAZE_USAGE_FORCE_FOCUS: '1', WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`, KAZE_DEBUG: '1' },
  stdio: 'ignore', windowsHide: false,
});
let c = null;
const t0 = Date.now();
while (Date.now() - t0 < 60000 && !c) {
  try { const list = await targetList(port); if (list.some((x) => x.type === 'page')) c = await connect(String(port)); } catch (e) { c = null; }
  if (!c) await sleep(200);
}
await waitForApp(c, 45000);
const ev = (e) => c.evaluate(e);
const wait = (ms) => sleep(ms);
const shot = async (name) => { await c.screenshot(path.join(outDir, name)); console.log('shot', name); };
const waitFor = async (expr, timeout = 20000) => { const start = Date.now(); while (Date.now() - start < timeout) { if (await ev(expr)) return true; await wait(200); } return false; };

await waitFor(`Kaze.state.ready`, 10000);
await ev(`Kaze.closeSidebar(); 1`);
await wait(600);
// Datos de ejemplo: sitios anclados y una extensión
for (const [url, title] of [['https://github.com', 'GitHub'], ['https://developer.mozilla.org', 'MDN'], ['https://news.ycombinator.com', 'Hacker News']]) {
  await ev(`Kaze.send('pin_site_add', {url: ${JSON.stringify(url)}, title: ${JSON.stringify(title)}}).catch(() => null)`);
  await wait(250);
}
await ev(`Kaze.openSidebar('usage'); 1`);
await waitFor(`Kaze.state.usage.some ? false : Kaze.state.usage.total_seconds >= 12`, 25000);
// Simula tiempo en un par de webs para que el panel y la base de uso tengan datos representativos
await ev(`(() => {
  const u = Kaze.state.usage;
  const now = Date.now();
  u.days = [6, 5, 4, 3, 2, 1, 0].map((d, i) => { const dt = new Date(now - d * 86400000); const key = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0'); return { day: key, seconds: [900, 2400, 1500, 3600, 2100, 3200, Math.max(60, u.today_seconds)][i] }; });
  u.sites = [
    { host: 'github.com', title: 'GitHub', seconds: 5400, last_at: now },
    { host: 'youtube.com', title: 'YouTube', seconds: 3900, last_at: now },
    { host: 'developer.mozilla.org', title: 'MDN Web Docs', seconds: 2700, last_at: now },
    { host: 'news.ycombinator.com', title: 'Hacker News', seconds: 1200, last_at: now },
    { host: 'chromewebstore.google.com', title: 'Chrome Web Store', seconds: 600, last_at: now }
  ];
  u.total_seconds = 18000; u.today_seconds = 2700;
  Kaze.renderPanel();
  return 1;
})()`);
await wait(500);
await shot('23-usage-panel.png');
await ev(`Kaze.closeSidebar(); 1`);
await wait(400);
await ev(`Kaze.send('extension_install', {input: ${JSON.stringify(EXT_DIR)}}).catch(() => null)`);
await waitFor(`Kaze.state.extensions.length >= 1`, 15000);
await wait(700);
await shot('01-start.png');
await shot('17-start-fuji.png');

await ev(`Kaze.openSidebar('pinned'); 1`);
await wait(900);
await shot('22-pinned-panel.png');

await ev(`Kaze.openSidebar('micro'); 1`);
await waitFor(`document.querySelectorAll('.micro-card').length === 21`, 8000);
await wait(700);
await shot('18-micro-functions.png');

await ev(`Kaze.openSidebar('extensions'); 1`);
await wait(700);
await shot('19-extensions-panel.png');

await ev(`Kaze.openSidebar('import'); 1`);
await waitFor(`Kaze.ui.importState.scanned === true && document.querySelectorAll('.import-profile').length >= 2`, 20000);
await wait(800);
await shot('20-import-panel.png');

await ev(`Kaze.openSidebar('soundscapes'); 1`);
await wait(700);
await shot('24-soundscapes.png');

await ev(`Kaze.closeSidebar(); 1`);
await wait(300);
await ev(`Kaze.openCommandPalette(); 1`);
await wait(600);
await shot('21-command-palette.png');
await ev(`Kaze.closeCommandPalette(); 1`);
await wait(250);

await ev(`Kaze.runMicroAction('settings:privacy'); 1`);
await waitFor(`Kaze.ui.settingsSection === 'privacy' && (document.getElementById('internal-view')?.innerText || '').includes('Do Not Track (DNT)')`, 10000);
await wait(700);
await shot('08-settings-privacy.png');
await shot('25-settings-privacy-v04.png');

// Ficha real de Chrome Web Store con el botón «Añadir a KAZE» en la barra
await ev(`Kaze.send('tab_new', {url: 'https://chromewebstore.google.com/detail/i-dont-care-about-cookies/fihnjjcciajhdojfnbdddfaoknhalnja', activate: true})`);
const cwsChip = await waitFor(`(() => { const b = document.getElementById('cws-install-btn'); return !!b && !b.classList.contains('hidden'); })()`, 20000);
if (cwsChip) { await wait(800); await shot('26-cws-add-to-kaze.png'); }

// Resto de páginas internas y ajustes (capturas actualizadas de 0.4.0)
await ev(`Kaze.send('tab_new', {url: 'kaze://settings', activate: true})`);
await waitFor(`!!document.getElementById('internal-view') && (document.getElementById('internal-view').innerText || '').includes('Configuración')`, 10000);
await ev(`Kaze.ui.settingsSection = 'look'; Kaze.renderInternal(); 1`);
await wait(700);
await shot('07-settings-appearance.png');
await ev(`Kaze.ui.settingsSection = 'performance'; Kaze.renderInternal(); 1`);
await wait(700);
await shot('09-settings-performance.png');
await ev(`Kaze.ui.settingsSection = 'shortcuts'; Kaze.renderInternal(); 1`);
await wait(700);
await shot('10-settings-shortcuts.png');
await ev(`Kaze.ui.settingsSection = 'about'; Kaze.renderInternal(); 1`);
await wait(700);
await shot('11-about.png');
await ev(`Kaze.send('setting_set', {key: 'theme', value: 'dark'})`);
await waitFor(`document.documentElement.getAttribute('data-theme') === 'dark'`, 5000);
await ev(`Kaze.goInternal('start'); 1`);
await waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.url === 'kaze://start')`, 8000);
await wait(900);
await shot('12-start-dark.png');
await ev(`Kaze.send('setting_set', {key: 'theme', value: 'light'})`);
await waitFor(`document.documentElement.getAttribute('data-theme') === 'light'`, 5000);
await ev(`(() => { Kaze.openAddress(); const i = document.getElementById('address-input'); i.value = 'bonsái'; i.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()`);
await wait(500);
await shot('13-address-overlay.png');
await ev(`Kaze.closeAddress(); 1`);

console.log('exceptions:', JSON.stringify(exceptions(c.events).filter((x) => !/favicon/i.test(x))));
try { await ev(`document.getElementById('win-close').click(); 1`); } catch (e) {}
await sleep(1500);
if (child.exitCode === null) child.kill();
c.close();
try { fs.rmSync(BASE, { recursive: true, force: true }); } catch (e) {}
process.exit(0);
