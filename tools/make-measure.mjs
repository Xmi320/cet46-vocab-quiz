// 生成布局测量页:加载 index.html 后量出关键元素尺寸,并把结果写进 <pre>
import { readFileSync, writeFileSync } from 'node:fs';

const html = readFileSync('index.html', 'utf8');

const harness = `
<style>
* { transition: none !important; animation: none !important; }
pre { font: 13px/1.5 Consolas, monospace; white-space: pre-wrap; word-break: break-all; }
</style>
<script>
setTimeout(function () {
  function rect(sel) {
    var el = document.querySelector(sel);
    if (!el) return null;
    var r = el.getBoundingClientRect();
    return { x: Math.round(r.x), w: Math.round(r.width), h: Math.round(r.height) };
  }
  var setup = {
    innerWidth: innerWidth,
    docScrollWidth: document.documentElement.scrollWidth,
    cards: Array.prototype.map.call(document.querySelectorAll('.level-btn'), function (b) {
      var r = b.getBoundingClientRect();
      return { w: Math.round(r.width), text: b.innerText.replace(/\\s+/g, ' ').trim() };
    }),
    grid: rect('.level-grid'),
    startBtn: rect('#startBtn'),
    overflow: document.documentElement.scrollWidth > innerWidth
  };

  var chip = document.querySelector('.chip[data-count="10"]');
  if (chip) chip.click();
  document.getElementById('startBtn').click();

  setTimeout(function () {
    var bad = [];
    Array.prototype.forEach.call(document.querySelectorAll('.question-card *'), function (el) {
      if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2) bad.push(el.className || el.tagName);
    });
    var quiz = {
      docScrollWidth: document.documentElement.scrollWidth,
      innerWidth: innerWidth,
      overflow: document.documentElement.scrollWidth > innerWidth,
      hud: rect('.hud'),
      card: rect('#questionCard'),
      prompt: (document.querySelector('#promptMain') || {}).textContent + '',
      badge: (document.querySelector('#qBadge') || {}).textContent + '',
      overflowingChildren: bad.slice(0, 6)
    };
    document.body.innerHTML = '<pre>' + JSON.stringify({ setup: setup, quiz: quiz }, null, 1) + '</pre>';
  }, 500);
}, 200);
</script>`;

writeFileSync('preview-measure.html', html.replace('</body>', harness + '</body>'), 'utf8');
console.log('preview-measure.html written');
