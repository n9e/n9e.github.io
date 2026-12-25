/**
 * 补齐 GA4 默认增强型衡量采集不到的站内关键交互：
 *
 * 1. Live Demo 点击（demo_click）：
 *    官网迁到 n9e.io 后，play.n9e.io 属于同主域子域名，GA4 不再把它当外链 click 自动上报。
 *    这里统一拦截指向 play.n9e.io 的链接点击，用 beacon 方式发出，避免同页跳转卸载丢包。
 *
 * 2. 站内搜索主题（view_search_results）：
 *    导航栏本地搜索（@easyops-cn/docusaurus-search-local）在下拉框里直接点结果跳转，
 *    集成页搜索框在页内即时过滤，两者都不会进入 /search?q=…，GA4 默认只靠 URL 参数采不到。
 *    这里在用户停顿输入（900ms）、回车或失焦/点选结果时上报标准 view_search_results（search_term），
 *    直接对接 GA4 内置的 searchTerm 维度；已在 /search 页时跳过，避免和内置采集重复。
 */
import ExecutionEnvironment from '@docusaurus/ExecutionEnvironment';
import { ruleImportEvent } from '@site/src/data/ruleAttribution';

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

const SEARCH_PAGE_RE = /(^|\/)search\/?$/;
const DEBOUNCE_MS = 900;

// Keep the original event and group names, never forward input text.
function searchTopic(term: string) {
  const topics: [RegExp, string][] = [
    [/zabbix|迁移/i, 'zabbix'],
    [/rbac|business group|product teams|业务组|权限/i, 'rbac'],
    [/alertmanager|grafana alert|alerting platform|告警平台/i, 'alertmanager'],
    [/kube|k8s|crashloop/i, 'kubernetes'],
    [/prometheus|promql/i, 'prometheus'],
    [/categraf|采集器/i, 'categraf'],
    [/mcp|nightingale ai/i, 'mcp'],
    [/docker|helm|安装|部署/i, '安装'],
  ];
  return topics.find(([pattern]) => pattern.test(term))?.[1] ?? 'other';
}

function isTrackableSearchInput(el: Element | null): el is HTMLInputElement {
  return (
    el instanceof HTMLInputElement &&
    !el.form &&
    (el.classList.contains('navbar__search-input') || el.type === 'search')
  );
}

if (ExecutionEnvironment.canUseDOM) {
  let pendingInput: HTMLInputElement | null = null;
  let pendingTimer: number | undefined;
  let lastReportedKey = '';

  const flushSearch = (input: HTMLInputElement | null) => {
    if (pendingTimer !== undefined) {
      window.clearTimeout(pendingTimer);
      pendingTimer = undefined;
    }
    if (!input || typeof window.gtag !== 'function') return;
    if (SEARCH_PAGE_RE.test(window.location.pathname)) return;
    const term = input.value.trim().replace(/\s+/g, ' ');
    if (term.length < 2) return;
    const key = `${window.location.pathname}\u0000${term.toLowerCase()}`;
    if (key === lastReportedKey) return;
    lastReportedKey = key;
    window.gtag('event', 'view_search_results', {
      search_term: searchTopic(term),
      page_path: window.location.pathname,
      transport_type: 'beacon',
    });
  };

  document.addEventListener(
    'click',
    (e) => {
      const target = e.target as Element | null;
      if (pendingInput) {
        flushSearch(pendingInput);
        pendingInput = null;
      }
      const a = target?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || typeof window.gtag !== 'function') return;
      let url: URL;
      try {
        url = new URL(a.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin === window.location.origin) {
        if (!a.closest('.theme-doc-markdown')) return;
        // Four fixed event names let GA4 report method and position without custom dimensions.
        const event = ruleImportEvent(window.location.pathname, url.pathname, Boolean(a.closest('.n9e-doc-header')));
        if (event) {
          window.gtag('event', event.name, {
            ...event.params,
            page_path: window.location.pathname,
            transport_type: 'beacon',
          });
        }
        return;
      }
      if (url.hostname !== 'play.n9e.io') return;
      window.gtag('event', 'demo_click', {
        link_domain: url.hostname,
        link_url: url.href,
        link_text: (a.textContent ?? '').trim(),
        page_path: window.location.pathname,
        transport_type: 'beacon',
      });
    },
    { capture: true },
  );

  document.addEventListener(
    'input',
    (e) => {
      const target = e.target as Element | null;
      if (!isTrackableSearchInput(target)) return;
      if (pendingTimer !== undefined) window.clearTimeout(pendingTimer);
      pendingInput = target;
      pendingTimer = window.setTimeout(() => {
        flushSearch(target);
        pendingInput = null;
      }, DEBOUNCE_MS);
    },
    { capture: true },
  );

  document.addEventListener(
    'keydown',
    (e) => {
      const target = e.target as Element | null;
      if (e.key === 'Enter' && isTrackableSearchInput(target)) {
        flushSearch(target);
        pendingInput = null;
      }
    },
    { capture: true },
  );

  document.addEventListener(
    'focusout',
    (e) => {
      const target = e.target as Element | null;
      if (isTrackableSearchInput(target)) {
        flushSearch(target);
        pendingInput = null;
      }
    },
    { capture: true },
  );
}

export {};
