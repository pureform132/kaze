// Pruebas de los módulos Air: respiración, boosts, paisajes sonoros y notas.
import { connect, sleep, waitForApp } from '../cdp-client.mjs';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const c = await connect();
await waitForApp(c);
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS' : 'FAIL') + ' · ' + name + (detail ? ' · ' + detail : '')); };
const evalv = (e) => c.evaluate(e);
const wait = (ms) => sleep(ms);
async function waitFor(expr, timeout = 10000) { const start = Date.now(); while (Date.now() - start < timeout) { if (await evalv(expr)) return true; await wait(150); } return false; }

await evalv(`Kaze.closeSidebar(); Kaze.navigate('kaze://start'); 1`);
await wait(800);
// Estado limpio de los módulos Air dentro de esta sesión de pruebas
await evalv(`Kaze.ui.break=null; Kaze.ui.cleanse=null; Kaze.ui.binaural=null; Kaze.ui.soundscape=null; Kaze.ui.noteDraft=null; 1`);

check('KazeAudio disponible', (await evalv(`!!window.KazeAudio && KazeAudio.isReady()`)) === true, String(await evalv(`window.KazeAudio ? KazeAudio.isReady() : 'missing'`)));
check('KazeBonsai disponible', (await evalv(`!!window.KazeBonsai && typeof KazeBonsai.gust === 'function'`)) === true, '');

// ---- Break: breathing
await evalv(`Kaze.openSidebar('break'); 1`);
await wait(450);
if (await evalv(`document.querySelector('[data-mode="breath"]') !== null`)) {
  await evalv(`document.querySelector('[data-mode="breath"]').click(); 1`);
  await wait(200);
}
await evalv(`document.querySelector('[data-pattern="relax"]').click(); 1`);
await wait(150);
await evalv(`document.querySelector('[data-duration="3"]').click(); 1`);
await wait(150);
check('patrón 4·7·8 seleccionado', (await evalv(`Kaze.ui.break.pattern`)) === 'relax', '');
check('duración 3 min seleccionada', (await evalv(`Kaze.ui.break.duration`)) === 3, '');
await evalv(`document.getElementById('break-toggle').click(); 1`);
await wait(1400);
const b1 = JSON.parse(await evalv(`JSON.stringify({running:Kaze.ui.break.running, remain:Kaze.ui.break.remain, phase:document.getElementById('breath-phase')?.innerText, count:document.getElementById('breath-count')?.innerText, timer:document.getElementById('breath-timer')?.innerText})`));
check('respiración inicia y avanza', b1.running && b1.remain < 180 && b1.remain > 140 && ['Inhala', 'Retén'].includes(b1.phase), JSON.stringify(b1));
await evalv(`document.getElementById('break-toggle').click(); 1`);
await wait(200);
check('respiración se detiene', (await evalv(`Kaze.ui.break.running`)) === false, '');
// switch mode to grounding
await evalv(`document.querySelector('[data-mode="ground"]').click(); 1`);
await wait(200);
check('modo grounding 5·4·3·2·1 se muestra', (await evalv(`document.querySelector('.air-grounding-num')?.innerText`)) === '5', await evalv(`document.querySelector('.air-grounding-title')?.innerText || ''`));
await evalv(`document.getElementById('ground-next').click(); 1`);
await wait(150);
check('grounding avanza de paso', (await evalv(`document.querySelector('.air-grounding-num')?.innerText`)) === '4', '');

// ---- Boosts
await evalv(`Kaze.openSidebar('boosts'); 1`);
await wait(450);
const cleanseExists = await evalv(`!!document.getElementById('cleanse-start')`);
check('panel Boosts con Head Cleanse', cleanseExists === true, '');
await evalv(`document.getElementById('cleanse-start').click(); 1`);
await wait(1400);
const cl = JSON.parse(await evalv(`JSON.stringify({ui:Kaze.ui.cleanse.running, audio:KazeAudio.isCleanseActive(), time:document.getElementById('cleanse-time')?.innerText})`));
check('Head Cleanse inicia (audio + UI)', cl.ui && cl.audio, JSON.stringify(cl));
await evalv(`document.getElementById('cleanse-stop').click(); 1`);
await wait(300);
check('Head Cleanse se detiene', (await evalv(`KazeAudio.isCleanseActive()`)) === false, '');

