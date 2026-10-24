// 从 KyleBing/dict 抽取四六级精简词库 -> vocab-data.js
// 输出结构: window.VOCAB = { cet4: [{w, p, t}], cet6: [...] }
import { writeFileSync } from 'node:fs';

const BASE = 'https://raw.githubusercontent.com/KyleBing/dict/master/book-json-full-formatted';
const BOOKS = {
  cet4: ['CET4_1', 'CET4_2', 'CET4_3'],
  cet6: ['CET6_1', 'CET6_2', 'CET6_3'],
};

const POS_MAP = {
  n: 'n.', v: 'v.', vt: 'vt.', vi: 'vi.', adj: 'adj.', a: 'adj.', adv: 'adv.',
  ad: 'adv.', prep: 'prep.', conj: 'conj.', pron: 'pron.', num: 'num.',
  int: 'int.', art: 'art.', aux: 'aux.', abbr: 'abbr.', pl: 'pl.',
};

function normPos(pos) {
  if (!pos) return '';
  const p = String(pos).trim().toLowerCase();
  if (POS_MAP[p]) return POS_MAP[p];
  if (p.includes('名')) return 'n.';
  if (p.includes('动')) return 'v.';
  if (p.includes('形')) return 'adj.';
  if (p.includes('副')) return 'adv.';
  return '';
}

// 去掉括号里的英文解释,只保留中文释义
function cleanChinese(s) {
  if (!s) return '';
  let t = String(s)
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/（[^）]*）/g, '')
    .replace(/[\u4e00-\u9fa5][^;；,，。]*[a-zA-Z][a-zA-Z\s]*/g, (m) => m.replace(/[a-zA-Z][a-zA-Z\s]*/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
  return t.replace(/[;；,，、\s]+$/, '');
}

function buildTranslation(trans) {
  if (!Array.isArray(trans) || !trans.length) return '';
  const parts = [];
  for (const t of trans) {
    const cn = cleanChinese(t.tranCn || t.tran || '');
    if (!cn) continue;
    const pos = normPos(t.pos);
    // 每个词条最多取 2 个义项,每个义项最多 16 个汉字,避免选项过长
    const senses = cn
      .split(/[；;]/)
      .map((s) => s.replace(/[，,]\s*/g, '，').trim())
      .filter(Boolean);
    for (const s of senses) {
      if (!s) continue;
      parts.push({
        pos: parts.length === 0 ? pos : '',
        text: s.length > 16 ? s.slice(0, 16) + '…' : s,
      });
      if (parts.length >= 2) break;
    }
    if (parts.length >= 2) break;
  }
  if (!parts.length) return '';
  return parts
    .map((p) => (p.pos ? p.pos + ' ' : '') + p.text)
    .join('；')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizePhonetic(p) {
  if (!p) return '';
  // 有些条目录了多个变体读法,只保留第一个
  let s = String(p).split(/[;；]/)[0].trim();
  if (!s) return '';
  s = s.replace(/^[/\[]+|[/\]]+$/g, '').trim();
  if (!s) return '';
  return '/' + s + '/';
}

const isSingleWord = (w) => /^[a-zA-Z][a-zA-Z'-]*$/.test(w);
// 拼写题只接受纯字母单词
const isSpellable = (w) => /^[a-zA-Z]{3,}$/.test(w);

async function loadBook(name) {
  const res = await fetch(`${BASE}/${name}.json`);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const txt = await res.text();
  return JSON.parse(txt);
}

const seen = { cet4: new Map(), cet6: new Map() };
const stats = {};

for (const [level, books] of Object.entries(BOOKS)) {
  let raw = 0;
  for (const book of books) {
    const list = await loadBook(book);
    raw += list.length;
    for (const entry of list) {
      const c = entry?.content?.word?.content;
      if (!c) continue;
      const w = String(entry.headWord || entry.word || '').trim();
      if (!isSingleWord(w) || w.length < 2) continue;
      const t = buildTranslation(c.trans);
      if (!t) continue;
      // 释义里不能含该词本身(避免直接泄漏答案)
      if (new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(t)) continue;
      let p = normalizePhonetic(c.usphone) || normalizePhonetic(c.ukphone) || normalizePhonetic(c.phone);
      const key = w.toLowerCase();
      const prev = seen[level].get(key);
      if (prev) {
        if (!prev.p && p) prev.p = p;
        if (prev.t.length < t.length) prev.t = t;
        continue;
      }
      seen[level].set(key, { w, p, t, s: isSpellable(w) ? 1 : 0 });
    }
  }
  stats[level] = { raw, kept: seen[level].size };
}

// CET6 池中剔除 CET4 词,保证两个池子互不重叠(六级更偏难)
let moved = 0;
for (const key of [...seen.cet6.keys()]) {
  if (seen.cet4.has(key)) {
    seen.cet6.delete(key);
    moved++;
  }
}

for (const level of ['cet4', 'cet6']) {
  const arr = [...seen[level].values()].sort((a, b) => a.w.localeCompare(b.w));
  for (const item of arr) {
    if (item.s) delete item.s;
  }
  stats[level].final = arr.length;
}

const payload = {
  generatedAt: new Date().toISOString().slice(0, 10),
  source: 'https://github.com/KyleBing/dict (CET4/CET6 books)',
  cet4: [...seen.cet4.values()].map(({ w, p, t }) => ({ w, p, t })),
  cet6: [...seen.cet6.values()].map(({ w, p, t }) => ({ w, p, t })),
};

const js = `/* 自动生成,请勿手改。生成脚本: tools/build-vocab.mjs
   数据来源: ${payload.source}
   生成日期: ${payload.generatedAt} */
window.VOCAB = ${JSON.stringify(payload)};
`;
writeFileSync(new URL('../vocab-data.js', import.meta.url), js, 'utf8');

console.log(JSON.stringify({ stats, moved, bytes: js.length }, null, 2));
console.log('\n样例 CET4:', JSON.stringify(payload.cet4.slice(0, 3)));
console.log('样例 CET6:', JSON.stringify(payload.cet6.slice(0, 3)));
const noPhone = payload.cet4.filter((x) => !x.p).length;
console.log('CET4 无音标条数:', noPhone, '/', payload.cet4.length);
