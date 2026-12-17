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
const tap = async (vk, mod) => { if (mod) keyEvent(mod, 0, 0, 0); keyEvent(vk, 0, 1, 0); await wait(50); keyEvent(vk, 0, 3, 0); if (mod) keyEvent(mod, 0, 2, 0); };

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
const version = () => ps(`(Get-Item '${EXE}').VersionInfo.ProductVersion`);

(async () => {
  say(ps('$o=Get-CimInstance Win32_OperatingSystem; "$($o.Caption) $($o.Version) $($o.OSArchitecture), $((Get-CimInstance Win32_Processor | Select-Object -First 1).Name)"'));
  const feed = http.createServer((q, s) => { const f = path.join(NEW, path.basename(decodeURIComponent(q.url.split('?')[0]))); say('витрина: ' + q.url.split('?')[0] + (q.headers.range ? ' ' + q.headers.range.slice(0, 40) : '')); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.statusCode = 404; s.end(); return; }
    const size = fs.statSync(f).size, m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || ''); if (m) { const a = +m[1], b = m[2] ? +m[2] : size - 1; s.writeHead(206, { 'content-range': `bytes ${a}-${b}/${size}`, 'content-length': b - a + 1 }); fs.createReadStream(f, { start: a, end: b }).pipe(s); } else { s.setHeader('content-length', size); fs.createReadStream(f).pipe(s); } }).listen(8099, '127.0.0.1');
  let ui, strip;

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
    await ui.js(`go({type:'search',q:'nina simone feeling good',filter:'songs'})`); ok(await until(() => ui.js(`document.querySelectorAll('#page .track').length>3`), 30000), 'поиск на настоящем сервисе', await ui.js(`[...document.querySelectorAll('#page .track h3')].slice(0,4).map(x=>x.textContent).join('; ')`));
    await ui.js(`document.querySelector('#page .track').click()`); ok(await until(() => ui.js(`S.playing&&S.time>3`), 45000), 'песня играет', await ui.js(`JSON.stringify({t:S.track?.title,time:S.time,ad:S.ad,vol:S.volume})`));
    const eng = await attach(/music\.youtube\.com/); say('плеер: ' + JSON.stringify(await eng.js(`(()=>{const v=document.querySelector('video'),p=document.querySelector('#movie_player');return {muted:v?.muted,volume:v?.volume,pm:p?.isMuted?.(),pv:p?.getVolume?.(),state:p?.getPlayerState?.(),err:document.querySelector('.ytp-error,yt-playability-error-supported-renderers')?.textContent?.slice(0,160)}})()`)));
    ok(await eng.js(`(()=>{const p=document.querySelector('#movie_player');return !p.isMuted()&&p.getVolume()===35&&!document.querySelector('video').muted})()`), 'звук включён на сохранённой громкости'); eng.close();
    ok(await until(() => ui.js(`Q.items.length>3`), 15000), 'очередь пришла', await ui.js('Q.items.length+" и похожих "+Q.auto.length')); await ui.shot('03-playing');
  });
  await step('очередь', async () => {
    const at = (i) => ui.js(`(()=>{const r=document.querySelectorAll('#upnext .qlist')[0].children[${i}].getBoundingClientRect();return [r.left+80,r.top+r.height/2]})()`), ids = () => ui.js('Q.items.map(i=>i.id)'), wide = await ui.js('innerWidth');
    const eng = await attach(/music\.youtube\.com/), real = () => eng.js(`__nota.queue().items.map(i=>i?.playlistPanelVideoRenderer?.videoId)`);
    if (wide <= 1100) { await ui.js(`go({type:'queue'})`); await wait(700); }
    const box = wide > 1100 ? `document.querySelectorAll('#upnext .qlist')[0]` : `document.querySelector('#page .qlist')`;
    const where = (i, dy = 0) => ui.js(`(()=>{const l=${box},r=l.children[${i}];r.scrollIntoView({block:'nearest'});const b=r.getBoundingClientRect();return [b.left+80,b.top+b.height/2+${dy}]})()`);
    const before = await ids(), off = wide > 1100 ? await ui.js('Q.items.findIndex(i=>i.selected)+1') : 0, a = await where(1), b = await where(3, 8);
    await ui.mouse('mouseMoved', a[0], a[1], 0); await ui.mouse('mousePressed', a[0], a[1], 1); for (let i = 1; i <= 12; i++) { await ui.mouse('mouseMoved', a[0], a[1] + (b[1] - a[1]) * i / 12, 1); await wait(16); } await wait(250); await ui.shot('04-drag'); await ui.mouse('mouseReleased', b[0], b[1], 0); await wait(1800);
    const after = await ids(), truth = await real(); ok(after[off + 3] === before[off + 1] && JSON.stringify(after) === JSON.stringify(truth), 'порядок меняется мышью, и настоящий YouTube Music его принял', { before: before.slice(0, 6), after: after.slice(0, 6), truth: truth.slice(0, 6) });
    await ui.js(`go({type:'search',q:'miles davis so what',filter:'songs'})`); await until(() => ui.js(`document.querySelectorAll('#page .track').length>3`), 20000); const id = await ui.js(`document.querySelector('#page .track').dataset.id`), n0 = (await real()).length;
    await ui.js(`insert(document.querySelector('#page .track').grab().it, 2)`); await wait(2500); const q = await real(); ok(q.length === n0 + 1 && q[2] === id, 'песня вставляется на выбранное место очереди', { id, q: q.slice(0, 5), n0, n: q.length }); eng.close();
  });
  await step('клавиши', async () => {
    const p = () => ui.js('S.playing');
    spawn('notepad.exe', { detached: true, stdio: 'ignore' }).unref(); const pad = await until(() => FindWindow('Notepad', null), 15000); ok(pad, 'открыт Блокнот'); SetForeground(pad); await wait(1000);
    say('впереди: ' + (Foreground() === pad ? 'Блокнот' : 'другое окно'));
    const p0 = await p(); await tap(0x23); ok(await until(async () => await p() === !p0, 4000), 'End ставит на паузу, когда впереди другая программа'); await wait(800); await tap(0x23); ok(await until(async () => await p() === p0, 4000), 'и продолжает');
    await tap(0x23, 0x10); await wait(1200); ok(await p() === p0, 'Shift+End в обычных программах не тронут');
    // окно без рамки на весь экран поверх панели задач: так выглядит игра
    const game = await (async () => { const f = path.join(OUT, 'game.ps1'); fs.writeFileSync(f, `Add-Type -AssemblyName System.Windows.Forms; $f=New-Object System.Windows.Forms.Form; $f.Text='FakeGame'; $f.FormBorderStyle='None'; $f.WindowState='Maximized'; $f.TopMost=$true; $f.BackColor='DarkGreen'; $f.Add_Shown({$f.Activate()}); [System.Windows.Forms.Application]::Run($f)`); const c = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', f], { stdio: 'ignore' }); return { c, h: await until(() => FindWindow(null, 'FakeGame'), 20000) }; })();
    ok(game.h, 'открыто окно на весь экран'); SetForeground(game.h); await wait(3500); shot('05-game');
    say('впереди: ' + (Foreground() === game.h ? 'игра' : 'другое окно')); say('Windows считает экран занятым: ' + require('../../src/taskbar').fullscreen());
    const g0 = await p(); await tap(0x23); ok(await until(async () => await p() === !g0, 4000), 'End работает поверх полноэкранного окна'); await wait(900); await tap(0x23, 0x10); ok(await until(async () => await p() === g0, 4000), 'и с зажатым Shift тоже');
    const r = api.bar(), under = api.at({ x: r.x + 60, y: r.y + r.height / 2 }); say('над панелью задач во время игры: ' + JSON.stringify(under)); game.c.kill(); await wait(1500);
  });
  await step('панель задач', async () => {
    strip = await until(async () => (await targets()).find((x) => /strip\.html/.test(x.url))); ok(strip, 'плеер на панели задач запущен'); const bar = api.bar(); say('панель задач: ' + JSON.stringify(bar) + ' ' + JSON.stringify({ align: api.setting('TaskbarAl', -1), widgets: api.setting('TaskbarDa', -1) }));
    let mine = null; const look = () => { for (let x = bar.x + 40; x < bar.x + bar.width - 40; x += 30) { const w = api.at({ x, y: bar.y + bar.height / 2 }); if (w && /^Chrome_WidgetWin/.test(w.cls) && w.rect.width < 700) return { ...w, x }; } return null; };
    mine = await until(look, 15000); if (!ok(mine, 'его видно над панелью', mine)) return; ok(Owner(mine.hwnd, 4) === FindWindow('Shell_TrayWnd', null), 'панель задач стала хозяйкой окна');
    const pad = FindWindow('Notepad', null); let lost = 0, seen = 0; const p = { x: mine.rect.x + mine.rect.width / 2, y: bar.y + bar.height / 2 }, others = {};
    for (let i = 0; i < 16; i++) { ShowWindow(pad, i % 2 ? 9 : 3); const t = Date.now(); while (Date.now() - t < 700) { const w = api.at(p); seen++; if (w?.hwnd !== mine.hwnd) { lost++; others[w?.cls] = (others[w?.cls] || 0) + 1; } if (seen % 25 === 0) await wait(1); } }
    ok(!lost, 'не мигает: 16 разворачиваний чужого окна подряд', { замеров: seen, закрыт: lost, чем: others }); ShowWindow(pad, 3); SetForeground(pad); await wait(800); shot('06-taskbar');
  });
  await step('нагрузка', async () => {
    const cores = require('os').cpus().length, cpu = () => Number(ps('(Get-Process Nota | Measure-Object -Property CPU -Sum).Sum').replace(',', '.')); const a = cpu(), t = Date.now(); await wait(15000); const b = cpu(); say(`нагрузка с музыкой: ${((b - a) / ((Date.now() - t) / 1000) / cores * 100).toFixed(1)}% компьютера (${cores} яд.), память ${ps('[int]((Get-Process Nota | Measure-Object -Property PrivateMemorySize64 -Sum).Sum/1MB)')} МБ`);
  });
  await step('обновление', async () => {
    await ui.js(`if(!S.playing)run('toggle')`); await wait(1500); const was = await ui.js(`JSON.stringify({t:S.track?.title,time:S.time,playing:S.playing})`); say('перед обновлением: ' + was);
    const v = await ui.js(`ask('checkUpdate')`); ok(v, 'новая версия найдена', v); await wait(500); ok(await ui.js(`!document.querySelector('#update').hidden`), 'кнопка «Обновить» видна'); await ui.shot('07-update');
    await ui.js(`document.querySelector('#update').click()`); const t = Date.now(); const seen = new Set(); while (Date.now() - t < 120000) { try { seen.add(await ui.js(`document.querySelector('#update-text').textContent`)); } catch { break; } if (!alive()) break; await wait(120); }
    say('на кнопке: ' + [...seen].slice(0, 12).join(', ')); ok(await until(() => version() === v && alive() > 2, 120000, 1500), 'обновилась и сама открылась снова', `${version()}, ${((Date.now() - t) / 1000).toFixed(0)} с, процессов ${alive()}`); await wait(12000); shot('08-updated');
    const s = JSON.parse(fs.readFileSync(path.join(DATA, 'settings.json'), 'utf8')); ok(s.version === v && s.volume === 35 && s.keys.far.toggle === 'End', 'настройки сохранились', { version: s.version, volume: s.volume, end: s.keys.far.toggle, last: s.last?.title, time: s.last?.time, resume: s.resume });
    const t1 = JSON.parse(fs.readFileSync(path.join(DATA, 'settings.json'), 'utf8')).last?.time; await wait(17000); const t2 = JSON.parse(fs.readFileSync(path.join(DATA, 'settings.json'), 'utf8')).last?.time; ok(t2 !== t1, 'музыка продолжилась сама', [t1, t2]);
    ps('Stop-Process -Name Nota -Force'); await wait(1500); start(); ui = await attach(/ui\/index\.html$/); await until(() => ui.js('!!S && !!SET.version')); ok(await ui.js('SET.version') === v && await ui.js('SET.update.can'), 'новая версия работает и умеет обновляться дальше', await ui.js('SET.version')); await wait(6000); await ui.shot('09-new');
  });
  try { fs.copyFileSync(path.join(DATA, 'nota.log'), path.join(OUT, 'nota.log.txt')); } catch { say('журнал пуст'); }
  await step('удаление', async () => { ps('Stop-Process -Name Nota,notepad -Force'); await wait(1500); execFileSync(path.join(HOMEDIR, fs.readdirSync(HOMEDIR).find((f) => /^Uninstall/.test(f))), ['/S']); ok(await until(() => !fs.existsSync(EXE), 60000), 'удаляется'); ok(fs.existsSync(path.join(DATA, 'settings.json')), 'вход и настройки при удалении остаются'); });
  say(bad ? `ПРОВАЛОВ: ${bad}` : 'ВСЁ ПРОШЛО'); feed.close(); process.exit(0);
})();
