/**
 * 把「漂流瓶」独立模块打包成一段可内嵌的 HTML（srcdoc 用），
 * 并且把它的数据接口换成走父窗口的桥（父窗口再转发到 src/api/bottles.ts）。
 *
 * 产物：
 *   src/components/hpw/bottles/standalone.html   —— 单文件，含样式 / 彩蛋数据 / app.js / 桥
 *   src/components/hpw/bottles/easterEggs.ts     —— 30 条彩蛋数据（父窗口也要用它判断图鉴与抽取）
 *
 * 用法：node scripts/build-bottle-embed.mjs
 * 源文件：src/components/hpw/bottles/source/{index.html,styles.css,easter-eggs.js,app.js}
 *（从 C:\Users\10564\Desktop\漂流瓶 原样拷入，改动请改源目录再拷回）
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { resolve } from 'node:path'

const root = resolve('.')
const src = (name) => readFileSync(resolve(root, 'src/components/hpw/bottles/source', name), 'utf8')

const shell = src('index.html')
const css = src('styles.css')
const app = src('app.js')
const eggsCode = src('easter-eggs.js')

// 1) 彩蛋数据：独立跑一遍源脚本，导出成 TS
const sandbox = { window: {} }
runInNewContext(eggsCode, sandbox)
const eggs = sandbox.window.EASTER_EGGS
if (!Array.isArray(eggs) || eggs.length !== 30) {
  throw new Error(`彩蛋数量不对：期望 30，实际 ${Array.isArray(eggs) ? eggs.length : '非数组'}`)
}

const eggsTs = `// 由 scripts/build-bottle-embed.mjs 从 src/components/hpw/bottles/source/easter-eggs.js 生成，请勿手改。
export interface EasterEgg {
  id: string
  name: string
  content: string
  hint: string
  icon: string
}

export const EASTER_EGGS: EasterEgg[] = ${JSON.stringify(eggs, null, 2)}
`
writeFileSync(resolve(root, 'src/components/hpw/bottles/easterEggs.ts'), eggsTs, 'utf8')

// 2) 桥：把 window.BottleAPI 换成 postMessage 转发
const bridge = `
(function () {
  'use strict';
  var seq = 0;
  var pending = new Map();

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.__cwBottle !== 'reply') return;
    var task = pending.get(data.id);
    if (!task) return;
    pending.delete(data.id);
    if (data.error) task.reject(new Error(data.error));
    else task.resolve(data.result);
  });

  function call(method, args) {
    return new Promise(function (resolve, reject) {
      var id = ++seq;
      pending.set(id, { resolve: resolve, reject: reject });
      try {
        parent.postMessage({ __cwBottle: 'call', id: id, method: method, args: args || [] }, '*');
      } catch (error) {
        pending.delete(id);
        reject(error);
        return;
      }
      setTimeout(function () {
        if (!pending.has(id)) return;
        pending.delete(id);
        reject(new Error('漂流瓶服务没有响应，请稍后再试'));
      }, 15000);
    });
  }

  window.BottleAPI = {
    config: { mock: false, baseUrl: '', easterEggChance: 0.3 },
    throwBottle: function (content) { return call('throwBottle', [content]); },
    fetchBottle: function () { return call('fetchBottle', []); },
    fetchEasterEggAlbum: function () { return call('fetchEasterEggAlbum', []); }
  };
})();
`

// 3) 组装单文件：去掉外链样式 / 脚本，按顺序内联
let html = shell
  .replace(/\s*<link rel="icon"[^>]*>/i, '')
  .replace(/\s*<link rel="stylesheet" href="styles\.css">/i, `\n  <style>\n${css}\n  </style>`)
  .replace(/\s*<script src="easter-eggs\.js"><\/script>/i, '')
  .replace(/\s*<script src="api\.js"><\/script>/i, `\n  <script>${bridge}</script>`)
  .replace(/\s*<script src="app\.js"><\/script>/i, `\n  <script>\n${app}\n  </script>`)

if (/src="(styles\.css|app\.js|api\.js|easter-eggs\.js)"/.test(html)) {
  throw new Error('还有没内联的外链资源，检查 index.html 里的标签写法')
}

writeFileSync(resolve(root, 'src/components/hpw/bottles/standalone.html'), html, 'utf8')
console.log(JSON.stringify({
  html: 'src/components/hpw/bottles/standalone.html',
  bytes: Buffer.byteLength(html),
  eggs: eggs.length,
}))
