// Validate the rendered pages and their real UTM destinations. No requests or tracking events.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { load } from 'cheerio';

const root = resolve(process.argv[2] || 'build');
const get = (path) => load(readFileSync(resolve(root, path.slice(1) + '.html')));
const links = ($) => $('a[href]').toArray().map((a) => a.attribs.href);
for (const prefix of ['', '/zh']) {
  const guide = prefix + '/docs/migration/from-zabbix';
  const $ = get(guide);
  assert.equal($('article h2#lab').length, 1);
  const sources = ['/docs/migration/coexistence', '/docs/migration/from-alertmanager'];
  if (prefix) sources.push('/comparisons/zabbix-alternatives', '/comparisons/zabbix', '/comparisons/prometheus-alertmanager');
  for (const page of sources)
    assert(links(get(prefix + page)).includes(guide + '#lab'), prefix + page);
  const demo = links($).filter((x) => x.startsWith('https://play.n9e.io/')).map((x) => new URL(x));
  for (const medium of ['navbar', 'doc-header']) {
    const url = demo.find((u) => u.searchParams.get('utm_medium') === medium);
    assert.equal(url?.pathname, '/api/n9e/auth/demo-login');
    assert.equal(url.searchParams.get('utm_source'), 'n9e.io');
    assert.equal(url.searchParams.get('utm_content'), 'zabbix-migration-' + (prefix ? 'zh' : 'en'));
  }
  const archive = prefix + '/labs/n9e-zabbix-coexistence-v9.4.1.zip';
  assert(links($).includes(archive));
  assert(readFileSync(root + archive).length > 0);
  const tutorial = prefix + '/docs/alerting/import-export';
  const link = links($).find((x) => x.startsWith(tutorial + '#'));
  assert(link, guide);
  const id = decodeURIComponent(link.split('#')[1]);
  assert.equal(get(tutorial)('h2[id]').filter((_, el) => el.attribs.id === id).length, 1, link);
  console.log('Verified incoming lab links, ZIP, import section and both demo entries for', guide);
}
