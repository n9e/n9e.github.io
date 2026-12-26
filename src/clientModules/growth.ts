import type { ClientModule } from '@docusaurus/types';
import { describe, emit, section, zabbixGuideContent } from '../lib/growth';
import { observeContent } from '../lib/observeContent';

let dispose: (() => void) | undefined;
function setup() {
  const guide = zabbixGuideContent(location.pathname);
  const path = guide ? location.pathname.replace(/\/$/, '') : location.pathname;
  const article = document.querySelector('.theme-doc-markdown,article [itemprop="articleBody"]');
  const send = (name: string, fields: Record<string, string | number>) => emit(name, fields, path);
  // Mark only instrumented guide visits, including those reached from other docs.
  if (guide && article) send('zabbix_guide_view', { placement: 'zabbix-guide', target: 'guide' });
  const stop = observeContent(describe, send, article);
  const events = new AbortController();
  const options = { capture: true, signal: events.signal };
  let timer = 0;
  const reset = () => window.clearTimeout(timer);
  // The autocomplete plugin emits selection for keyboard and mouse alike.
  document.addEventListener('input', reset, options);
  document.addEventListener(
    'autocomplete:selected',
    () => {
      reset();
      send('search_result_click', { placement: 'navbar' });
    },
    options,
  );
  document.addEventListener(
    'autocomplete:empty',
    (event) => {
      reset();
      const input = event.target;
      if (!(input instanceof HTMLInputElement) || !input.value.trim()) return;
      const query = input.value;
      timer = window.setTimeout(() => {
        if (input.value === query && input.isConnected) send('search_no_results', { placement: 'navbar' });
      }, 650);
    },
    options,
  );
  document.addEventListener(
    'click',
    (event) => {
      const a = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!a) return;
      if (section(path) === 'search' && a.closest('section article'))
        send('search_result_click', { placement: 'search-page' });
      const cta = describe(a);
      if (cta?.target === 'flashduty') send('flashduty_click', { placement: cta.placement, target: 'flashduty' });
    },
    options,
  );
  let results: MutationObserver | undefined;
  if (section(path) === 'search') {
    // SearchPage renders a sibling paragraph only after the worker returned.
    let lastEmpty = '';
    const check = () => {
      const query = new URLSearchParams(location.search).get('q');
      const text = document
        .querySelector('input[name="q"]')
        ?.closest('.row')
        ?.parentElement?.querySelector(':scope > p')
        ?.textContent?.trim();
      if (!query || !text || !/^(No documents were found|没有找到任何文档)$/.test(text)) {
        lastEmpty = '';
        return;
      }
      if (lastEmpty !== query) send('search_no_results', { placement: 'search-page' });
      lastEmpty = query;
    };
    results = new MutationObserver(check);
    results.observe(document.body, { childList: true, subtree: true, characterData: true });
    check();
  }
  dispose = () => {
    reset();
    events.abort();
    results?.disconnect();
    stop();
  };
}
const growth: ClientModule = {
  onRouteUpdate({ location, previousLocation }) {
    if (location.pathname !== previousLocation?.pathname) {
      dispose?.();
      dispose = undefined;
    }
  },
  onRouteDidUpdate() {
    if (!dispose) setup();
  },
};
export default growth;
