// Снимки того, что появилось в 0.4: очередь справа, перетаскивание, клавиши, обновление
const fs = require('fs'), path = require('path'); const OUT = process.env.NOTA_OUT; fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
module.exports = async (n) => {
  try {
    const shot = async (f, ms = 700) => { await wait(ms); fs.writeFileSync(path.join(OUT, f + '.png'), (await n.main.webContents.capturePage()).toPNG()); };
    const js = (c) => n.main.webContents.executeJavaScript(c, true);
    const M = (type, p, down = true) => n.main.webContents.sendInputEvent({ type, x: Math.round(p[0]), y: Math.round(p[1]), button: 'left', clickCount: 1, modifiers: down && type === 'mouseMove' ? ['leftButtonDown'] : [] });
    const spot = (sel, t) => js(`{const r=[...document.querySelectorAll(${JSON.stringify(sel)})].find(x=>x.textContent.includes(${JSON.stringify(t || '')})).getBoundingClientRect();[r.left+Math.min(90,r.width/2),r.top+r.height/2]}`);
    const carry = async (a, b) => { M('mouseMove', a, false); await wait(50); M('mouseDown', a); for (let i = 1; i <= 12; i++) { M('mouseMove', [a[0] + (b[0] - a[0]) * i / 12, a[1] + (b[1] - a[1]) * i / 12]); await wait(16); } };
    n.main.webContents.on('console-message', (e) => console.log('UI:', e.message));
    n.main.setSize(1280, 820);
    await wait(3000); await js(`[...document.querySelectorAll('#page .track')].find(x=>x.textContent.includes('Попутный ветер')).click()`); await wait(1800); await n.act('seek', 84); await shot('01-home');
    await js(`document.querySelector('#view').scrollTop=430`); await wait(500);
    const list = await spot('#mine-list button', 'Дорога домой'); await carry(await spot('#page .track', 'Холодный чай'), list); await shot('02-to-playlist', 400); M('mouseUp', list); await shot('03-dropped', 350);
    const side = async (i, dy = 0) => js(`{const r=document.querySelectorAll('#upnext .track')[${i}].getBoundingClientRect();[r.left+90,r.top+r.height/2+${dy}]}`);
    const a = await side(0), b = await side(4, 6); await carry(a, b); await shot('04-reorder', 400); M('mouseUp', b); await shot('05-reordered', 90);
    const c = await side(2, -10); await carry(await spot('#page .track', 'Маяк'), c); await shot('06-into-queue', 400); M('mouseUp', c); await wait(700);
    await js(`document.querySelector('#words-on').click()`); await shot('07-words', 900); await js(`document.querySelector('#words-on').click()`);
    await n.act('keys', { side: 'far', id: 'toggle', combo: 'End' }); await n.act('checkUpdate'); await shot('08-update', 900);
    await js(`document.querySelector('#gear').click()`); await shot('09-settings', 500); await js(`[...document.querySelectorAll('#panel .opt')].find(x=>x.textContent==='Горячие клавиши').click()`); await shot('10-keys');
  } catch (e) { console.log('ERR', e); } finally { n.app.exit(0); }
};