await evalv(`document.getElementById('binaural-toggle').click(); 1`);
await wait(300);
const binOn = JSON.parse(await evalv(`JSON.stringify({ui:Kaze.ui.binaural.active, audio:KazeAudio.getBinaural()})`));
check('binaurales se activan', binOn.ui === true && binOn.audio.active === true, JSON.stringify(binOn.audio));
await evalv(`(() => { const r=document.getElementById('binaural-hz'); r.value='10'; r.dispatchEvent(new Event('input',{bubbles:true})); return 1; })()`);
await wait(200);
check('frecuencia binaural cambia a 10 Hz', (await evalv(`KazeAudio.getBinaural().hz`)) === 10, String(await evalv(`KazeAudio.getBinaural().hz`)));
await evalv(`document.getElementById('binaural-toggle').click(); 1`);
await wait(300);
check('binaurales se detienen', (await evalv(`KazeAudio.getBinaural().active`)) === false, '');

await evalv(`document.getElementById('noise-toggle').click(); 1`);
await wait(350);
check('Noise Mute activa', (await evalv(`Kaze.state.noise_mute`)) === true, '');
await evalv(`document.getElementById('noise-toggle').click(); 1`);
await wait(350);
check('Noise Mute desactiva', (await evalv(`Kaze.state.noise_mute`)) === false, '');
await evalv(`document.getElementById('light-toggle').click(); 1`);
await wait(350);
check('Light Mute activa', (await evalv(`Kaze.state.light_mute`)) === true, '');
await evalv(`document.getElementById('light-toggle').click(); 1`);
await wait(350);
check('Light Mute desactiva', (await evalv(`Kaze.state.light_mute`)) === false, '');

// ---- Soundscapes
await evalv(`Kaze.openSidebar('soundscapes'); 1`);
await wait(450);
await evalv(`document.querySelector('[data-sound="rain"]').click(); 1`);
await wait(500);
const sc1 = JSON.parse(await evalv(`JSON.stringify({ui:Kaze.ui.soundscape.id, audio:KazeAudio.getSoundscape()})`));
check('paisaje Lluvia suena', sc1.ui === 'rain' && sc1.audio && sc1.audio.id === 'rain' && sc1.audio.playing === true, JSON.stringify(sc1.audio));
await evalv(`document.querySelector('[data-sound="wind"]').click(); 1`);
await wait(500);
check('cambia a Viento', (await evalv(`KazeAudio.getSoundscape()?.id`)) === 'wind', String(await evalv(`KazeAudio.getSoundscape()?.id`)));
await evalv(`document.querySelector('[data-timer="15"]').click(); 1`);
await wait(350);
check('temporizador 15 min', (await evalv(`Kaze.ui.soundscape.timerMinutes`)) === 15, '');
await evalv(`document.getElementById('sound-stop').click(); 1`);
await wait(350);
check('detener paisaje', (await evalv(`KazeAudio.getSoundscape()`)) === null, '');

// ---- Notes edit/delete
await evalv(`Kaze.openSidebar('notes'); 1`);
await wait(400);
const before = await evalv(`Kaze.state.notes.length`);
await evalv(`(() => { const el=document.querySelector('[data-note-open]'); if(el) el.click(); return 1; })()`);
await wait(250);
await evalv(`(() => { const t=document.getElementById('note-title'); t.value='Idea editada'; t.dispatchEvent(new Event('input',{bubbles:true})); document.getElementById('note-save').click(); return 1; })()`);
await wait(450);
check('editar nota', (await evalv(`Kaze.state.notes.some(n=>n.title==='Idea editada')`)) === true, '');
const delId = await evalv(`Kaze.state.notes.find(n=>n.title==='Idea editada')?.id`);
if (delId) { await evalv(`document.querySelector('[data-note-del="${delId}"]').click(); 1`); await wait(450); }
check('eliminar nota', (await evalv(`Kaze.state.notes.some(n=>n.title==='Idea editada')`)) === false, '');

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
await wait(250);

await evalv(`(async()=>{ try { await Kaze.send('data_import_text',{json: JSON.stringify({version:1, settings:Kaze.state.settings, bookmarks:[], history:[], downloads:[], notes:[], pins:[], flow:[], speed_dials:Kaze.state.speed_dials, workspaces:['Personal'], session_tabs:[], active_workspace:'Personal', stats:{blocked_ads:0,blocked_trackers:0,pages_visited:0,boosts_used:0}, next_id:100})}); } catch(e){} return 1; })()`);
await wait(600);

console.log(`SUMMARY: ${results.filter((r) => r.ok).length}/${results.length} passed`);
fs.writeFileSync(path.join(os.homedir(), 'Downloads', 'KAZE', 'research', 'logs-air-check.json'), JSON.stringify({ results, when: new Date().toISOString() }, null, 2));
c.close();
process.exit(0);
