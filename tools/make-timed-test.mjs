// 限时模式端到端测试:强制倒计时归零,验证"超时判错 → 自动跳题 → 结果页"链路
import { readFileSync, writeFileSync } from 'node:fs';

const html = readFileSync('index.html', 'utf8');
// 仅测试用:把内部状态挂到 window,便于强制触发超时
const appSrc = readFileSync('app.js', 'utf8').replace('  const S = {', '  const S = window.__S = {');

const harness = `
<style>* { transition: none !important; animation: none !important; } pre { font: 13px monospace; }</style>
<script>
window.__err = null;
window.addEventListener('error', function (e) { window.__err = String(e.message); });

setTimeout(function () {
  function dump(extra) {
    var S = window.__S || {};
    var active = document.querySelector('.screen.active');
    var out = {
      state: {
        screen: active ? active.id : 'none',
        timed: S.timed,
        seconds: S.seconds,
        idx: S.idx,
        answers: (S.answers || []).length,
        revealed: S.revealed,
        questions: (S.questions || []).length,
        error: window.__err
      },
      result: {
        accuracy: (document.getElementById('accText') || {}).textContent,
        correct: (document.getElementById('statCorrect') || {}).textContent,
        sub: (document.getElementById('resSub') || {}).textContent,
        wrongCount: (document.getElementById('wrongCount') || {}).textContent,
        firstWrongItem: (document.querySelector('.wrong-item') || {}).textContent
      },
      flags: {
        sawSpellQuestion: extra.sawSpell,
        sawCountdown: extra.sawCountdown,
        forcedExpiries: extra.forced,
        spellSwitchDisabled: document.querySelector('.switch[data-type="spell"]').disabled
      }
    };
    var el = document.createElement('pre');
    el.id = 'out';
    el.textContent = JSON.stringify(out, null, 1);
    document.body.innerHTML = '';
    document.body.appendChild(el);
  }

  try {
    document.querySelector('#modeChips .chip[data-mode="timed"]').click();
    document.querySelector('#cdOptions .chip[data-seconds="5"]').click();
    document.querySelector('.chip[data-count="10"]').click();
    document.getElementById('startBtn').click();
  } catch (e) {
    window.__err = 'setup: ' + e.message;
  }

  var flags = { sawSpell: false, sawCountdown: false, forced: 0 };
  var steps = 0;

  var t = setInterval(function () {
    steps++;
    var active = document.querySelector('.screen.active');
    if (!active) return;

    var badge = document.getElementById('qBadge');
    if (badge && badge.textContent.indexOf('拼写') >= 0) flags.sawSpell = true;
    var cd = document.getElementById('cdRow');
    if (cd && !cd.classList.contains('hidden')) flags.sawCountdown = true;

    if (active.id === 'screen-result') {
      clearInterval(t);
      dump(flags);
      return;
    }
    if (active.id !== 'screen-quiz') {
      if (steps > 300) { clearInterval(t); dump(flags); }
      return;
    }

    var revealed = document.querySelector('#options .option.correct');
    if (!revealed && window.__S && window.__S.cdEnd) {
      window.__S.cdEnd = performance.now() - 1;
      flags.forced++;
    }
    if (steps > 900) { clearInterval(t); dump(flags); }
  }, 30);
}, 400);
</script>`;

const withInlineApp = html.replace(
  '<script src="app.js"></script>',
  () => `<script>\n${appSrc}\n</script>`
);
writeFileSync('preview-timed.html', withInlineApp.replace('</body>', () => harness + '</body>'), 'utf8');
console.log('preview-timed.html written');
