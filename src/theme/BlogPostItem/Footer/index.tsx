import React, { type ReactNode } from 'react';
import Link from '@docusaurus/Link';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import { useBlogPost } from '@docusaurus/plugin-content-blog/client';
import Footer from '@theme-original/BlogPostItem/Footer';
import type FooterType from '@theme/BlogPostItem/Footer';
import type { WrapperProps } from '@docusaurus/types';
import { DEMO_URL, withDemoUtm } from '@site/src/data/site';
import styles from './styles.module.css';

type Props = WrapperProps<typeof FooterType>;

/**
 * 博客单篇正文末的克制转化卡（仅在 isBlogPostPage 详情视图渲染，标签聚合列表页不渲染）：
 * - 一句话讲清 Nightingale 的开源定位，不插商业推销；
 * - 提供 Live Demo（自动带 utm_medium=blog&utm_content=<slug>，并由 siteAnalytics.ts 采集 demo_click）、
 *   5 分钟快速安装（/download）与 238 条告警规则库（/alert-rules）三个下一步入口。
 */
export default function BlogPostItemFooterWrapper(props: Props): ReactNode {
  const { metadata, isBlogPostPage } = useBlogPost();
  const { i18n } = useDocusaurusContext();

  if (!isBlogPostPage) {
    return <Footer {...props} />;
  }

  const isZh = i18n.currentLocale !== 'en';
  const slug =
    metadata.permalink
      .replace(/^(?:\/zh)?\/blog\//, '')
      .replace(/\/+$/, '') || 'post';
  const demoHref = withDemoUtm('blog', slug);
  const hasDemo = Boolean(DEMO_URL);

  return (
    <>
      <aside data-growth-slot="blog-footer" className={styles.ctaCard} aria-label={isZh ? '体验与部署夜莺监控' : 'Try or deploy Nightingale'}>
        <p className={styles.ctaLead}>
          {isZh ? (
            <>
              <strong>Nightingale（夜莺监控）</strong>是 Apache-2.0 开源告警引擎——无需迁移现有监控存储，在同一界面统一评估与路由
              Prometheus、VictoriaMetrics、Loki、Elasticsearch 及 SQL 告警规则。
            </>
          ) : (
            <>
              <strong>Nightingale (n9e)</strong> is an Apache-2.0 open-source alerting engine — evaluate and route
              alert rules across Prometheus, VictoriaMetrics, Loki, Elasticsearch and SQL stores in one web UI.
            </>
          )}
        </p>
        <div className={styles.ctaActions}>
          {hasDemo && (
            <Link className="n9e-btn n9e-btn--primary n9e-btn--sm" to={demoHref}>
              {isZh ? '免登录在线体验' : 'Try Live Demo'}
            </Link>
          )}
          <Link
            className={hasDemo ? 'n9e-btn n9e-btn--ghost n9e-btn--sm' : 'n9e-btn n9e-btn--primary n9e-btn--sm'}
            to="/download"
          >
            {isZh ? '5 分钟快速安装' : '5-min Quick Start'}
          </Link>
          <Link className="n9e-btn n9e-btn--ghost n9e-btn--sm" to="/alert-rules">
            {isZh ? '238 条告警规则库' : '238 Alert Rules'}
          </Link>
        </div>
      </aside>
      <Footer {...props} />
    </>
  );
}
