// 验证:判分后点击屏幕任意位置可以进入下一题(选择题 + 拼写)
import { readFileSync, writeFileSync } from 'node:fs';

const html = readFileSync('index.html', 'utf8');

const harness = `
<style>* { transition: none !important; animation: none !important; }</style>
<script>
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
function setTypes(want) {
  var all = Array.prototype.slice.call(document.querySelectorAll('.switch[data-type]'));
  all.forEach(function (el) {
    if (!el.checked) { el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); }
  });
  all.forEach(function (el) {
    var t = want.indexOf(el.dataset.type) >= 0;
    if (el.checked !== t) { el.checked = t; el.dispatchEvent(new Event('change', { bubbles: true })); }
  });
}
function counter() {
  var el = document.getElementById('qCounter');
  return el ? el.textContent.trim() : '';
}
function activeScreen() {
  var a = document.querySelector('.screen.active');
  return a ? a.id : 'none';
}
function fillOut(obj) {
  var pre = document.createElement('pre');
  pre.id = 'out';
  pre.textContent = JSON.stringify(obj, null, 1);
  document.body.innerHTML = '';
  document.body.appendChild(pre);
}

(async function () {
  var out = {};
  try {
    await sleep(300);

    // 场景 1:选择题
    document.querySelector('.chip[data-count="10"]').click();
    setTypes(['cn2en']);
    document.getElementById('startBtn').click();
    await sleep(300);

    var before1 = counter();
    document.querySelectorAll('#options .option')[0].click();
    await sleep(600);
    var screenAfterAnswer = activeScreen();
    document.getElementById('questionCard').click();
    await sleep(250);
    out.mcq = {
      counterBefore: before1,
      screenAfterAnswer: screenAfterAnswer,
      counterAfterTap: counter(),
      advanced: counter() !== before1
    };

    // 场景 2:拼写(判错后点屏幕应该进入下一题)
    var quit = document.getElementById('quitBtn');
    quit.click();
    await sleep(100);
    quit.click();
    await sleep(300);
    out.backToSetup = activeScreen();

    setTypes(['spell']);
    document.getElementById('startBtn').click();
    await sleep(300);

    var badge = (document.getElementById('qBadge') || {}).textContent;
    var before2 = counter();
    var input = document.getElementById('spellInput');
    input.value = 'zzzz';
    document.getElementById('checkBtn').click();
    await sleep(700);
    var fbVisible = !document.getElementById('feedback').classList.contains('hidden');
    var screenAfterAnswer2 = activeScreen();
    document.getElementById('questionCard').click();
    await sleep(250);

    out.spell = {
      badge: badge,
      feedbackShown: fbVisible,
      screenAfterAnswer: screenAfterAnswer2,
      counterBefore: before2,
      counterAfterTap: counter(),
      advanced: counter() !== before2
    };

    fillOut(out);
  } catch (err) {
    fillOut({ error: String((err && err.stack) || err), partial: out });
  }
})();
</script>`;

writeFileSync('preview-tap.html', html.replace('</body>', () => harness + '</body>'), 'utf8');
console.log('preview-tap.html written');
