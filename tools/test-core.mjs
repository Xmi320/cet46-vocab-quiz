// 出题逻辑校验:node tools/test-core.mjs
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
globalThis.window = globalThis;
new Function(readFileSync('vocab-data.js', 'utf8'))();
const C = require('../quiz-core.js');
C.setData(window.VOCAB);

let fails = 0;
const check = (cond, msg) => {
  if (!cond) {
    fails++;
    console.log('  ✗ ' + msg);
  }
};

const combos = [
  ['cn2en'],
  ['en2cn'],
  ['spell'],
  ['cn2en', 'en2cn'],
  ['cn2en', 'en2cn', 'spell'],
];

for (const level of ['cet4', 'cet6', 'ielts']) {
  const pool = C.getPool(level);
  console.log(`\n[${level}] 词条 ${pool.all.length} · 可拼写 ${pool.spell.length}`);
  for (const count of [5, 10, 20, 50, 100]) {
    for (const types of combos) {
      const qs = C.buildTest({ level, count, types });
      const tag = `${level} n=${count} types=${types.join('+')}`;
      check(qs.length === count, `${tag} 题数 ${qs.length} != ${count}`);
      const words = new Set();
      const typeCount = {};
      for (const q of qs) {
        typeCount[q.type] = (typeCount[q.type] || 0) + 1;
        check(!words.has(q.word.w), `${tag} 重复词 ${q.word.w}`);
        words.add(q.word.w);
        check(!!q.word.t && !!q.word.w, `${tag} 词条不完整`);
        if (q.type === 'spell') {
          check(/^[a-zA-Z]{3,}$/.test(q.word.w), `${tag} 拼写题词非法 ${q.word.w}`);
          check(!!q.word.p, `${tag} 拼写题无音标 ${q.word.w}`);
          check(!q.options, `${tag} 拼写题不应有选项`);
        } else {
          check(Array.isArray(q.options), `${tag} 缺少选项 ${q.word.w}`);
          check(q.options.length === 5, `${tag} 选项数 ${q.options.length} ${q.word.w}`);
          check(new Set(q.options).size === 5, `${tag} 选项重复 ${q.word.w}`);
          check(q.answerIndex >= 0 && q.answerIndex < q.options.length, `${tag} answerIndex 越界`);
          const expect = q.type === 'cn2en' ? q.word.w : q.word.t;
          check(q.options[q.answerIndex] === expect, `${tag} 正确答案不对应 ${q.word.w}`);
          // 干扰项的中文释义不能与正确答案释义相同
          if (q.type === 'en2cn') {
            const keys = q.options.map(C.normMeaning);
            check(new Set(keys).size === 5, `${tag} 中文选项语义重复 ${q.word.w}`);
          }
          if (q.type === 'cn2en') {
            check(new Set(q.options.map((o) => o.toLowerCase())).size === 5, `${tag} 英文选项重复`);
          }
        }
      }
      // 题型要全部出现(数量够时)
      if (count >= 10 && types.length > 1) {
        for (const t of types) check((typeCount[t] || 0) > 0, `${tag} 题型 ${t} 未出现`);
      }
    }
  }
}

// 拼写判定
const spellCases = [
  ['abandon', 'abandon', true],
  ['Abandon', 'abandon', true],
  [' abandon ', 'abandon', true],
  ['abandn', 'abandon', false],
  ['', 'abandon', false],
  ['abandon', 'abandon ', true],
];
for (const [input, ans, expect] of spellCases) {
  check(C.checkSpelling(input, ans) === expect, `checkSpelling(${input}, ${ans}) 期望 ${expect}`);
}

// 统计函数
const stats = C.summarize(
  [
    { type: 'cn2en', correct: true },
    { type: 'en2cn', correct: false },
    { type: 'spell', correct: true },
    { type: 'spell', correct: true },
  ],
  60000
);
check(stats.accuracy === 75, 'accuracy 计算错误 ' + stats.accuracy);
check(stats.byType.spell.correct === 2 && stats.byType.spell.total === 2, 'byType 统计错误');
check(stats.avgMs === 15000, 'avgMs 计算错误 ' + stats.avgMs);

// 固定词(错题重练)
const fixed = C.buildTest({ level: 'cet4', count: 6, types: ['cn2en', 'en2cn', 'spell'], fixedWords: null });
const wrongWords = fixed.filter((q) => q.type !== 'spell').slice(0, 3).map((q) => q.word);
const retry = C.buildTest({ level: 'cet4', count: 3, types: ['cn2en', 'en2cn', 'spell'], fixedWords: wrongWords });
check(retry.length === 3, '重练题数错误 ' + retry.length);
check(retry.every((q) => wrongWords.some((w) => w.w === q.word.w)), '重练词未生效');

console.log(fails === 0 ? '\n全部校验通过 ✅' : `\n发现 ${fails} 个问题 ❌`);
process.exit(fails === 0 ? 0 : 1);
