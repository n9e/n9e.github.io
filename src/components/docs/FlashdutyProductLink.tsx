import React from 'react';
import Link from '@docusaurus/Link';
import { useLocation } from '@docusaurus/router';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import useIsBrowser from '@docusaurus/useIsBrowser';

const entries = new Set([
  'homepage-workflow',
  'homepage-integrations',
  'integration-directory',
  'footer',
  'nightingale-readme',
  'categraf-readme',
  'categraf-page',
  'console',
  'blog',
]);

type RumWindow = Window & {
  FC_RUM?: {
    onReady: (callback: () => void) => void;
    addAction?: (name: string, context: Record<string, string>) => void;
  };
};

export default function FlashdutyProductLink({ children }: { children: React.ReactNode }): React.ReactElement {
  const { i18n } = useDocusaurusContext();
  const { search } = useLocation();
  const isBrowser = useIsBrowser();
  const locale = i18n.currentLocale === 'zh-Hans' ? 'zh' : 'en';
  const from = isBrowser ? new URLSearchParams(search).get('from') : null;
  const entry = from && entries.has(from) ? from : 'setup-guide';
  const attribution = new URLSearchParams({
    from: entry === 'categraf-readme' ? 'categraf' : 'n9e',
    utm_source: entry.endsWith('-readme') ? 'github' : 'n9e',
    utm_medium: 'referral',
    utm_campaign: 'nightingale_integration',
    utm_content: entry,
  });

  function trackProductClick() {
    const browser = window as RumWindow;
    browser.FC_RUM?.onReady(() => {
      browser.FC_RUM?.addAction?.('flashduty_on_call_click', { entry, locale });
    });
  }

  return (
    <Link href={`https://www.flashduty.com/${locale}/products/on-call?${attribution}`} onClick={trackProductClick}>
      {children}
    </Link>
  );
}
