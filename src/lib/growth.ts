type Fields = Record<string, string | number>;
type Rum = { onReady(cb: () => void): void; addAction?(name: string, data: Fields): void };

// Public, fixed labels only. Both the document header and the global navbar use them.
export function zabbixGuideContent(path: string): string | undefined {
  const match = /^\/(zh\/)?docs\/migration\/from-zabbix\/?$/.exec(path);
  return match ? (match[1] ? 'zabbix-migration-zh' : 'zabbix-migration-en') : undefined;
}

export function section(path: string) {
  const root = path.replace(/^\/zh(?=\/|$)/, '').split('/')[1];
  if (!root) return 'home';
  return ['docs', 'alert-rules', 'integrations', 'blog', 'comparisons', 'download', 'categraf', 'search'].includes(root)
    ? root
    : 'other';
}

export function emit(name: string, fields: Fields = {}, path = window.location.pathname) {
  const data: Fields = {
    site: 'n9e.io',
    page_kind: section(path),
    locale: /^\/zh(\/|$)/.test(path) ? 'zh' : 'en',
    schema_version: '1',
    ...fields,
  };
  // GA4's built-in link ID keeps CTA breakdowns queryable without new custom dimensions.
  const subtype = data.target || data.install_method || data.depth;
  if (subtype) data.link_id = [data.placement || data.option_type || 'content', subtype].join(':');
  // Preserve the source path across SPA transitions and strip search strings.
  if (name !== 'page_not_found') data.page_location = window.location.origin + path;
  try {
    window.gtag?.('event', name, { ...data, transport_type: 'beacon' });
  } catch {
    /* Tracking never controls navigation or clipboard state. */
  }
  const rum = (window as Window & { FC_RUM?: Rum }).FC_RUM;
  try {
    rum?.onReady(() => {
      try {
        rum.addAction?.(name, data);
      } catch {
        /* optional */
      }
    });
  } catch {
    /* optional */
  }
}

export function codeKind(path: string, language: string) {
  const p = path.replace(/^\/zh\//, '/').replace(/\/$/, '');
  if (p.startsWith('/alert-rules/') && language === 'promql') return 'promql';
  if (!/^\/docs\/(install\/(binary|docker-compose|helm|edge|kubernetes|offline)|get-started\/quick-start)$/.test(p))
    return 'code';
  return /^(bash|sh|shell|console|powershell|zsh)$/.test(language) ? 'install' : 'code';
}

export async function measuredCopy(write: () => Promise<void | boolean>, kind: string, fields: Fields) {
  const path = window.location.pathname;
  const send = (result: string) => emit(kind + '_copy_' + result, fields, path);
  send('attempt');
  try {
    if ((await write()) !== false) {
      send('success');
      return true;
    }
  } catch {
    /* Allow a manual copy when browser permissions prevent writing. */
  }
  send('failed');
  return false;
}

export function describe(el: Element) {
  const manual = el.getAttribute('data-growth-cta');
  const slot =
    el.closest('[data-growth-slot]')?.getAttribute('data-growth-slot') ||
    (el.closest('.navbar,.navbar-sidebar')
      ? 'navbar'
      : el.closest('footer')
        ? 'footer'
        : el.closest('.n9e-doc-header')
          ? 'doc-header'
          : 'body');
  if (manual) return { placement: slot, target: manual };
  const href = el.getAttribute('href');
  if (!href || href.startsWith('#')) return;
  let url: URL;
  try {
    url = new URL(href, window.location.href);
  } catch {
    return;
  }
  const path = url.pathname.replace(/^\/zh\//, '/').replace(/\/$/, '');
  let target = '';
  if (url.hostname === 'play.n9e.io') target = 'demo';
  else if (/^(www\.)?flashduty\.com$/.test(url.hostname)) target = 'flashduty';
  else if (url.hostname === 'github.com' && /^\/ccfos\/nightingale(\/|$)/.test(path)) {
    target = path.includes('/releases/download/') ? 'package' : 'github';
  } else if (url.origin === window.location.origin) {
    const current = window.location.pathname.replace(/\/$/, '');
    if (slot === 'body') {
      if (current === '/comparisons/open-source-alerting-platforms') {
        if (path === '/docs/security/business-groups' && url.hash === '#team-check')
          return { placement: 'alerting-comparison', target: 'team-check' };
        if (path === '/docs/migration/from-zabbix' && url.hash === '#lab')
          return { placement: 'alerting-comparison', target: 'team-lab' };
        if (path === '/blog/prometheus-alert-rules-multiple-clusters' && url.hash === '#results')
          return { placement: 'alerting-comparison', target: 'cluster-lab' };
      }
      if (current === '/comparisons/zabbix-alternatives' && path === '/docs/migration/from-zabbix') {
        if (url.hash === '#lab') return { placement: 'zabbix-comparison', target: 'team-lab' };
        if (url.hash === '#cutover') return { placement: 'zabbix-comparison', target: 'cutover' };
      }
      if (current === '/blog/prometheus-alert-rules-multiple-clusters' &&
          /^\/labs\/prometheus-multi-cluster-v\d+\.\d+\.\d+\.zip$/.test(path))
        return { placement: 'cluster-guide', target: 'lab-download' };
    }
    if (zabbixGuideContent(window.location.pathname) && el.closest('.theme-doc-markdown')) {
      if (/^\/labs\/n9e-zabbix-coexistence-v\d+\.\d+\.\d+\.zip$/.test(path))
        return { placement: 'zabbix-guide', target: 'lab-download' };
      if (path === '/docs/alerting/import-export')
        return { placement: 'zabbix-guide', target: 'yaml-import' };
    }
    if (path === '/download') target = 'download';
    else if (path === '/docs/get-started/quick-start') target = 'quick-start';
    else if (path.startsWith('/docs/install/')) target = 'install';
    else if (path === '/docs/alerting/import-export') target = 'yaml-import';
    else if (path === '/docs/data/integrations/import') target = 'template-import';
    else if (path === '/docs/data/integrations/verify') target = 'metrics-verify';
    else if (/^\/alert-rules\/[^/]+\.ya?ml$/.test(path)) target = 'yaml';
    else if (path === '/alert-rules') target = 'rules';
    else if (path === '/docs/notifications/flashduty') target = 'flashduty-guide';
    else if (el.matches('.n9e-btn')) target = section(path);
  }
  if (!target || el.closest('.theme-doc-sidebar-container,.pagination-nav,.table-of-contents')) return;
  // Generated guides put the shortcut in a quote, setup steps in an ordered
  // list, and the concluding references in a separate unordered list.
  if ((target === 'metrics-verify' || target === 'template-import') && el.closest('.plugin-id-integrations')) {
    if (el.closest('blockquote')) return { target, placement: 'integration-shortcut' };
    if (el.closest('.theme-doc-markdown > ul')) return { target, placement: 'related' };
  }
  return { target, placement: slot };
}
