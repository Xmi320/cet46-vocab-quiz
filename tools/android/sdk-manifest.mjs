// 从 Google 的 SDK 清单里找出需要的包下载地址
import https from 'node:https';

function get(url, redirects = 5) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      { family: 4, timeout: 30000, headers: { 'user-agent': 'dsh' } },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects > 0) {
          res.resume();
          resolve(get(new URL(res.headers.location, url).href, redirects - 1));
          return;
        }
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (c) => (data += c));
        res.on('end', () => resolve(data));
      }
    );
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('timeout')));
  });
}

const xml = await get('https://dl.google.com/android/repository/repository2-3.xml');
const blocks = xml.split('<remotePackage ').slice(1);
const rows = [];
for (const b of blocks) {
  const path = (b.match(/path="([^"]+)"/) || [])[1];
  const url = (b.match(/<url>([^<]+)<\/url>/) || [])[1];
  if (!path || !url) continue;
  if (/^platforms;android-3[3-6]$/.test(path) || /^build-tools;3[3-5]\.\d+\.\d+$/.test(path)) {
    rows.push({ path, url });
  }
}
rows.sort((a, b) => a.path.localeCompare(b.path));
for (const r of rows) console.log(r.path.padEnd(28), r.url);
