import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

function load(window) {
  const source = readFileSync(new URL('../../src/lib/growth.ts', import.meta.url), 'utf8');
  const result = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const exports = {};
  runInNewContext(result.outputText, { exports, window, URL });
  return exports;
}
test('install commands, diagnostics and rule expressions use separate events', () => {
  const { codeKind } = load({});
  assert.equal(codeKind('/zh/docs/install/binary', 'bash'), 'install');
  assert.equal(codeKind('/docs/install/binary', 'toml'), 'code');
  assert.equal(codeKind('/docs/get-started/quick-start/', 'bash'), 'install');
  assert.equal(codeKind('/zh/alert-rules/linux/foo', 'promql'), 'promql');
  assert.equal(codeKind('/docs/install/upgrade', 'bash'), 'code');
});
test('one attempt and one result, no clipboard data, query or error', async () => {
  const events = [];
  const { measuredCopy } = load({
    location: new URL('https://n9e.io/download?secret=true'),
    gtag: (_, e, d) => events.push([e, d]),
  });
  for (const run of [
    async () => {},
    async () => false,
    () => {
      throw new Error('secret');
    },
  ]) {
    await measuredCopy(run, 'install', { install_method: 'docker', placement: 'download' });
  }
  assert.deepEqual(
    events.map((e) => e[0]),
    [
      'install_copy_attempt',
      'install_copy_success',
      'install_copy_attempt',
      'install_copy_failed',
      'install_copy_attempt',
      'install_copy_failed',
    ],
  );
  assert.equal(events[0][1].link_id, 'download:docker');
  assert(!JSON.stringify(events).includes('secret'));
});
test('an analytics failure cannot prevent a successful copy', async () => {
  const { measuredCopy } = load({
    location: new URL('https://n9e.io'),
    gtag: () => {
      throw Error();
    },
    FC_RUM: {
      onReady: () => {
        throw Error();
      },
    },
  });
  assert.equal(await measuredCopy(async () => true, 'install', {}), true);
});

test('integration steps, related links and shortcuts have separate placement and target labels', () => {
  const { describe } = load({ location: new URL('https://n9e.io/zh/integrations/linux') });
  for (const [selector, placement] of [
    ['blockquote', 'integration-shortcut'],
    ['.theme-doc-markdown > ul', 'related'],
    ['ol', 'body'],
  ]) {
    for (const [slug, target] of [['verify', 'metrics-verify'], ['import', 'template-import']]) {
      const el = {
        getAttribute(name) {
          return name === 'href' ? '/zh/docs/data/integrations/' + slug + '#steps' : null;
        },
        closest(s) {
          return s === '.plugin-id-integrations' || s === selector ? this : null;
        },
      };
      assert.deepEqual({ ...describe(el) }, { target, placement });
    }
  }
});
