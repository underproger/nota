'use strict';
// Обновления. Новые версии лежат в выпусках на GitHub, адрес записывает сборщик в app-update.yml.
// Сама программа только узнаёт, что вышла новая версия. Скачивание и установка начинаются по кнопке «Обновить».
const fs = require('fs');
const path = require('path');

const EVERY = 4 * 3600e3;

function makeUpdater({ app, log, changed, leave, feed }) {
  const s = { can: false, phase: 'idle', version: '', percent: 0 }; // idle | checking | found | loading | installing | error
  const set = (p) => { Object.assign(s, p); changed(s); };
  let up = null;
  try {
    if (feed || (app.isPackaged && fs.existsSync(path.join(process.resourcesPath, 'app-update.yml')))) {
      const { NsisUpdater } = require('electron-updater');
      up = feed ? new NsisUpdater({ provider: 'generic', url: feed }) : new NsisUpdater();
      up.logger = { info() {}, debug() {}, warn: (m) => log('update', m), error: (m) => log('update', m) };
      up.autoDownload = false; up.autoInstallOnAppQuit = false; up.disableWebInstaller = true;
      if (feed) up.forceDevUpdateConfig = true;
      up.on('error', () => {}); // ошибки разбираем там, где они случились
      up.on('download-progress', (p) => { const n = Math.floor(p.percent); if (n !== s.percent) set({ percent: n }); });
      s.can = true;
    }
  } catch (e) { log('update', e); up = null; }

  // Возвращает новую версию, '' если свежее нет, null если проверить не удалось
  async function check() {
    if (!up) return null;
    if (['loading', 'installing'].includes(s.phase)) return s.version;
    const was = s.phase === 'found' ? 'found' : 'idle';
    set({ phase: 'checking' });
    try {
      const r = await up.checkForUpdates(), v = r?.isUpdateAvailable ? r.updateInfo.version : '';
      set({ phase: v ? 'found' : 'idle', version: v });
      return v;
    } catch (e) { log('update', e); set({ phase: was }); return null; }
  }
  async function install() {
    if (!up || ['loading', 'installing'].includes(s.phase)) return false;
    if (!s.version && !await check()) return false;
    set({ phase: 'loading', percent: 0 });
    try { await up.downloadUpdate(); } catch (e) { log('update', e); set({ phase: 'error' }); return false; }
    set({ phase: 'installing', percent: 100 });
    await leave(); // записать настройки и отпустить окна
    up.quitAndInstall(true, true); // тихая установка, потом Nota откроется сама
    setTimeout(() => set({ phase: 'error' }), 25e3); // программа всё ещё открыта, значит установщик не запустился
    return true;
  }
  if (up && !feed) { setTimeout(check, 12e3); setInterval(check, EVERY); }
  return { state: s, check, install, raw: up };
}
module.exports = { makeUpdater };
