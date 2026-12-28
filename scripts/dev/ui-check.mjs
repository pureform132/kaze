import { connect, sleep, exceptions } from '../cdp-client.mjs';
import path from 'node:path';
const base = path.join(process.env.USERPROFILE, 'Downloads', 'KAZE', 'research', 'opera-air', 'screenshots');
const c = await connect();
const out = (label, value) => console.log(label + ':', value);

// 1. Theme toggle -> dark -> screenshot -> back to light
await c.evaluate(`(() => { const b=[...document.querySelectorAll('[data-segment="theme"]')].find(x=>x.getAttribute('data-value')==='dark'); if(!b) return 'no-dark-btn'; b.click(); return 'clicked'; })()`);
await sleep(700);
out('theme after dark', await c.evaluate(`JSON.stringify({theme:Kaze.state.settings.theme, htmlTheme:document.documentElement.getAttribute('data-theme')})`));
await c.screenshot(path.join(base, '33-settings-dark.png'));
await c.evaluate(`(() => { const b=[...document.querySelectorAll('[data-segment="theme"]')].find(x=>x.getAttribute('data-value')==='light'); if(b) b.click(); return 'light'; })()`);
await sleep(700);
out('theme after light', await c.evaluate(`JSON.stringify({theme:Kaze.state.settings.theme, htmlTheme:document.documentElement.getAttribute('data-theme')})`));

// 2. Settings sections
for (const sec of ['search', 'privacy', 'performance', 'sidebar', 'shortcuts', 'about', 'look']) {
  await c.evaluate(`document.querySelector('[data-settings-section="${sec}"]').click(); 1`);
  await sleep(350);
  const info = await c.evaluate(`JSON.stringify({sec:${JSON.stringify(sec)}, title:document.querySelector('.page-title')?.innerText, rows:document.querySelectorAll('.settings-content .setting-row').length, cards:document.querySelectorAll('.settings-content .card').length, text:(document.querySelector('.settings-content')?.innerText||'').slice(0,90)})`);
  out('section', info);
}
await c.screenshot(path.join(base, '34-settings-look.png'));
console.log('exceptions:', exceptions(c.events).filter((x) => !x.includes('favicon')));
c.close();
process.exit(0);
