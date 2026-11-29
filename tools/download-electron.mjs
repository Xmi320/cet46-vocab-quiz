// 下载 Electron 官方发行包(走 npmmirror 镜像,跟随重定向,强制 IPv4)
import { createWriteStream, mkdirSync, existsSync, statSync } from 'node:fs';
import https from 'node:https';

const VERSION = '45.5.0';
const START = `https://npmmirror.com/mirrors/electron/${VERSION}/electron-v${VERSION}-win32-x64.zip`;
const OUT = process.argv[2] || 'tools/.build/electron.zip';

function get(url, redirects = 6) {
  return new Promise((resolve, reject) => {
    https
      .get(url, { family: 4, timeout: 60000, headers: { 'user-agent': 'dsh' } }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects > 0) {
          res.resume();
          const next = new URL(res.headers.location, url).href;
          console.log('  →', next.slice(0, 110));
          resolve(get(next, redirects - 1));
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        resolve(res);
      })
      .on('timeout', function () {
        this.destroy(new Error('timeout'));
      })
      .on('error', reject);
  });
}

mkdirSync(new URL('.', import.meta.url).pathname ? '.' : '.', { recursive: true });

(async () => {
  const t0 = Date.now();
  console.log('下载', START);
  const res = await get(START);
  const total = Number(res.headers['content-length'] || 0);
  const out = createWriteStream(OUT);
  let got = 0;
  let lastLog = 0;
  res.on('data', (chunk) => {
    got += chunk.length;
    const pct = total ? ((got / total) * 100).toFixed(0) : '?';
    if (Date.now() - lastLog > 3000) {
      lastLog = Date.now();
      console.log(`  ${(got / 1048576).toFixed(1)} MB / ${(total / 1048576).toFixed(1)} MB (${pct}%)`);
    }
  });
  res.pipe(out);
  await new Promise((resolve, reject) => {
    out.on('finish', resolve);
    out.on('error', reject);
    res.on('error', reject);
  });
  console.log(`完成: ${(got / 1048576).toFixed(1)} MB, 用时 ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  console.log('文件:', OUT, existsSync(OUT) ? statSync(OUT).size : 'missing');
})().catch((e) => {
  console.error('失败:', e.message);
  process.exit(1);
});
