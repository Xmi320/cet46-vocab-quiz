// 打包 Electron 应用:把 electron 运行时 + 我们的页面组装成便携版目录
// 注意:构建阶段全部使用 ASCII 路径,中文目录名/exe 名由 build-app.ps1 在最后重命名,
// 避免 Node 在 Windows 上写非 ASCII 路径时出现编码问题。
import { cpSync, rmSync, renameSync, mkdirSync, copyFileSync, readdirSync, statSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = 'tools/.build/electron-dist';
const OUT = 'dist/app';

if (!existsSync(SRC)) {
  console.error('找不到 Electron 运行时:', SRC);
  process.exit(1);
}

console.log('清理旧目录…');
rmSync('dist', { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

console.log('复制 Electron 运行时…');
for (const name of readdirSync(SRC)) {
  cpSync(join(SRC, name), join(OUT, name), { recursive: true });
}

// Electron 本体改名为 core.exe,对外入口用原生启动器(可携带启动参数)
renameSync(join(OUT, 'electron.exe'), join(OUT, 'core.exe'));
rmSync(join(OUT, 'resources', 'default_app.asar'), { force: true });

console.log('写入应用代码…');
const appDir = join(OUT, 'resources', 'app');
mkdirSync(appDir, { recursive: true });
copyFileSync('tools/electron/package.json', join(appDir, 'package.json'));
copyFileSync('tools/electron/main.js', join(appDir, 'main.js'));
copyFileSync('英语测试.html', join(appDir, 'index.html'));
copyFileSync('tools/electron/icon.ico', join(appDir, 'icon.ico'));

// 启动器放在根目录,最终会被重命名为 英语测试.exe
copyFileSync('tools/electron/launcher.exe', join(OUT, 'launcher.exe'));

// 只保留中英文语言包,减小体积
const localesDir = join(OUT, 'locales');
const keep = new Set(['zh-CN.pak', 'zh-TW.pak', 'en-US.pak', 'en-GB.pak']);
let removed = 0;
for (const f of readdirSync(localesDir)) {
  if (keep.has(f)) continue;
  rmSync(join(localesDir, f), { force: true });
  removed++;
}

writeFileSync(
  join(OUT, 'README.txt'),
  [
    '英语测试 · 四六级 / 雅思 单词测验（离线版）',
    '',
    '直接双击「英语测试.exe」开始使用。',
    '本应用完全离线，数据保存在本机（每个用户独立）。',
    '',
    '功能：四级 / 六级 / 雅思 三套词库；看中文选英文、看英文选中文、看音标拼写；',
    '限时模式（每题 5/7/10 秒倒计时）；成绩统计与错题回顾。',
    '',
    '整个文件夹可以整体移动到任意位置或 U 盘使用。',
    '',
  ].join('\r\n'),
  'utf8'
);

function dirSize(p) {
  let total = 0;
  for (const name of readdirSync(p)) {
    const full = join(p, name);
    const st = statSync(full);
    total += st.isDirectory() ? dirSize(full) : st.size;
  }
  return total;
}

const size = dirSize(OUT);
console.log(`\n打包完成: ${OUT}`);
console.log(`体积: ${(size / 1024 / 1024).toFixed(1)} MB（精简掉 ${removed} 个语言包）`);
