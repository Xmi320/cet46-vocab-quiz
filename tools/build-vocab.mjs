// 构建词库：CET-4 / CET-6 / IELTS，并剔除"高中及以下"基础词
// 输出 vocab-data.js: window.VOCAB = { cet4, cet6, ielts, meta }
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import https from 'node:https';

const BASE = 'https://raw.githubusercontent.com/KyleBing/dict/master';
const CACHE = fileURLToPath(new URL('./.cache/', import.meta.url));

// 强制 IPv4:本机 IPv6 路由不通,直接用 fetch 会卡在 AAAA 记录上
function fetchText(url, redirects = 5) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      { family: 4, timeout: 45000, headers: { 'user-agent': 'dsh' } },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects > 0) {
          res.resume();
          resolve(fetchText(new URL(res.headers.location, url).href, redirects - 1));
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode} ${url}`));
          return;
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      }
    );
    req.on('timeout', () => req.destroy(new Error(`timeout ${url}`)));
    req.on('error', reject);
  });
}

// 需要抽取释义/音标的考试词书(完整格式)
const BOOKS = {
  cet4: ['CET4_1', 'CET4_2', 'CET4_3'],
  cet6: ['CET6_1', 'CET6_2', 'CET6_3'],
  ielts: ['IELTS_2', 'IELTS_3'],
};

// "高中及以下"教材词书(简易格式,只需要词形):高中 + 初中 + 小学
const BASIC_BOOKS = [
  // 高中(人教版 必修/选修、北师大版、通用高中)
  ...Array.from({ length: 11 }, (_, i) => `PEPGaoZhong_${i + 1}`),
  ...Array.from({ length: 11 }, (_, i) => `BeiShiGaoZhong_${i + 1}`),
  'GaoZhong_2',
  'GaoZhong_3',
  // 初中(人教版、外研社、通用初中)
  'ChuZhong_2',
  'ChuZhong_3',
  'PEPChuZhong7_1', 'PEPChuZhong7_2',
  'PEPChuZhong8_1', 'PEPChuZhong8_2',
  'PEPChuZhong9_1',
  'WaiYanSheChuZhong_1', 'WaiYanSheChuZhong_2', 'WaiYanSheChuZhong_3',
  'WaiYanSheChuZhong_4', 'WaiYanSheChuZhong_5', 'WaiYanSheChuZhong_6',
  // 小学(人教版 3-6 年级)
  'PEPXiaoXue3_1', 'PEPXiaoXue3_2',
  'PEPXiaoXue4_1', 'PEPXiaoXue4_2',
  'PEPXiaoXue5_1', 'PEPXiaoXue5_2',
  'PEPXiaoXue6_1', 'PEPXiaoXue6_2',
];

const POS_MAP = {
  n: 'n.', v: 'v.', vt: 'vt.', vi: 'vi.', adj: 'adj.', a: 'adj.', adv: 'adv.',
  ad: 'adv.', prep: 'prep.', conj: 'conj.', pron: 'pron.', num: 'num.',
  int: 'int.', art: 'art.', aux: 'aux.', abbr: 'abbr.', pl: 'pl.',
};

const normPos = (pos) => {
  if (!pos) return '';
  const p = String(pos).trim().toLowerCase();
  if (POS_MAP[p]) return POS_MAP[p];
  if (p.includes('名')) return 'n.';
  if (p.includes('动')) return 'v.';
  if (p.includes('形')) return 'adj.';
  if (p.includes('副')) return 'adv.';
  return '';
};

const cleanChinese = (s) => {
  if (!s) return '';
  return String(s)
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/（[^）]*）/g, '')
    .replace(/[\u4e00-\u9fa5][^;；,，。]*[a-zA-Z][a-zA-Z\s]*/g, (m) => m.replace(/[a-zA-Z][a-zA-Z\s]*/g, ''))
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[;；,，、\s]+$/, '');
};

const buildTranslation = (trans) => {
  if (!Array.isArray(trans) || !trans.length) return '';
  const parts = [];
  for (const t of trans) {
    const cn = cleanChinese(t.tranCn || t.tran || '');
    if (!cn) continue;
    const pos = normPos(t.pos);
    const senses = cn.split(/[；;]/).map((s) => s.replace(/[，,]\s*/g, '，').trim()).filter(Boolean);
    for (const s of senses) {
      parts.push({ pos: parts.length === 0 ? pos : '', text: s.length > 16 ? s.slice(0, 16) + '…' : s });
      if (parts.length >= 2) break;
    }
    if (parts.length >= 2) break;
  }
  if (!parts.length) return '';
  return parts.map((p) => (p.pos ? p.pos + ' ' : '') + p.text).join('；').replace(/\s+/g, ' ').trim();
};

const normalizePhonetic = (p) => {
  if (!p) return '';
  let s = String(p).split(/[;；]/)[0].trim();
  if (!s) return '';
  s = s.replace(/^[/\[]+|[/\]]+$/g, '').trim();
  return s ? '/' + s + '/' : '';
};

const isSingleWord = (w) => /^[a-zA-Z][a-zA-Z'-]*$/.test(w);
const isSpellable = (w) => /^[a-zA-Z]{3,}$/.test(w);
const key = (w) => String(w || '').trim().toLowerCase();

async function fetchTextRetry(url, attempts = 4) {
  let lastErr;
  for (let i = 1; i <= attempts; i++) {
    try {
      return await fetchText(url);
    } catch (e) {
      lastErr = e;
      if (i < attempts) await new Promise((r) => setTimeout(r, 500 * i * i));
    }
  }
  throw lastErr;
}

async function download(file, dir) {
  const dirPath = join(CACHE, dir);
  mkdirSync(dirPath, { recursive: true });
  const cachePath = join(dirPath, `${file}.json`);
  if (existsSync(cachePath)) {
    return JSON.parse(readFileSync(cachePath, 'utf8'));
  }
  const text = await fetchTextRetry(`${BASE}/${dir}/${file}.json`);
  writeFileSync(cachePath, text, 'utf8');
  return JSON.parse(text);
}

async function pool(items, worker, concurrency = 2) {
  const out = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const i = cursor++;
      out[i] = await worker(items[i], i);
    }
  });
  await Promise.all(runners);
  return out;
}

// 1. 收集"高中及以下"词形
console.log(`下载 ${BASIC_BOOKS.length} 本基础教材词表…`);
let doneCount = 0;
const basicSets = await pool(BASIC_BOOKS, async (book) => {
  const list = await download(book, 'book-json-simple');
  doneCount++;
  if (doneCount % 10 === 0 || doneCount === BASIC_BOOKS.length) {
    console.log(`  已下载 ${doneCount}/${BASIC_BOOKS.length}`);
  }
  const words = new Set();
  for (const e of list) {
    const w = e && (e.word || e.headWord);
    if (w && isSingleWord(String(w).trim())) words.add(key(w));
  }
  return words;
});
const BASIC = new Set();
for (const s of basicSets) for (const w of s) BASIC.add(w);
console.log(`基础词(高中及以下)去重后共 ${BASIC.size} 词`);

// 2. 抽取考试词库
const seen = {};
const stats = {};
for (const level of Object.keys(BOOKS)) {
  seen[level] = new Map();
  let raw = 0, noChinese = 0, basicRemoved = 0, invalid = 0;
  for (const book of BOOKS[level]) {
    const list = await download(book, 'book-json-full-formatted');
    raw += list.length;
    for (const entry of list) {
      const c = entry?.content?.word?.content;
      if (!c) { invalid++; continue; }
      const w = String(entry.headWord || entry.word || '').trim();
      if (!isSingleWord(w) || w.length < 2) { invalid++; continue; }
      const t = buildTranslation(c.trans);
      if (!t) { noChinese++; continue; }
      if (new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(t)) continue;
      if (BASIC.has(key(w))) { basicRemoved++; continue; }
      const p = normalizePhonetic(c.usphone) || normalizePhonetic(c.ukphone) || normalizePhonetic(c.phone);
      const k = key(w);
      const prev = seen[level].get(k);
      if (prev) {
        if (!prev.p && p) prev.p = p;
        if (prev.t.length < t.length) prev.t = t;
        continue;
      }
      seen[level].set(k, { w, p, t });
    }
  }
  stats[level] = { raw, basicRemoved, noChinese, invalid, kept: seen[level].size };
}

// 3. 六级剔除四级词,保证两个池子不重复
let movedCet6 = 0;
for (const k of [...seen.cet6.keys()]) {
  if (seen.cet4.has(k)) { seen.cet6.delete(k); movedCet6++; }
}

// 4. 雅思不与四六级去重(考纲本就重叠),按词形排序输出
for (const level of Object.keys(BOOKS)) {
  stats[level].final = seen[level].size;
  if (!stats[level].basicRemoved) stats[level].basicRemoved = 0;
}

const payload = {
  generatedAt: new Date().toISOString().slice(0, 10),
  source: 'https://github.com/KyleBing/dict',
  basic: { books: BASIC_BOOKS.length, words: BASIC.size },
  cet4: [...seen.cet4.values()].sort((a, b) => a.w.localeCompare(b.w)),
  cet6: [...seen.cet6.values()].sort((a, b) => a.w.localeCompare(b.w)),
  ielts: [...seen.ielts.values()].sort((a, b) => a.w.localeCompare(b.w)),
};

const js = `/* 自动生成,请勿手改。生成脚本: tools/build-vocab.mjs
   数据来源: ${payload.source}
   已剔除"高中及以下"教材词汇 ${payload.basic.words} 个
   生成日期: ${payload.generatedAt} */
window.VOCAB = ${JSON.stringify(payload)};
`;
writeFileSync(new URL('../vocab-data.js', import.meta.url), js, 'utf8');

console.log('\n统计:');
for (const [level, s] of Object.entries(stats)) {
  console.log(`  ${level.padEnd(6)} 原始 ${String(s.raw).padStart(5)} → 剔除高中及以下 ${String(s.basicRemoved).padStart(4)} → 最终 ${String(s.final).padStart(4)}` +
    `（无中文释义 ${s.noChinese}，无效 ${s.invalid}）`);
}
console.log(`  六级另剔除四级重复词 ${movedCet6} 个`);
console.log(`\nvocab-data.js: ${(js.length / 1024).toFixed(0)} KB`);
