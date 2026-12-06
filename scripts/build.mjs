// 按项目名构建：node scripts/build.mjs 001
// 只做三件事：校验入口、调用 webpack、打印产物路径与体积。

import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import webpack from 'webpack';
import configFactory from '../webpack.config.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const project = (process.argv[2] || 'koi').replace(/[^a-zA-Z0-9_-]/g, '');
if (!project) {
  console.error('[build] 用法：node scripts/build.mjs <项目名>');
  process.exit(1);
}

const projectDir = path.join(ROOT, 'src', project);
const entry = ['index.tsx', 'index.ts'].map((name) => path.join(projectDir, name)).find((p) => fs.existsSync(p));
if (!fs.existsSync(path.join(projectDir, 'index.html')) || !entry) {
  console.error(`[build] 找不到项目 ${project} 的入口。`);
  console.error(`        需要：src/${project}/index.html 和 src/${project}/index.ts(x)`);
  process.exit(1);
}

const config = configFactory({ project }, { mode: 'production' });
webpack(config, (err, stats) => {
  if (err) {
    console.error('[build] webpack 启动失败：', err);
    process.exit(1);
  }
  if (!stats) {
    console.error('[build] webpack 没有返回统计信息');
    process.exit(1);
  }
  if (stats.hasErrors()) {
    console.error(stats.toString({ colors: true, modules: false, children: false }));
    process.exit(1);
  }

  const info = stats.toJson({ all: false, assets: true, errors: true, warnings: true });
  const outDir = path.join(ROOT, 'dist', project);
  const output = path.join(outDir, 'index.html');
  let html = fs.readFileSync(output, 'utf8');
  let inlined = false;

  // CSS 外链 → <style>。用回调函数避免 replace 把源码中的 $& 等特殊序列误替换。
  const cssTag = /<link[^>]*href="index\.css"[^>]*>/i;
  if (cssTag.test(html)) {
    const cssPath = path.join(outDir, 'index.css');
    if (fs.existsSync(cssPath)) {
      const css = fs.readFileSync(cssPath, 'utf8');
      html = html.replace(cssTag, () => `<style>\n${css}\n</style>`);
      inlined = true;
    }
  }

  // JS 外链 → 内联 module script（回调替换防止 React 源码中的 "$&/" 被展开成 <script> 标签）。
  const jsTag = /<script[^>]*src="index\.js"[^>]*><\/script>/i;
  if (jsTag.test(html)) {
    const jsPath = path.join(outDir, 'index.js');
    if (fs.existsSync(jsPath)) {
      const js = fs.readFileSync(jsPath, 'utf8').replace(/<\/script/gi, '<\\/script');
      html = html.replace(jsTag, () => `<script type="module">\n${js}\n</script>`);
      inlined = true;
    }
  }

  if (inlined) {
    fs.writeFileSync(output, html, 'utf8');
    for (const name of ['index.css', 'index.js', 'index.js.LICENSE.txt']) {
      const p = path.join(outDir, name);
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
  }

  const htmlAsset = info.assets?.find((a) => a.name === 'index.html');
  console.log(`[build] ${project} 构建完成`);
  console.log(`[build] 产物：${output}`);
  console.log(`[build] 体积：${fs.statSync(output).size} bytes`);
  if (inlined) console.log('[build] 已内联 CSS/JS，目录内只保留 index.html');
  if (htmlAsset && info.assets?.length > 1) {
    const extras = info.assets.filter((a) => a.name !== 'index.html').map((a) => a.name);
    if (extras.length) console.log(`[build] 已清理外链资源：${extras.join(', ')}`);
  }
  if (info.warnings?.length) {
    console.warn(stats.toString({ colors: true, modules: false, children: false, warnings: true }));
  }
});
