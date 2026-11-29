// 下载并解压 Android SDK 必要组件(build-tools + platform)
import https from 'node:https';
import { createWriteStream, mkdirSync, existsSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const OUT = process.argv[2] || 'tools/.build/android';
mkdirSync(OUT, { recursive: true });

const TARGETS = [
  {
    name: 'build-tools',
    url: 'https://dl.google.com/android/repository/build-tools_r34-windows.zip',
    dir: 'build-tools',
  },
  {
    name: 'platform',
    url: 'https://dl.google.com/android/repository/platform-34-ext7_r03.zip',
    dir: 'platform',
  },
];

function download(url, dest, redirects = 5) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      { family: 4, timeout: 60000, headers: { 'user-agent': 'dsh' } },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects > 0) {
          res.resume();
          resolve(download(new URL(res.headers.location, url).href, dest, redirects - 1));
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode} ${url}`));
          return;
        }
        const total = Number(res.headers['content-length'] || 0);
        const file = createWriteStream(dest);
        let got = 0;
        let lastLog = 0;
        res.on('data', (c) => {
          got += c.length;
          if (Date.now() - lastLog > 3000) {
            lastLog = Date.now();
            console.log(`  ${(got / 1048576).toFixed(1)} / ${(total / 1048576).toFixed(1)} MB`);
          }
        });
        res.pipe(file);
        file.on('finish', () => file.close(() => resolve(dest)));
        file.on('error', reject);
      }
    );
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('timeout')));
  });
}

for (const t of TARGETS) {
  const zip = join(OUT, `${t.name}.zip`);
  if (!existsSync(zip) || statSync(zip).size < 1024) {
    console.log(`下载 ${t.name}: ${t.url}`);
    await download(t.url, zip);
  }
  const size = (statSync(zip).size / 1048576).toFixed(1);
  console.log(`  ${t.name}.zip = ${size} MB`);
}

// 用 PowerShell 的 Expand-Archive 解压(避免额外依赖)
for (const t of TARGETS) {
  const zip = join(OUT, `${t.name}.zip`);
  const dest = join(OUT, t.name);
  console.log(`解压 ${t.name} → ${dest}`);
  execFileSync('powershell.exe', [
    '-NoProfile',
    '-Command',
    `Expand-Archive -LiteralPath '${zip}' -DestinationPath '${dest}' -Force`,
  ]);
}

console.log('完成');
