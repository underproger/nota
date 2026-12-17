'use strict';
const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, nativeTheme, session, shell, net, screen, globalShortcut, clipboard } = require('electron');
const fs = require('fs');
const path = require('path');
const parse = require('./parse');
const color = require('./color');
const { TaskbarPlayer, fullscreen } = require('./taskbar');
const keys = require('./keys');
const { makeUpdater } = require('./update');

const DEV_URL = !app.isPackaged && process.env.NOTA_TEST_URL; // только для проверки без интернета
const HOME = DEV_URL || 'https://music.youtube.com/';
const LOGIN = 'https://accounts.google.com/ServiceLogin?ltmpl=music&service=youtube&continue='
  + encodeURIComponent('https://www.youtube.com/signin?action_handle_signin=true&app=desktop&next=' + encodeURIComponent('https://music.youtube.com/'));
const ENGINE_JS = fs.readFileSync(path.join(__dirname, 'engine.js'), 'utf8');
const asset = (f) => path.join(__dirname, '..', 'assets', f);
const WIN = process.platform === 'win32';

app.setName('Nota');
app.setAppUserModelId('app.nota.player');
if (process.env.NOTA_TEST_DIR && !app.isPackaged) app.setPath('userData', process.env.NOTA_TEST_DIR);
if (!app.requestSingleInstanceLock()) app.quit();

/* ---------- Настройки и журнал ---------- */

const file = (n) => path.join(app.getPath('userData'), n);
const DEFAULTS = { look: 'color', tray: true, strip: true, stripX: null, last: null, bounds: null, volume: null, muted: false, keys: null, version: '', resume: false };
let settings = { ...DEFAULTS };
try { settings = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(file('settings.json'), 'utf8')) }; } catch { /* первый запуск */ }
settings.keys = keys.clean(settings.keys);
let saveTimer;
function save(patch) {
  Object.assign(settings, patch);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 400);
}
function flush() {
  try { fs.mkdirSync(app.getPath('userData'), { recursive: true }); fs.writeFileSync(file('settings.json'), JSON.stringify(settings)); } catch (e) { log('save', e); }
}
function log(where, e) {
  const line = `${new Date().toISOString()} ${where}: ${e?.message || e}\n`;
  try {
    if (fs.existsSync(file('nota.log')) && fs.statSync(file('nota.log')).size > 300000) fs.truncateSync(file('nota.log'));
    fs.appendFileSync(file('nota.log'), line);
  } catch { /* журнал не важнее музыки */ }
}

/* ---------- Окна ---------- */

let main, strip, engine, tray, quitting = false;
let autoHide = null, refused = false;
let phase = 'loading'; // loading | ready | attention | offline
let state = null, queueKey = null, palette = color.IDLE, paletteFor = '';

const overlay = { color: '#00000000', symbolColor: '#ffffff', height: 36 };
const uiPrefs = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false };

function guardLocal(win) {
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
}

function createMain() {
  const b = settings.bounds;
  const fits = b && screen.getAllDisplays().some(({ workArea: a }) => b.x < a.x + a.width - 80 && b.x + b.width > a.x + 80 && b.y >= a.y - 10 && b.y < a.y + a.height - 80);
  main = new BrowserWindow({
    width: 1180, height: 780, ...(fits ? b : {}), minWidth: 900, minHeight: 620, show: false,
    backgroundColor: palette.sky2, titleBarStyle: 'hidden', titleBarOverlay: overlay,
    icon: asset('icon.png'), webPreferences: uiPrefs, title: 'Nota',
  });
  guardLocal(main);
  main.removeMenu();
  main.loadFile(path.join(__dirname, '..', 'ui', 'index.html'));
  main.once('ready-to-show', () => { if (!process.argv.includes('--hidden')) main.show(); });
  main.on('close', (e) => {
    if (main.isNormal()) save({ bounds: main.getBounds() });
    if (!quitting && settings.tray) { e.preventDefault(); main.hide(); } else if (!quitting) { quitting = true; app.quit(); }
  });
  main.on('show', () => { barKey = ''; thumbar(); });
}

