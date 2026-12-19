// Check static HTML or a directory of downloaded production pages. No GA events are emitted.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { load } from 'cheerio';

const build = resolve(process.argv[2] || 'build');
const inventory = JSON.parse(readFileSync(new URL('../../src/data/alert-rule-pages.json', import.meta.url)));
const pilot = new Set(['kubejobfailed', 'kubehpamaxedout', 'kubepodcrashlooping']);
const get = (path) => load(readFileSync(resolve(build, path.slice(1) + '.html')));
let pages = 0;
let variants = 0;
for (const prefix of ['', '/zh']) {
  const guide = get(prefix + '/docs/alerting/import-export');
  const template = prefix + '/docs/data/integrations/import';
  assert(get(template)('article').length);
  for (const route of Object.keys(inventory)) {
    const [, , service, slug] = route.split('/');
    const path = prefix + route;
    const $ = get(path);
    const trial = service === 'kubernetes' && pilot.has(slug);
    const links = $('article a[href]').toArray();
    for (const header of [true, false]) {
      const hrefs = links
        .filter((a) => Boolean($(a).closest('.n9e-doc-header').length) === header)
        .map((a) => a.attribs.href);
      assert(hrefs.includes(template), path + ' template');
      const yaml = hrefs.filter((url) => url.startsWith(prefix + '/docs/alerting/import-export#'));
      assert.equal(yaml.length, Number(trial), path + ' YAML');
      for (const url of yaml) {
        const id = decodeURIComponent(url.split('#')[1]);
        assert.equal(guide('h2[id]').filter((_, h) => h.attribs.id === id).length, 1, url);
      }
    }
    assert.equal($('.n9e-doc-header a[download]').attr('href'), '/alert-rules/' + service + '.yml');
    const urls = $('a[href^="https://play.n9e.io/api/n9e/auth/demo-login"]')
      .toArray()
      .map((a) => new URL(a.attribs.href));
    for (const medium of ['navbar', 'alert-rules']) {
      const link = urls.find((u) => u.searchParams.get('utm_medium') === medium);
      assert.equal(link?.searchParams.get('utm_source'), 'n9e.io', path + ' ' + medium);
      assert.equal(link.searchParams.get('utm_content'), [prefix ? 'zh' : 'en', service, slug].join('/'), path);
    }
    pages++;
    if (trial) variants++;
  }
}
assert.equal(variants, 2 * pilot.size);
console.log('Checked', pages, 'localized rule pages,', variants, 'YAML pilot pages,', pages * 2, 'Demo links.');
