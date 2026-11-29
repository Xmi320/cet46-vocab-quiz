const { app, BrowserWindow, Menu, nativeImage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

// 兼容性:纯离线单窗口应用,不需要 GPU 加速与 Chromium 沙箱。
// 老显卡 / 虚拟机 / 受限环境下带着它们容易启动失败。
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('no-sandbox');

// 重要:用户数据目录必须用 ASCII 路径。
// 默认值来自 app.setName('英语测试'),会变成 %APPDATA%\英语测试,
// 而 Electron 在中文 profile 路径上会以 0xc0000005 崩溃。
const ASCII_DATA_DIR = path.join(
  process.env.LOCALAPPDATA || app.getPath('appData'),
  'EnglishTest'
);
try {
  fs.mkdirSync(ASCII_DATA_DIR, { recursive: true });
} catch (e) {}
app.setPath('userData', ASCII_DATA_DIR);
try {
  app.setPath('sessionData', ASCII_DATA_DIR);
} catch (e) {}

app.setName('英语测试');

const APP_TITLE = '英语测试';
const LOG = process.env.ET_LOG;

function log(msg) {
  if (!LOG) return;
  try {
    fs.appendFileSync(LOG, `[${new Date().toISOString()}] ${msg}\r\n`);
  } catch (e) {}
}

log('main.js loaded, electron=' + (process.versions.electron || 'n/a'));
process.on('uncaughtException', (e) => log('uncaughtException: ' + (e && e.stack)));

function createWindow() {
  const iconPath = path.join(__dirname, 'icon.ico');
  const win = new BrowserWindow({
    width: 1024,
    height: 900,
    minWidth: 380,
    minHeight: 560,
    title: APP_TITLE,
    backgroundColor: '#080b13',
    autoHideMenuBar: true,
    show: false,
    icon: fs.existsSync(iconPath) ? nativeImage.createFromPath(iconPath) : undefined,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });

  win.webContents.on('did-fail-load', (e, code, desc) => log('did-fail-load: ' + code + ' ' + desc));

  // 截图自检(仅开发/打包校验时通过 ET_SCREENSHOT 触发)
  if (process.env.ET_SCREENSHOT) {
    const shotPath = process.env.ET_SCREENSHOT;
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        try {
          const info = await win.webContents.executeJavaScript(
            'JSON.stringify({' +
              'title: document.title,' +
              'h1: (document.querySelector("h1") || {}).textContent,' +
              'levels: document.querySelectorAll(".level-btn").length,' +
              'modes: document.querySelectorAll("#modeChips .chip").length,' +
              'textLen: document.body.innerText.length,' +
              'poolNote: (document.getElementById("poolNote") || {}).textContent' +
            '})',
            true
          );
          log('dom: ' + info);
          const img = await win.webContents.capturePage();
          fs.writeFileSync(shotPath, img.toPNG());
          log('screenshot saved: ' + shotPath);
        } catch (e) {
          log('selftest failed: ' + e);
        }
        app.quit();
      }, 1200);
    });
  }

  win.loadFile(path.join(__dirname, 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.setMenuBarVisibility(false);
  return win;
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => app.quit());
