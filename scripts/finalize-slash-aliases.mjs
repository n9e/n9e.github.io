/**
 * 收尾带斜杠别名页与文档分类目录跳转页（docusaurus.config.ts 里 createRedirects 与
 * DOC_SECTION_REDIRECTS 生成的 `dir/index.html`）。
 *
 * 官方插件写出的跳转页有两处不合适：canonical 是站内相对路径（/docs/x），搜索引擎不认；
 * 跳转用 location.href，会留一条历史记录，用户按「返回」又被弹回来。
 * 这里把 canonical 换成目标页自己的绝对 canonical，跳转改成 replace，补手动兜底链接，并加一个标记，
 * 和 finalize-legacy-doc-urls.mjs 处理过的历史别名区分开。
 * 对于分类目录跳转页（例如 `/docs/events/index.html` → `/docs/events/overview`，同级没有 `.html`），
 * 额外补写一份无斜杠的 `dir.html`（GitHub Pages 优先用精确 `.html` 返回 200，省掉一次 301），
 * 最后核查所有文档目录均不再缺少 `index.html`。
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'build');
const marker = '<!-- n9e-trailing-slash-alias -->';
const escape = (value) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
let count = 0;
let slashlessCount = 0;

async function* walk(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (entry.name === 'index.html') yield full;
  }
}

for await (const file of walk(root)) {
  const html = await fs.readFile(file, 'utf8');
  if (html.startsWith('<!--')) continue; // 已由别的收尾脚本处理
  const to = html.match(/http-equiv="refresh" content="0; url=([^"]+)"/)?.[1];
  if (!to || !to.startsWith('/')) continue;
  const targetFile = path.join(root, to.endsWith('/') ? `${to}index.html` : `${to}.html`);
  const destination = await fs.readFile(targetFile, 'utf8');
  const canonical = destination.match(/<link\b[^>]*rel="canonical"[^>]*href="([^"]+)"/)?.[1];
  if (!canonical) throw new Error(`Missing target canonical: ${to}`);
  const isZh = to.startsWith('/zh/');
  const label = isZh ? '正在跳转，点击继续阅读。' : 'Redirecting. Continue to the target page.';
  let fixed = html
    .replace(/(<meta http-equiv="refresh" content="0; url=)[^"]+(")/, (_, start, end) => start + escape(canonical) + end)
    .replace(/(<link rel="canonical" href=")[^"]+("\s*\/>)/, (_, start, end) => start + canonical + end)
    .replace(/window\.location\.href = ['"][^'"]+['"]([^;]*);/, (_, tail) => `window.location.replace(${JSON.stringify(canonical)}${tail});`);
  if (!fixed.includes('<body')) {
    fixed = fixed.replace(/\s*<\/html>/, `\n  <body><p><a href="${escape(canonical)}">${label}</a></p></body>\n</html>`);
  }
  const marked = `${marker}\n${fixed}`;
  await fs.writeFile(file, marked);
  count++;

  // 目录跳转页（例如 /docs/events/index.html → /docs/events/overview）：若无同名 .html，补一份避免 GitHub Pages 301
  const dir = path.dirname(file);
  const slashlessFile = `${dir}.html`;
  if (dir !== root && dir !== path.join(root, 'zh')) {
    try {
      await fs.writeFile(slashlessFile, marked, { flag: 'wx' });
      slashlessCount++;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const existing = await fs.readFile(slashlessFile, 'utf8');
      if (existing.startsWith(marker)) {
        await fs.writeFile(slashlessFile, marked);
        slashlessCount++;
      }
    }
  }
}

// 守卫检查：确认 docs 与 zh/docs 下没有任何目录缺少 index.html（防止再次落入 301→404 陷阱）
for (const docsBase of [path.join(root, 'docs'), path.join(root, 'zh', 'docs')]) {
  try {
    await fs.access(docsBase);
  } catch {
    continue;
  }
  const stack = [docsBase];
  while (stack.length) {
    const dir = stack.pop();
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const full = path.join(dir, entry.name);
      stack.push(full);
      try {
        await fs.access(path.join(full, 'index.html'));
      } catch {
        throw new Error(`Docs directory missing index.html (redirect-loop risk on GitHub Pages): ${path.relative(root, full)}`);
      }
    }
  }
}

console.log(`Completed ${count} trailing-slash/section aliases (${slashlessCount} slashless mirrors) and verified all docs directories.`);
