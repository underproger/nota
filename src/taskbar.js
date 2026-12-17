'use strict';
// Плеер на панели задач Windows 11.
// Это обычное маленькое окно, которое стоит ровно над панелью задач. Мы ничего не встраиваем
// в проводник: только смотрим, где панель, и просим Windows считать её «хозяйкой» нашего окна.
// Окно с хозяйкой Windows всегда держит выше неё, поэтому панель не может его закрыть даже на миг.

const WIDTH = 348;
const WIDGETS = 168; // кнопка виджетов с погодой, если она включена

let made = null;
const windowsApi = () => (made ||= makeApi());
function makeApi() {
  const koffi = require('koffi');
  const user = koffi.load('user32.dll'), reg = koffi.load('advapi32.dll');
  koffi.struct('NotaPoint', { x: 'int32', y: 'int32' });
  koffi.struct('NotaRect', { left: 'int32', top: 'int32', right: 'int32', bottom: 'int32' });
  const FindWindow = user.func('intptr_t __stdcall FindWindowW(str16 cls, str16 name)');
  const GetWindowRect = user.func('int __stdcall GetWindowRect(intptr_t hwnd, _Out_ NotaRect *rect)');
  const WindowFromPoint = user.func('intptr_t __stdcall WindowFromPoint(NotaPoint p)');
  const GetAncestor = user.func('intptr_t __stdcall GetAncestor(intptr_t hwnd, uint32 flags)');
  const GetClassName = user.func('int __stdcall GetClassNameW(intptr_t hwnd, _Out_ uint8 *buf, int max)');
  const RegGetValue = reg.func('int32 __stdcall RegGetValueW(intptr_t key, str16 sub, str16 name, uint32 flags, void *type, _Out_ uint32 *data, _Inout_ uint32 *size)');
  const SetOwner = user.func('intptr_t __stdcall SetWindowLongPtrW(intptr_t hwnd, int index, intptr_t value)');
  const GetWindow = user.func('intptr_t __stdcall GetWindow(intptr_t hwnd, uint32 cmd)');
  const SetWindowPos = user.func('int __stdcall SetWindowPos(intptr_t hwnd, intptr_t after, int x, int y, int cx, int cy, uint32 flags)');
  koffi.struct('NotaMonitor', { size: 'uint32', all: 'NotaRect', work: 'NotaRect', flags: 'uint32' });
  const GetForegroundWindow = user.func('intptr_t __stdcall GetForegroundWindow()');
  const MonitorFromWindow = user.func('intptr_t __stdcall MonitorFromWindow(intptr_t hwnd, uint32 flags)');
  const GetMonitorInfo = user.func('int __stdcall GetMonitorInfoW(intptr_t monitor, _Inout_ NotaMonitor *info)');
  const classOf = (hwnd) => { const buf = Buffer.alloc(256), n = GetClassName(hwnd, buf, 127); return buf.toString('utf16le', 0, Math.max(0, n) * 2); };
  const rectOf = (hwnd) => {
    const r = {};
    return hwnd && GetWindowRect(hwnd, r) ? { x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top } : null;
  };
  return {
    bar: () => rectOf(FindWindow('Shell_TrayWnd', null)),
    // Возвращает true, когда панель задач точно стала хозяйкой окна
    attach(hwnd) {
      const tray = FindWindow('Shell_TrayWnd', null);
      if (!tray || !hwnd) return false;
      if (GetWindow(hwnd, 4) === tray) return true;
      SetOwner(hwnd, -8, tray);
      if (GetWindow(hwnd, 4) !== tray) return false;
      this.lift(hwnd);
      return true;
    },
    // Наверх, не трогая фокус, размер и саму панель
    lift(hwnd) { SetWindowPos(hwnd, -1, 0, 0, 0, 0, 0x213); },
    at(p) {
      const hwnd = GetAncestor(WindowFromPoint({ x: Math.round(p.x), y: Math.round(p.y) }), 2);
      if (!hwnd) return null;
      return { hwnd: Number(hwnd), cls: classOf(hwnd), rect: rectOf(hwnd) };
    },
    // Окно, с которым сейчас работают, и экран, на котором оно стоит
    front() {
      const hwnd = GetForegroundWindow(); if (!hwnd) return null;
      const m = { size: 40, all: {}, work: {}, flags: 0 }; m.all = { left: 0, top: 0, right: 0, bottom: 0 }; m.work = { ...m.all };
      if (!GetMonitorInfo(MonitorFromWindow(hwnd, 2), m)) return null;
      return { hwnd: Number(hwnd), cls: classOf(hwnd), rect: rectOf(hwnd), screen: { x: m.all.left, y: m.all.top, width: m.all.right - m.all.left, height: m.all.bottom - m.all.top } };
    },
    setting(name, fallback) {
      const data = [0], size = [4];
      // -2147483647 это HKEY_CURRENT_USER, 0x10 значит «только число»
      const err = RegGetValue(-2147483647, 'Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced', name, 0x10, null, data, size);
      return err === 0 ? data[0] : fallback;
    },
  };
}