function showMain() {
  if (main.isMinimized()) main.restore();
  main.show(); main.focus();
}

// Плеер на панели задач. На других системах включается только для проверки
function syncStrip() {
  if (!WIN && !process.env.NOTA_TEST_STRIP) return;
  strip ||= new TaskbarPlayer({
    BrowserWindow, screen, log, page: path.join(__dirname, '..', 'ui', 'strip.html'),
    options: { icon: asset('icon.png'), webPreferences: { ...uiPrefs, backgroundThrottling: false } },
    read: () => settings.stripX, write: (x) => save({ stripX: x }),
  });
  if (!settings.strip) { strip.close(); return; }
  // Страховка: если программа упадёт сразу после включения, в следующий раз запустится без плеера на панели
  save({ trial: true }); clearTimeout(saveTimer); flush();
  strip.open();
  setTimeout(() => save({ trial: false }), 6000);
}

const DEV_ORIGIN = DEV_URL ? new URL(DEV_URL).origin + '/' : '';
const friendly = (u) => { try { const x = new URL(u); return DEV_URL ? u.startsWith(DEV_ORIGIN) : x.protocol === 'https:' && FRIENDLY.test(x.hostname); } catch { return false; } };
const onMusic = () => { const u = !engine || engine.isDestroyed() ? '' : engine.webContents.getURL() || ''; return DEV_URL ? u.startsWith(DEV_ORIGIN) && !u.includes('/signin/') : u.startsWith('https://music.youtube.com/'); };

