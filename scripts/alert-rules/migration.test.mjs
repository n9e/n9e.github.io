import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

// Exercise the real SPA hooks and delegated click listener without contacting either analytics service.
function harness() {
  const ga = [];
  const rum = [];
  const location = new URL('https://n9e.io/zh/docs/migration/from-zabbix/?private=1#lab');
  const window = Object.assign(new EventTarget(), {
    location, clearTimeout,
    gtag: (_, name, fields) => ga.push([name, fields]),
    FC_RUM: { onReady: (cb) => cb(), addAction: (name, fields) => rum.push([name, fields]) },
  });
  const document = Object.assign(new EventTarget(), {
    hidden: true,
    querySelector: () => ({ getBoundingClientRect: () => ({ height: 0 }) }),
  });
  const modules = {};
  for (const path of ['lib/growth.ts', 'lib/observeContent.js', 'clientModules/growth.ts']) {
    const source = readFileSync(new URL('../../src/' + path, import.meta.url), 'utf8');
    const js = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    });
    const exports = {};
    runInNewContext(js.outputText, {
      exports, window, document, location, URL, AbortController, performance,
      require: (name) => modules[name],
      MutationObserver: class { disconnect() {} },
      Element: EventTarget,
      clearTimeout, setTimeout,
      cancelAnimationFrame: () => {},
    });
    modules['../' + path.split('.')[0]] = exports;
  }
  const hooks = modules['../clientModules/growth'].default;
  function navigate(to) {
    const previousLocation = new URL(location);
    location.href = new URL(to, location).href;
    hooks.onRouteUpdate({ location, previousLocation });
    hooks.onRouteDidUpdate();
  }
  function click(href, inArticle = true) {
    const link = {
      getAttribute: (name) => name === 'href' ? href : null,
      closest: (selector) => selector === '.theme-doc-markdown' && inArticle ? link : null,
      matches: () => false,
    };
    const event = new Event('click');
    const target = Object.assign(new EventTarget(), { closest: () => link });
    Object.defineProperty(event, 'target', { value: target });
    document.dispatchEvent(event);
  }
  return { ga, rum, click, navigate, ...modules['../lib/growth'] };
}

test('Zabbix guide tags are locale-specific and exact', () => {
  const { zabbixGuideContent } = harness();
  assert.equal(zabbixGuideContent('/zh/docs/migration/from-zabbix/'), 'zabbix-migration-zh');
  assert.equal(zabbixGuideContent('/docs/migration/from-zabbix'), 'zabbix-migration-en');
  for (const path of ['/docs/migration/coexistence', '/zh/docs/migration/from-zabbix-extra', '/zh/comparisons/zabbix'])
    assert.equal(zabbixGuideContent(path), undefined);
});

test('English comparison and cluster lab clicks use separate labels and preserve no query data', () => {
  const { navigate, click, ga, rum } = harness();
  navigate('/comparisons/open-source-alerting-platforms');
  click('/docs/security/business-groups#team-check');
  click('/docs/migration/from-zabbix#lab');
  click('/blog/prometheus-alert-rules-multiple-clusters#results');
  navigate('/comparisons/zabbix-alternatives');
  click('/docs/migration/from-zabbix?private=1#lab');
  click('/docs/migration/from-zabbix#cutover');
  click('https://other.example/docs/migration/from-zabbix#lab');
  click('/docs/migration/from-zabbix');
  navigate('/blog/prometheus-alert-rules-multiple-clusters?private=1');
  click('/labs/prometheus-multi-cluster-v9.4.1.zip');
  click('/labs/n9e-zabbix-coexistence-v9.4.1.zip');
  const labels = ['alerting-comparison:team-check', 'alerting-comparison:team-lab',
    'alerting-comparison:cluster-lab', 'zabbix-comparison:team-lab', 'zabbix-comparison:cutover',
    'cluster-guide:lab-download'];
  for (const signals of [ga, rum]) {
    assert.deepEqual(signals.filter(([name]) => name === 'cta_click').map(([, e]) => e.link_id), labels);
    assert(!JSON.stringify(signals).includes('private'));
  }
});

test('one view per SPA route, scoped CTA labels and no duplicated download event', () => {
  const { ga, rum, click, navigate } = harness();
  const pack = '/zh/labs/n9e-zabbix-coexistence-v9.4.1.zip';
  navigate('#lab');
  navigate('#cutover');
  click(pack + '?private=1');
  click('/zh/docs/alerting/import-export#导入-prometheus-原生告警规则');
  click('/zh/labs/n9e-edge-v9.4.0.zip');
  click('https://example.com' + pack);
  click(pack, false);
  navigate('/zh/docs/migration/coexistence');
  click(pack);
  click('/zh/docs/alerting/import-export');
  navigate('/docs/migration/from-zabbix');
  click('/labs/n9e-zabbix-coexistence-v9.4.1.zip');
  assert.deepEqual(ga.map(([name, fields]) => [name, fields.link_id]), [
    ['zabbix_guide_view', 'zabbix-guide:guide'],
    ['cta_click', 'zabbix-guide:lab-download'],
    ['cta_click', 'zabbix-guide:yaml-import'],
    ['cta_click', 'body:yaml-import'],
    ['zabbix_guide_view', 'zabbix-guide:guide'],
    ['cta_click', 'zabbix-guide:lab-download'],
  ]);
  assert.equal(ga[0][1].page_location, 'https://n9e.io/zh/docs/migration/from-zabbix');
  assert.equal(ga.at(-1)[1].locale, 'en');
  assert.deepEqual(ga.map(([name, fields]) => [name, fields.link_id]), rum.map(([name, fields]) => [name, fields.link_id]));
  assert(!JSON.stringify([ga, rum]).includes('private'));
});
