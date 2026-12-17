// Проверка на настоящей Windows: установка, плеер на панели задач, клавиши «везде», живой YouTube Music, обновление.
// node test/win/check.js <папка со старой версией> <папка с новой версией> <куда сложить отчёт>
const fs = require('fs'), path = require('path'), http = require('http'), { spawn, execFileSync } = require('child_process');
const [OLD, NEW, OUT] = process.argv.slice(2); fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), t0 = Date.now();
const lines = []; let bad = 0;
const say = (s) => { lines.push(`${((Date.now() - t0) / 1000).toFixed(0).padStart(4)}  ${s}`); console.log(lines.at(-1)); fs.writeFileSync(path.join(OUT, 'report.txt'), lines.join('\n')); };
const ok = (c, name, extra) => { if (!c) bad++; say(`${c ? 'ok  ' : 'FAIL'} ${name}${extra === undefined ? '' : ' | ' + (typeof extra === 'string' ? extra : JSON.stringify(extra))}`.slice(0, 900)); return !!c; };
const until = async (f, ms = 15000, step = 250) => { const t = Date.now(); while (Date.now() - t < ms) { try { const v = await f(); if (v) return v; } catch { /* ещё не готово */ } await wait(step); } return null; };
const ps = (s) => { try { return execFileSync('powershell', ['-NoProfile', '-Command', s], { encoding: 'utf8', timeout: 60000 }).trim(); } catch (e) { return 'PS: ' + e.message.slice(0, 200); } };
const shot = (name) => ps(`Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object System.Drawing.Bitmap $b.Width,$b.Height; $g=[System.Drawing.Graphics]::FromImage($i); $g.CopyFromScreen($b.Location,[System.Drawing.Point]::Empty,$b.Size); $i.Save('${path.resolve(OUT, name + '.png').replace(/'/g, "''")}')`);
const step = async (name, f) => { try { await f(); } catch (e) { ok(false, name, e.stack); } };

const koffi = require('koffi'), user = koffi.load('user32.dll'), api = require('../../src/taskbar').windowsApi();
const keyEvent = user.func('void __stdcall keybd_event(uint8 vk, uint8 scan, uint32 flags, uintptr_t extra)');
const FindWindow = user.func('intptr_t __stdcall FindWindowW(str16 cls, str16 name)'), ShowWindow = user.func('int __stdcall ShowWindow(intptr_t h, int cmd)'), Foreground = user.func('intptr_t __stdcall GetForegroundWindow()'), SetForeground = user.func('int __stdcall SetForegroundWindow(intptr_t h)');
const SetPos = user.func('int __stdcall SetWindowPos(intptr_t h, intptr_t after, int x, int y, int cx, int cy, uint32 flags)'), SetLong = user.func('intptr_t __stdcall SetWindowLongPtrW(intptr_t h, int i, intptr_t v)'), Owner = user.func('intptr_t __stdcall GetWindow(intptr_t h, uint32 cmd)');
const mouseEvent = user.func('void __stdcall mouse_event(uint32 flags, uint32 x, uint32 y, uint32 data, uintptr_t extra)'), SetCursor = user.func('int __stdcall SetCursorPos(int x, int y)');
const click = async (x, y) => { SetCursor(Math.round(x), Math.round(y)); await wait(150); mouseEvent(2, 0, 0, 0, 0); await wait(60); mouseEvent(4, 0, 0, 0, 0); };
const tap = async (vk, mod) => { if (mod) keyEvent(mod, 0, 0, 0); keyEvent(vk, 0, 1, 0); await wait(50); keyEvent(vk, 0, 3, 0); if (mod) keyEvent(mod, 0, 2, 0); };

