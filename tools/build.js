// Собирает установщик Nota-Setup-X.Y.Z.exe: npm run build
// В dist появляются установщик, карта блоков (чтобы обновления качались частями) и latest.yml с номером версии.
const fs = require('fs'), path = require('path'), { execSync, execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), stage = path.join(root, 'dist', 'stage'), out = path.join(root, 'dist', 'release');
(async () => {
  for (const d of [stage, out]) fs.rmSync(d, { recursive: true, force: true });
  fs.mkdirSync(stage, { recursive: true });
  for (const d of ['src', 'ui', 'assets']) fs.cpSync(path.join(root, d), path.join(stage, d), { recursive: true });
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')), electron = require('electron/package.json').version;
  const version = process.env.NOTA_VERSION || pkg.version; // другой номер нужен только для проверки обновления
  fs.writeFileSync(path.join(stage, 'package.json'), JSON.stringify({ name: pkg.name, productName: pkg.productName, version, description: pkg.description, main: pkg.main, author: 'Nota', dependencies: pkg.dependencies, overrides: pkg.overrides }));
  execSync('npm install --omit=dev --os=win32 --cpu=x64 --no-audit --no-fund', { cwd: stage, stdio: 'inherit' });
  const { build, Platform } = require('electron-builder');
  const files = await build({
    projectDir: stage, targets: Platform.WINDOWS.createTarget('nsis', 1), publish: 'never',
    config: {
      appId: 'app.nota.player', productName: pkg.productName, electronVersion: electron, npmRebuild: false, nodeGypRebuild: false,
      directories: { output: out, buildResources: path.join(root, 'assets') },
      files: ['**/*', '!**/node_modules/koffi/{vendor,doc}/**', '!**/node_modules/koffi/src/**/*.{cc,hh,c,h,S,asm,txt}', '!**/node_modules/@koromix/**/*.lib', '!**/node_modules/koffi/lib/native/**', '!**/*.{map,md,ts}'],
      asar: true, asarUnpack: ['**/*.node'], electronLanguages: ['ru', 'uk', 'en-US'],
      win: { icon: path.join(root, 'assets', 'icon.ico') },
      // Ставится только для текущего пользователя, поэтому не спрашивает пароль администратора. Вход и настройки при удалении остаются
      nsis: { oneClick: true, perMachine: false, deleteAppDataOnUninstall: false, createDesktopShortcut: true, shortcutName: 'Nota', artifactName: 'Nota-Setup-${version}.${ext}', runAfterFinish: true },
      publish: process.env.NOTA_FEED ? { provider: 'generic', url: process.env.NOTA_FEED } : { provider: 'github', owner: 'underproger', repo: 'nota' },
    },
  });
  if (process.platform === 'win32') { // готовая программа должна уметь всё, что просит у Windows: без этого не работают плеер на панели и клавиши в игре
    const app = path.join(out, 'win-unpacked', 'resources', 'app.asar', 'src').replace(/\\/g, '/');
    const said = execFileSync(path.join(out, 'win-unpacked', 'Nota.exe'), ['-e', `const t=require('${app}/taskbar.js');t.windowsApi();require('${app}/update.js');console.log('part:'+typeof t.fullscreen())`], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, encoding: 'utf8' });
    if (!said.includes('part:boolean')) throw new Error('в сборке не хватает частей: ' + said);
  }
  fs.rmSync(stage, { recursive: true, force: true });
  console.log('Готово:', files.join('\n'));
})().catch((e) => { console.error(e); if (process.env.GITHUB_ACTIONS) console.log('::error::' + String(e.stack || e).slice(0, 1500).replace(/\r?\n/g, '%0A')); process.exit(1); });
