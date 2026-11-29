/* 界面逻辑 */
(function () {
  'use strict';

  const C = window.QuizCore;
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const LEVELS = {
    cet4: { name: '四级', full: 'CET-4' },
    cet6: { name: '六级', full: 'CET-6' },
    ielts: { name: '雅思', full: 'IELTS' },
  };
  const TYPE_ORDER = ['cn2en', 'en2cn', 'spell'];
  const KEY_SETTINGS = 'vocabQuiz.settings.v1';
  const KEY_HISTORY = 'vocabQuiz.history.v1';
  const KEY_THEME = 'vocabQuiz.theme.v1';

  if (!window.VOCAB) {
    document.body.innerHTML = '<p style="padding:40px;text-align:center">词库加载失败：找不到 vocab-data.js</p>';
    return;
  }
  C.setData(window.VOCAB);

  const S = {
    level: 'cet4',
    count: 20,
    customCount: false,
    types: ['cn2en', 'en2cn', 'spell'],
    timed: false,
    seconds: 7,
    prevTypes: null,
    questions: [],
    idx: 0,
    answers: [],
    revealed: false,
    revealedAt: 0,
    startedAt: 0,
    timerId: null,
    advanceTimer: null,
    cdTimer: null,
    cdEnd: 0,
  };

  /* ---------------- 工具 ---------------- */
  const fmtTime = (ms) => {
    const total = Math.floor(ms / 1000);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 1900);
  }

  function show(id) {
    $$('.screen').forEach((s) => s.classList.remove('active'));
    $('#screen-' + id).classList.add('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------------- 本地存储 ---------------- */
  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function saveJSON(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) { /* 隐私模式下忽略 */ }
  }

  function loadSettings() {
    const s = loadJSON(KEY_SETTINGS, null);
    if (!s) return;
    if (LEVELS[s.level]) S.level = s.level;
    if (Number.isFinite(s.count)) {
      S.count = clamp(Math.round(s.count), 5, 100);
      S.customCount = ![10, 20, 30, 50].includes(S.count) || !!s.customCount;
    }
    if (Array.isArray(s.types)) {
      const t = s.types.filter((x) => TYPE_ORDER.includes(x));
      if (t.length) S.types = t;
    }
    if (s.timed) {
      S.timed = true;
      S.prevTypes = S.types.slice();
      S.types = S.types.filter((t) => t !== 'spell');
      if (!S.types.length) S.types = ['cn2en', 'en2cn'];
    }
    if ([5, 7, 10].includes(s.seconds)) S.seconds = s.seconds;
  }
  function saveSettings() {
    saveJSON(KEY_SETTINGS, {
      level: S.level,
      count: S.count,
      customCount: S.customCount,
      // 限时模式下 S.types 不含拼写,这里保存用户完整的题型偏好
      types: S.timed && S.prevTypes ? S.prevTypes : S.types,
      timed: S.timed,
      seconds: S.seconds,
    });
  }
  function loadHistory() {
    const h = loadJSON(KEY_HISTORY, []);
    return Array.isArray(h) ? h : [];
  }
  function saveHistory(stats) {
    const h = loadHistory();
    h.push({
      ts: Date.now(),
      level: S.level,
      total: stats.total,
      correct: stats.correct,
      ms: stats.elapsedMs,
    });
    saveJSON(KEY_HISTORY, h.slice(-40));
  }

  /* ---------------- 主题 ---------------- */
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(KEY_THEME, theme); } catch (e) {}
  }
  function initTheme() {
    let saved = null;
    try { saved = localStorage.getItem(KEY_THEME); } catch (e) {}
    const prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
    applyTheme(saved || (prefersLight ? 'light' : 'dark'));
  }

  /* ---------------- 设置页 ---------------- */
  function renderLevels() {
    $$('.level-btn').forEach((b) => b.classList.toggle('active', b.dataset.level === S.level));
    const pool = C.getPool(S.level);
    $('#poolNote').textContent = `${LEVELS[S.level].name}词库 · 共 ${pool.all.length} 词`;
    Object.keys(LEVELS).forEach((lv) => {
      const el = $('#count' + lv.charAt(0).toUpperCase() + lv.slice(1));
      if (el) el.textContent = `${C.getPool(lv).all.length} 词`;
    });
  }

  function renderCountChips() {
    $$('#countChips .chip[data-count]').forEach((chip) => {
      chip.classList.toggle('active', !S.customCount && Number(chip.dataset.count) === S.count);
    });
    const custom = $('#customCount');
    custom.value = S.customCount ? String(S.count) : '';
    custom.closest('.chip').classList.toggle('active', S.customCount);
  }

  function renderTypes() {
    $$('.switch[data-type]').forEach((el) => {
      el.checked = S.types.includes(el.dataset.type);
    });
  }

  function renderMode() {
    $$('#modeChips .chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.mode === (S.timed ? 'timed' : 'normal'));
    });
    $('#cdOptions').classList.toggle('hidden', !S.timed);
    $$('#cdOptions .chip').forEach((c) => {
      c.classList.toggle('active', Number(c.dataset.seconds) === S.seconds);
    });
    const spell = document.querySelector('.switch[data-type="spell"]');
    if (spell) {
      spell.disabled = S.timed;
      spell.closest('.type-row').classList.toggle('disabled', S.timed);
    }
  }

  function setMode(timed) {
    if (timed === S.timed) return;
    if (timed) {
      S.prevTypes = S.types.slice();
      S.types = S.types.filter((t) => t !== 'spell');
      if (!S.types.length) S.types = ['cn2en', 'en2cn'];
      S.timed = true;
    } else {
      S.timed = false;
      if (S.prevTypes && S.prevTypes.length) S.types = S.prevTypes.slice();
    }
    renderMode();
    renderTypes();
    saveSettings();
  }

  function renderHistory() {
    const line = $('#historyLine');
    const hist = loadHistory();
    if (!hist.length) {
      line.textContent = '还没有练习记录，先来一套试试 ↙';
      return;
    }
    const last = hist[hist.length - 1];
    const lastPct = last.total ? Math.round((last.correct / last.total) * 100) : 0;
    const totalQ = hist.reduce((sum, h) => sum + h.total, 0);
    const best = hist.reduce(
      (mx, h) => Math.max(mx, h.total ? Math.round((h.correct / h.total) * 100) : 0),
      0
    );
    line.innerHTML =
      `上次：${LEVELS[last.level] ? LEVELS[last.level].name : ''} ${last.total} 题 · <b>${lastPct}%</b> · ${fmtTime(last.ms)}` +
      `　·　累计 ${totalQ} 题 · 最佳 <b>${best}%</b>`;
  }

  /* ---------------- 出题/答题 ---------------- */
  function correctCount() {
    return S.answers.filter((a) => a.correct).length;
  }

  function startTest(fixedWords) {
    if (!S.types.length) {
      toast('请至少选择一种题型');
      return;
    }
    const count = fixedWords && fixedWords.length ? fixedWords.length : S.count;
    let types = S.types.slice();
    if (S.timed) {
      types = types.filter((t) => t !== 'spell');
      if (!types.length) types = ['cn2en', 'en2cn'];
    }
    const questions = C.buildTest({
      level: S.level,
      count: count,
      types: types,
      fixedWords: fixedWords || null,
    });
    if (!questions.length) {
      toast('词库为空，无法出题');
      return;
    }
    S.questions = questions;
    S.idx = 0;
    S.answers = [];
    S.revealed = false;
    S.startedAt = performance.now();
    clearTimeout(S.advanceTimer);
    stopCountdown();
    show('quiz');
    startTimer();
    renderQuestion();
  }

  function startTimer() {
    stopTimer();
    const tick = () => {
      $('#timer').textContent = fmtTime(performance.now() - S.startedAt);
    };
    tick();
    S.timerId = setInterval(tick, 250);
  }
  function stopTimer() {
    if (S.timerId) clearInterval(S.timerId);
    S.timerId = null;
  }

  function updateScore() {
    $('#scorePill').textContent = `✓ ${correctCount()}`;
  }

  function renderQuestion() {
    const q = S.questions[S.idx];
    if (!q) return;
    S.revealed = false;
    clearTimeout(S.advanceTimer);
    S.advanceTimer = null;
    stopCountdown();

    $('#qCounter').textContent = `${S.idx + 1} / ${S.questions.length}`;
    $('#progressFill').style.width = `${(S.idx / S.questions.length) * 100}%`;
    $('#qBadge').textContent = q.label;
    updateScore();

    const main = $('#promptMain');
    const sub = $('#promptSub');
    const options = $('#options');
    const spellArea = $('#spellArea');
    const feedback = $('#feedback');

    main.className = 'prompt';
    sub.className = 'phonetic';
    options.innerHTML = '';
    options.classList.remove('hidden', 'locked');
    spellArea.classList.add('hidden');
    feedback.className = 'feedback hidden';
    feedback.innerHTML = '';

    if (q.type === 'cn2en') {
      main.textContent = q.word.t;
      sub.textContent = '选出对应的英文单词';
      buildOptions(q);
      $('#hintLine').textContent = '按 1–5 选择答案';
    } else if (q.type === 'en2cn') {
      main.textContent = q.word.w;
      main.classList.add('latin', 'word');
      sub.textContent = q.word.p || '';
      buildOptions(q);
      $('#hintLine').textContent = '按 1–5 选择答案';
    } else {
      main.textContent = q.word.t;
      sub.textContent = q.word.p || '（该词暂无音标）';
      sub.classList.add('big');
      options.classList.add('hidden');
      spellArea.classList.remove('hidden');
      $('#hintLine').textContent = '输入单词后按 Enter 提交';
      const input = $('#spellInput');
      input.value = '';
      input.disabled = false;
      $('#checkBtn').disabled = false;
      $('#giveUpBtn').disabled = false;
      setTimeout(() => input.focus({ preventScroll: true }), 30);
    }

    const card = $('#questionCard');
    card.style.animation = 'none';
    void card.offsetWidth;
    card.style.animation = '';

    if (S.timed && (q.type === 'cn2en' || q.type === 'en2cn')) {
      startCountdown();
    } else {
      stopCountdown();
      $('#cdRow').classList.add('hidden');
    }
  }

  function buildOptions(q) {
    const keys = ['A', 'B', 'C', 'D', 'E'];
    const wrap = $('#options');
    q.options.forEach((text, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option';
      const k = document.createElement('span');
      k.className = 'key';
      k.textContent = keys[i];
      const v = document.createElement('span');
      v.className = 'val' + (q.engOptions ? ' eng' : '');
      v.textContent = text;
      btn.append(k, v);
      btn.addEventListener('click', () => answerMCQ(i));
      wrap.appendChild(btn);
    });
  }

  function answerMCQ(i) {
    if (S.revealed) return;
    const q = S.questions[S.idx];
    S.revealed = true;
    S.revealedAt = performance.now();
    stopCountdown();
    const correct = i === q.answerIndex;
    $$('#options .option').forEach((btn, idx) => {
      btn.classList.add('locked');
      if (idx === q.answerIndex) btn.classList.add('correct');
      else if (idx === i) btn.classList.add('wrong');
      else btn.classList.add('dim');
    });
    $('#options').classList.add('locked');
    S.answers.push({ type: q.type, word: q.word, given: q.options[i], correct });
    updateScore();
    $('#hintLine').textContent = '点击任意位置或按 Enter 继续';
    scheduleAdvance(correct ? 900 : 1800);
  }

  function submitSpelling(giveUp) {
    if (S.revealed) return;
    const q = S.questions[S.idx];
    const input = $('#spellInput');
    const value = giveUp ? '' : input.value;
    const correct = !giveUp && C.checkSpelling(value, q.word.w);
    S.revealed = true;
    S.revealedAt = performance.now();

    input.disabled = true;
    $('#checkBtn').disabled = true;
    $('#giveUpBtn').disabled = true;

    const fb = $('#feedback');
    fb.className = 'feedback ' + (correct ? 'ok' : 'bad');
    fb.innerHTML = '';
    const title = document.createElement('div');
    title.className = 'fb-title';
    title.textContent = correct ? '✓ 拼写正确' : giveUp ? '已跳过' : '✗ 拼写有误';
    const ans = document.createElement('div');
    ans.className = 'ans';
    ans.textContent = q.word.w;
    if (q.word.p) {
      const ph = document.createElement('small');
      ph.textContent = q.word.p;
      ans.appendChild(ph);
    }
    const mean = document.createElement('div');
    mean.className = 'sub';
    mean.textContent = q.word.t;
    fb.append(title, ans, mean);
    fb.classList.remove('hidden');

    const given = giveUp ? '（未作答）' : (String(value || '').trim() || '（未作答）');
    S.answers.push({ type: 'spell', word: q.word, given, correct });
    updateScore();
    $('#hintLine').textContent = '点击任意位置或按 Enter 继续';
  }

  function scheduleAdvance(ms) {
    clearTimeout(S.advanceTimer);
    S.advanceTimer = setTimeout(() => {
      S.advanceTimer = null;
      nextQuestion();
    }, ms);
  }

  /* ---- 限时模式 ---- */
  function startCountdown() {
    stopCountdown();
    const total = S.seconds * 1000;
    S.cdEnd = performance.now() + total;
    const row = $('#cdRow');
    const fill = $('#cdFill');
    const num = $('#cdNum');
    row.classList.remove('hidden', 'danger');
    const tick = () => {
      const left = Math.max(0, S.cdEnd - performance.now());
      fill.style.width = ((left / total) * 100).toFixed(1) + '%';
      num.textContent = (left / 1000).toFixed(1) + 's';
      row.classList.toggle('danger', left <= 2000);
      if (left <= 0) {
        stopCountdown();
        timeUp();
      }
    };
    tick();
    S.cdTimer = setInterval(tick, 100);
  }

  function stopCountdown() {
    if (S.cdTimer) clearInterval(S.cdTimer);
    S.cdTimer = null;
  }

  function timeUp() {
    if (S.revealed) return;
    const q = S.questions[S.idx];
    if (!q) return;
    S.revealed = true;
    S.revealedAt = performance.now();
    S.answers.push({ type: q.type, word: q.word, given: '（超时）', correct: false });
    $$('#options .option').forEach((btn, idx) => {
      btn.classList.add('locked');
      if (idx === q.answerIndex) btn.classList.add('correct');
      else btn.classList.add('dim');
    });
    $('#options').classList.add('locked');
    updateScore();
    $('#hintLine').textContent = '⏱ 超时，点击任意位置或按 Enter 继续';
    toast('超时了');
    scheduleAdvance(1500);
  }

  function nextQuestion() {
    stopCountdown();
    if (S.advanceTimer) {
      clearTimeout(S.advanceTimer);
      S.advanceTimer = null;
    }
    if (!S.revealed) return;
    if (S.idx + 1 >= S.questions.length) {
      finish();
      return;
    }
    S.idx++;
    renderQuestion();
  }

  function finish() {
    stopTimer();
    stopCountdown();
    const elapsedMs = performance.now() - S.startedAt;
    $('#progressFill').style.width = '100%';
    const stats = C.summarize(S.answers, elapsedMs);
    saveHistory(stats);
    renderResult(stats);
    show('result');
  }

  /* ---------------- 结果页 ---------------- */
  function renderResult(stats) {
    const pct = stats.accuracy;
    $('#accText').textContent = pct + '%';
    const ring = $('#ring');
    ring.style.setProperty('--p', pct);
    const color = pct >= 90 ? '#38c172' : pct >= 70 ? '#6d7cf6' : pct >= 50 ? '#f0b429' : '#ef5b5b';
    ring.style.setProperty('--ring-color', color);

    const titles = pct >= 90 ? '太强了 🎉' : pct >= 70 ? '不错，继续保持' : pct >= 50 ? '还需巩固' : '从头再来一轮';
    $('#resTitle').textContent = titles;
    $('#resSub').textContent =
      `${LEVELS[S.level].name}词库 · ${stats.total} 题` + (S.timed ? ` · 限时 ${S.seconds}s/题` : '');
    $('#statCorrect').textContent = `${stats.correct}/${stats.total}`;
    $('#statTime').textContent = fmtTime(stats.elapsedMs);
    $('#statAvg').textContent = (stats.avgMs / 1000).toFixed(1) + 's';

    const list = $('#breakdownList');
    list.innerHTML = '';
    TYPE_ORDER.forEach((type) => {
      const b = stats.byType[type];
      if (!b) return;
      const p = Math.round((b.correct / b.total) * 100);
      const row = document.createElement('div');
      row.className = 'bar-row';
      const top = document.createElement('div');
      top.className = 'bar-top';
      const name = document.createElement('span');
      name.textContent = C.TYPE_LABEL[type];
      const val = document.createElement('span');
      val.textContent = `${b.correct}/${b.total} · ${p}%`;
      top.append(name, val);
      const track = document.createElement('div');
      track.className = 'bar-track';
      const fill = document.createElement('div');
      fill.className = 'bar-fill';
      fill.style.width = p + '%';
      track.appendChild(fill);
      row.append(top, track);
      list.appendChild(row);
    });

    const wrongs = S.answers.filter((a) => !a.correct);
    const panel = $('#wrongPanel');
    const wrongList = $('#wrongList');
    wrongList.innerHTML = '';
    if (wrongs.length) {
      panel.classList.remove('hidden');
      $('#wrongCount').textContent = `${wrongs.length} 题`;
      wrongs.forEach((a) => {
        wrongList.appendChild(buildWrongItem(a));
      });
    } else {
      panel.classList.add('hidden');
    }
    $('#retryWrongBtn').disabled = wrongs.length === 0;
  }

  function buildWrongItem(answer) {
    const w = answer.word;
    const item = document.createElement('div');
    item.className = 'wrong-item';

    const head = document.createElement('div');
    head.className = 'w-head';
    const word = document.createElement('span');
    word.className = 'w-word';
    word.textContent = w.w;
    head.appendChild(word);
    if (w.p) {
      const ph = document.createElement('span');
      ph.className = 'w-phone';
      ph.textContent = w.p;
      head.appendChild(ph);
    }
    const tag = document.createElement('span');
    tag.className = 'w-type';
    tag.textContent = C.TYPE_LABEL[answer.type];
    head.appendChild(tag);

    const mean = document.createElement('div');
    mean.className = 'w-mean';
    mean.textContent = w.t;

    const given = document.createElement('div');
    given.className = 'w-given';
    given.textContent = '你的答案：' + (answer.given || '（未作答）');

    item.append(head, mean, given);
    return item;
  }

  /* ---------------- 事件绑定 ---------------- */
  function bindEvents() {
    $$('.level-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        S.level = btn.dataset.level;
        renderLevels();
        saveSettings();
      });
    });

    $$('#countChips .chip[data-count]').forEach((chip) => {
      chip.addEventListener('click', () => {
        S.count = Number(chip.dataset.count);
        S.customCount = false;
        renderCountChips();
        saveSettings();
      });
    });

    const custom = $('#customCount');
    custom.addEventListener('input', () => {
      const raw = custom.value.trim();
      if (!raw) return;
      const n = Number(raw);
      if (!Number.isFinite(n)) return;
      S.count = clamp(Math.round(n), 5, 100);
      S.customCount = true;
      $$('#countChips .chip[data-count]').forEach((c) => c.classList.remove('active'));
      custom.closest('.chip').classList.add('active');
      saveSettings();
    });
    custom.addEventListener('blur', () => {
      if (S.customCount) custom.value = String(S.count);
      else custom.value = '';
    });

    $$('.switch[data-type]').forEach((el) => {
      el.addEventListener('change', () => {
        const type = el.dataset.type;
        if (el.checked) {
          if (!S.types.includes(type)) S.types.push(type);
        } else {
          if (S.types.length === 1) {
            el.checked = true;
            toast('至少要保留一种题型');
            return;
          }
          S.types = S.types.filter((t) => t !== type);
        }
        S.types = TYPE_ORDER.filter((t) => S.types.includes(t));
        saveSettings();
      });
    });

    $$('#modeChips .chip').forEach((chip) => {
      chip.addEventListener('click', () => setMode(chip.dataset.mode === 'timed'));
    });

    $$('#cdOptions .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        S.seconds = Number(chip.dataset.seconds);
        renderMode();
        saveSettings();
      });
    });

    $('#startBtn').addEventListener('click', () => startTest(null));

    $('#quitBtn').addEventListener('click', handleQuit);
    $('#checkBtn').addEventListener('click', () => submitSpelling(false));
    $('#giveUpBtn').addEventListener('click', () => submitSpelling(true));

    $('#againBtn').addEventListener('click', () => startTest(null));
    $('#backBtn').addEventListener('click', () => {
      renderHistory();
      show('setup');
    });
    $('#retryWrongBtn').addEventListener('click', () => {
      const words = [];
      const seen = new Set();
      S.answers
        .filter((a) => !a.correct)
        .forEach((a) => {
          const key = a.word.w.toLowerCase();
          if (seen.has(key)) return;
          seen.add(key);
          words.push(a.word);
        });
      if (!words.length) {
        toast('这次没有错题，很棒！');
        return;
      }
      startTest(words);
    });

    $('#themeBtn').addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
      applyTheme(next);
    });

    document.addEventListener('keydown', handleKeydown);

    // 手机上没法按 Enter:判分后点击屏幕任意位置进入下一题
    $('#screen-quiz').addEventListener('click', (e) => {
      if (!S.revealed) return;
      // 刚判分的那一下点击(选选项/点检查)不要立刻跳过反馈
      if (performance.now() - S.revealedAt < 350) return;
      if (e.target.closest('#quitBtn')) return;
      nextQuestion();
    });
  }

  let quitArmed = false;
  let quitTimer = null;
  function handleQuit() {
    const btn = $('#quitBtn');
    if (!quitArmed) {
      quitArmed = true;
      btn.textContent = '确认';
      btn.title = '再点一次退出测验';
      clearTimeout(quitTimer);
      quitTimer = setTimeout(() => {
        quitArmed = false;
        btn.textContent = '✕';
        btn.title = '退出测验';
      }, 2800);
      return;
    }
    quitArmed = false;
    clearTimeout(quitTimer);
    btn.textContent = '✕';
    btn.title = '退出测验';
    stopTimer();
    clearTimeout(S.advanceTimer);
    S.advanceTimer = null;
    stopCountdown();
    show('setup');
    renderHistory();
    toast('已退出本次测验');
  }

  function handleKeydown(e) {
    const screen = document.querySelector('.screen.active');
    if (!screen || screen.id !== 'screen-quiz') return;
    const q = S.questions[S.idx];
    if (!q) return;

    if (e.key === 'Enter') {
      if (S.revealed) {
        e.preventDefault();
        nextQuestion();
      } else if (q.type === 'spell') {
        e.preventDefault();
        submitSpelling(false);
      }
      return;
    }

    if (q.type === 'spell' || S.revealed) return;
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= 5 && q.options && q.options[n - 1] !== undefined) {
      e.preventDefault();
      answerMCQ(n - 1);
    }
  }

  /* ---------------- 启动 ---------------- */
  loadSettings();
  initTheme();
  renderLevels();
  renderCountChips();
  renderTypes();
  renderMode();
  renderHistory();
  bindEvents();
})();
