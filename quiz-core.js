/* 出题核心逻辑(纯函数,无 DOM 依赖,可在 Node 中直接测试) */
(function (root) {
  'use strict';

  const TYPE_LABEL = {
    cn2en: '中 → 英',
    en2cn: '英 → 中',
    spell: '中 → 拼写',
  };

  const pools = {};

  function rand(n) {
    return Math.floor(Math.random() * n);
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = rand(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function sample(arr, n) {
    if (n >= arr.length) return shuffle(arr);
    const out = [];
    const used = new Set();
    while (out.length < n) {
      const i = rand(arr.length);
      if (used.has(i)) continue;
      used.add(i);
      out.push(arr[i]);
    }
    return out;
  }

  function isSpellable(word) {
    return !!word && /^[a-zA-Z]{3,}$/.test(word.w);
  }

  // 归一化中文释义:用于判断两个选项是否"意思重复"
  function normMeaning(t) {
    return String(t || '')
      .toLowerCase()
      .replace(/^[a-z]+\.\s*/, '')
      .replace(/[^\u4e00-\u9fa5a-z0-9]/g, '');
  }

  function normSpelling(s) {
    return String(s || '')
      .trim()
      .toLowerCase()
      .replace(/[’‘]/g, "'")
      .replace(/\s+/g, ' ');
  }

  function setData(raw) {
    for (const key of Object.keys(pools)) delete pools[key];
    for (const level of ['cet4', 'cet6', 'ielts']) {
      const list = (raw && raw[level]) || [];
      const all = [];
      const spell = [];
      for (const w of list) {
        if (!w || !w.w || !w.t) continue;
        if (!/[\u4e00-\u9fa5]/.test(w.t)) continue;
        if (!/^[a-zA-Z][a-zA-Z' -]*$/.test(w.w)) continue;
        all.push(w);
        if (isSpellable(w) && w.p) spell.push(w);
      }
      pools[level] = { all, spell };
    }
  }

  function getPool(level) {
    return pools[level] || { all: [], spell: [] };
  }

  function pickOptions(kind, word, all) {
    const opts = [kind === 'cn2en' ? word.w : word.t];
    const seen = new Set([normMeaning(opts[0])]);
    let guard = 0;
    while (opts.length < 5 && guard < 2000) {
      guard++;
      const cand = all[rand(all.length)];
      if (cand.w.toLowerCase() === word.w.toLowerCase()) continue;
      const text = kind === 'cn2en' ? cand.w : cand.t;
      const key = normMeaning(text);
      if (!key || seen.has(key)) continue;
      // 释义完全相同的词不能作为干扰项,否则会有两个正确答案
      if (normMeaning(cand.t) === normMeaning(word.t)) continue;
      seen.add(key);
      opts.push(text);
    }
    const shuffled = shuffle(opts);
    return {
      options: shuffled,
      answerIndex: shuffled.indexOf(kind === 'cn2en' ? word.w : word.t),
    };
  }

  /**
   * 生成一套题
   * @param {{level:string, count:number, types:string[], fixedWords?:object[]}} opts
   */
  function buildTest(opts) {
    const level = opts.level;
    const pool = getPool(level);
    const all = pool.all;
    if (!all.length) return [];

    const want = Math.max(1, Math.min(Math.floor(opts.count) || 10, all.length));
    let types = (opts.types && opts.types.length ? opts.types : ['cn2en']).filter(
      (t) => TYPE_LABEL[t]
    );
    if (!types.length) types = ['cn2en'];

    // 1. 题型序列:尽量平均分配
    const seq = [];
    while (seq.length < want) seq.push(...shuffle(types));
    const typeSeq = seq.slice(0, want);

    // 2. 选词
    let words;
    if (opts.fixedWords && opts.fixedWords.length) {
      words = opts.fixedWords.slice(0, want);
      while (words.length < want) {
        const extra = sample(all, want - words.length);
        for (const e of extra) {
          if (!words.some((x) => x.w === e.w)) words.push(e);
          if (words.length >= want) break;
        }
        if (words.length < want) break;
      }
    } else {
      words = sample(all, want);
    }

    // 3. 修正:拼写题必须落在可拼写且有音标的词上
    const inSet = new Set(words.map((w) => w.w.toLowerCase()));
    const spare = shuffle(pool.spell).filter((w) => !inSet.has(w.w.toLowerCase()));
    const isFixed = !!(opts.fixedWords && opts.fixedWords.length);
    for (let i = 0; i < words.length; i++) {
      if (typeSeq[i] !== 'spell') continue;
      if (isSpellable(words[i]) && words[i].p) continue;
      // 指定词(错题重练)不能随便换词,直接换成别的题型
      if (isFixed) {
        const alt = types.filter((t) => t !== 'spell');
        typeSeq[i] = alt.length ? alt[i % alt.length] : 'en2cn';
        continue;
      }
      let replaced = false;
      while (spare.length) {
        const cand = spare.shift();
        const key = cand.w.toLowerCase();
        if (inSet.has(key)) continue;
        inSet.add(key);
        words[i] = cand;
        replaced = true;
        break;
      }
      if (!replaced) typeSeq[i] = 'en2cn';
    }

    // 4. 逐题生成
    const questions = [];
    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      const type = typeSeq[i] === 'spell' && (!isSpellable(word) || !word.p) ? 'en2cn' : typeSeq[i];
      const q = { type, word, label: TYPE_LABEL[type] };
      if (type === 'cn2en' || type === 'en2cn') {
        Object.assign(q, pickOptions(type, word, all));
        q.engOptions = type === 'cn2en';
      }
      questions.push(q);
    }
    return questions;
  }

  function checkSpelling(input, answer) {
    return normSpelling(input) === normSpelling(answer) && normSpelling(answer) !== '';
  }

  function summarize(answers, elapsedMs) {
    const total = answers.length;
    let correct = 0;
    const byType = {};
    for (const a of answers) {
      const bucket = byType[a.type] || (byType[a.type] = { total: 0, correct: 0 });
      bucket.total++;
      if (a.correct) {
        bucket.correct++;
        correct++;
      }
    }
    return {
      total,
      correct,
      accuracy: total ? Math.round((correct / total) * 100) : 0,
      elapsedMs: elapsedMs || 0,
      avgMs: total ? Math.round((elapsedMs || 0) / total) : 0,
      byType,
    };
  }

  const api = {
    TYPE_LABEL,
    setData,
    getPool,
    buildTest,
    checkSpelling,
    summarize,
    normMeaning,
    isSpellable,
    shuffle,
    sample,
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  root.QuizCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
