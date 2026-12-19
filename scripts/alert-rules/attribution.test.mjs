import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

function compile(path, context = {}) {
  const source = readFileSync(new URL('../../src/' + path, import.meta.url), 'utf8');
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const exports = {};
  runInNewContext(js.outputText, { exports, ...context });
  return exports;
}

const rules = compile('data/ruleAttribution.ts');

test('detail UTMs include locale, service and slug; categories retain legacy keys', () => {
  assert.equal(rules.rulePage('/zh/alert-rules/kubernetes/kubejobfailed/').content, 'zh/kubernetes/kubejobfailed');
  assert.equal(rules.rulePage('/alert-rules/linux/hostoutofmemory').content, 'en/linux/hostoutofmemory');
  assert.equal(rules.rulePage('/zh/alert-rules/linux').content, 'linux');
  for (const path of ['/docs/alerting', '/alert-rules/', '/alert-rules/a/b/c', '/alert-rules/a/b?secret']) {
    assert.equal(rules.rulePage(path), null);
  }
});

test('one GA event per click; same-origin import method and placement stay distinct', () => {
  const calls = [];
  let click;
  const location = new URL('https://n9e.io/zh/alert-rules/kubernetes/kubejobfailed?secret=test');
  const context = {
    URL,
    window: { location, gtag: (...args) => calls.push(args) },
    document: {
      addEventListener(type, handler) {
        if (type === 'click') click = handler;
      },
    },
    require(name) {
      return name.endsWith('ExecutionEnvironment') ? { default: { canUseDOM: true } } : rules;
    },
  };
  compile('clientModules/siteAnalytics.ts', context);
  function fire(href, header = false, inArticle = true) {
    const a = {
      href,
      closest(selector) {
        return selector === '.n9e-doc-header' ? header : inArticle;
      },
    };
    click({ target: { closest: () => a } });
  }
  for (const header of [true, false]) {
    fire('/zh/docs/alerting/import-export#导入-prometheus-原生告警规则', header);
    fire('/zh/docs/data/integrations/import', header);
  }
  fire('https://example.com/docs/data/integrations/import');
  fire('/docs/data/integrations/import', false, false);
  fire('/alert-rules/kubernetes.yml');
  fire('https://play.n9e.io/api/n9e/auth/demo-login');
  location.pathname = '/zh/alert-rules/kubernetes';
  fire('/docs/data/integrations/import');
  assert.deepEqual(
    calls.map((c) => c[1]),
    [
      'rule_import_yaml_header',
      'rule_import_template_header',
      'rule_import_yaml_body',
      'rule_import_template_body',
      'demo_click',
    ],
  );
  assert.equal(calls[0][2].rule_slug, 'kubejobfailed');
  assert(!JSON.stringify(calls).includes('secret'));
});
