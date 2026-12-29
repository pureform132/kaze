// Mide CPU por rol de proceso en distintos estados de la interfaz de KAZE.
// Uso: node research/cpu-states.mjs [exe]
import { spawn, spawnSync } from 'node:child_process';
import { connect, sleep, waitForApp } from '../scripts/cdp-client.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';

const EXE = process.argv[2] || path.join(os.homedir(), 'Downloads', 'KAZE', 'dist', 'KAZE.exe');
const BASE = path.join(os.tmpdir(), 'kaze-cpus-' + Date.now().toString(36));
const ROAMING = path.join(BASE, 'Roaming');
const LOCAL = path.join(BASE, 'Local');
fs.mkdirSync(ROAMING, { recursive: true });
fs.mkdirSync(LOCAL, { recursive: true });
const server = http.createServer((req, res) => { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end('<!doctype html><title>Local</title><h1>Local</h1><p>texto de prueba</p>'); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const WEB = `http://127.0.0.1:${server.address().port}`;
function freePort() { return new Promise((res, rej) => { const s = net.createServer(); s.on('error', rej); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); }); }
async function targetList(port) { return (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()); }
const port = await freePort();
const child = spawn(EXE, [], { env: { ...process.env, APPDATA: ROAMING, LOCALAPPDATA: LOCAL, KAZE_USAGE_FORCE_FOCUS: '1', WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`, KAZE_DEBUG: '1' }, stdio: 'ignore', windowsHide: false });
let c = null; const t0 = Date.now();
while (Date.now() - t0 < 60000 && !c) { try { const list = await targetList(port); if (list.some((x) => x.type === 'page')) c = await connect(String(port)); } catch (e) { c = null; } if (!c) await sleep(200); }
await waitForApp(c, 45000);
const ev = (x) => c.evaluate(x);
const wvPath = path.join(LOCAL, 'KAZE', 'WebView2').toLowerCase();
function snapshot() {
  const ps = `$all = Get-CimInstance Win32_Process; $rows = @(); $all | Where-Object { ($_.Name -eq 'kaze.exe' -and $_.CommandLine -like '*${EXE}*') -or ($_.Name -eq 'msedgewebview2.exe' -and $_.CommandLine -and $_.CommandLine.ToLowerInvariant().Contains('${wvPath}')) } | ForEach-Object { $cmd = [string]$_.CommandLine; $role = if ($_.Name -eq 'kaze.exe') { 'app' } elseif ($cmd -match '--type=([a-z-]+)') { $Matches[1] } else { 'browser' }; $gp = Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue; if ($gp) { $rows += ("{0}|{1}|{2}" -f $_.ProcessId, $role, $gp.CPU) } }; $rows -join ';'`;
  const r = spawnSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8' });
  const map = {};
  String(r.stdout || '').trim().split(/\r?\n/).pop().split(';').forEach((row) => { const [pid, role, cpu] = row.split('|'); if (pid) map[pid] = { role, cpu: Number(cpu) || 0 }; });
  return map;
}
const allResults = [];
async function measure(name, seconds = 6) {
  await sleep(1200);
  const a = snapshot();
  await sleep(seconds * 1000);
  const b = snapshot();
  const roles = {}; let total = 0;
  for (const pid of Object.keys(b)) {
    const d = b[pid].cpu - (a[pid] ? a[pid].cpu : b[pid].cpu);
    if (d <= 0) continue;
    roles[b[pid].role] = (roles[b[pid].role] || 0) + d;
    total += d;
  }
  const pct = Object.fromEntries(Object.entries(roles).map(([k, v]) => [k, Math.round(v / seconds * 1000) / 10]));
  const line = { state: name, totalPct: Math.round(total / seconds * 1000) / 10, roles: pct };
  allResults.push(line);
  console.log(JSON.stringify(line));
}
console.log('webgl', await ev(`(() => { try { const c = document.createElement('canvas'); const gl = c.getContext('webgl'); if (!gl) return 'no-webgl'; const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch (e) { return 'err ' + e.message; } })()`));
await measure('A_cover_default_bonsai_fuji');
await ev(`Kaze.send('setting_set', {key: 'fuji', value: false})`); await sleep(400);
await measure('G_cover_bonsai_no_fuji');
await ev(`Kaze.send('setting_set', {key: 'bonsai', value: false})`); await sleep(400);
await measure('B_cover_no_bonsai_no_fuji');
await ev(`Kaze.send('setting_set', {key: 'animations', value: false})`); await sleep(400);
await measure('C_cover_animations_off');
await ev(`Kaze.send('setting_set', {key: 'animations', value: true})`);
await ev(`Kaze.send('setting_set', {key: 'bonsai', value: true})`);
await ev(`Kaze.send('setting_set', {key: 'fuji', value: true})`); await sleep(400);
await ev(`Kaze.send('tab_new', {url: ${JSON.stringify(WEB + '/page')}, activate: true})`);
await sleep(2500);
await measure('D_external_no_sidebar');
await ev(`Kaze.openSidebar('bookmarks'); 1`); await sleep(800);
await measure('E_external_sidebar_open');
await ev(`Kaze.closeSidebar(); 1`); await sleep(400);
await ev(`Kaze.windowAction('minimize'); 1`); await sleep(1500);
await measure('F_minimized');
try { await ev(`Kaze.windowAction('close'); 1`); } catch (e) {}
await sleep(1500);
if (child.exitCode === null) child.kill();
c.close();
server.close();
fs.writeFileSync(path.join(os.tmpdir(), 'opencode', 'cpu-states.json'), JSON.stringify(allResults, null, 2));
process.exit(0);

