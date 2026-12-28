// Genera la galería de capturas de KAZE (UI real, vía CDP del WebView2 de la interfaz).
// Uso: iniciar KAZE con WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9223
// y ejecutar: node scripts/dev/gallery.mjs [carpeta_destino]
import { connect, sleep, waitForApp, exceptions } from '../cdp-client.mjs';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';

const outDir = process.argv[2] || path.join(os.homedir(), 'Downloads', 'KAZE', 'docs', 'screenshots');
fs.mkdirSync(outDir, { recursive: true });
const c = await connect();
await waitForApp(c);
const ev = (e) => c.evaluate(e);
const wait = (ms) => sleep(ms);
const shot = async (name) => { await c.screenshot(path.join(outDir, name)); console.log('shot', name); };
const waitFor = async (expr, timeout = 20000) => {
  const start = Date.now();
  while (Date.now() - start < timeout) { if (await ev(expr)) return true; await wait(200); }
  return false;
};

// Start page, clean and settled
await ev(`Kaze.closeSidebar(); Kaze.navigate('kaze://start'); 1`);
await wait(1100);
await shot('01-start.png');

// Air panel
await ev(`Kaze.openSidebar('air'); 1`);
await wait(1300);
await shot('02-air-panel.png');

// Boosts panel
await ev(`Kaze.openSidebar('boosts'); 1`);
await wait(1000);
await shot('03-boosts-panel.png');

// Break panel, breathing active
await ev(`Kaze.openSidebar('break'); 1`);
await wait(500);
await ev(`(() => { const m=document.querySelector('[data-mode="breath"]'); if(m) m.click(); return 1; })()`);
await wait(200);
await ev(`(() => { const t=document.getElementById('break-toggle'); if(t) t.click(); return 1; })()`);
await wait(1600);
await shot('04-break-panel.png');
await ev(`(() => { const t=document.getElementById('break-toggle'); if(t) t.click(); return 1; })()`);

// Soundscapes panel with rain playing
await ev(`Kaze.openSidebar('soundscapes'); 1`);
await wait(500);
await ev(`(() => { const el=document.querySelector('[data-sound="rain"]'); if(el) el.click(); return 1; })()`);
await wait(800);
await shot('05-soundscapes-panel.png');
await ev(`Kaze.stopSoundscape(); 1`);
await wait(300);

// Notes panel with two sample notes (then we'll reset data)
await ev(`Kaze.openSidebar('notes'); 1`);
await wait(500);
const notesSample = [['Ideas para KAZE', 'Paleta semifría, cristal suave y un bonsái que respira con el viento.'], ['Recordatorio', 'Probar el modo oscuro y la ventana privada.']];
for (let i = 0; i < notesSample.length; i++) {
  const [title, body] = notesSample[i];
  await ev(`(() => { document.getElementById('note-title').value=${JSON.stringify(title)}; document.getElementById('note-title').dispatchEvent(new Event('input',{bubbles:true})); document.getElementById('note-body').value=${JSON.stringify(body)}; document.getElementById('note-body').dispatchEvent(new Event('input',{bubbles:true})); document.getElementById('note-save').click(); return 1; })()`);
  await waitFor(`Kaze.state.notes.length >= ${i + 1}`, 6000);
  await wait(300);
}
await ev(`(() => { Kaze.ui.noteDraft = {id:null,title:'',body:''}; Kaze.renderPanel(); const t=document.getElementById('toast-stack'); if(t) t.innerHTML=''; return 1; })()`);
await wait(500);
await shot('06-notes-panel.png');
await ev(`Kaze.closeSidebar(); 1`);
await wait(500);

// Settings pages
await ev(`Kaze.navigate('kaze://settings'); 1`);
await wait(1100);
await shot('07-settings-appearance.png');
await ev(`(() => { const b=document.querySelector('[data-settings-section="privacy"]'); if(b) b.click(); return 1; })()`);
await wait(450);
await shot('08-settings-privacy.png');
await ev(`(() => { const b=document.querySelector('[data-settings-section="performance"]'); if(b) b.click(); return 1; })()`);
await wait(450);
await shot('09-settings-performance.png');
await ev(`(() => { const b=document.querySelector('[data-settings-section="shortcuts"]'); if(b) b.click(); return 1; })()`);
await wait(450);
await shot('10-settings-shortcuts.png');

// About page
await ev(`Kaze.navigate('kaze://about'); 1`);
await wait(900);
await shot('11-about.png');

// Dark theme start page
await ev(`Kaze.send('setting_set',{key:'theme',value:'dark'})`);
await wait(500);
await ev(`Kaze.navigate('kaze://start'); 1`);
await wait(1100);
await shot('12-start-dark.png');
await ev(`Kaze.send('setting_set',{key:'theme',value:'light'})`);
await wait(500);

// Address overlay with suggestions
await ev(`Kaze.navigate('kaze://start'); 1`);
await wait(600);
await ev(`(() => { Kaze.openAddress(); const i=document.getElementById('address-input'); i.value='bonsái'; i.dispatchEvent(new Event('input',{bubbles:true})); return 1; })()`);
await wait(500);
await shot('13-address-overlay.png');
await ev(`Kaze.closeAddress(); 1`);
await wait(300);

// Real page in the content WebView. Para que la captura incluya la página nativa
// (que se dibuja por encima del WebView de la interfaz) se captura la ventana
// completa con PrintWindow en lugar de usar Page.captureScreenshot.
const captureWindow = (name) => {
  const out = path.join(outDir, name);
  const r = spawnSync('python', ['scripts/dev/capture_window.py', process.env.KAZE_PROCESS_NAME || 'KAZE.exe', out], { cwd: path.resolve(outDir, '..', '..'), encoding: 'utf8' });
  if (r.status !== 0) throw new Error('No se pudo capturar la ventana: ' + (r.stderr || r.stdout));
  console.log('shot', name);
};
await ev(`Kaze.navigate('https://example.com'); 1`);
await waitFor(`Kaze.state.tabs.some(t=>t.id===Kaze.state.active_tab && t.url.startsWith('https://example.com') && !t.loading)`, 20000);
await wait(700);
await ev(`Kaze.closeSidebar(); 1`);
await wait(350);
captureWindow('14-external-page-example.png');

// Tarjeta de hover con la RAM real de la pestaña
await ev(`(() => { const t = document.querySelector('.tab.active'); if (t) t.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); return 1; })()`);
await waitFor(`(() => { const m = Kaze.tabMemory && Kaze.tabMemory[String(Kaze.state.active_tab)]; return !!(m && m.live && m.bytes > 0); })()`, 15000);
await wait(450);
captureWindow('15-tab-hover-ram.png');

// Pestaña en reposo (modo Sleep)
await ev(`(() => { const b = document.querySelector('.tab-hover-btn.is-sleep'); if (b) b.click(); return 1; })()`);
await waitFor(`Kaze.state.tabs.some(t => t.id === Kaze.state.active_tab && t.sleeping === true)`, 12000);
await wait(900);
captureWindow('16-sleep-screen.png');

console.log('exceptions:', JSON.stringify(exceptions(c.events).filter((x) => !/favicon/i.test(x))));
c.close();
process.exit(0);
