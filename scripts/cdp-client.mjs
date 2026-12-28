// Small CDP client for KAZE's chrome WebView (start KAZE with
// WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9223).
import fs from 'node:fs';

export async function connect(port = process.env.KAZE_CDP_PORT || '9223') {
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = list.find((t) => t.title === 'KAZE') || list.find((t) => t.type === 'page');
  if (!target) throw new Error('No KAZE target');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const events = [];
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const i = ++id;
      pending.set(i, { res, rej });
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result);
    } else if (m.method) events.push(m);
  };
  await send('Runtime.enable');
  await send('Log.enable');
  const evaluate = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('JS exception: ' + r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || ''));
    return r.result?.value;
  };
  const screenshot = async (path) => {
    const s = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path, Buffer.from(s.data, 'base64'));
    return path;
  };
  const reload = async (wait = 2500) => { await send('Page.enable'); await send('Page.reload', { ignoreCache: true }); await sleep(wait); };
  const close = () => ws.close();
  return { target, send, evaluate, screenshot, reload, events, close };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function waitForApp(c, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const ready = await c.evaluate(`!!(window.Kaze && window.Kaze.state && window.Kaze.state.ready)`);
      if (ready) return true;
    } catch (e) {}
    await sleep(250);
  }
  throw new Error('KAZE UI did not become ready in time');
}

export function exceptions(events) {
  return events.filter((e) => e.method === 'Runtime.exceptionThrown').map((e) => {
    const d = e.params.exceptionDetails;
    return d.text + ' ' + (d.exception?.description || '');
  });
}