// Открыта ли сейчас игра или фильм на весь экран: смотрим на окно, с которым человек работает
let front;
function fullscreen() {
  if (process.platform !== 'win32') return !!process.env.NOTA_TEST_GAME;
  front ||= windowsApi().front;
  const f = front();
  return !!f && covers(f, f.screen);
}

// Где стоять по умолчанию. align: 0 — кнопки слева, 1 — по центру; widgets: видна ли кнопка виджетов
function defaultOffset({ barWidth, align, widgets }) {
  if (align === 0) return Math.max(8, barWidth - WIDTH - 430); // слева «Пуск», встаём перед часами
  return widgets ? 8 + WIDGETS : 8;
}

function place({ bar, screenBounds, offset }) {
  if (bar.width < bar.height) return null; // панель сбоку: плееру там не хватит места
  const shown = Math.min(bar.y + bar.height, screenBounds.y + screenBounds.height) - Math.max(bar.y, screenBounds.y);
  if (shown < 24) return null; // панель сейчас спрятана
  const height = Math.max(24, Math.min(48, Math.round(bar.height) - 8));
  const left = Math.max(4, Math.min(bar.width - WIDTH - 4, offset));
  return { x: Math.round(bar.x + left), y: Math.round(bar.y + (bar.height - height) / 2), width: WIDTH, height };
}

// Служебные окна самой Windows: при переключении и разворачивании окон они на миг накрывают весь экран
const DESKTOP = /^(Progman|WorkerW|Shell_.*|XamlExplorerHostIslandWindow.*|ForegroundStaging|MultitaskingViewFrame|TaskListThumbnailWnd|Windows\.UI\..*|ApplicationManager_.*|EdgeUiInputTopWndClass|LauncherTipWnd.*)$/;
const SURE = 4; // сколько проверок подряд экран должен быть занят, чтобы спрятать плеер (около 0,6 с)
const covers = (w, s) => !!w?.rect && !DESKTOP.test(w.cls) && w.rect.x <= s.x && w.rect.y <= s.y
  && w.rect.x + w.rect.width >= s.x + s.width && w.rect.y + w.rect.height >= s.y + s.height;

class TaskbarPlayer {
  constructor({ BrowserWindow, screen, options, page, log, read, write, api }) {
    Object.assign(this, { BrowserWindow, screen, options, page, log, read, write });
    this.win = null; this.timer = null; this.hiddenFor = 0; this.owned = false; this.last = ''; this.wanted = false; this.revived = 0; this.drag = null; this.checked = 0; this.system = { align: 1, widgets: true };
    this.api = api || null;
    if (!api && process.platform === 'win32') { try { this.api = windowsApi(); } catch (e) { log('taskbar', e); } }
  }

  open() {
    this.wanted = true;
    if (this.win) return;
    this.owned = false; this.last = ''; this.hiddenFor = 0;
    this.win = new this.BrowserWindow({
      ...this.options, width: WIDTH, height: 40, show: false, frame: false, transparent: true, hasShadow: false, resizable: false,
      movable: false, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, focusable: false, alwaysOnTop: true, title: 'Nota',
    });
    this.win.setAlwaysOnTop(true, 'screen-saver'); // только с этого уровня окно видно над панелью задач
    this.win.loadFile(this.page);
    this.win.on('closed', () => {
      clearInterval(this.timer); this.win = null;
      // Проводник перезапустился и забрал окно с собой: открываем заново
      if (this.wanted && this.revived < 20) { this.revived++; setTimeout(() => this.wanted && this.open(), 2500); }
    });
    this.win.webContents.once('did-finish-load', () => { this.tick(); this.timer = setInterval(() => this.tick(), 150); });
  }

