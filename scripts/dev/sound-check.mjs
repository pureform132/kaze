// Pruebas de los módulos que quedan de la antigua sección Air: Sonidos de fondo,
// Tableros (Pinboards) y My Flow.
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

await evalv(`Kaze.closeSidebar(); Kaze.ui.soundscape = null; 1`);

// ---- Sonidos de fondo
check('KazeAudio disponible', (await evalv(`!!window.KazeAudio && KazeAudio.isReady()`)) === true, String(await evalv(`window.KazeAudio ? KazeAudio.isReady() : 'no'`)));
await evalv(`Kaze.openSidebar('soundscapes'); 1`);
await wait(450);
check('panel Sonidos de fondo con 9 sonidos', (await evalv(`document.querySelectorAll('.sound-card').length`)) === 9, String(await evalv(`document.querySelectorAll('.sound-card').length`)));
await evalv(`document.querySelector('[data-sound="rain"]').click(); 1`);
await wait(600);
const sc1 = JSON.parse(await evalv(`JSON.stringify({ui:Kaze.ui.soundscape.id, audio:KazeAudio.getSoundscape()})`));
check('paisaje Lluvia suena', sc1.ui === 'rain' && sc1.audio && sc1.audio.id === 'rain' && sc1.audio.playing === true, JSON.stringify(sc1.audio));
await evalv(`document.querySelector('[data-sound="wind"]').click(); 1`);
await wait(600);
check('cambia a Viento', (await evalv(`KazeAudio.getSoundscape()?.id`)) === 'wind', String(await evalv(`KazeAudio.getSoundscape()?.id`)));
await evalv(`(() => { const v = document.getElementById('sound-volume'); v.value = '30'; v.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()`);
await wait(350);
check('volumen del sonido cambia', (await evalv(`Kaze.ui.soundscape.volume`)) === 30 && Math.abs((await evalv(`KazeAudio.getSoundscape()?.volume`)) - 0.3) < 0.001, String(await evalv(`KazeAudio.getSoundscape()?.volume`)));
await evalv(`document.querySelector('[data-timer="15"]').click(); 1`);
await wait(350);
check('temporizador 15 min', (await evalv(`Kaze.ui.soundscape.timerMinutes`)) === 15, '');
await evalv(`document.getElementById('sound-stop').click(); 1`);
await wait(400);
check('detener sonido', (await evalv(`KazeAudio.getSoundscape()`)) === null && (await evalv(`Kaze.ui.soundscape.id`)) === null, '');
await evalv(`Kaze.startSoundscape('forest'); 1`);
await wait(500);
check('Kaze.startSoundscape inicia Bosque', (await evalv(`KazeAudio.getSoundscape()?.id`)) === 'forest', '');
await evalv(`Kaze.stopSoundscape(); 1`);
await wait(350);
check('Kaze.stopSoundscape detiene el sonido', (await evalv(`KazeAudio.getSoundscape()`)) === null, '');
await evalv(`Kaze.closeSidebar(); 1`);
await wait(250);
await evalv(`document.getElementById('air-quick-btn').click(); 1`);
await wait(300);
check('el botón de la barra superior abre Sonidos de fondo', (await evalv(`Kaze.ui.sidebar === 'soundscapes'`)) === true, `sidebar=${await evalv(`Kaze.ui.sidebar`)}`);
check('ya no existen los paneles Air, Boosts, Respiro ni Notas', (await evalv(`['air','boosts','break','notes'].every((k) => !Kaze.sidebarMeta[k])`)) === true, '');

// ---- Pinboards + My Flow
await evalv(`Kaze.openSidebar('pinboards'); 1`);
await wait(350);
await evalv(`(() => { document.getElementById('pin-title').value='Bonsái'; document.getElementById('pin-url').value='https://example.com'; document.getElementById('pin-note').value='Un pino tranquilo'; document.getElementById('pin-save').click(); return 1; })()`);
await waitFor(`Kaze.state.pins.some(p=>p.title==='Bonsái')`, 6000);
check('crear pin', (await evalv(`Kaze.state.pins.some(p=>p.title==='Bonsái')`)) === true, '');
await evalv(`Kaze.openSidebar('flow'); 1`);
await wait(450);
await evalv(`(() => { document.getElementById('flow-text').value='Guardar esta idea'; document.getElementById('flow-save').click(); return 1; })()`);
await waitFor(`Kaze.state.flow.some(f=>f.text==='Guardar esta idea')`, 6000);
check('enviar a My Flow', (await evalv(`Kaze.state.flow.some(f=>f.text==='Guardar esta idea')`)) === true, '');

await evalv(`Kaze.closeSidebar(); 1`);
console.log('EXCEPTIONS:', JSON.stringify(exceptions(c.events).filter((x) => !/favicon/i.test(x))));
const passed = results.filter((r) => r.ok).length;
console.log(`SUMMARY: ${passed}/${results.length} passed`);
fs.writeFileSync(path.join(os.homedir(), 'Downloads', 'KAZE', 'research', 'logs-sound-check.json'), JSON.stringify({ results, when: new Date().toISOString() }, null, 2));
c.close();
process.exit(0);
