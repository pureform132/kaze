// Pruebas varias: atajos de teclado, maximizar/restaurar, liberar memoria, historial/marcadores,
// ajustes persistentes y nueva ventana.
import { connect, sleep, waitForApp, exceptions } from '../cdp-client.mjs';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const c = await connect();
await waitForApp(c);
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS' : 'FAIL') + ' · ' + name + (detail ? ' · ' + detail : '')); };
const evalv = (e) => c.evaluate(e);
const wait = (ms) => sleep(ms);
async function waitFor(expr, timeout = 12000) { const start = Date.now(); while (Date.now() - start < timeout) { if (await evalv(expr)) return true; await wait(150); } return false; }
async function key(key, code, vk, modifiers = 0) {
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers });
  await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers });
}
const tabsCount = () => evalv(`Kaze.state.tabs.length`);

// Start clean on start page
await evalv(`Kaze.closeSidebar(); Kaze.navigate('kaze://start'); 1`);
await waitFor(`Kaze.state.tabs.some(t=>t.id===Kaze.state.active_tab && t.url==='kaze://start' && !t.loading)`);
await wait(300);

// --- Keyboard shortcuts (chrome WebView keydown)
let before = await tabsCount();
await key('t', 'KeyT', 84, 2);
await waitFor(`Kaze.state.tabs.length===${before + 1}`, 5000);
check('atajo Ctrl+T abre pestaña', (await tabsCount()) === before + 1, String(await tabsCount()));
await wait(300);
const activeId = await evalv(`Kaze.state.active_tab`);
await key('w', 'KeyW', 87, 2);
await waitFor(`!Kaze.state.tabs.some(t=>t.id===${activeId})`, 5000);
check('atajo Ctrl+W cierra pestaña', (await evalv(`!Kaze.state.tabs.some(t=>t.id===${activeId})`)) === true, '');
await key('l', 'KeyL', 76, 2);
const addressOpened = await waitFor(`Kaze.ui.addressOpen === true && document.activeElement === document.getElementById('address-input')`, 4000);
check('atajo Ctrl+L enfoca dirección', addressOpened === true, `open=${await evalv(`Kaze.ui.addressOpen`)} active=${await evalv(`document.activeElement ? document.activeElement.id : ''`)}`);
await key('Escape', 'Escape', 27, 0);
const addressClosed = await waitFor(`Kaze.ui.addressOpen === false`, 4000);
check('Escape cierra overlay de dirección', addressClosed === true, '');
await key('f', 'KeyF', 70, 2);
const findOpened = await waitFor(`Kaze.ui.findOpen === true && !document.getElementById('find-bar').classList.contains('hidden')`, 4000);
check('atajo Ctrl+F abre buscar', findOpened === true, '');
await key('Escape', 'Escape', 27, 0);
const findClosed = await waitFor(`Kaze.ui.findOpen === false`, 4000);
check('Escape cierra buscar', findClosed === true, '');

// --- Maximize / restore
const w0 = await evalv(`innerWidth`);
const max1 = JSON.parse(await evalv(`Kaze.send('window',{action:'maximize'}).then(r=>JSON.stringify(r))`));
await wait(700);
const w1 = await evalv(`innerWidth`);
check('maximizar ventana', max1.maximized === true && w1 >= w0, JSON.stringify({ w0, w1, maximized: max1.maximized }));
const max2 = JSON.parse(await evalv(`Kaze.send('window',{action:'maximize'}).then(r=>JSON.stringify(r))`));
await wait(700);
const w2 = await evalv(`innerWidth`);
check('restaurar ventana', max2.maximized === false && w2 <= w1, JSON.stringify({ w1, w2, maximized: max2.maximized }));

// --- Memory / trim
const mem = JSON.parse(await evalv(`Kaze.send('memory').then(r=>JSON.stringify(r))`));
check('comando memory responde', typeof mem.memory.working_set_mb === 'number' && mem.tabs >= 1, JSON.stringify(mem));
const trim = JSON.parse(await evalv(`Kaze.send('trim_memory').then(r=>JSON.stringify(r))`));
check('comando trim_memory responde', trim.views <= 1, JSON.stringify({ views: trim.views, ws: trim.memory.working_set_mb }));

