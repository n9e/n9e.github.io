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
  else sources.push('/comparisons/zabbix-alternatives', '/comparisons/open-source-alerting-platforms');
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

const choose = get('/comparisons/open-source-alerting-platforms');
const replace = get('/comparisons/zabbix-alternatives');
for (const page of ['open-source-alerting-platforms', 'zabbix-alternatives']) {
  const md = readFileSync(resolve(root, 'comparisons', page + '.md'), 'utf8');
  assert(md.includes('https://n9e.io/docs/migration/from-zabbix.md#lab'), page);
  assert(md.includes('basic authentication and TLS'), page);
  if (page === 'open-source-alerting-platforms') {
    assert(md.includes('business-groups.md#team-check') && md.includes('multiple-clusters.md#results'));
  } else {
    assert(md.includes('30-minute local pilot') && md.includes('48 hours of parallel observation'));
  }
}
assert.equal(choose('main h2').first().attr('id'), 'team-permissions');
assert.equal(choose('main table').first().text().match(/HTTP 403/g)?.length, 2);
assert(!choose('main').text().includes('no authentication or permissions'));
assert.equal(replace('#30-minute-pilot-checklist-before-you-switch').length, 1);
assert.equal(replace('main table').first().find('a[href="/docs/migration/from-zabbix#lab"]').length, 1);
for (const [$, path, id] of [
  [choose, '/docs/security/business-groups', 'team-check'],
  [choose, '/blog/prometheus-alert-rules-multiple-clusters', 'results'],
  [choose, '/docs/migration/from-alertmanager', 'single-rule'],
  [replace, '/docs/migration/from-zabbix', 'cutover'],
]) {
  assert(links($).includes(path + '#' + id), path);
  assert.equal(get(path)('#' + id).length, 1, id);
}
console.log('Verified both English comparison pages and experiment anchors.');