function createEngine() {
  const ses = session.fromPartition('persist:music');
  ses.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  engine = new BrowserWindow({
    width: 1080, height: 760, show: false, title: 'YouTube Music', icon: asset('icon.png'), autoHideMenuBar: true,
    webPreferences: {
      session: ses, contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false,
      backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required',
    },
  });
  engine.removeMenu();
  const wc = engine.webContents;
  // Подпись браузера не трогаем: если она расходится с движком, Google отказывает во входе
  const watch = (_e, url) => {
    const u = new URL(url);
    if (!/\/signin\/(rejected|deniedsigninrejected)/.test(u.pathname)) return;
    log('signin', `Google refused, code ${u.searchParams.get('rrk') || '-'}`); // адрес целиком не пишем, в нём есть почта
    refused = true; publish(true);
  };
  wc.on('did-navigate', watch); wc.on('did-navigate-in-page', watch);
  wc.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  wc.on('will-navigate', (e, url) => { if (!friendly(url)) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  wc.on('will-prevent-unload', (e) => e.preventDefault());
  wc.on('dom-ready', () => { soundSent = ''; if (onMusic()) wc.executeJavaScript(ENGINE_JS).catch((e) => log('inject', e)); });
  wc.on('did-fail-load', (_e, code, desc, _url, isMainFrame) => {
    if (isMainFrame && code !== -3) { log('load', `${code} ${desc}`); setPhase('offline'); setTimeout(() => phase === 'offline' && wc.loadURL(HOME), 8000); }
  });
  wc.on('render-process-gone', (_e, d) => { log('engine', d.reason); setTimeout(() => !quitting && wc.loadURL(HOME), 1000); });
  engine.on('close', (e) => { if (!quitting) { e.preventDefault(); autoHide = null; engine.hide(); if (!onMusic()) wc.loadURL(HOME); } });
  wc.loadURL(HOME);
}

/* ---------- Связь с плеером ---------- */

const call = (name, ...args) => {
  if (!onMusic()) return Promise.reject(new Error('player is not open'));
  return engine.webContents.executeJavaScript(`window.__nota.${name}(${args.map((a) => JSON.stringify(a ?? null)).join(',')})`, true);
};
const windows = () => [main, strip?.win].filter((w) => w && !w.isDestroyed());
const send = (ch, v) => { for (const w of windows()) w.webContents.send(ch, v); };

function setPhase(p) {
  if (p === phase) return;
  phase = p;
  publish();
}

// Громкость хранит Nota, а страница сверяется с ней при каждом опросе
let soundSent = '';
function syncSound(s) {
  if (settings.volume === null) { if (!s.id) return; save({ volume: s.muted || !s.volume ? 70 : s.volume }); }
  if (engine.isVisible()) { // открыто окно YouTube Music: громкость меняют в нём
    if (soundSent !== 'page') { soundSent = 'page'; call('letGo').catch(() => {}); } else if (s.id && !s.ad) { settings.volume = s.volume; settings.muted = s.muted; }
    return;
  }
  const key = `${settings.volume}|${settings.muted}`;
  if (key === soundSent) return;
  soundSent = key;
  call('sound', settings.volume, settings.muted).catch(() => { soundSent = ''; });
}

let polling = false;
async function poll() {
  if (polling || quitting || !engine || engine.isDestroyed()) return;
  polling = true;
  try {
    if (!onMusic()) {
      const u = engine.webContents.getURL();
      if (u && phase !== 'offline' && !engine.webContents.isLoading()) setPhase('attention');
      return;
    }
    const s = await engine.webContents.executeJavaScript('window.__nota ? window.__nota.state() : null');
    if (!s?.ready) return;
    state = s;
    // Окно сервиса открывали ради входа или согласия: дело сделано, прячем
    if (autoHide && (autoHide === 'consent' || s.loggedIn)) { autoHide = null; engine.hide(); main.show(); main.focus(); }
    if (s.id && !s.ad && s.meta?.title) remember(s);
    phase = 'ready'; refused = false;
    syncSound(s);
    publish();
    if (s.queueKey !== queueKey) { queueKey = s.queueKey; pushQueue(); }
  } catch (e) { if (!/closed|destroyed|Script failed/.test(e.message)) log('poll', e); } finally { polling = false; }
}

let lastSaved = '';
function remember(s) {
  const key = s.id + Math.floor(s.time / 15);
  if (key === lastSaved) return;
  lastSaved = key;
  save({ last: { id: s.id, list: s.meta.list, title: s.meta.title, artist: s.meta.artist, album: s.meta.album, thumb: s.meta.thumb, duration: s.duration, time: s.time } });
}

let queueNow = { items: [], auto: [] };
async function pushQueue() {
  try {
    const q = await call('queue');
    queueNow = { items: q.items.map(parse.queueItem).filter(Boolean), auto: q.auto.map(parse.queueItem).filter(Boolean) };
    send('nota:queue', queueNow);
    publish();
  } catch (e) { log('queue', e); }
}

// Итоговое состояние для интерфейса
function view() {
  const s = state || {};
  const v = {
    phase, refused, loggedIn: !!s.loggedIn, playing: !!s.playing, buffering: !!s.buffering, time: s.time || 0, duration: s.duration || 0,
    volume: settings.volume ?? s.volume ?? 100, muted: settings.muted, repeat: s.repeat || 'NONE', shuffle: !!s.shuffle, ad: s.ad || null, refusal: s.refusal || '', track: null, at: Date.now(),
  };
  if (s.id && s.meta?.title) {
    const q = queueNow.items.find((i) => i.selected && i.id === s.id);
    v.track = {
      id: s.id, title: q?.title || s.meta.title, artists: q?.artists?.length ? q.artists : [{ name: s.meta.artist }],
      album: q?.album || (s.meta.album ? { name: s.meta.album } : null), thumb: s.meta.thumb || q?.thumb || '', like: s.like === 'LIKE', dislike: s.like === 'DISLIKE', menu: q?.menu, list: s.meta.list,
    };
  } else if (settings.last && !s.id) {
    const l = settings.last;
    v.track = { id: l.id, title: l.title, artists: [{ name: l.artist }], album: l.album ? { name: l.album } : null, thumb: l.thumb, like: false, resume: true };
    v.time = l.time || 0; v.duration = l.duration || 0;
  }
  return v;
}

let published = '';
function publish(force) {
  const v = view();
  const key = JSON.stringify({ ...v, at: 0, time: Math.round(v.time * 4) });
  if (!force && key === published) return;
  published = key;
  send('nota:state', v);
  tune(v.track?.thumb || '');
  thumbar();
  if (tray) tray.setToolTip(v.track && v.playing ? `${v.track.title}\n${v.track.artists.map((a) => a.name).join(', ')}`.slice(0, 120) : 'Nota');
}

const colors = new Map();
async function tune(url) {
  if (url === paletteFor) return;
  paletteFor = url;
  let p = color.IDLE;
  if (url) {
    p = colors.get(url);
    if (!p) {
      try {
        let img;
        if (url.startsWith('data:')) img = nativeImage.createFromDataURL(url);
        else {
          const small = url.replace(/=w\d+-h\d+/, '=w120-h120');
          const r = await net.fetch(small, { signal: AbortSignal.timeout(8000) });
          img = nativeImage.createFromBuffer(Buffer.from(await r.arrayBuffer()));
        }
        if (img.isEmpty()) throw new Error('empty image');
        p = color.fromBitmap(img.resize({ width: 56, height: 56, quality: 'good' }).toBitmap());
        colors.set(url, p);
      } catch (e) { log('color', e); p = color.IDLE; }
    }
  }
  if (paletteFor !== url) return;
  palette = p;
  send('nota:color', p);
}

// Звук для столбиков: спрашиваем только когда их видно
let listening = false;
async function listen() {
  if (listening || quitting || !state?.playing || state.ad || !onMusic()) return;
  if (!windows().some((w) => w.isVisible() && !w.isMinimized())) return;
  listening = true;
  try { const v = await call('spectrum', 46); if (v) send('nota:spectrum', v); } catch { /* страница перезагружается */ } finally { listening = false; }
}

/* ---------- Windows: кнопки на панели задач, трей ---------- */

let barKey = '';
function thumbar() {
  if (!WIN || !main?.isVisible()) return;
  const v = view(), key = `${!!v.track}${v.playing}`;
  if (key === barKey) return;
  barKey = key;
  const b = (f, tooltip, click) => ({ icon: nativeImage.createFromPath(asset(f)), tooltip, click, flags: v.track ? ['enabled'] : ['disabled'] });
  main.setThumbarButtons([
    b('bar-prev.png', 'Предыдущий', () => act('prev')),
    b(v.playing ? 'bar-pause.png' : 'bar-play.png', v.playing ? 'Пауза' : 'Слушать', () => act('toggle')),
    b('bar-next.png', 'Следующий', () => act('next')),
  ]);
}

function trayMenu() {
  const v = view();
  return Menu.buildFromTemplate([
    ...(v.track ? [{ label: v.track.title.slice(0, 50), enabled: false }, { type: 'separator' }] : []),
    { label: v.playing ? 'Пауза' : 'Слушать', click: () => act('toggle') },
    { label: 'Следующий', click: () => act('next') },
    { label: 'Предыдущий', click: () => act('prev') },
    { type: 'separator' },
    { label: 'Открыть Nota', click: showMain },
    ...(WIN ? [{ label: 'Плеер на панели задач', type: 'checkbox', checked: settings.strip, click: () => act('set', 'strip', !settings.strip) }] : []),
    { type: 'separator' },
    { label: 'Выйти', click: () => { quitting = true; app.quit(); } },
  ]);
}

/* ---------- Команды интерфейса ---------- */

async function browse(id, params) { return parse.page(await call('request', 'browse', params ? { browseId: id, params } : { browseId: id })); }

const words = new Map(); // тексты песен за этот запуск

const COMMANDS = {
  init: () => ({ state: view(), queue: queueNow, color: palette, settings: publicSettings() }),
  home: (params) => browse('FEmusic_home', params),
  explore: () => browse('FEmusic_explore'),
  history: () => browse('FEmusic_history'),
  async library() {
    const ids = [['Плейлисты', 'FEmusic_liked_playlists'], ['Альбомы', 'FEmusic_liked_albums'], ['Артисты', 'FEmusic_library_corpus_track_artists']];
    const res = await Promise.allSettled(ids.map(([, id]) => browse(id)));
    if (res.every((r) => r.status === 'rejected')) throw res[0].reason;
    return {
      head: null, next: null,
      sections: res.map((r, i) => {
        if (r.status !== 'fulfilled') { log('library', r.reason); return null; }
        const s = r.value.sections, list = s.flatMap((x) => x.items).filter((x) => x.browse);
        return list.length ? { title: ids[i][0], layout: 'grid', items: list, more: null, next: s.at(-1)?.next || null } : null;
      }).filter(Boolean),
    };
  },
  async open(id, params) { return browse(id, params); },
  async search(query, filter) {
    const r = await call('request', 'search', FILTERS[filter] ? { query, params: FILTERS[filter] } : { query });
    return { head: null, sections: parse.sections(r.contents).map((x) => (x.next ? { ...x, next: { ...x.next, path: 'search' } } : x)), next: null };
  },
  suggest: async (input) => parse.suggestions(await call('request', 'music/get_search_suggestions', { input })).slice(0, 7),
  async more(next) {
    const path = next.path === 'search' ? 'search' : 'browse';
    const body = next.type === 'body' ? [path, { continuation: next.token }]
      : [`${path}?ctoken=${encodeURIComponent(next.token)}&continuation=${encodeURIComponent(next.token)}&type=next`, {}];
    const r = parse.more(await call('request', ...body));
    if (r.next && next.path) r.next.path = next.path;
    return r;
  },
  play: (ep) => call('play', ep),
  async toggle() {
    if (!state?.id && settings.last) {
      const { id, list, time } = settings.last;
      await call('play', { watchEndpoint: { videoId: id, ...(list ? { playlistId: list } : {}) } });
      if (time > 5) call('seek', time).catch(() => {});
      return true;
    }
    return call('toggle');
  },
  next: () => call('next'),
  prev: () => call('prev'),
  seek: (t) => call('seek', Number(t) || 0),
  volume(v) { save({ volume: Math.max(0, Math.min(100, Math.round(Number(v) || 0))), muted: false }); soundSent = ''; publish(); if (state) syncSound(state); },
  mute(on) { if (!on && !settings.volume) settings.volume = 50; save({ muted: !!on }); soundSent = ''; publish(); if (state) syncSound(state); },
  repeat: () => call('repeat'),
  shuffle: () => call('shuffle'),
  like: (id, status) => call('like', String(id), ['LIKE', 'DISLIKE'].includes(status) ? status : 'INDIFFERENT'),
  jump: (i, auto) => call('jump', Number(i), !!auto),
  enqueue: (what, last, at) => call('enqueue', what?.playlistId ? { playlistId: String(what.playlistId) } : { videoIds: what.videoIds.map(String) }, !!last, Number.isInteger(at) ? at : null),
  async queue() { await pushQueue(); return queueNow; },
  unqueue: (i) => call('unqueue', Number(i)),
  move: (from, to) => call('move', Number(from), Number(to)),

  /* Медиатека и плейлисты */
  async targets(what) {
    let list = [];
    try { list = parse.targets(await call('request', 'playlist/get_add_to_playlist', what.playlistId ? { playlistId: what.playlistId } : { videoIds: what.videoIds })); } catch (e) { log('targets', e); }
    if (list.length) return list.filter((p) => p.id !== 'LM' && p.id !== 'SE');
    const own = (await browse('FEmusic_liked_playlists')).sections.flatMap((x) => x.items).filter((i) => i.menu?.own && i.browse);
    return own.map((i) => ({ id: i.browse.id.replace(/^VL/, ''), title: i.title, has: false }));
  },
  addTo: (list, what) => edit(list, what.playlistId ? [{ action: 'ACTION_ADD_PLAYLIST', addedFullListId: what.playlistId }]
    : what.videoIds.map((id) => ({ action: 'ACTION_ADD_VIDEO', addedVideoId: id, dedupeOption: 'DEDUPE_OPTION_SKIP' }))),
  removeFrom: (list, id, setId) => edit(list, [{ action: 'ACTION_REMOVE_VIDEO', removedVideoId: id, setVideoId: setId }]),
  rename: (list, title) => edit(list, [{ action: 'ACTION_SET_PLAYLIST_NAME', playlistName: plain(title) }]),
  async create(title, what) {
    const r = await call('request', 'playlist/create', { title: plain(title), privacyStatus: 'PRIVATE', ...(what?.playlistId ? { sourcePlaylistId: what.playlistId } : what?.videoIds?.length ? { videoIds: what.videoIds } : {}) });
    if (!r.playlistId) throw new Error('playlist was not created');
    return r.playlistId;
  },
  remove: (list) => call('request', 'playlist/delete', { playlistId: bare(list) }).then(() => true),
  async change(c) {
    if (c?.token) await call('request', 'feedback', { feedbackTokens: [c.token] });
    else if (c?.target) await call('request', { LIKE: 'like/like', DISLIKE: 'like/dislike' }[c.status] || 'like/removelike', { target: c.target });
    else throw new Error('nothing to change');
    return true;
  },
  subscribe: (id, on) => call('request', on ? 'subscription/subscribe' : 'subscription/unsubscribe', { channelIds: [String(id)] }).then(() => true),
  async copy(path) { await clipboard.writeText('https://music.youtube.com/' + String(path).replace(/^\/+/, '')); return true; },
  outside: (path) => shell.openExternal('https://music.youtube.com/' + String(path).replace(/^\/+/, '')),

  /* Горячие клавиши */
  keys(change) {
    if (change === 'reset') settings.keys = keys.clean(null);
    else if (change?.side && ['near', 'far'].includes(change.side) && change.id in keys.DEFAULTS.near) {
      const { side, id, combo } = change;
      if (combo && (!keys.COMBO.test(combo) || (side === 'far' && !keys.accelerator(combo)))) throw new Error('bad combination');
      // одно сочетание — одно действие
      for (const s of ['near', 'far']) for (const k in settings.keys[s]) if (combo && settings.keys[s][k] === combo && (s === side || k !== id)) settings.keys[s][k] = '';
      settings.keys[side][id] = combo || '';
    }
    save({ keys: settings.keys }); applyKeys(); send('nota:settings', publicSettings());
    return publicSettings().keys;
  },
  holdKeys(on) { if (on) globalShortcut.unregisterAll(); else applyKeys(); },

  /* Обновления */
  checkUpdate: () => updater.check(),
  update: () => updater.install(),
  skipAd: () => call('skipAd'),
  async lyrics(id) {
    if (!words.has(id)) {
      const next = await call('request', 'next', { videoId: id, playlistId: 'RDAMVM' + id, isAudioOnly: true, enablePersistentPlaylistPanel: true, tunerSettingValue: 'AUTOMIX_SETTING_NORMAL' });
      const tab = parse.lyricsId(next);
      words.set(id, tab ? parse.lyrics(await call('request', 'browse', { browseId: tab })) : null);
      if (words.size > 200) words.delete(words.keys().next().value);
    }
    return words.get(id);
  },
  full: () => showMain(),
  window: () => { if (main.isVisible() && !main.isMinimized() && main.isFocused()) main.minimize(); else showMain(); },
  stripMove: (stage) => strip?.move(stage),
  async login() {
    autoHide = 'login'; refused = false;
    // Начинаем с чистого листа: после отказа Google может помнить неудачную попытку
    if (!DEV_URL) for (const origin of ['https://accounts.google.com', 'https://accounts.youtube.com']) await engine.webContents.session.clearStorageData({ origin });
    engine.webContents.loadURL(DEV_URL || LOGIN); engine.show(); engine.focus();
  },
  service() { if (phase === 'attention' && !autoHide) autoHide = 'consent'; engine.show(); engine.focus(); },
  async logout() {
    await session.fromPartition('persist:music').clearStorageData();
    state = null; queueNow = { items: [], auto: [] }; queueKey = null; save({ last: null });
    phase = 'loading'; publish(true); send('nota:queue', queueNow);
    engine.webContents.loadURL(HOME);
  },
  retry() { autoHide = null; refused = false; engine.hide(); setPhase('loading'); engine.webContents.loadURL(HOME); },
  set(key, value) {
    if (key === 'look' && ['color', 'dark'].includes(value)) save({ look: value });
    if (key === 'strip') { save({ strip: !!value }); if (value) save({ stripX: null }); syncStrip(); }
    if (key === 'tray') save({ tray: !!value });
    if (key === 'autostart' && WIN && app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!value, args: ['--hidden'] });
    send('nota:settings', publicSettings());
  },
  logFile: () => { log('note', 'journal opened'); shell.showItemInFolder(file('nota.log')); },
};
const publicSettings = () => ({
  keys: { ...settings.keys, busy, actions: keys.ACTIONS.map(({ id, title }) => ({ id, title })) },
  look: settings.look, strip: settings.strip, tray: settings.tray, version: app.getVersion(), win: WIN,
  update: updater?.state || null,
  autostart: WIN && app.isPackaged ? app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin : false,
});

const FILTERS = Object.fromEntries(Object.entries({ songs: 'II', videos: 'IQ', albums: 'IY', artists: 'Ig' }).map(([k, v]) => [k, `EgWKAQ${v}AWoMEA4QChADEAQQCRAF`]));
FILTERS.playlists = 'Eg-KAQwIABAAGAAgACgBMABqChAEEAMQCRAFEAo%3D';
const bare = (id) => String(id).replace(/^VL/, '');
const plain = (t) => String(t).replace(/[<>]/g, '').trim().slice(0, 150) || 'Новый плейлист';
async function edit(list, actions) {
  const r = await call('request', 'browse/edit_playlist', { playlistId: bare(list), actions });
  if (!/SUCCEEDED/.test(r.status || '')) throw new Error('edit refused: ' + (r.status || 'no status'));
  return true;
}

// Действия с клавиатуры: и из окна, и из любой программы
let busy = [];
const flash = (text) => send('nota:flash', text);
const HOT = {
  toggle: () => act('toggle'), next: () => act('next'), prev: () => act('prev'), shuffle: () => act('shuffle'), repeat: () => act('repeat'),
  forward: () => act('seek', (state?.time || 0) + 5), rewind: () => act('seek', Math.max(0, (state?.time || 0) - 5)),
  louder: () => step(5), quieter: () => step(-5),
  mute: () => { act('mute', !settings.muted); flash(settings.muted ? 'Звук выключен' : 'Звук включён'); },
  async like() { const t = view().track; if (!t || t.resume) return; const r = await act('like', t.id, t.like ? '' : 'LIKE'); if (r.ok) flash(t.like ? 'Убрано из понравившихся' : 'Добавлено в понравившиеся'); },
  search: () => { showMain(); send('nota:search'); }, show: () => act('window'),
};
function step(d) { const v = Math.max(0, Math.min(100, (settings.muted ? 0 : settings.volume ?? 70) + d)); act('volume', v); flash(`Громкость ${v}%`); }
COMMANDS.hot = (id) => { if (Object.hasOwn(HOT, id)) HOT[id](); };
// Пока клавишу держат, Windows шлёт нажатие снова и снова. Для паузы или лайка это лишнее, для громкости нужно
const HELD = { next: 150, prev: 150, louder: 0, quieter: 0, forward: 0, rewind: 0 };
const pressed = {};
function press(id) {
  const now = Date.now(), gap = now - (pressed[id] || 0);
  pressed[id] = now;
  if (gap >= (HELD[id] ?? 480)) HOT[id]();
}
function applyKeys() {
  globalShortcut.unregisterAll(); busy = [];
  const add = (a, id) => { try { return globalShortcut.register(a, () => press(id)); } catch (e) { log('keys', e); return false; } };
  const list = Object.entries(settings.keys.far).map(([id, combo]) => [id, combo, keys.accelerator(combo)]).filter((x) => x[2]);
  for (const [id, , a] of list) if (!add(a, id)) busy.push(id); // клавиша уже занята другой программой
  if (!inGame) return;
  // В игре часто зажаты Shift (бег) или Ctrl (присесть). Тогда для Windows это уже другое сочетание, поэтому занимаем и его
  for (const [id, combo, a] of list) if (keys.isSolo(combo)) for (const m of ['Shift+', 'Control+', 'Control+Shift+']) if (!globalShortcut.isRegistered(m + a)) add(m + a, id);
}
let inGame = false;
let blind = false; // не смогли спросить Windows, больше не пробуем
function watchGame() {
  if (blind || !Object.values(settings.keys.far).some(keys.isSolo)) return;
  let now = false;
  try { now = fullscreen(); } catch (e) { blind = true; log('keys', e); }
  if (now !== inGame) { inGame = now; applyKeys(); }
}

/* ---------- Обновления ---------- */
let updater = null;
function startUpdates() {
  updater = makeUpdater({
    app, log, feed: (!app.isPackaged && process.env.NOTA_TEST_FEED) || null,
    changed: () => send('nota:settings', publicSettings()),
    // Если музыка играла, после обновления она продолжится с того же места
    leave() { settings.resume = !!state?.playing; if (state?.id && state.meta?.title) { lastSaved = ''; remember(state); } settings.trial = false; clearTimeout(saveTimer); flush(); },
  });
  const was = settings.version, now = app.getVersion();
  if (was !== now) { save({ version: now }); if (was) setTimeout(() => flash(`Nota обновлена до ${now}`), 2500); }
}
async function resumeAfterUpdate() {
  if (!settings.resume) return;
  save({ resume: false });
  for (let i = 0; i < 60 && !(phase === 'ready' && onMusic()); i++) await new Promise((r) => setTimeout(r, 500));
  if (phase === 'ready' && !state?.id) act('toggle');
}

async function act(name, ...args) {
  try {
    const r = await COMMANDS[name](...args);
    setTimeout(poll, 60);
    return { ok: true, value: r };
  } catch (e) { log(name, e); return { ok: false, error: String(e?.message || e) }; }
}

ipcMain.handle('nota:ask', (e, name, args) => {
  const own = windows().some((w) => w.webContents === e.sender);
  if (!own || !Object.hasOwn(COMMANDS, name)) return { ok: false, error: 'unknown command' };
  return act(name, ...(Array.isArray(args) ? args : []));
});

/* ---------- Запуск ---------- */

app.on('second-instance', () => main && showMain());
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('before-quit', () => { quitting = true; settings.trial = false; clearTimeout(saveTimer); flush(); });
app.on('window-all-closed', () => app.quit());
app.whenReady().then(() => {
  nativeTheme.themeSource = 'dark';
  createEngine();
  if (settings.trial) { log('taskbar', 'turned off: the previous start did not finish'); save({ strip: false, trial: false }); }
  createMain();
  syncStrip();
  applyKeys();
  setInterval(watchGame, 2000);
  startUpdates(); resumeAfterUpdate();
  tray = new Tray(nativeImage.createFromPath(asset(WIN ? 'icon.ico' : 'tray.png')));
  tray.setToolTip('Nota');
  tray.on('click', showMain);
  tray.on('right-click', () => tray.popUpContextMenu(trayMenu()));
  setInterval(poll, 500);
  setInterval(listen, 50);
  if (process.env.NOTA_TEST_HOOK && !app.isPackaged) require(process.env.NOTA_TEST_HOOK)({ app, get main() { return main; }, get strip() { return strip; }, get engine() { return engine; }, act, view, color, get updater() { return updater; }, get settings() { return settings; } });
});
