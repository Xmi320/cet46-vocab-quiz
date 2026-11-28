// 生成预览用 HTML(注入自动操作脚本),仅用于截图检查,不参与发布
import { readFileSync, writeFileSync } from 'node:fs';

const html = readFileSync('index.html', 'utf8');

// 预览页直接以目标主题加载(替换 <head> 里的主题脚本),避免浅→深的运行时切换
function withTheme(src, theme) {
  return src.replace(
    /(<title>[\s\S]*?<\/title>\s*)<script>[\s\S]*?<\/script>/,
    (m, head) => `${head}<script>document.documentElement.dataset.theme='${theme}';</script>`
  );
}

const harness = (cfg) => `
<style>
/* 无头浏览器的虚拟时间会冻住动画和过渡,截图时禁用 */
* { transition: none !important; animation: none !important; }
#__dbg { position: fixed; left: 0; right: 0; bottom: 0; background: #000; color: #0f0; font: 12px monospace; padding: 6px; z-index: 9999; word-break: break-all; }
</style>
<script>
(function () {
  var cfg = ${JSON.stringify(cfg)};

  // 先全部打开,再关掉不需要的,避免触发"至少保留一种题型"的保护
  function setTypes(want) {
    var all = Array.prototype.slice.call(document.querySelectorAll('.switch[data-type]'));
    all.forEach(function (el) {
      if (!el.checked) { el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); }
    });
    all.forEach(function (el) {
      var target = want.indexOf(el.dataset.type) >= 0;
      if (el.checked !== target) { el.checked = target; el.dispatchEvent(new Event('change', { bubbles: true })); }
    });
  }

  function findWord(pred) {
    var all = (window.VOCAB.cet4 || []).concat(window.VOCAB.cet6 || []);
    for (var i = 0; i < all.length; i++) if (pred(all[i])) return all[i];
    return null;
  }

  // 依据题面反查出正确答案在选项中的位置
  function correctIndex() {
    var badge = document.getElementById('qBadge').textContent;
    var prompt = document.getElementById('promptMain').textContent;
    var vals = Array.prototype.slice.call(document.querySelectorAll('#options .option .val')).map(function (e) { return e.textContent; });
    var want = null;
    if (badge.indexOf('英') === 0) {
      var w = findWord(function (x) { return x.w === prompt; });
      if (w) want = w.t;
    } else {
      var w2 = findWord(function (x) { return x.t === prompt; });
      if (w2) want = w2.w;
    }
    return want === null ? -1 : vals.indexOf(want);
  }

  function spellAnswer() {
    var prompt = document.getElementById('promptMain').textContent;
    var w = findWord(function (x) { return x.t === prompt; });
    return w ? w.w : '';
  }

  function typeText(input, text) {
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  setTimeout(function () {
    if (cfg.theme) document.documentElement.dataset.theme = cfg.theme;
    if (cfg.timed) {
      var mode = document.querySelector('#modeChips .chip[data-mode="timed"]');
      if (mode) mode.click();
      if (cfg.seconds) {
        var sec = document.querySelector('#cdOptions .chip[data-seconds="' + cfg.seconds + '"]');
        if (sec) sec.click();
      }
    }
    if (cfg.count) {
      var chip = document.querySelector('.chip[data-count="' + cfg.count + '"]');
      if (chip) chip.click();
    }
    if (cfg.types) setTypes(cfg.types);
    if (cfg.start === false) return;
    document.getElementById('startBtn').click();
    if (cfg.debug) {
      var d = document.createElement('div');
      d.id = '__dbg';
      d.textContent = 'types=' + JSON.stringify(cfg.types) + ' checked=' +
        Array.prototype.map.call(document.querySelectorAll('.switch[data-type]'), function (e) { return e.dataset.type + ':' + e.checked; }).join(',') +
        ' badge=' + document.getElementById('qBadge').textContent;
      document.body.appendChild(d);
    }
    if (!cfg.auto) return;

    var timer = setInterval(function () {
      var active = document.querySelector('.screen.active');
      if (!active) return;
      if (active.id === 'screen-result') { clearInterval(timer); return; }
      if (active.id !== 'screen-quiz') return;

      var fb = document.getElementById('feedback');
      var revealed = document.querySelector('#options .option.correct') || !fb.classList.contains('hidden');
      if (revealed) {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        return;
      }

      var opts = document.querySelectorAll('#options .option');
      if (opts.length) {
        var idx = correctIndex();
        var pick = Math.random() < 0.82 && idx >= 0 ? idx : Math.floor(Math.random() * opts.length);
        opts[pick].click();
      } else {
        var word = Math.random() < 0.82 ? spellAnswer() : 'wrongword';
        typeText(document.getElementById('spellInput'), word);
        document.getElementById('checkBtn').click();
      }
    }, 40);
  }, 80);
})();
</script>`;

const pages = {
  'preview-setup.html': { cfg: { theme: 'light', start: false } },
  'preview-setup-dark.html': { cfg: { theme: 'dark', start: false } },
  'preview-cn2en.html': { cfg: { types: ['cn2en'], count: 10, theme: 'light' } },
  'preview-spell.html': { cfg: { types: ['spell'], count: 10, theme: 'dark' } },
  'preview-spell-light.html': { cfg: { types: ['spell'], count: 10, theme: 'light' } },
  'preview-result.html': {
    cfg: { types: ['cn2en', 'en2cn', 'spell'], count: 10, auto: true, theme: 'light' },
  },
  'preview-mobile.html': { cfg: { count: 10, theme: 'dark' } },
  'preview-timed-mode.html': { cfg: { timed: true, seconds: 7, count: 10, theme: 'dark' } },
  'preview-mobile-setup.html': { cfg: { count: 10, theme: 'light', start: false } },
  'preview-debug.html': { cfg: { types: ['cn2en'], count: 10, debug: true, theme: 'dark' } },
};

for (const [name, { cfg }] of Object.entries(pages)) {
  const themed = withTheme(html, cfg.theme || 'dark');
  writeFileSync(name, themed.replace('</body>', harness(cfg) + '\n</body>'), 'utf8');
}

// 单文件版(内联了全部资源)也跑一遍,确认打包没破坏任何东西
try {
  const bundleSrc = readFileSync('英语单词测验.html', 'utf8');
  const bcfg = { types: ['en2cn'], count: 10, theme: 'dark' };
  writeFileSync(
    'preview-bundle.html',
    withTheme(bundleSrc, 'dark').replace('</body>', harness(bcfg) + '\n</body>'),
    'utf8'
  );
  console.log('preview pages written (incl. bundle).');
} catch (e) {
  console.log('跳过单文件预览:', e.message);
}
console.log('preview pages written:', Object.keys(pages).join(', '));