const NextWindow = user.func('intptr_t __stdcall FindWindowExW(intptr_t parent, intptr_t after, str16 cls, str16 name)'), Shown = user.func('int __stdcall IsWindowVisible(intptr_t h)'), LongOf = user.func('intptr_t __stdcall GetWindowLongPtrW(intptr_t h, int i)');
const RectOf = user.func('int __stdcall GetWindowRect(intptr_t h, _Out_ NotaRect *r)');
// Все окна Nota: видны ли, где стоят, кто хозяин
const chrome = () => { const out = []; for (let h = 0; (h = NextWindow(0, h, 'Chrome_WidgetWin_1', null));) { const r = {}; RectOf(h, r); out.push({ hwnd: h, shown: !!Shown(h), x: r.left, y: r.top, w: r.right - r.left, h: r.bottom - r.top, owner: Owner(h, 4), ex: Number(LongOf(h, -20)).toString(16) }); } return out; };
// Разговор с окнами Nota через отладочный порт
const PORT = 9333;
const targets = async () => (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
async function attach(match) {
  const t = await until(async () => (await targets()).find((x) => x.type === 'page' && match.test(x.url)), 40000); if (!t) throw new Error('нет окна ' + match);
  const ws = new WebSocket(t.webSocketDebuggerUrl), wants = new Map(); let n = 0;
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(new Error('отладочный порт не отвечает')); });
  ws.onmessage = (m) => { const d = JSON.parse(m.data); wants.get(d.id)?.(d); wants.delete(d.id); };
  const cmd = (method, params = {}) => new Promise((r, j) => { const id = ++n; wants.set(id, (d) => (d.error ? j(new Error(d.error.message)) : r(d.result))); ws.send(JSON.stringify({ id, method, params })); setTimeout(() => wants.delete(id) && j(new Error('нет ответа: ' + method)), 30000); });
  const js = async (c) => { const r = await cmd('Runtime.evaluate', { expression: c, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const mouse = (type, x, y, buttons) => cmd('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 });
  return { js, cmd, mouse, close: () => ws.close(), shot: async (f) => fs.writeFileSync(path.join(OUT, f + '.png'), Buffer.from((await cmd('Page.captureScreenshot', { format: 'png' })).data, 'base64')) };
}
const exeOf = (d) => path.join(d, fs.readdirSync(d).find((f) => /^Nota-Setup-.*\.exe$/.test(f)));
const HOMEDIR = path.join(process.env.LOCALAPPDATA, 'Programs', 'nota'), EXE = path.join(HOMEDIR, 'Nota.exe'), DATA = path.join(process.env.APPDATA, 'Nota');
const start = () => spawn(EXE, [`--remote-debugging-port=${PORT}`, '--remote-allow-origins=*'], { detached: true, stdio: 'ignore' }).unref();
const alive = () => Number(ps('(Get-Process Nota -ErrorAction SilentlyContinue | Measure-Object).Count')) || 0;
const version = () => ps(`(Get-Item '${EXE}').VersionInfo.ProductVersion`).replace(/^(\d+\.\d+\.\d+)\.0$/, '$1');

let ui;
const steal = (h) => { tap(0x12); SetForeground(h); }; // Windows отдаёт передний план только тому, кто только что нажал клавишу
// Первый вход в Windows 11 закрывает экран вопросами о приватности: отвечаем, иначе рабочего стола не видно
async function clearDesk() {
  for (let i = 0; i < 6; i++) {
    const w = api.at({ x: 512, y: 60 }); if (!w || !/CoreWindow/.test(w.cls) || w.rect.width < 1000) return;
    say('экран закрыт окном Windows, нажимаю «Далее»'); await click(870, 661); await wait(4000);
    if (i === 3) ps('Stop-Process -Name WWAHost,WebExperienceHostApp,CloudExperienceHostBroker,UserOOBEBroker -Force -ErrorAction SilentlyContinue'); // не отвечает
  }
}
// Клавиша End посылается как настоящее нажатие; look — что должно от неё измениться
async function keysStep(look, name) {
  spawn('notepad.exe', { detached: true, stdio: 'ignore' }).unref(); const pad = await until(() => FindWindow('Notepad', null), 20000); ok(pad, 'открыт Блокнот'); await wait(1500); await steal(pad); await wait(800);
  say('впереди: ' + JSON.stringify(api.front()?.cls));
  const p0 = await look(); await tap(0x23); ok(await until(async () => await look() === !p0, 4000), `End: ${name}, когда впереди другая программа`); await wait(900); await tap(0x23); ok(await until(async () => await look() === p0, 4000), 'и обратно');
  await wait(900); await tap(0x23, 0x10); await wait(1500); ok(await look() === p0, 'Shift+End в обычных программах не тронут');
  // окно без рамки на весь экран поверх панели задач: так выглядит игра
  const f = path.join(OUT, 'game.ps1'); fs.writeFileSync(f, `Add-Type -AssemblyName System.Windows.Forms; $f=New-Object System.Windows.Forms.Form; $f.Text='FakeGame'; $f.FormBorderStyle='None'; $f.WindowState='Maximized'; $f.TopMost=$true; $f.BackColor='DarkGreen'; $f.Add_Shown({$f.Activate()}); [System.Windows.Forms.Application]::Run($f)`);
  const game = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', f], { stdio: 'ignore' }), h = await until(() => FindWindow(null, 'FakeGame'), 25000); await wait(800); await steal(h); await wait(3200); shot('05-game');
  ok(require('../../src/taskbar').fullscreen(), 'игра на весь экран распознана', JSON.stringify(api.front()));
  const g0 = await look(); await tap(0x23); ok(await until(async () => await look() === !g0, 4000), 'End работает поверх игры'); await wait(900); await tap(0x23, 0x10); ok(await until(async () => await look() === g0, 4000), 'и с зажатым Shift тоже');
  await wait(900); await tap(0x23, 0x11); ok(await until(async () => await look() === !g0, 4000), 'и с зажатым Ctrl'); await wait(900); await tap(0x23); await wait(600);
  const r = api.bar(); say('слева на панели задач во время игры: ' + JSON.stringify(api.at({ x: r.x + 60, y: r.y + r.height / 2 })?.cls)); game.kill(); await wait(2500); fs.unlinkSync(f);
}
barStep.n = 0;
async function barStep() {
  const strip = await until(async () => (await targets()).find((x) => /strip\.html/.test(x.url))); ok(strip, 'плеер на панели задач запущен'); const bar = api.bar(); say('панель задач: ' + JSON.stringify(bar) + ' ' + JSON.stringify({ align: api.setting('TaskbarAl', -1), widgets: api.setting('TaskbarDa', -1) }));
  shot(`06-after-game-${++barStep.n}`); say('окна: ' + JSON.stringify(chrome().filter((w) => w.shown || w.h < 80))); const under = []; for (let x = bar.x + 20; x < bar.x + bar.width; x += 60) { const w = api.at({ x, y: bar.y + bar.height / 2 }); under.push(`${x}:${w?.cls}:${w?.hwnd}`); } say('под точками панели: ' + under.join(' '));
  const mine = await until(() => { const w = chrome().find((w) => w.shown && w.h < 80 && w.w > 300); return w && { ...w, rect: { x: w.x, y: w.y, width: w.w, height: w.h } }; }, 20000); if (!ok(mine, 'он на экране', mine)) return; ok(Owner(mine.hwnd, 4) === FindWindow('Shell_TrayWnd', null), 'панель задач стала хозяйкой окна');
  const st = await attach(/ui\/strip\.html$/); await st.js(`window.__c=[];for(const t of ['pointerdown','pointerup','click'])addEventListener(t,e=>__c.push(t+':'+(e.target.closest('button')?.id||e.target.id||e.target.tagName)+'@'+Math.round(e.clientX)),true);0`);
  const spot = await st.js(`(()=>{const r=document.querySelector('#play').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`), bx = mine.x + spot[0], by = mine.y + spot[1];
  { const was = await ui.js('S.playing'), seq = []; await click(bx, by); for (let i = 0; i < 20; i++) { seq.push(+await ui.js('S.playing')); await wait(100); } const got = await st.js('__c.join()'); ok(/click:play/.test(got) && (!was || seq.at(-1) === 0), 'щелчок по кнопке плеера работает', { was, seq: seq.join(''), got, под: api.at({ x: bx, y: by })?.cls }); if (was && !seq.at(-1)) { await wait(600); await click(bx, by); await wait(1200); ok(await ui.js('S.playing'), 'и второй щелчок тоже'); } }
  st.close();
  { const v0 = await ui.js('S.volume'); SetCursor(Math.round(mine.x + 90), Math.round(by)); await wait(200); mouseEvent(0x800, 0, 0, 120, 0); await wait(700); ok(await ui.js('S.volume') === v0 + 4, 'колесо над плеером меняет громкость', [v0, await ui.js('S.volume')]); mouseEvent(0x800, 0, 0, 4294967176, 0); await wait(700); ok(await ui.js('S.volume') === v0, 'и обратно'); }
  { const x0 = mine.x + 90; SetCursor(x0, Math.round(by)); await wait(200); mouseEvent(2, 0, 0, 0, 0); for (let i = 1; i <= 20; i++) { SetCursor(x0 + i * 5, Math.round(by)); await wait(20); } mouseEvent(4, 0, 0, 0, 0); await wait(900); const now = chrome().find((w) => w.hwnd === mine.hwnd); ok(Math.abs(now.x - mine.x - 100) < 12, 'плеер сдвигается мышью', [mine.x, now.x]); await ui.js(`run('set','strip',false)`); await wait(600); await ui.js(`run('set','strip',true)`); await wait(2500); const back = chrome().find((w) => w.shown && w.h < 80 && w.w > 300); ok(back?.x === mine.x, 'выключить и включить: снова на своём месте', back?.x); mine.hwnd = back?.hwnd; }
  { await tap(0x5B); await wait(1800); say('меню «Пуск» открыто, на месте плеера: ' + api.at({ x: mine.x + 20, y: by })?.cls + ', впереди: ' + api.front()?.cls); await tap(0x1B); await wait(1200); ok(api.at({ x: mine.x + 20, y: by })?.hwnd === mine.hwnd && Owner(mine.hwnd, 4) === FindWindow('Shell_TrayWnd', null), 'после меню «Пуск» плеер на месте', api.at({ x: mine.x + 20, y: by })?.cls); }
  const pad = FindWindow('Notepad', null), p = { x: mine.rect.x + mine.rect.width / 2, y: bar.y + bar.height / 2 }; let lost = 0, seen = 0; const others = {};
  for (let i = 0; i < 20; i++) { ShowWindow(pad, i % 2 ? 9 : 3); if (i % 4 === 0) SetForeground(pad); const t = Date.now(); while (Date.now() - t < 700) { const w = api.at(p); seen++; if (w?.hwnd !== mine.hwnd) { lost++; others[w?.cls] = (others[w?.cls] || 0) + 1; } if (seen % 25 === 0) await wait(1); } }
  ok(!lost, 'не мигает: 20 разворачиваний чужого окна подряд', { замеров: seen, закрыт: lost, чем: others }); ShowWindow(pad, 3); await steal(pad); await wait(1200); shot('06-taskbar');
  await click(bar.x + 120, bar.y + bar.height / 2); await wait(600); ok(api.at(p)?.hwnd === mine.hwnd, 'щелчок по пустому месту панели его не закрывает', api.at(p)?.cls); await click(bar.x + bar.width - 3, bar.y + 10); await wait(900); ok(api.at(p)?.hwnd === mine.hwnd, '«показать рабочий стол» тоже', api.at(p)?.cls); shot('07-show-desktop'); await click(bar.x + bar.width - 3, bar.y + 10); await wait(900);
}
const loadStep = async (names, what) => { const cores = require('os').cpus().length, cpu = () => Number(ps(`(Get-Process ${names} | Measure-Object -Property CPU -Sum).Sum`).replace(',', '.')); const a = cpu(), t = Date.now(); await wait(15000); const b = cpu(); say(`нагрузка, ${what}: ${((b - a) / ((Date.now() - t) / 1000) / cores * 100).toFixed(1)}% компьютера (${cores} яд., без видеокарты), память ${ps(`[int]((Get-Process ${names} | Measure-Object -Property PrivateMemorySize64 -Sum).Sum/1MB)`)} МБ`); };

// Часть первая: та же программа, но вместо YouTube Music имитация, где можно играть без входа
async function withMock() {
  const srv = await require('../mock/server.js')(8765), root = path.join(__dirname, '..', '..'), dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'nota-'));
  const p = spawn(path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe'), ['.', `--remote-debugging-port=${PORT}`, '--remote-allow-origins=*'], { cwd: root, stdio: 'ignore', env: { ...process.env, NOTA_TEST_URL: 'http://127.0.0.1:8765/', NOTA_TEST_DIR: dir } });
  await step('имитация', async () => {
    ui = await attach(/ui\/index\.html$/); await until(() => ui.js(`document.querySelectorAll('#page .track').length>5`), 40000);
    await ui.js(`[...document.querySelectorAll('#page .track')].find(x=>x.textContent.includes('Попутный ветер')).click()`); ok(await until(() => ui.js('S.playing&&S.time>1'), 15000), 'музыка играет');
    const log = async () => (await (await fetch('http://127.0.0.1:8765/log')).json()), at = (sel, t) => ui.js(`{const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(x=>x.textContent.includes(${JSON.stringify(t)}));e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();[r.left+80,r.top+r.height/2]}`);
    const to = await at('#mine-list button', 'Дорога домой'), a = await at('#page .track', 'Холодный чай');
    await ui.mouse('mouseMoved', ...a, 0); await ui.mouse('mousePressed', ...a, 1); for (let i = 1; i <= 12; i++) { await ui.mouse('mouseMoved', a[0] + (to[0] - a[0]) * i / 12, a[1] + (to[1] - a[1]) * i / 12, 1); await wait(16); } await wait(300); await ui.shot('m1-drag'); await ui.mouse('mouseReleased', ...to, 0); await wait(900);
    const e = (await log()).filter(([x]) => x === 'browse/edit_playlist').at(-1)?.[1]; ok(e?.playlistId === 'PL2' && e.actions[0].addedVideoId === 'vid00000001', 'песня перетащена в плейлист', e);
    await ui.js(`ask('keys',{side:'far',id:'toggle',combo:'End'})`); ok(await ui.js('SET.keys.busy.length===0'), 'End занят за Nota');
  });
  await step('клавиши, музыка играет', () => keysStep(() => ui.js('S.playing'), 'пауза'));
  await step('панель задач', barStep);
  await step('нагрузка', async () => { await ui.js(`if(!S.playing)run('toggle')`); await wait(1500); await loadStep('electron', 'музыка играет, оба окна открыты'); });
  ui.close(); p.kill(); ps('Stop-Process -Name electron,notepad -Force -ErrorAction SilentlyContinue'); srv.close(); await wait(2000);
}

(async () => {
  say(ps('$o=Get-CimInstance Win32_OperatingSystem; "$($o.Caption) $($o.Version) $($o.OSArchitecture), $((Get-CimInstance Win32_Processor | Select-Object -First 1).Name)"'));
  const feed = http.createServer((q, s) => { const f = path.join(NEW, path.basename(decodeURIComponent(q.url.split('?')[0]))); say('витрина: ' + q.url.split('?')[0] + (q.headers.range ? ' ' + q.headers.range.slice(0, 40) : '')); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.statusCode = 404; s.end(); return; }
    const size = fs.statSync(f).size, m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || ''); if (m) { const a = +m[1], b = m[2] ? +m[2] : size - 1; s.writeHead(206, { 'content-range': `bytes ${a}-${b}/${size}`, 'content-length': b - a + 1 }); fs.createReadStream(f, { start: a, end: b }).pipe(s); } else { s.setHeader('content-length', size); fs.createReadStream(f).pipe(s); } }).listen(8099, '127.0.0.1');
  await step('рабочий стол', async () => { await clearDesk(); await wait(2500); for (let i = 0; i < 4; i++) { await tap(0x1B); await wait(700); } const w = api.at({ x: 800, y: 150 }); say('поверх стола: ' + w?.cls); if (/Flyout/.test(w?.cls)) { await click(760, 247); await wait(1000); } }); shot('00-desktop');
  if (fs.existsSync(path.join(__dirname, '..', '..', 'node_modules', 'electron', 'dist', 'electron.exe'))) await step('первая часть', withMock); else say('electron не установлен, первая часть пропущена');
  say('=== установленная программа и настоящий YouTube Music');

  await step('установка', async () => {
    fs.mkdirSync(DATA, { recursive: true }); // настройки прежней версии: End назначен для окна, как у хозяина
    fs.writeFileSync(path.join(DATA, 'settings.json'), JSON.stringify({ volume: 35, keys: { on: false, near: { toggle: 'End' }, far: { toggle: 'Ctrl+Alt+Space', next: 'Ctrl+Alt+ArrowRight' } } }));
    const t = Date.now(); execFileSync(exeOf(OLD), ['/S'], { timeout: 180000 }); ok(await until(() => fs.existsSync(EXE), 60000), 'установщик отработал', `${((Date.now() - t) / 1000).toFixed(0)} с, ${version()}`);
    ok(fs.existsSync(path.join(process.env.APPDATA, 'Microsoft/Windows/Start Menu/Programs/Nota.lnk')), 'ярлык в меню «Пуск»');
    ok(/True/.test(ps(`Test-Path ([Environment]::GetFolderPath('Desktop') + '\\Nota.lnk')`)), 'ярлык на рабочем столе');
    await wait(1500); if (alive()) { ps('Stop-Process -Name Nota -Force'); await wait(1500); }
  });
  await step('запуск', async () => {
    start(); ui = await attach(/ui\/index\.html$/); ok(await until(() => ui.js('!!S && !!SET.version')), 'окно открылось', await ui.js('SET.version'));
    await wait(9000); shot('01-desktop');
    ok(await until(() => ui.js(`S.phase==='ready'`), 60000), 'настоящий YouTube Music отвечает', await ui.js('S.phase'));
    const urls = (await targets()).map((x) => x.url.slice(0, 120)); say('окна: ' + JSON.stringify(urls));
    ok(await until(() => ui.js(`document.querySelectorAll('#page .tile,#page .track').length>5`), 40000), 'главная заполнена', await ui.js(`JSON.stringify([...document.querySelectorAll('#page h2')].map(x=>x.textContent)).slice(0,300)`));
    ok(await ui.js(`SET.keys.far.toggle==='End'&&SET.keys.near.toggle==='Space'&&SET.keys.busy.length===0`), 'End из прежних настроек теперь работает везде', await ui.js('SET.keys.far.toggle+" "+JSON.stringify(SET.keys.busy)'));
    await ui.shot('02-home');
  });
  await step('музыка', async () => {
    await ui.js(`go({type:'search',q:'nina simone feeling good',filter:'songs'})`); ok(await until(() => ui.js(`cur().q==='nina simone feeling good'&&!!cur().data&&document.querySelectorAll('#page .track').length>3`), 30000), 'поиск на настоящем сервисе', await ui.js(`[...document.querySelectorAll('#page .track h3')].slice(0,4).map(x=>x.textContent).join('; ')`));
    await ui.js(`document.querySelector('#page .track').click()`); const r = await until(() => ui.js(`S.playing&&S.time>3?'играет':S.refusal?JSON.stringify(S.refusal):''`), 45000); ok(r, 'песня играет или отказ объяснён', r + ' | на экране: ' + await ui.js(`document.querySelector('#artist').textContent`));
    const eng = await attach(/music\.youtube\.com/); say('плеер: ' + JSON.stringify(await eng.js(`(()=>{const v=document.querySelector('video'),p=document.querySelector('#movie_player');return {muted:v?.muted,volume:v?.volume,pm:p?.isMuted?.(),pv:p?.getVolume?.(),state:p?.getPlayerState?.(),err:document.querySelector('.ytp-error,yt-playability-error-supported-renderers')?.textContent?.slice(0,160)}})()`)));
    ok(await eng.js(`(()=>{const p=document.querySelector('#movie_player');return !p.isMuted()&&p.getVolume()===35&&!document.querySelector('video').muted})()`), 'звук включён на сохранённой громкости'); eng.close();
    ok(await until(() => ui.js(`Q.items.length>0`), 15000), 'очередь пришла', await ui.js('Q.items.length+" и похожих "+Q.auto.length')); await ui.shot('03-playing');
  });
  await step('очередь', async () => {
    const ids = () => ui.js('Q.items.map(i=>i.id)'), wide = await ui.js('innerWidth');
    const eng = await attach(/music\.youtube\.com/), real = () => eng.js(`__nota.queue().items.map(i=>i?.playlistPanelVideoRenderer?.videoId)`);
    await ui.js(`(async()=>{for(const id of [...document.querySelectorAll('#page .track')].slice(1,6).map(x=>x.dataset.id).filter(Boolean))if(Q.items.length<6){await ask('enqueue',{videoIds:[id]},true);await new Promise(r=>setTimeout(r,900))}})()`);
    const box = wide > 1100 ? `document.querySelectorAll('#upnext .qlist')[0]` : `document.querySelector('#page .qlist')`;
    if (wide <= 1100) { await ui.js(`go({type:'queue'})`); await wait(900); }
    const where = (i, dy = 0) => ui.js(`(()=>{const l=${box},r=l.children[${i}];r.scrollIntoView({block:'nearest'});const b=r.getBoundingClientRect();return [b.left+80,b.top+b.height/2+${dy}]})()`);
    const before = await ids(), off = wide > 1100 ? await ui.js('Q.items.findIndex(i=>i.selected)+1') : 0, a = await where(1), b = await where(3, 8);
    await ui.mouse('mouseMoved', a[0], a[1], 0); await ui.mouse('mousePressed', a[0], a[1], 1); for (let i = 1; i <= 12; i++) { await ui.mouse('mouseMoved', a[0], a[1] + (b[1] - a[1]) * i / 12, 1); await wait(16); } await wait(250); await ui.shot('04-drag'); await ui.mouse('mouseReleased', b[0], b[1], 0); await wait(1800);
    const after = await ids(), truth = await real(); ok(after[off + 3] === before[off + 1] && JSON.stringify(after) === JSON.stringify(truth), 'порядок меняется мышью, и настоящий YouTube Music его принял', { before: before.slice(0, 6), after: after.slice(0, 6), truth: truth.slice(0, 6) });
    await ui.js(`go({type:'search',q:'miles davis so what',filter:'songs'})`); await until(() => ui.js(`cur().q==='miles davis so what'&&!!cur().data&&document.querySelectorAll('#page .track').length>3`), 20000); const id = await ui.js(`document.querySelector('#page .track').dataset.id`), n0 = (await real()).length;
    await ui.js(`insert(document.querySelector('#page .track').grab().it, 2)`); await wait(2500); const q = await real(); ok(q.length === n0 + 1 && q[2] === id, 'песня вставляется на выбранное место очереди', { id, q: q.slice(0, 5), n0, n: q.length }); eng.close();
  });
  // Песню здесь не включить, поэтому смотрим на выключение звука
  await step('клавиши в установленной программе', async () => { await ui.js(`ask('keys',{side:'far',id:'mute',combo:'End'})`); await keysStep(() => ui.js('S.muted'), 'звук'); await ui.js(`ask('keys',{side:'far',id:'toggle',combo:'End'})`); if (await ui.js('S.muted')) await ui.js(`run('mute',false)`); });
  await step('панель задач в установленной программе', barStep);
  await step('нагрузка', () => loadStep('Nota', 'музыка не играет'));
  await step('обновление', async () => {
    const was = await ui.js(`JSON.stringify({t:S.track?.title,time:S.time,playing:S.playing})`); say('перед обновлением: ' + was);
    const v = await ui.js(`ask('checkUpdate')`); ok(v, 'новая версия найдена', v); await wait(500); ok(await ui.js(`!document.querySelector('#update').hidden`), 'кнопка «Обновить» видна'); await ui.shot('07-update');
    await ui.js(`document.querySelector('#update').click()`); const t = Date.now(); const seen = new Set(); while (Date.now() - t < 120000) { try { seen.add(await ui.js(`document.querySelector('#update-text').textContent`)); } catch { break; } if (!alive()) break; await wait(120); }
    say('на кнопке: ' + [...seen].slice(0, 12).join(', ')); ok(await until(() => version() === v && alive() > 2, 120000, 1500), 'обновилась и сама открылась снова', `${version()}, ${((Date.now() - t) / 1000).toFixed(0)} с, процессов ${alive()}`); await wait(12000); shot('08-updated');
    const s = JSON.parse(fs.readFileSync(path.join(DATA, 'settings.json'), 'utf8')); ok(s.version === v && s.volume === 35 && s.keys.far.toggle === 'End', 'настройки сохранились', { version: s.version, volume: s.volume, end: s.keys.far.toggle, last: s.last?.title, time: s.last?.time, resume: s.resume });
    ps('Stop-Process -Name Nota -Force'); await wait(1500); start(); ui = await attach(/ui\/index\.html$/); await until(() => ui.js('!!S && !!SET.version')); ok(await ui.js('SET.version') === v && await ui.js('SET.update.can'), 'новая версия работает и умеет обновляться дальше', await ui.js('SET.version')); await wait(6000); await ui.shot('09-new');
  });
  try { fs.copyFileSync(path.join(DATA, 'nota.log'), path.join(OUT, 'nota.log.txt')); } catch { say('журнал пуст'); }
  await step('удаление', async () => { ps('Stop-Process -Name Nota,notepad -Force'); await wait(1500); execFileSync(path.join(HOMEDIR, fs.readdirSync(HOMEDIR).find((f) => /^Uninstall/.test(f))), ['/S']); ok(await until(() => !fs.existsSync(EXE), 60000), 'удаляется'); ok(fs.existsSync(path.join(DATA, 'settings.json')), 'вход и настройки при удалении остаются'); });
  say(bad ? `ПРОВАЛОВ: ${bad}` : 'ВСЁ ПРОШЛО'); feed.close(); process.exit(0);
})();
