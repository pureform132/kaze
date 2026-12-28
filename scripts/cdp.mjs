#!/usr/bin/env node
// Dev helper: talks to KAZE's chrome WebView through the WebView2 remote debugging port.
// Usage:
//   node scripts/cdp.mjs --eval "document.title"
//   node scripts/cdp.mjs --shot out.png
//   node scripts/cdp.mjs --reload --events --shot out.png
// The target KAZE binary must be started with
//   WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9223
import fs from 'node:fs';

const args = process.argv.slice(2);
const getArg = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const port = getArg('--port') || process.env.KAZE_CDP_PORT || '9223';
const expr = getArg('--eval');
const shot = getArg('--shot');
const reload = args.includes('--reload');
const events = args.includes('--events');
const waitMs = Number(getArg('--wait') || 0);

const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const target = list.find((t) => t.title === 'KAZE') || list.find((t) => t.type === 'page');
if (!target) { console.error('No KAZE target found'); process.exit(2); }

const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0; const pending = new Map(); const captured = [];
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
await new Promise((r) => (ws.onopen = r));
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
  else if (m.method && events && ['Runtime.exceptionThrown', 'Runtime.consoleAPICalled', 'Log.entryAdded'].includes(m.method)) captured.push(m);
};
if (events) { await send('Runtime.enable'); await send('Log.enable'); }
if (reload) { await send('Page.enable'); await send('Page.reload', { ignoreCache: true }); await new Promise((r) => setTimeout(r, 2500)); }
if (waitMs) await new Promise((r) => setTimeout(r, waitMs));
if (expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) console.log('EXCEPTION', r.exceptionDetails.text, r.exceptionDetails.exception?.description || '');
  else console.log(typeof r.result?.value === 'string' ? r.result.value : JSON.stringify(r.result?.value));
}
if (shot) {
  const s = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(shot, Buffer.from(s.data, 'base64'));
  console.log('saved', shot, fs.statSync(shot).size);
}
for (const e of captured) {
  if (e.method === 'Runtime.exceptionThrown') { const d = e.params.exceptionDetails; console.log('EXCEPTION:', d.text, (d.exception?.description || '').split('\n')[0]); }
  else if (e.method === 'Runtime.consoleAPICalled') console.log('CONSOLE', e.params.type, e.params.args.map((a) => a.value ?? a.description).join(' '));
  else if (e.method === 'Log.entryAdded') console.log('LOG', e.params.entry.level, e.params.entry.text);
}
ws.close();
process.exit(0);
