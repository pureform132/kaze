import { connect, sleep } from '../cdp-client.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
const c = await connect();
const evalv = (e) => c.evaluate(e);
const server = http.createServer((req, res) => {
  if (req.url === '/page1') { res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'}); res.end(`<!doctype html><meta charset="utf-8"><title>Página Uno</title><a id="same" href="/page2">dos</a> <a id="blank" href="/page2" target="_blank">blank</a>`); }
  else if (req.url === '/page2') { res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'}); res.end(`<!doctype html><meta charset="utf-8"><title>Página Dos</title>dos`); }
  else { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(8766, '127.0.0.1', r));
const logPath = path.join(process.env.APPDATA, 'KAZE', 'kaze.log');
const tailLog = () => { try { return fs.readFileSync(logPath, 'utf8').trim().split('\n').slice(-14).join('\n'); } catch(e) { return '(no log) ' + e.message; } };
const state = async () => await evalv(`JSON.stringify(Kaze.state.tabs.map(t=>({id:t.id,title:t.title,url:t.url,back:t.can_go_back,fwd:t.can_go_forward,loading:t.loading,internal:t.internal})))`);
console.log('0 state', await state());
await evalv(`Kaze.navigate('http://127.0.0.1:8766/page1'); 1`);
await sleep(3000);
console.log('1 after page1', await state());
console.log('LOG1:\n' + tailLog());
// click same tab link via content CDP
async function contentEval(match, expr) {
  const list = await (await fetch('http://127.0.0.1:9223/json/list')).json();
  const t = list.find(x => x.type === 'page' && x.url.startsWith(match));
  if (!t) return 'NO TARGET: ' + list.map(x=>x.url).filter(u=>!u.startsWith('data:')).join(',');
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r=>ws.onopen=r);
  const res = await new Promise(resolve => { ws.onmessage = ev => { const m=JSON.parse(ev.data); if(m.id===1) resolve(m.result); }; ws.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression:expr,returnByValue:true,awaitPromise:true}})); });
  ws.close(); return res?.result?.value;
}
console.log('click same:', await contentEval('http://127.0.0.1:8766/page1', `document.getElementById('same').click(); 1`));
await sleep(3000);
console.log('2 after click same', await state());
console.log('LOG2:\n' + tailLog());
console.log('nav back reply:', await evalv(`Kaze.send('nav',{action:'back'}).then(r=>JSON.stringify(r)).catch(e=>'ERR '+e.message)`));
await sleep(2500);
console.log('3 after back', await state());
console.log('LOG3:\n' + tailLog());
console.log('click blank:', await contentEval('http://127.0.0.1:8766/page1', `document.getElementById('blank').click(); 1`));
await sleep(3000);
console.log('4 after blank click', await state());
console.log('LOG4:\n' + tailLog());
c.close(); server.close(); process.exit(0);
