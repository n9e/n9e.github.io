/**
 * Sync <lastmod> in build/sitemap.xml and build/zh/sitemap.xml for pages whose
 * copy lives in src/content/{en,zh}.ts (and /blog index from its posts).
 *
 * Docusaurus `lastmod: 'date'` only inspects each route's wrapper file in src/pages/*.tsx
 * (e.g. src/pages/comparisons/grafana-alerting.tsx), leaving <lastmod> frozen for months
 * after copy updates in src/content/{en,zh}.ts. This script inspects real git history
 * (and uncommitted working-tree diffs during local builds) on each page's own content slice,
 * updating <lastmod> only when that slice actually changed more recently.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const buildDir = path.join(root, 'build');
const today = new Date().toISOString().slice(0, 10);

function findLine(lines, pattern, after = 0) {
  for (let i = after; i < lines.length; i++) {
    if (pattern.test(lines[i])) return i + 1; // 1-based
  }
  throw new Error(`Pattern not found: ${pattern}`);
}

function dirtyLines(relFile) {
  const out = execFileSync('git', ['diff', '-U0', 'HEAD', '--', relFile], { cwd: root, encoding: 'utf8' });
  const touched = [];
  for (const m of out.matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)) {
    const start = Number(m[1]);
    const len = m[2] === undefined ? 1 : Number(m[2]);
    touched.push([start, Math.max(start, start + len - 1)]);
  }
  return touched;
}

function sliceLastmod(relFile, start, end, dirty) {
  for (const [ds, de] of dirty) {
    if (ds <= end && de >= start) return today;
  }
  const out = execFileSync('git', ['log', '-1', '--format=%cs', `-L${start},${end}:${relFile}`], {
    cwd: root,
    encoding: 'utf8',
  });
  const date = out.match(/^(\d{4}-\d{2}-\d{2})/m)?.[1];
  return date ?? null;
}

async function computeContentDates(relFile, prefix) {
  const text = await fs.readFile(path.join(root, relFile), 'utf8');
  const lines = text.split('\n');
  const dirty = dirtyLines(relFile);

  const lHero = findLine(lines, /^  hero:\s*\{/);
  const lComp = findLine(lines, /^  comparisonsPage:\s*\{/, lHero);
  const lProm = findLine(lines, /^\s+slug:\s*'prometheus-alertmanager'/, lComp);
  const lZbx = findLine(lines, /^\s+slug:\s*'zabbix'/, lProm);
  const lGraf = findLine(lines, /^\s+slug:\s*'grafana-alerting'/, lZbx);
  const lCompAi = findLine(lines, /^    ai:\s*\{/, lGraf);
  const lInt = findLine(lines, /^  integrationsPage:\s*\{/, lCompAi);
  const lDl = findLine(lines, /^  downloadPage:\s*\{/, lInt);
  const lCat = findLine(lines, /^  categrafPage:\s*\{/, lDl);
  const lDocs = findLine(lines, /^  docsHome:\s*\{/, lCat);
  const lPlanned = findLine(lines, /^  docsPlanned:\s*\{/, lDocs);

  const maxDate = (...dates) => dates.filter(Boolean).sort().at(-1) ?? null;

  return new Map([
    [`${prefix}/`, sliceLastmod(relFile, lHero, lComp - 1, dirty)],
    [
      `${prefix}/comparisons`,
      maxDate(sliceLastmod(relFile, lComp, lProm - 1, dirty), sliceLastmod(relFile, lCompAi, lInt - 1, dirty)),
    ],
    [`${prefix}/comparisons/prometheus-alertmanager`, sliceLastmod(relFile, lProm, lZbx - 1, dirty)],
    [`${prefix}/comparisons/zabbix`, sliceLastmod(relFile, lZbx, lGraf - 1, dirty)],
    [`${prefix}/comparisons/grafana-alerting`, sliceLastmod(relFile, lGraf, lCompAi - 1, dirty)],
    [`${prefix}/integrations`, sliceLastmod(relFile, lInt, lDl - 1, dirty)],
    [`${prefix}/download`, sliceLastmod(relFile, lDl, lCat - 1, dirty)],
    [`${prefix}/categraf`, sliceLastmod(relFile, lCat, lDocs - 1, dirty)],
    [`${prefix}/docs`, sliceLastmod(relFile, lDocs, lPlanned - 1, dirty)],
  ]);
}

async function updateSitemap(sitemapFile, overrides) {
  let xml = await fs.readFile(sitemapFile, 'utf8');
  let updated = 0;

  // For /blog index (no <lastmod> by default), derive from newest /blog/<post> entry
  const blogDates = [...xml.matchAll(/<loc>https:\/\/n9e\.io\/blog\/[^<]+<\/loc><lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod>/g)].map(
    (m) => m[1],
  );
  if (blogDates.length) {
    overrides.set('/blog', blogDates.sort().at(-1));
  }

  xml = xml.replace(/<url><loc>([^<]+)<\/loc>(?:<lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod>)?/g, (full, loc, existing) => {
    const pathname = new URL(loc).pathname;
    const candidate = overrides.get(pathname);
    if (!candidate) return full;
    const next = existing && existing > candidate ? existing : candidate;
    if (next === existing) return full;
    updated++;
    return `<url><loc>${loc}</loc><lastmod>${next}</lastmod>`;
  });

  await fs.writeFile(sitemapFile, xml);
  return updated;
}

const enDates = await computeContentDates('src/content/en.ts', '');
const zhDates = await computeContentDates('src/content/zh.ts', '/zh');

const enUpdated = await updateSitemap(path.join(buildDir, 'sitemap.xml'), enDates);
const zhUpdated = await updateSitemap(path.join(buildDir, 'zh', 'sitemap.xml'), zhDates);
console.log(`Synced sitemap <lastmod> from content slices: ${enUpdated} EN, ${zhUpdated} ZH routes updated.`);