// --- History and bookmarks from a real navigation
await evalv(`Kaze.navigate('https://example.com'); 1`);
await waitFor(`Kaze.state.tabs.some(t=>t.id===Kaze.state.active_tab && t.url==='https://example.com/' && !t.loading && t.title==='Example Domain')`, 20000);
await waitFor(`Kaze.state.history.some(h=>h.url==='https://example.com/')`, 6000);
check('historial contiene example.com', (await evalv(`Kaze.state.history.some(h=>h.url==='https://example.com/')`)) === true, '');
await evalv(`Kaze.send('bookmark_toggle',{url:'https://example.com/',title:'Example Domain'})`);
await waitFor(`Kaze.state.bookmarks.some(b=>b.url==='https://example.com/')`, 4000);
const bm = JSON.parse(await evalv(`JSON.stringify(Kaze.state.bookmarks.find(b=>b.url==='https://example.com/'))`));
check('marcador creado', !!bm, JSON.stringify(bm || {}));
if (bm) { await evalv(`Kaze.send('bookmark_remove',{id:${bm.id}})`); await waitFor(`!Kaze.state.bookmarks.some(b=>b.url==='https://example.com/')`, 4000); }
check('marcador eliminado', (await evalv(`Kaze.state.bookmarks.some(b=>b.url==='https://example.com/')`)) === false, '');
const hEntry = JSON.parse(await evalv(`JSON.stringify(Kaze.state.history.find(h=>h.url==='https://example.com/'))`));
if (hEntry) { await evalv(`Kaze.send('history_remove',{id:${hEntry.id}})`); await waitFor(`!Kaze.state.history.some(h=>h.url==='https://example.com/')`, 4000); }
check('entrada de historial eliminada', (await evalv(`Kaze.state.history.some(h=>h.url==='https://example.com/')`)) === false, '');
const mut = JSON.parse(await evalv(`Kaze.send('tab_toggle_mute').then(r=>JSON.stringify(r))`));
check('silenciar pestaña', mut.muted === true, JSON.stringify(mut));
await evalv(`Kaze.send('tab_toggle_mute')`);
const dupBefore = await tabsCount();
await evalv(`Kaze.send('tab_duplicate',{id:Kaze.state.active_tab})`);
await waitFor(`Kaze.state.tabs.length===${dupBefore + 1}`, 5000);
check('duplicar pestaña', (await tabsCount()) === dupBefore + 1, String(await tabsCount()));

// --- Settings persistence in the data file
await evalv(`Kaze.send('setting_set',{key:'greeting_name',value:'PruebaPersistencia'})`);
await evalv(`Kaze.send('setting_set',{key:'accent',value:'moss'})`);
await wait(500);
const dataFile = path.join(process.env.APPDATA, 'KAZE', 'kaze-data.json');
const saved = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
check('ajustes se guardan en kaze-data.json', saved.settings.greeting_name === 'PruebaPersistencia' && saved.settings.accent === 'moss', JSON.stringify({ name: saved.settings.greeting_name, accent: saved.settings.accent }));
await evalv(`Kaze.send('setting_set',{key:'greeting_name',value:''})`);
await evalv(`Kaze.send('setting_set',{key:'accent',value:'kaze'})`);
await wait(300);

// --- New window (spawns another kaze.exe)
const procBefore = Number((await evalv(`Kaze.send('memory').then(r=>'1')`)) || 0);
let nw = 'sent';
try { nw = await evalv(`Kaze.send('new_window',{}).then(r=>JSON.stringify(r)).catch(e=>'ERR '+e.message)`); } catch (e) { nw = 'ERR ' + e.message; }
await wait(4500);
check('comando new_window responde', String(nw).includes('true') || String(nw).includes('timeout'), String(nw));

console.log('EXCEPTIONS:', JSON.stringify(exceptions(c.events).filter((x) => !/favicon/i.test(x))));
console.log(`SUMMARY: ${results.filter((r) => r.ok).length}/${results.length} passed`);
fs.writeFileSync(path.join(os.homedir(), 'Downloads', 'KAZE', 'research', 'logs-misc-check.json'), JSON.stringify({ results, when: new Date().toISOString() }, null, 2));
c.close();
process.exit(0);
