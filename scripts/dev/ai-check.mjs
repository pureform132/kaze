// Prueba de KAZE AI con un servidor local compatible con OpenAI (WinHTTP en Rust).
import { connect, sleep, waitForApp } from '../cdp-client.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const c = await connect();
await waitForApp(c);
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS' : 'FAIL') + ' · ' + name + (detail ? ' · ' + detail : '')); };
const evalv = (e) => c.evaluate(e);

let captured = null;
const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/v1/chat/completions') {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => {
      captured = { auth: req.headers['authorization'], contentType: req.headers['content-type'], body: JSON.parse(body || '{}') };
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: 'chatcmpl-test', object: 'chat.completion', choices: [{ index: 0, message: { role: 'assistant', content: 'Respuesta serena de KAZE AI.' }, finish_reason: 'stop' }] }));
    });
  } else { res.writeHead(404); res.end('no'); }
});
await new Promise((r) => server.listen(8771, '127.0.0.1', r));

await evalv(`Kaze.send('setting_set',{key:'ai_base_url',value:'http://127.0.0.1:8771/v1'})`);
await evalv(`Kaze.send('setting_set',{key:'ai_model',value:'kaze-test'})`);
await evalv(`Kaze.send('setting_set',{key:'ai_api_key',value:'test-key-123'})`);
await sleep(300);

const reply = await evalv(`Kaze.send('ai_ask',{prompt:'Hola KAZE',page_title:'Inicio',page_url:'kaze://start'}).then(r=>JSON.stringify(r)).catch(e=>'ERR '+e.message)`);
check('KAZE AI responde con endpoint local', reply.includes('Respuesta serena de KAZE AI.'), reply);
check('cabecera Authorization correcta', captured && captured.auth === 'Bearer test-key-123', captured ? captured.auth : 'sin petición');
check('modelo y mensajes enviados', captured && captured.body.model === 'kaze-test' && Array.isArray(captured.body.messages) && captured.body.messages.length === 2 && captured.body.messages[1].content.includes('Hola KAZE'), JSON.stringify(captured ? { model: captured.body.model, roles: captured.body.messages.map((m) => m.role) } : {}));
check('contexto de página incluido en el prompt', captured && captured.body.messages[1].content.includes('Título: Inicio') && captured.body.messages[1].content.includes('URL: kaze://start'), '');

// Panel UI: configurar clave y preguntar desde el panel
await evalv(`Kaze.closeSidebar(); Kaze.openSidebar('ai'); 1`);
await sleep(400);
const panelLen = await evalv(`document.getElementById('panel-body').innerHTML.length`);
check('panel KAZE AI se renderiza', panelLen > 500, String(panelLen));
await evalv(`(() => { const i=document.getElementById('ai-input'); i.value='¿Qué tal?'; document.getElementById('ai-send').click(); return 1; })()`);
await sleep(1500);
const messages = JSON.parse(await evalv(`JSON.stringify([...document.querySelectorAll('#ai-log .ai-msg')].map(x=>({cls:x.className,text:x.innerText})))`));
check('conversación visible en el panel AI', messages.some((m) => m.cls.includes('user') && m.text.includes('¿Qué tal?')) && messages.some((m) => m.cls.includes('assistant') && m.text.includes('Respuesta serena')), JSON.stringify(messages.slice(-2)));

// Missing key errors cleanly
await evalv(`Kaze.send('setting_set',{key:'ai_api_key',value:''})`);
await sleep(250);
const err = await evalv(`Kaze.send('ai_ask',{prompt:'Hola',page_title:'',page_url:''}).then(r=>'OK '+JSON.stringify(r)).catch(e=>'ERR '+e.message)`);
check('sin clave API devuelve error claro', err.startsWith('ERR') && err.includes('clave API'), err);

// Restore defaults
await evalv(`Kaze.send('setting_set',{key:'ai_base_url',value:'https://api.openai.com/v1'})`);
await evalv(`Kaze.send('setting_set',{key:'ai_model',value:'gpt-4o-mini'})`);
await evalv(`Kaze.closeSidebar(); 1`);

console.log(`SUMMARY: ${results.filter((r) => r.ok).length}/${results.length} passed`);
fs.writeFileSync(path.join(os.homedir(), 'Downloads', 'KAZE', 'research', 'logs-ai-check.json'), JSON.stringify({ results, when: new Date().toISOString() }, null, 2));
c.close();
server.close();
process.exit(0);
