const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const ok = (c, name, extra) => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', name, c ? '' : extra ?? ''); };
const until = async (f, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await wait(80); } return false; };
module.exports = async (n) => {
  const js = (c, w = n.main) => w.webContents.executeJavaScript(c, true), v = () => n.view(), act = async (...a) => { const r = await n.act(...a); await wait(650); return r; };
  const mode = process.env.MODE || 'main';
  n.main.webContents.on('console-message', (e) => { if (/error|Refused/i.test(e.level + e.message)) ok(false, 'ошибка в интерфейсе', e.message); });
  try {
    ok(await until(() => js(`document.querySelectorAll('.tile h3').length > 5`)), 'главная загрузилась');
    if (mode === 'out') {
      ok(await js(`!!document.querySelector('.signin')`), 'без входа: предложение войти на главной');
      await js(`document.querySelector('[data-tab=library]').click()`); await wait(200);
      ok(await js(`document.querySelector('.note .btn')?.textContent === 'Войти'`), 'без входа: медиатека просит войти');
      await js(`[...document.querySelectorAll('.btn')].find(b=>b.textContent==='Войти').click()`); await wait(400);
      ok(n.engine.isVisible(), 'окно входа открывается');
      const ua = await n.engine.webContents.executeJavaScript('navigator.userAgent'); ok(/Electron\//.test(ua) && /Nota|nota/.test(ua), 'подпись браузера не изменена', ua);
      n.engine.webContents.loadURL('http://127.0.0.1:8765/v3/signin/rejected?rrk=46&Email=secret@x.y');
      ok(await until(() => js(`document.querySelector('.note h2')?.textContent==='Google не пустил в аккаунт'`)), 'отказ Google объяснён');
      await js(`document.querySelector('.note .btn').click()`); await wait(300); ok(n.engine.isVisible(), 'можно войти ещё раз');
      n.engine.webContents.loadURL('http://127.0.0.1:8765/'); // «вход выполнен»
      ok(await until(() => !n.engine.isVisible()), 'после входа окно само прячется');
      ok(await until(() => js(`document.querySelectorAll('.tile h3').length > 15`)), 'медиатека появилась после входа');
    } else if (mode === 'resume') {
      const last = v().track; ok(last?.resume && last.title, 'после перезапуска показан последний трек', JSON.stringify(last)?.slice(0, 200));
      await act('toggle'); ok(await until(() => v().playing && v().track.title === last.title && !v().track.resume), 'и продолжает играть по кнопке');
    } else {
      const click = (t) => js(`[...document.querySelectorAll('#page .track')].find(x=>x.querySelector('h3').textContent===${JSON.stringify(t)}).click()`);
      const title = () => js(`document.querySelector('#title').textContent`);
      const sleeve = () => js(`document.documentElement.style.getPropertyValue('--sky1')`);
      const c0 = await sleeve();
      await click('Маяк не спит');
      ok(await title() === 'Маяк не спит', 'название меняется сразу после клика');
      ok(await until(() => v().playing && v().track.title === 'Маяк не спит'), 'трек играет');
      ok(await until(async () => (await sleeve()) !== c0), 'цвет взят из обложки');
      ok(await js(`document.querySelector('#page .track.live h3')?.textContent === 'Маяк не спит'`), 'трек подсвечен в списке');
      await act('toggle'); ok(!v().playing, 'пауза'); await act('toggle'); ok(v().playing, 'продолжить');
      await act('seek', 60); ok(v().time >= 60 && v().time < 63, 'перемотка', v().time);
      await js(`{const s=document.querySelector('#seam'),r=s.getBoundingClientRect();s.setPointerCapture=()=>{};for(const t of ['pointerdown','pointerup'])s.dispatchEvent(new PointerEvent(t,{clientX:r.left+r.width/2,clientY:r.top,pointerId:1,bubbles:true}))}`); await wait(700);
      ok(Math.abs(v().time - v().duration / 2) < 3, 'перемотка щелчком по шву', v().time);
      await act('volume', 35); ok(v().volume === 35, 'громкость', v().volume);
      await act('repeat'); ok(v().repeat === 'ALL', 'повтор всего'); await act('repeat'); ok(v().repeat === 'ONE', 'повтор одного'); await act('repeat'); ok(v().repeat === 'NONE', 'повтор выключен');
      await act('shuffle'); ok(v().shuffle, 'перемешать'); await act('shuffle');
      await act('next'); ok(v().track.title === 'Холодный чай', 'следующий', v().track.title); await act('prev'); ok(v().track.title === 'Маяк не спит', 'предыдущий', v().track.title);
      await js(`document.querySelector('#like').click()`); await wait(900); ok(v().track.like && await js(`document.querySelector('#like').getAttribute('aria-pressed')==='true'`), 'нравится');
      await js(`document.querySelector('#like').click()`); await wait(900); ok(!v().track.like, 'убрать из понравившихся');
      await js(`document.querySelector('[data-tab=queue]').click()`); await wait(200);
      const rows = () => js(`[...document.querySelectorAll('.list')][0].querySelectorAll('.track').length`), r0 = await rows();
      await n.act('enqueue', { videoIds: ['vid00000019'] }); await wait(900);
      ok(await js(`document.querySelectorAll('#page .track h3')[1].textContent`) === 'Harbour Lights Are Out', 'включить следующим');
      await n.act('unqueue', 1); await wait(900); ok(await rows() === r0, 'убрать из очереди', await rows());
      await js(`document.querySelectorAll('#page .track')[4].click()`); ok(await until(() => v().track.title === 'Учи меня молчать'), 'перейти к треку в очереди', v().track.title);
      // плейлист с подгрузкой
      await js(`document.querySelector('[data-tab=library]').click()`); await until(() => js(`document.querySelectorAll('.tile h3').length>5`));
      await js(`document.querySelector('.tile').click()`); await until(() => js(`document.querySelectorAll('#page .track').length>=20`));
      await js(`document.querySelector('#view').scrollTop=99999`); ok(await until(() => js(`document.querySelectorAll('#page .track').length>=40`)), 'длинный плейлист подгружается');
      await js(`document.querySelector('.back').click()`); await wait(300); ok(await js(`document.querySelector('[data-tab=library]').getAttribute('aria-current')==='page'`), 'назад');
      // набор текста открывает поиск
      await js(`document.activeElement.blur()`); for (const ch of 'kite') { n.main.webContents.sendInputEvent({ type: 'keyDown', keyCode: ch }); n.main.webContents.sendInputEvent({ type: 'char', keyCode: ch }); await wait(30); }
      ok(await until(() => js(`document.querySelector('#search').value==='kite' && document.querySelector('.track.big h3')?.textContent==='Попутный ветер'`)), 'поиск по первому нажатию', await js(`document.querySelector('#search').value`));
      await js(`{const s=document.querySelector('#search');s.value='щщщ';s.dispatchEvent(new Event('input'))}`); ok(await until(() => js(`document.querySelector('.note h2')?.textContent==='Ничего не нашлось'`)), 'пустой поиск');
      await js(`document.querySelector('[data-tab=home]').click()`); await wait(600); await js(`document.querySelector('#view').scrollTop=99999`);
      ok(await until(() => js(`[...document.querySelectorAll('h2')].some(x=>x.textContent==='Новые релизы')`)), 'главная подгружается');
      // артист из подписи
      await js(`document.querySelector('#artist button').click()`); ok(await until(() => js(`document.querySelector('.lead h1')?.textContent==='Лена Сорока' && document.querySelectorAll('#page .track').length>2`)), 'страница артиста');
      // реклама
      await n.engine.webContents.executeJavaScript(`__S.player.adPlaying=true`); await wait(700); ok(await js(`document.querySelector('#skip').hidden && document.body.classList.contains('ad') && document.querySelector('#title').textContent==='Реклама'`), 'реклама показана как есть');
      await n.engine.webContents.executeJavaScript(`{const b=document.createElement('button');b.className='ytp-skip-ad-button';b.textContent='skip';b.onclick=()=>{__S.player.adPlaying=false;b.remove()};document.body.append(b)}`); await wait(700); ok(await js(`!document.querySelector('#skip').hidden`), 'кнопка пропуска, когда её даёт YouTube'); await js(`document.querySelector('#skip').click()`); await wait(700); ok(await js(`!document.body.classList.contains('ad')`), 'реклама закончилась');
      // запасной путь, если команда страницы не сработала
      await js(`document.querySelector('[data-tab=home]').click()`); await wait(500); await n.engine.webContents.executeJavaScript(`window.__deaf=true`);
      await click('Холодный чай'); ok(await until(() => v().playing && v().track?.title === 'Холодный чай', 12000), 'запасной запуск по ссылке', JSON.stringify(v().track)?.slice(0, 120));
      // текст песни и столбики
      const words = () => js(`document.querySelector('#verses').hidden ? null : { n: document.querySelectorAll('#verses p').length, timed: document.querySelector('#verses').classList.contains('timed'), now: document.querySelector('#verses .now')?.textContent, text: document.querySelector('#verses').textContent }`);
      await n.engine.webContents.executeJavaScript(`window.__deaf=false`);
      await click('Попутный ветер'); await until(() => v().track.title === 'Попутный ветер'); await wait(500);
      ok(await words() === null && await js(`document.querySelectorAll('#upnext .track').length`) > 3 && !(await (await fetch('http://127.0.0.1:8765/log')).json()).some(([p, b]) => p === 'browse' && /^MPLY/.test(b.browseId)), 'текст песни сам не показывается и не запрашивается');
      await js(`document.querySelector('#words-on').click()`); ok(await until(async () => { const w = await words(); return w && w.n === 14 && !w.timed; }), 'текст открывается кнопкой', JSON.stringify(await words()));
      await click('Учи меня молчать'); await until(async () => (await words())?.timed); await act('seek', 9); await wait(500);
      ok((await words())?.now === 'Я держу, но держать не значит', 'строка идёт за песней', JSON.stringify(await words()));
      await click('Холодный чай'); ok(await until(async () => /текста в YouTube Music нет/.test((await words())?.text)), 'нет текста: сказано прямо'); await click('Учи меня молчать'); await until(() => v().track.title === 'Учи меня молчать');
      await js(`document.querySelector('#words-on').click()`); ok(await words() === null && await js(`!document.querySelector('#upnext').hidden`), 'возврат к очереди');
      const loud = await n.engine.webContents.executeJavaScript('__nota.spectrum(46)'); ok(loud && Math.max(...loud) > 60 && new Set(loud).size > 6, 'столбики слышат музыку', JSON.stringify(loud));
      await act('toggle'); ok(await n.engine.webContents.executeJavaScript('__nota.spectrum(46)') === null, 'на паузе столбики молчат'); await act('toggle');
      // плеер на панели задач
      const strip = n.strip, at = { cls: 'Shell_TrayWnd', rect: { x: 0, y: 852, width: 1400, height: 48 } }; let seen = at, widgets = 0, bar = { x: 0, y: 852, width: 1400, height: 48 };
      strip.api = { bar: () => bar, at: () => seen, setting: (k, d) => (k === 'TaskbarDa' ? widgets : d) }; strip.checked = 0; await wait(500);
      const b = () => strip.win.getBounds();
      ok(strip.win.isVisible() && b().x === 8 && b().y === 856 && b().height === 40 && b().width === 348, 'стоит слева на панели задач', JSON.stringify(b()));
      ok(await js(`document.querySelector('#title').textContent`, strip.win) === 'Учи меня молчать', 'показывает трек');
      seen = { cls: 'GameWindow', rect: { x: 0, y: 0, width: 1400, height: 900 } }; await wait(1100); ok(!strip.win.isVisible(), 'прячется в полноэкранном режиме');
      seen = at; await wait(400); seen = { cls: 'XamlExplorerHostIslandWindow', rect: { x: 0, y: 0, width: 1400, height: 900 } }; await wait(1100); ok(strip.win.isVisible(), 'не мигает от служебных окон Windows');
      seen = { cls: 'GameWindow', rect: { x: 0, y: 0, width: 1400, height: 900 } }; await wait(300); ok(strip.win.isVisible(), 'не мигает, если окно накрыло экран на миг');
      let raised = 0; strip.api.lift = () => { raised++; }; strip.api.attach = () => true; seen = { ...at, cls: 'Chrome_WidgetWin_1' }; await wait(700); ok(strip.owned && !raised, 'держится над панелью без борьбы'); seen = at; await wait(400); ok(raised > 0, 'если панель всё же выше, поднимается'); strip.api.attach = undefined; strip.api.lift = undefined;
      seen = { cls: 'Notepad', rect: { x: 0, y: 0, width: 1400, height: 852 } }; await wait(400); ok(strip.win.isVisible(), 'возвращается после него');
      bar = { ...bar, y: 898 }; await wait(400); ok(!strip.win.isVisible(), 'прячется вместе с панелью'); bar = { ...bar, y: 852 }; await wait(400); seen = at;
      widgets = 1; strip.checked = 0; await wait(400); ok(b().x === 176, 'уступает место кнопке виджетов', b().x);
      await js(`document.querySelector('#next').click()`, strip.win); ok(await until(() => v().track.title !== 'Учи меня молчать'), 'кнопки на панели работают');
      { const tap = (sel, down) => js(`{const el=document.querySelector('${sel}'),o={bubbles:true,button:0,pointerId:1};${down ? "el.dispatchEvent(new PointerEvent('pointerdown',o));" : ''}el.dispatchEvent(new PointerEvent('pointerup',o));${down ? 'el.click();' : ''}0}`, strip.win);
        const t0 = v().playing; await tap('#play', false); ok(await until(() => v().playing === !t0), 'щелчок без нажатия (так его отдаёт Windows) срабатывает'); await wait(500); await tap('#play', true); ok(await until(() => v().playing === t0), 'обычный щелчок срабатывает один раз'); await wait(600); ok(v().playing === t0, 'и не задваивается'); }
      await n.act('stripMove', 'start'); strip.drag.from -= 300; await n.act('stripMove', 'go'); await n.act('stripMove', 'end'); await wait(400); ok(b().x === 476, 'сдвигается мышью и остаётся на месте', b().x);
      await n.act('set', 'strip', false); await wait(200); ok(!strip.win, 'выключается в настройках'); await n.act('set', 'strip', true); await wait(900); ok(strip.win?.isVisible() && b().x === 176, 'включается снова на своё место');
      n.main.hide(); await n.act('window'); await wait(300); ok(n.main.isVisible(), 'щелчок открывает большое окно');
      await n.act('set', 'look', 'dark'); await wait(150); ok(await js(`document.body.classList.contains('dark')`), 'тёмный фон'); await n.act('set', 'look', 'color');
      n.main.close(); await wait(300); ok(!n.main.isDestroyed() && !n.main.isVisible(), 'закрытие прячет в трей');
      // звук
      n.main.show(); await wait(300);
      const eng = (c) => n.engine.webContents.executeJavaScript(c), log = async () => (await (await fetch('http://127.0.0.1:8765/log')).json());
      const last = async (p) => (await log()).filter(([x]) => x === p).at(-1)?.[1], P = `document.querySelector('#movie_player')`;
      await js(`document.querySelector('[data-tab=home]').click()`); await until(() => js(`document.querySelectorAll('#page .track').length>10`));
      await act('volume', 60); await eng(`window.__quietStart=true`); await click('Церера'); await until(() => v().track.title === 'Церера' && v().playing);
      ok(await until(() => eng(`!${P}.isMuted()`), 1600), 'трек, начатый YouTube без звука, сразу включается'); await wait(200); ok(await eng(`${P}.getVolume()`) === 60, 'на той же громкости');
      await act('mute', true); ok(await eng(`${P}.isMuted()`) && v().muted, 'выключение звука'); await act('next'); await wait(900); ok(await eng(`${P}.isMuted()`), 'выключенный звук сам не включается');
      await act('mute', false); await wait(600); ok(!await eng(`${P}.isMuted()`) && v().volume === 60, 'звук возвращается на прежнюю громкость'); await eng(`window.__quietStart=false`);
      // контекстное меню
      const menuOn = async (text, root = '#page .track') => { await js(`{const el=[...document.querySelectorAll('${root}')].find(x=>x.textContent.includes(${JSON.stringify(text)}));el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect();el.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,detail:1,clientX:r.left+60,clientY:r.top+15}))}`); await wait(250); };
      const labels = () => js(`[...document.querySelectorAll('.menu:not(.bye) .menu-item')].map(x=>x.textContent)`);
      const choose = async (t) => { await js(`{const b=[...document.querySelectorAll('.menu:not(.bye) .menu-item')].find(x=>x.textContent.includes(${JSON.stringify(t)}));if(!b)throw new Error('нет пункта '+${JSON.stringify(t)});b.click()}`); await wait(700); };
      await menuOn('Холодный чай'); const all = await labels();
      ok(['Слушать', 'Включить следующим', 'Радио по этому треку', 'Нравится', 'Не нравится', 'Добавить в плейлист', 'Сохранить в медиатеку', 'К артисту', 'К альбому', 'Скопировать ссылку'].every((x) => all.includes(x)), 'меню трека', all.join());
      const inside = await js(`{const r=document.querySelector('.menu').getBoundingClientRect();[r.left>=0,r.top>=0,r.right<=innerWidth,r.bottom<=innerHeight].every(Boolean)}`); ok(inside, 'меню помещается в окно');
      await js(`document.querySelector('.menu').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`); await wait(250); ok(!(await labels()).length, 'Esc закрывает меню');
      await menuOn('Холодный чай'); await choose('Нравится'); ok((await last('like/like'))?.target.videoId === 'vid00000001', 'лайк из меню');
      await menuOn('Холодный чай'); ok((await labels()).includes('Убрать из понравившихся'), 'меню помнит лайк'); await choose('Не нравится'); ok((await last('like/dislike'))?.target.videoId === 'vid00000001', 'не нравится');
      await menuOn('Холодный чай'); await choose('Сохранить в медиатеку'); ok((await last('feedback'))?.feedbackTokens[0] === 'add:vid00000001', 'в медиатеку'); await menuOn('Холодный чай'); await choose('Убрать из медиатеки'); ok((await last('feedback'))?.feedbackTokens[0] === 'del:vid00000001', 'из медиатеки');
      await menuOn('Холодный чай'); await choose('Добавить в плейлист'); await wait(400); ok((await labels()).includes('Дорога домой'), 'список плейлистов', (await labels()).join()); await choose('Дорога домой');
      { const b = await last('browse/edit_playlist'); ok(b?.playlistId === 'PL2' && b.actions[0].addedVideoId === 'vid00000001', 'добавить в плейлист', JSON.stringify(b)); }
      await menuOn('Холодный чай'); await choose('Добавить в конец очереди'); ok((await eng(`__S.queue.items.at(-1).playlistPanelVideoRenderer.videoId`)) === 'vid00000001', 'в конец очереди');
      await menuOn('Холодный чай'); await choose('Скопировать ссылку'); ok(await require('electron').clipboard.readText() === 'https://music.youtube.com/watch?v=vid00000001', 'ссылка');
      { const c0 = await eng(`__S.queue.items.length`); await menuOn('Малые планеты', '#page .tile'); await choose('Включить следующим'); ok(await eng(`__S.queue.items.length`) === c0 + 3, 'альбом целиком в очередь'); }
      await menuOn('Холодный чай'); await choose('К альбому'); ok(await until(() => js(`document.querySelector('.lead h1')?.textContent==='Холодный чай'&&document.querySelectorAll('#page .track').length>3`)), 'к альбому');
      await js(`[...document.querySelectorAll('.lead .btn')].find(x=>x.textContent==='Сохранить').click()`); await wait(600); ok((await last('like/like'))?.target.playlistId === 'OLAKmyata' && await js(`!!document.querySelector('.lead .btn.icon[aria-pressed=true]')`), 'сохранить альбом');
      await js(`document.querySelector('.lead p button').click()`); await until(() => js(`document.querySelector('.lead h1')?.textContent==='Мята и медь'&&!!document.querySelector('.lead .btn.icon')`)); await js(`document.querySelector('.lead .btn.icon').click()`); await wait(600); ok((await last('subscription/subscribe'))?.channelIds[0] === 'UCa2' && await js(`document.querySelector('.lead .btn.icon').textContent`) === 'Вы подписаны', 'подписка на артиста');
      // свои плейлисты
      await js(`document.querySelector('#new-list').click()`); await wait(400); await js(`{document.querySelector('.sheet .field').value='Для дороги';document.querySelector('.sheet form').requestSubmit()}`); ok(await until(() => js(`[...document.querySelectorAll('#mine-list button')].some(x=>x.textContent==='Для дороги')`)), 'новый плейлист появился слева');
      await menuOn('Для дороги', '#mine-list button'); await choose('Переименовать'); await js(`{document.querySelector('.sheet .field').value='В дорогу';document.querySelector('.sheet form').requestSubmit()}`); ok(await until(() => js(`[...document.querySelectorAll('#mine-list button')].some(x=>x.textContent==='В дорогу')`)), 'переименование');
      await menuOn('В дорогу', '#mine-list button'); await choose('Удалить плейлист'); ok(await js(`!!document.querySelector('.sheet[open] .danger')`) && !(await last('playlist/delete')), 'удаление сначала спрашивает'); await js(`document.querySelector('.sheet form').requestSubmit()`); ok(await until(() => js(`![...document.querySelectorAll('#mine-list button')].some(x=>x.textContent==='В дорогу')`)), 'удаление плейлиста');
      await js(`[...document.querySelectorAll('#mine-list button')].find(x=>x.textContent==='Вечер без людей').click()`); await until(() => js(`document.querySelectorAll('#page .track').length>=20`)); await wait(500);
      await menuOn('Церера'); await choose('Убрать из этого плейлиста'); { const b = await last('browse/edit_playlist'); ok(b.actions[0].action === 'ACTION_REMOVE_VIDEO' && b.actions[0].setVideoId === 'PL1-6' && await js(`![...document.querySelectorAll('#page .track')].slice(0,15).some(x=>x.textContent.includes('Церера'))`), 'убрать из плейлиста', JSON.stringify(b)); }
      // разделы
      await js(`document.querySelector('[data-tab=explore]').click()`); ok(await until(() => js(`document.querySelectorAll('.mood').length===6`)), 'обзор'); await js(`document.querySelector('.mood').click()`); ok(await until(() => js(`document.querySelector('.lead h1')?.textContent==='Бодрое утро'&&document.querySelectorAll('#page .tile h3').length>3`)), 'подборка по настроению');
      await js(`document.querySelector('[data-tab=history]').click()`); await until(() => js(`[...document.querySelectorAll('#page h2')].some(x=>x.textContent==='Вчера')`)); await menuOn('Холодный чай'); await choose('Убрать из истории'); ok((await last('feedback'))?.feedbackTokens[0] === 'forget:vid00000001', 'история');
      await js(`document.querySelector('[data-tab=home]').click()`); await until(() => js(`document.querySelectorAll('.chip').length===5`)); await js(`[...document.querySelectorAll('.chip')][1].click()`); ok(await until(() => js(`document.querySelector('#page h2')?.textContent==='Расслабиться: подборка'&&document.querySelector('.chip[aria-pressed=true]')?.textContent==='Расслабиться'`)), 'настроение на главной');
      await js(`{const s=document.querySelector('#search');s.value='по';s.dispatchEvent(new Event('input'))}`); ok(await until(() => js(`document.querySelectorAll('.hints button').length===3`)), 'подсказки поиска');
      await js(`[...document.querySelectorAll('.chip')].find(x=>x.textContent==='Треки').click()`); ok(await until(() => js(`document.querySelectorAll('#page .track').length>=20&&document.querySelector('.chip[aria-pressed=true]')?.textContent==='Треки'`)), 'фильтр поиска'); await js(`document.querySelector('#view').scrollTop=99999`); ok(await until(() => js(`document.querySelectorAll('#page .track').length>=40`)), 'поиск подгружается'); ok((await log()).some(([x, b]) => x === 'search' && JSON.stringify(b) === '{}'), 'подгрузка идёт через поиск');
      // порядок очереди
      await js(`document.querySelector('[data-tab=queue]').click()`); await wait(500); { const id = await eng(`__S.queue.items[3].playlistPanelVideoRenderer.videoId`); await act('move', 3, 0); ok(await eng(`__S.queue.items[0].playlistPanelVideoRenderer.videoId`) === id, 'перестановка в очереди'); }
      // перетаскивание настоящей мышью
      const M = (type, x, y, down = true) => n.main.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: type === 'mouseMove' && !down ? undefined : 'left', clickCount: 1, modifiers: down && type === 'mouseMove' ? ['leftButtonDown'] : [] });
      const spot = (sel, t) => js(`(async()=>{const f=()=>[...document.querySelectorAll(${JSON.stringify(sel)})].find(x=>!${JSON.stringify(t || '')}||x.textContent.includes(${JSON.stringify(t || '')}));let was='',same=0,r,el;f().scrollIntoView({block:'center'});for(let i=0;i<60&&same<5;i++){await new Promise(r=>setTimeout(r,50));el=f();if(!el)continue;r=el.getBoundingClientRect();const k=[r.left,r.top].join();same=k===was&&!flying?same+1:0;was=k}const x=r.left+Math.min(90,r.width/2),y=r.top+r.height/2;if(!el.contains(document.elementFromPoint(x,y)))throw new Error('закрыто: '+document.elementFromPoint(x,y)?.className);return [x,y,r.height]})()`);
      const drag = async (a, b, { drop = true, hold = 0 } = {}) => { M('mouseMove', a[0], a[1], false); await wait(60); M('mouseDown', a[0], a[1]); await wait(60); for (let i = 1; i <= 10; i++) { M('mouseMove', a[0] + (b[0] - a[0]) * i / 10, a[1] + (b[1] - a[1]) * i / 10); await wait(16); } await wait(160 + hold); if (drop) { M('mouseUp', b[0], b[1]); await wait(900); } };
      const ids = () => eng(`__S.queue.items.map(i=>i.playlistPanelVideoRenderer.videoId)`), seenIds = () => js(`[...document.querySelectorAll('#upnext .qlist')][0].querySelectorAll('.track').length`), now = () => eng(`__S.queue.items.findIndex(i=>i.playlistPanelVideoRenderer.selected)`);
      n.main.setSize(1280, 860); await wait(400);
      await js(`document.querySelector('[data-tab=home]').click()`); await until(() => js(`document.querySelectorAll('#page .track').length>10`)); await wait(500);
      { const t0 = v().track.id, c0 = (await log()).length; await drag(await spot('#page .track', 'Холодный чай'), await spot('#mine-list button', 'Дорога домой')); const b = await last('browse/edit_playlist'); ok(b?.playlistId === 'PL2' && b.actions[0].addedVideoId === 'vid00000001' && (await log()).length > c0, 'песню можно положить в плейлист слева', JSON.stringify(b)); ok(v().track.id === t0 && await js(`document.querySelector('.lead')===null`), 'после этого песня не включается и страница не меняется'); ok(await js(`!document.querySelector('.ghost-card')&&!document.body.classList.contains('carrying')`), 'за собой убирает'); }
      { await drag(await spot('#page .tile', 'Малые планеты'), await spot('#mine-list button', 'Дорога домой')); const b = await last('browse/edit_playlist'); ok(b.actions[0].action === 'ACTION_ADD_PLAYLIST', 'альбом целиком в плейлист', JSON.stringify(b)); }
      { const c0 = (await log()).length; await drag(await spot('#page .track', 'Холодный чай'), await spot('#mine-list button', 'Дорога домой'), { drop: false }); const tip = await js(`document.querySelector('.ghost-card span').textContent`); ok(tip === 'Добавить в «Дорога домой»', 'подпись говорит, что произойдёт', tip); n.main.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); await wait(400); const q = await spot('#mine-list button', 'Дорога домой'); M('mouseUp', q[0], q[1]); await wait(400); ok((await log()).slice(c0).every(([x]) => x !== 'browse/edit_playlist') && await js(`!document.querySelector('.ghost-card')`), 'Esc отменяет'); await js(`document.querySelector('[data-tab=home]').click()`); await wait(500); }
      { await drag(await spot('#page .track', 'Холодный чай'), await spot('.mine-head')); ok(await js(`!!document.querySelector('.sheet[open] .field')`), 'на заголовок плейлистов: новый плейлист', await js(`JSON.stringify({load:!!load,cls:document.body.className,toast:document.querySelector('#toast').textContent,on:document.querySelector('#toast').className,menu:!!document.querySelector('.menu'),type:cur().type,top:view.scrollTop,trans:!!flying})`)); await js(`document.querySelector('.sheet').close()`); await wait(300); }
      { const q0 = await ids(), cur = await now(), side = await js(`(()=>{const r=[...document.querySelectorAll('#upnext .qlist')][0].children[2].getBoundingClientRect();return [r.left+80,r.top+6]})()`); await drag(await spot('#page .track', 'Маяк не спит'), side); const q1 = await ids(); ok(q1.length === q0.length + 1 && q1[cur + 3] === 'vid00000000', 'песню можно положить на любое место очереди', JSON.stringify([cur, q0.length, q1.length, q1.indexOf('vid00000000', cur)])); }
      { const q0 = await ids(), cur = await now(); const at = (i) => js(`(()=>{const r=[...document.querySelectorAll('#upnext .qlist')][0].children[${i}].getBoundingClientRect();return [r.left+80,r.top+r.height/2]})()`); const a = await at(0), b = await at(3); await drag(a, [b[0], b[1] + 8]); const q1 = await ids(); ok(q1[cur + 4] === q0[cur + 1] && q1[cur + 1] === q0[cur + 2] && q1.length === q0.length, 'порядок в «Дальше» меняется мышью', JSON.stringify([q0.slice(cur, cur + 6), q1.slice(cur, cur + 6)])); ok(await js(`[...document.querySelectorAll('#upnext .qlist')][0].children[3].ctx.queue`) === cur + 4, 'номера строк верные'); await drag(await at(3), [b[0], (await at(0))[1] - 8]); ok(JSON.stringify(await ids()) === JSON.stringify(q0), 'и обратно'); }
      { const top = await js(`(()=>{const b=document.querySelector('#upnext');b.scrollTop=0;return b.scrollHeight>b.clientHeight+40})()`); ok(top, 'очередь справа прокручивается'); const b = await js(`(()=>{const r=document.querySelector('#upnext').getBoundingClientRect();return [r.left+80,r.bottom-8]})()`), a = await js(`(()=>{const r=[...document.querySelectorAll('#upnext .qlist')][0].children[0].getBoundingClientRect();return [r.left+80,r.top+20]})()`); await drag(a, b, { hold: 700, drop: false }); ok(await js(`document.querySelector('#upnext').scrollTop`) > 60, 'у края список едет сам'); n.main.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); await wait(300); M('mouseUp', b[0], b[1]); await wait(300); }
      { const i = await now(); await js(`document.querySelector('#upnext').scrollTop=0`); const a = await js(`(()=>{const r=[...document.querySelectorAll('#upnext .qlist')][0].children[1].getBoundingClientRect();return [r.left+80,r.top+20]})()`); M('mouseMove', a[0], a[1], false); M('mouseDown', a[0], a[1]); await wait(40); M('mouseUp', a[0], a[1]); const id = (await ids())[i + 2]; ok(await until(() => v().track.id === id), 'обычный щелчок по строке по-прежнему включает её', JSON.stringify([i, id, v().track.id, await now()])); }
      // клавиши
      const keyIn = async (code, mods = []) => { await js(`{const e=new KeyboardEvent('keydown',{code:'${code}',key:'${code}',ctrlKey:${mods.includes('Ctrl')},altKey:${mods.includes('Alt')},bubbles:true,cancelable:true});document.body.dispatchEvent(e)}`); await wait(700); };
      await act('volume', 40); await keyIn('ArrowUp', ['Ctrl']); ok(v().volume === 45, 'клавиша громче', v().volume); await keyIn('KeyM', ['Ctrl']); ok(v().muted, 'клавиша без звука'); await keyIn('KeyM', ['Ctrl']);
      await n.act('keys', { side: 'near', id: 'louder', combo: 'Ctrl+KeyJ' }); await keyIn('KeyJ', ['Ctrl']); ok(v().volume === 50, 'своё сочетание', v().volume); await keyIn('ArrowUp', ['Ctrl']); ok(v().volume === 50, 'старое больше не действует');
      const G = require('electron').globalShortcut;
      for (const c of ['KeyA', 'Space', 'ArrowLeft', 'Digit1']) ok(!(await n.act('keys', { side: 'far', id: 'next', combo: c })).ok, 'на всю систему нельзя занять ' + c);
      await js(`document.querySelector('#gear').click()`); await wait(300); await js(`[...document.querySelectorAll('#panel .opt')].find(x=>x.textContent==='Горячие клавиши').click()`); await wait(400);
      await js(`document.querySelectorAll('.key')[0].click()`); await wait(200); await keyIn('End'); ok(await js(`document.querySelectorAll('.key')[0].textContent`) === 'End' && G.isRegistered('End'), 'End назначается и сразу работает везде', JSON.stringify([await js(`document.querySelectorAll('.key')[0].textContent`), G.isRegistered('End'), n.settings.keys.far, await js(`SET.keys.busy`)]));
      await js(`document.querySelectorAll('.key')[1].click()`); await wait(200); ok(!G.isRegistered('End'), 'не мешает при назначении'); await keyIn('F8'); ok(await js(`document.querySelectorAll('.key')[1].textContent`) === 'F8' && G.isRegistered('End'), 'назначение для окна');
      await js(`document.querySelector('.sheet').close()`); await wait(400);
      // настоящее нажатие, когда окно Nota спрятано
      const x = (...a) => require('child_process').execFileSync('xdotool', a); n.main.hide(); await wait(500); const p0 = v().playing;
      x('key', 'End'); ok(await until(() => v().playing === !p0, 2500), 'End ставит на паузу при спрятанном окне'); await wait(700); x('key', 'End'); ok(await until(() => v().playing === p0, 2500), 'и продолжает');
      x('key', 'shift+End'); await wait(700); ok(v().playing === p0, 'вне игры Shift+End не занят'); process.env.NOTA_TEST_GAME = '1'; await wait(2400); x('key', 'shift+End'); ok(await until(() => v().playing === !p0, 2500), 'в игре срабатывает и с зажатым Shift');
      process.env.NOTA_TEST_GAME = ''; await wait(2400); ok(!G.isRegistered('Shift+End'), 'после игры Shift+End свободен'); n.main.show();
      await n.act('keys', 'reset'); ok(!G.isRegistered('End'), 'сброс отпускает клавиши');
      await js(`document.querySelector('#gear').click()`); await wait(200); await js(`[...document.querySelectorAll('#panel .opt')].find(x=>x.textContent==='Горячие клавиши').click()`); await wait(300);
      await js(`document.querySelector('.sheet').close()`); await wait(400);
      await js(`document.querySelector('.sheet')?.close()`); await wait(300);
      // YouTube отказался включать песню: говорим об этом, а не молчим
      await js(`document.querySelector('[data-tab=home]').click()`); await wait(600); await js(`document.querySelector('#view').scrollTop=0`);
      await eng(`{const p=${P};p.__s=p.getPlayerState;p.__r=p.getPlayerResponse;p.getPlayerState=()=>-1;p.getPlayerResponse=()=>({playabilityStatus:{status:'ERROR',reason:'This song is not available in your country'}});0}`);
      ok(await until(() => js(`document.querySelector('#artist').textContent.includes('YouTube не включает эту песню: This song is not available')`)), 'отказ YouTube объяснён', await js(`document.querySelector('#artist').textContent`));
      await eng(`{const p=${P};p.getPlayerState=p.__s;p.getPlayerResponse=p.__r;0}`); ok(await until(() => js(`!document.querySelector('#artist').classList.contains('refusal')`)), 'и пропадает, когда всё снова играет');
      // обновления: поддельная витрина с версией 9.9.9
      ok(await js(`document.querySelector('#update').hidden`), 'пока новой версии нет, кнопки нет');
      ok((await n.act('checkUpdate')).value === '9.9.9', 'новая версия найдена'); await wait(300); ok(await js(`!document.querySelector('#update').hidden && document.querySelector('#update').textContent.includes('9.9.9')`), 'появилась кнопка «Обновить»'); if (process.env.NOTA_OUT) require('fs').writeFileSync(process.env.NOTA_OUT + '-update.png', (await n.main.webContents.capturePage()).toPNG());
      require('fs').writeFileSync('/tmp/nota-feed.yml', 'provider: generic\nurl: x\nupdaterCacheDirName: nota-test\n'); n.updater.raw.updateConfigPath = '/tmp/nota-feed.yml'; let installed = null; n.updater.raw.quitAndInstall = (...a) => { installed = a; }; await js(`document.querySelector('#update').click()`); ok(await until(() => js(`document.querySelector('#update-text').textContent.startsWith('Скачиваю')`), 3000), 'видно, сколько скачано'); ok(await until(() => installed, 9000), 'файл скачан, проверен и передан на установку'); ok(installed?.[0] === true && installed?.[1] === true && n.settings.resume === v().playing, 'ставится тихо и сама открывается снова');
      // обрыв связи
      n.main.show(); n.engine.webContents.loadURL('http://127.0.0.1:1/'); ok(await until(() => v().phase === 'offline'), 'нет связи: понятное сообщение'); ok(await until(() => v().phase === 'ready', 14000), 'связь восстановилась сама');
      await wait(900);
    }
  } catch (e) { ok(false, 'исключение', e.stack); }
  console.log(bad ? `ПРОВАЛОВ: ${bad}` : 'ВСЁ ПРОШЛО'); n.app.quit(); setTimeout(() => n.app.exit(0), 1500);
};
