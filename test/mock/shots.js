// Снимки экранов
const fs = require('fs'), path = require('path'); const OUT = process.env.NOTA_OUT; fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
module.exports = async (n) => {
  try {
    const shot = async (w, f, ms = 900) => { await wait(ms); fs.writeFileSync(path.join(OUT, f + '.png'), (await w.webContents.capturePage()).toPNG()); };
    const js = (c, w = n.main) => w.webContents.executeJavaScript(c, true);
    const pick = async (t) => { await js(`[...document.querySelectorAll('#page .track')].find(x=>x.textContent.includes('${t}')).click()`); await wait(1800); };
    const right = (sel, i = 0, x, y) => js(`{const el=document.querySelectorAll('${sel}')[${i}],r=el.getBoundingClientRect();el.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,detail:1,clientX:${x ?? 'r.left+120'},clientY:${y ?? 'r.top+20'}}))}`);
    n.main.webContents.on('console-message', (e) => console.log('UI:', e.message));
    n.strip.api = { bar: () => ({ x: 0, y: 852, width: 1400, height: 48 }), at: () => null, setting: (k, d) => (k === 'TaskbarDa' ? 0 : d) };
    await wait(3000); await shot(n.main, '01-start');
    await pick('Попутный ветер'); await n.act('seek', 84); await shot(n.main, '02-home'); await shot(n.strip.win, '02-strip');
    await right('#page .tile', 1); await shot(n.main, '03-menu-album');
    await js(`document.body.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))`); await js(`document.querySelector('#view').scrollTop=470`); await wait(400);
    await right('#page .track', 4); await wait(200); await js(`[...document.querySelectorAll('.menu-item')].find(x=>x.textContent.includes('Добавить в плейлист')).click()`); await shot(n.main, '04-menu-song');
    await js(`document.body.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))`);
    await js(`document.querySelector('[data-tab=explore]').click()`); await shot(n.main, '05-explore', 1300);
    await js(`document.querySelector('.tile').click()`); await shot(n.main, '06a-fly', 130); await shot(n.main, '06-album', 1200);
    await js(`document.querySelector('[data-tab=history]').click()`); await wait(700); await pick('Июльский поезд'.slice(0, 0) || 'Маяк'); await shot(n.main, '07-history');
    await js(`{const s=document.querySelector('#search');s.focus();s.value='п';s.dispatchEvent(new Event('input'))}`); await shot(n.main, '08-search', 1500);
    await js(`document.querySelector('[data-tab=queue]').click()`); await wait(400); await pick('Учи меня'); await shot(n.main, '09-queue');
    await n.act('keys', { on: true }); await js(`document.querySelector('#gear').click()`); await shot(n.main, '10-settings'); await js(`[...document.querySelectorAll('#panel .opt')].find(x=>x.textContent==='Горячие клавиши').click()`); await shot(n.main, '11-keys');
    await js(`document.querySelector('dialog').close()`); await wait(400); await js(`document.querySelector('#new-list').click()`); await shot(n.main, '12-dialog');
  } catch (e) { console.log('ERR', e); } finally { n.app.exit(0); }
};
