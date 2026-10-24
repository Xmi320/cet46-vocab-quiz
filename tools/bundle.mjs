// 把 index.html + css + js 打成一个可双击运行的单文件
import { readFileSync, writeFileSync } from 'node:fs';

const read = (p) => readFileSync(p, 'utf8');
const html = read('index.html');
const css = read('style.css');

const inlined = html
  .replace(
    /<link rel="stylesheet" href="style\.css">/,
    () => `<style>\n${css}\n</style>`
  )
  .replace(
    /<script src="vocab-data\.js"><\/script>/,
    () => `<script>\n${read('vocab-data.js')}\n</script>`
  )
  .replace(
    /<script src="quiz-core\.js"><\/script>/,
    () => `<script>\n${read('quiz-core.js')}\n</script>`
  )
  .replace(
    /<script src="app\.js"><\/script>/,
    () => `<script>\n${read('app.js')}\n</script>`
  );

if (/src="(vocab-data|quiz-core|app)\.js"|href="style\.css"/.test(inlined)) {
  console.error('打包失败:仍有外部引用');
  process.exit(1);
}

const out = '四六级单词测验.html';
writeFileSync(out, inlined, 'utf8');
console.log(`已生成 ${out} · ${(Buffer.byteLength(inlined) / 1024).toFixed(0)} KB`);
