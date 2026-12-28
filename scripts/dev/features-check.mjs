// Pruebas funcionales de extremo a extremo sobre la UI real de KAZE (WebView2 + Rust).
// Requiere KAZE abierto con WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9223
import { connect, sleep, exceptions, waitForApp } from '../cdp-client.mjs';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const c = await connect();
await waitForApp(c);
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS' : 'FAIL') + ' · ' + name + (detail ? ' · ' + detail : '')); };
const evalv = (expr) => c.evaluate(expr);
const wait = (ms) => sleep(ms);
async function waitFor(expr, timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await evalv(expr)) return true;
    await wait(200);
  }
  return false;
}
const tabState = async () => JSON.parse(await evalv(`JSON.stringify({active:Kaze.state.active_tab, tabs:Kaze.state.tabs})`));
const activeTab = async () => { const s = await tabState(); return s.tabs.find((t) => t.id === s.active); };

// --- reset to a clean start tab
await evalv(`Kaze.closeSidebar(); Kaze.navigate('kaze://start'); 1`);
await wait(700);

// 1. Notes: create from panel form
await evalv(`Kaze.openSidebar('notes'); 1`);
await wait(350);
await evalv(`(() => { document.querySelector('#note-title').value='Idea de prueba'; document.querySelector('#note-title').dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#note-body').value='El viento mueve el bonsái.'; document.querySelector('#note-body').dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#note-save').click(); return 1; })()`);
await waitFor(`Kaze.state.notes.length >= 1 && Kaze.state.notes[0].title === 'Idea de prueba'`, 8000);
check('nota creada desde el panel', (await evalv(`Kaze.state.notes.length`)) >= 1 && (await evalv(`Kaze.state.notes[0].title`)) === 'Idea de prueba', await evalv(`Kaze.state.notes[0]?.title || ''`));
await evalv(`Kaze.closeSidebar(); 1`);

// 2. External navigation from the address bar UI
await evalv(`(() => { const i=document.getElementById('address-input'); i.focus(); i.value='example.com'; i.dispatchEvent(new Event('input',{bubbles:true})); i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); return 1; })()`);
await waitFor(`Kaze.state.tabs.some(t=>t.id===Kaze.state.active_tab && t.url==='https://example.com/' && !t.loading && t.title==='Example Domain')`, 20000);
await wait(250);
let tab = await activeTab();
check('navegar example.com desde la barra de direcciones', tab && tab.url === 'https://example.com/' && !tab.internal && !tab.loading, JSON.stringify({ url: tab?.url, title: tab?.title, internal: tab?.internal, loading: tab?.loading, error: tab?.error }));
check('título real de la página', tab && tab.title === 'Example Domain', tab?.title || '');

// 3. Bookmark via star button
await evalv(`document.getElementById('btn-bookmark').click(); 1`);
await waitFor(`Kaze.state.bookmarks.some(b=>b.url==='https://example.com/')`, 4000);
check('marcador añadido con la estrella', (await evalv(`Kaze.state.bookmarks.some(b=>b.url==='https://example.com/')`)) === true, await evalv(`JSON.stringify(Kaze.state.bookmarks.map(b=>b.url))`));
check('estrella activa en la barra', (await evalv(`document.getElementById('btn-bookmark').classList.contains('is-active')`)) === true, '');

// 4. History recorded
check('historial registra la visita', (await evalv(`Kaze.state.history.some(h=>h.url==='https://example.com/')`)) === true, await evalv(`JSON.stringify(Kaze.state.history.slice(0,2).map(h=>h.url))`));

// 5. Find in page through Rust/WebView2
await evalv(`Kaze.toggleFind(true); 1`);
await wait(300);
await evalv(`(() => { const i=document.getElementById('find-input'); i.value='dominio'; i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); return 1; })()`);
await wait(700);
const findCount = await evalv(`document.getElementById('find-count').textContent`);
check('buscar en la página (Find)', findCount === 'Encontrado', findCount);
await evalv(`Kaze.toggleFind(false); 1`);

// 6. Zoom
await evalv(`Kaze.send('zoom',{action:'in'})`);
await wait(350);
tab = await activeTab();
check('zoom +10%', Math.abs((tab?.zoom || 0) - 1.1) < 0.001, String(tab?.zoom));
await evalv(`Kaze.send('zoom',{action:'reset'})`);
await wait(300);

// 7. Snapshot
const snap = await evalv(`Kaze.send('snapshot').then(r=>JSON.stringify(r)).catch(e=>'ERR '+e.message)`);
let snapObj = null; try { snapObj = JSON.parse(snap); } catch (e) {}
check('captura de pantalla de la página (Snapshot)', snapObj && snapObj.path && fs.existsSync(snapObj.path) && fs.statSync(snapObj.path).size > 1000, snap);
check('respuesta IPC tras snapshot (no se bloquea el hilo)', (await evalv(`Kaze.send('memory').then(r=>r.memory.working_set_mb>=0)`)) === true, '');

// 8. Light mute / noise mute
const lightOn = await evalv(`Kaze.send('light_mute',{enabled:true}).then(r=>r.enabled)`);
await wait(250);
check('Light Mute activa y responde', lightOn === true, '');
await evalv(`Kaze.send('light_mute',{enabled:false})`);
const noiseOn = await evalv(`Kaze.send('noise_mute',{enabled:true}).then(r=>r.enabled)`);
check('Noise Mute activa y responde', noiseOn === true, '');
await evalv(`Kaze.send('noise_mute',{enabled:false})`);