  close() { this.wanted = false; clearInterval(this.timer); if (this.win) this.win.destroy(); this.win = null; }

  hwnd() { const b = this.win.getNativeWindowHandle(); return b.length >= 8 ? Number(b.readBigInt64LE()) : b.readInt32LE(); }

  geometry() {
    const d = this.screen.getPrimaryDisplay(), s = d.bounds, w = d.workArea;
    let bar = null;
    if (this.api) { const r = this.api.bar(); if (r) bar = this.toDip(r); }
    if (!bar) bar = { x: s.x, y: w.y + w.height, width: s.width, height: Math.max(0, s.y + s.height - w.y - w.height) };
    if (this.api && Date.now() - this.checked > 3000) {
      this.checked = Date.now();
      this.system = { align: this.api.setting('TaskbarAl', 1), widgets: this.api.setting('TaskbarDa', 1) !== 0 };
    }
    const offset = this.read() ?? defaultOffset({ barWidth: bar.width, ...this.system });
    return { bar, screenBounds: s, spot: place({ bar, screenBounds: s, offset }) };
  }

  toDip(r) { return this.screen.screenToDipRect ? this.screen.screenToDipRect(null, r) : r; }
  toPixels(p) { return this.screen.dipToScreenPoint ? this.screen.dipToScreenPoint({ x: Math.round(p.x), y: Math.round(p.y) }) : p; }

  tick() {
    const win = this.win;
    if (!win || win.isDestroyed() || this.drag) return;
    try {
      const { bar, screenBounds, spot } = this.geometry();
      let hide = !spot, raise = false;
      if (spot && this.api) {
        const y = bar.y + bar.height / 2;
        const beside = spot.x + spot.width + 10 < bar.x + bar.width ? spot.x + spot.width + 6 : spot.x - 6;
        const near = this.api.at(this.toPixels({ x: beside, y }));
        const s0 = this.toPixels(screenBounds), s1 = this.toPixels({ x: screenBounds.x + screenBounds.width, y: screenBounds.y + screenBounds.height });
        hide = covers(near, { x: s0.x, y: s0.y, width: s1.x - s0.x, height: s1.y - s0.y }); // полноэкранное видео или игра
        const here = this.api.at(this.toPixels({ x: spot.x + spot.width / 2, y }));
        raise = here?.cls === 'Shell_TrayWnd'; // щёлкнули по панели, и она оказалась выше нас
      }
      this.hiddenFor = hide ? this.hiddenFor + 1 : 0;
      if (hide) { if (win.isVisible() && this.hiddenFor >= (spot ? SURE : 2)) win.hide(); return; }
      // Двигаем только когда место действительно изменилось, иначе окно мерцало бы при масштабе 125%
      const key = [spot.x, spot.y, spot.width, spot.height].join();
      if (key !== this.last) { this.last = key; win.setBounds(spot); }
      if (this.api?.attach) this.owned = this.api.attach(this.hwnd());
      const up = () => (this.api?.lift ? this.api.lift(this.hwnd()) : win.moveTop());
      // После игры панель задач возвращается поверх нас, хоть она и хозяйка, поэтому показ всегда заканчиваем подъёмом
      if (!win.isVisible()) { win.showInactive(); if (!this.owned) win.setAlwaysOnTop(true, 'screen-saver'); up(); } else if (raise) up();
    } catch (e) {
      this.log('taskbar', e);
      this.api = null; // дальше работаем без подсказок системы
    }
  }

  // Плеер можно сдвинуть мышью вдоль панели, место запоминается
  move(stage) {
    if (!this.win) return;
    const p = this.screen.getCursorScreenPoint();
    if (stage === 'start') { const b = this.win.getBounds(); this.drag = { from: p.x, x: b.x }; return; }
    if (!this.drag) return;
    const { bar, screenBounds } = this.geometry();
    const spot = place({ bar, screenBounds, offset: this.drag.x + p.x - this.drag.from - bar.x });
    if (spot) { this.last = ''; this.win.setBounds(spot); }
    if (stage === 'end') { this.drag = null; if (spot) this.write(spot.x - Math.round(bar.x)); }
  }
}

module.exports = { fullscreen, SURE, TaskbarPlayer, windowsApi, defaultOffset, place, covers, WIDTH };
