// Sonda en vivo: instalar una extensión real de Chrome Web Store por su ID usando KAZE 0.3.0.
// Uso: node scripts/dev/v03-cws-live.mjs [exe] [storeId]
import { spawn } from 'node:child_process';
import { connect, sleep, exceptions, waitForApp } from '../cdp-client.mjs';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';

const EXE = process.argv[2] || path.join(os.homedir(), 'Downloads', 'KAZE', 'dist', 'KAZE.exe');
const STORE_ID = process.argv[3] || 'fihnjjcciajhdojfnbdddfaoknhalnja';
const BASE = path.join(os.tmpdir(), 'kaze-cws-live-' + Date.now().toString(36));
const ROAMING = path.join(BASE, 'Roaming');
const LOCAL = path.join(BASE, 'Local');
fs.mkdirSync(ROAMING, { recursive: true });
fs.mkdirSync(LOCAL, { recursive: true });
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
  env: { ...process.env, APPDATA: ROAMING, LOCALAPPDATA: LOCAL, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`, KAZE_DEBUG: '1' },
  stdio: 'ignore', windowsHide: false,
});
const t0 = Date.now();
let c = null;
while (Date.now() - t0 < 60000 && !c) {
  try { const list = await targetList(port); if (list.some((x) => x.type === 'page')) c = await connect(String(port)); } catch (e) { c = null; }
  if (!c) await sleep(200);
}
await waitForApp(c, 45000);
const ev = (x) => c.evaluate(x);
console.log('EXE', EXE);
console.log('STORE_ID', STORE_ID, 'version', await ev('Kaze.state.version'));
const t1 = Date.now();
let res;
try {
  const raw = await ev(`Kaze.send('extension_install', {input: ${JSON.stringify(STORE_ID)}}, 180000).then(r => JSON.stringify({ok:true, data:r})).catch(e => JSON.stringify({ok:false, error:e.message}))`);
  res = JSON.parse(raw);
  console.log('install_ms', Date.now() - t1);
  console.log('install_result', JSON.stringify(res).slice(0, 1200));
} catch (e) {
  console.log('install_error', String(e));
}
const list = JSON.parse(await ev(`JSON.stringify(Kaze.state.extensions)`));
console.log('extensions', list.map((e) => ({ id: e.id, name: e.name, version: e.version, source: e.source, compatible: e.compatible, note: e.compatibility_note, blocks: e.content_blocks, popup: e.has_popup, perms: e.permissions })));
if (list.length) {
  try {
    await ev(`Kaze.openExtensionPopup(${JSON.stringify(list[0].id)}); 1`);
    await sleep(1500);
    console.log('popup_open', await ev(`!!document.getElementById('ext-popup-frame') && !document.getElementById('ext-popup-root').classList.contains('hidden')`));
    console.log('popup_modal', JSON.parse(await ev(`JSON.stringify({ title: document.querySelector('.ext-popup-title')?.textContent || '', frame: !!document.getElementById('ext-popup-frame') })`)));
  } catch (e) { console.log('popup_error', String(e)); }
}
console.log('exceptions', JSON.stringify(exceptions(c.events)));
try { await ev(`document.getElementById('win-close').click(); 1`); } catch (e) {}
await sleep(1500);
if (child.exitCode === null) child.kill();
c.close();
process.exit(0);