// 9. New tab, switch, duplicate, pin, close
const newTab = await evalv(`Kaze.send('tab_new',{url:'kaze://start'}).then(r=>JSON.stringify(r))`);
await wait(500);
const idNew = JSON.parse(newTab).id;
tab = await activeTab();
check('nueva pestaña interna activa', tab && tab.internal && tab.id === idNew, JSON.stringify({ id: tab?.id, url: tab?.url }));
await evalv(`Kaze.send('tab_toggle_pin',{id:${idNew}})`);
await wait(300);
check('fijar pestaña', (await activeTab()).pinned === true, '');
await evalv(`Kaze.send('tab_activate',{id:${tabState && (await tabState()).tabs[0].id}})`);
await wait(500);
const firstId = (await tabState()).tabs[0].id;
check('cambiar a la primera pestaña', (await activeTab()).id === firstId, '');
await evalv(`Kaze.send('tab_activate',{id:${idNew}})`);
await wait(400);
await evalv(`Kaze.send('tab_close',{id:${idNew}})`);
await wait(500);
check('cerrar pestaña', (await tabState()).tabs.every((t) => t.id !== idNew), '');

// 10. Private tab
await evalv(`Kaze.closeSidebar(); Kaze.navigate('kaze://start'); 1`);
await wait(400);
await evalv(`Kaze.send('tab_new',{url:'kaze://start',private:true})`);
await wait(400);
tab = await activeTab();
const privId = tab.id;
check('pestaña privada creada', tab.private === true, '');
await evalv(`Kaze.send('navigate',{input:'https://example.com'})`);
await wait(5000);
tab = await activeTab();
check('navegación en pestaña privada', tab.id === privId && tab.private && tab.url === 'https://example.com/' && !tab.loading, JSON.stringify({ url: tab.url, private: tab.private, loading: tab.loading }));
await evalv(`Kaze.send('tab_close',{id:${privId}})`);
await wait(500);

// 11. Hero search + speed dial add/remove
await evalv(`Kaze.closeSidebar(); Kaze.navigate('kaze://start'); 1`);
await wait(500);
await evalv(`(() => { document.getElementById('add-dial-toggle').click(); document.getElementById('add-dial-title').value='Prueba'; document.getElementById('add-dial-url').value='https://example.org'; document.getElementById('add-dial-save').click(); return 1; })()`);
await wait(700);
check('añadir acceso rápido', (await evalv(`Kaze.state.speed_dials.some(d=>d.title==='Prueba')`)) === true, String(await evalv(`Kaze.state.speed_dials.length`)));
const added = JSON.parse(await evalv(`JSON.stringify(Kaze.state.speed_dials.find(d=>d.title==='Prueba'))`));
if (added) { await evalv(`Kaze.send('dial_remove',{id:${added.id}})`); await wait(400); }
check('quitar acceso rápido', (await evalv(`Kaze.state.speed_dials.some(d=>d.title==='Prueba')`)) === false, '');

// 12. Settings: greeting name update + export
await evalv(`Kaze.send('setting_set',{key:'greeting_name',value:'Nibal'})`);
await wait(500);
check('ajuste greeting_name se aplica', (await evalv(`Kaze.state.settings.greeting_name`)) === 'Nibal' && (await evalv(`document.querySelector('.start-greeting')?.innerText||''`)).includes('Nibal'), await evalv(`document.querySelector('.start-greeting')?.innerText||''`));
await evalv(`Kaze.send('setting_set',{key:'greeting_name',value:''})`);
const exp = JSON.parse(await evalv(`Kaze.send('data_export').then(r=>JSON.stringify(r))`));
check('exportar datos', exp && exp.path && fs.existsSync(exp.path), exp?.path || '');

// 13. Ad/tracker filter against a local test page
const testPage = path.join(os.homedir(), 'Downloads', 'KAZE', 'research', 'adblock-test.html');
fs.writeFileSync(testPage, `<!doctype html><meta charset="utf-8"><title>KAZE filter test</title><h1>Filtro KAZE</h1><img src="https://doubleclick.net/pixel.png" width="1" height="1"><script src="https://www.google-analytics.com/analytics.js"></script><script src="https://securepubads.g.doubleclick.net/tag/js/gpt.js"></script>`);
await evalv(`Kaze.navigate('file:///${testPage.replace(/\\/g, '/')}'); 1`);
await wait(3500);
tab = await activeTab();
const stats = JSON.parse(await evalv(`JSON.stringify(Kaze.state.stats)`));
check('filtro de anuncios/rastreadores bloquea peticiones', (tab?.blocked || 0) >= 1 || ((stats.blocked_ads || 0) + (stats.blocked_trackers || 0)) >= 1, JSON.stringify({ blocked: tab?.blocked, stats, url: tab?.url, error: tab?.error }));

// 14. Details of final state
console.log('EXCEPTIONS:', JSON.stringify(exceptions(c.events).filter((x) => !/favicon/i.test(x))));
const passed = results.filter((r) => r.ok).length;
console.log(`SUMMARY: ${passed}/${results.length} passed`);
fs.writeFileSync(path.join(os.homedir(), 'Downloads', 'KAZE', 'research', 'logs-features-check.json'), JSON.stringify({ results, when: new Date().toISOString() }, null, 2));
c.close();
process.exit(0);
