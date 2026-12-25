import { measuredCopy } from '@site/src/lib/growth';
import React, { useState } from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import { useBaseUrlUtils } from '@docusaurus/useBaseUrl';
import { useCopy } from '@site/src/content';
import { compact } from '@site/src/lib/format';
import repo from '@site/src/data/stats.json';
import { DEMO_URL, withDemoUtm } from '@site/src/data/site';
import HeroShader from './HeroShader';
import styles from './home.module.css';

// Single column through 996px. At 1200px the right column stops growing.
const shotSizes = '(max-width: 996px) 92vw, (max-width: 1200px) 44vw, 510px';

function DashboardPreview({ alt }: { alt: string }): React.ReactElement {
  const { withBaseUrl } = useBaseUrlUtils();
  return (
    <>
      {(['light', 'dark'] as const).map((theme) => {
        const base = withBaseUrl('img/hero-dashboard-' + theme);
        return (
          <img
            key={theme}
            data-dashboard-theme={theme}
            className={clsx(styles.shot, theme === 'dark' ? styles.shotDark : styles.shotLight)}
            src={base + '.webp'}
            srcSet={`${base}-800.webp 800w, ${base}-1200.webp 1200w, ${base}.webp 1600w`}
            sizes={shotSizes}
            alt={alt}
            width={1600}
            height={1198}
            loading="lazy"
            {...{ fetchpriority: 'high' }}
          />
        );
      })}
      {/* Docusaurus selects the saved theme before parsing the hero. Start only
          that screenshot early on desktop. Keep both lazy for the stacked layout. */}
      <script
        dangerouslySetInnerHTML={{
          __html: `(function(){
            if (!matchMedia('(min-width: 997px)').matches) return;
            var theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
            var img = document.currentScript.parentElement.querySelector('[data-dashboard-theme="'+theme+'"]');
            var link = document.createElement('link');
            if (!img || !('imageSrcset' in link)) return;
            link.rel = 'preload';
            link.as = 'image';
            link.fetchPriority = 'high';
            link.imageSizes = img.sizes;
            link.imageSrcset = img.srcset;
            document.head.appendChild(link);
          })();`,
        }}
      />
    </>
  );
}

export default function Hero(): React.ReactElement {
  const { hero } = useCopy();
  const { i18n } = useDocusaurusContext();
  const locale = i18n.currentLocale === 'zh-Hans' ? 'zh' : 'en';
  const { withBaseUrl } = useBaseUrlUtils();
  const [copied, setCopied] = useState(false);
  const hasDemo = DEMO_URL.length > 0;

  async function copyInstall() {
    const ok = await measuredCopy(() => navigator.clipboard.writeText(hero.installLines.join('\n')), 'install', {
      placement: 'home-hero', install_method: 'docker-compose',
    });
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  }

  return (
    <section data-growth-slot="home-hero" className={styles.hero}>
      <HeroShader />
      <div className={clsx('n9e-container', styles.heroGrid)}>
        <div>
          <p className={styles.kicker}>
            {hero.kickerHref ? (
              <Link className={styles.kickerLink} to={hero.kickerHref}>
                {hero.kicker} <span aria-hidden="true">→</span>
              </Link>
            ) : (
              hero.kicker
            )}
          </p>
          {/* 标题里的 \n 是指定的断行点：宽屏两栏时按它断成固定的两行，单栏时退回自然折行 */}
          <h1 className={styles.title}>
            {hero.title.split('\n').map((line, i) => (
              <React.Fragment key={line}>
                {i > 0 && ' '}
                <span className={styles.titleLine}>{line}</span>
              </React.Fragment>
            ))}
          </h1>
          <p className={styles.heroLead}>{hero.lead}</p>
          {hero.highlights && (
            <ul className={styles.heroHighlights}>
              {hero.highlights.split(' · ').map((item) => (
                <li key={item} className={styles.heroHighlight}>
                  {item}
                </li>
              ))}
            </ul>
          )}

          {/* 三个入口各答一个问题：能不能先看看（demo）、怎么装（自托管）、这东西靠谱吗（star）。
              按钮下的微文案是用来消解点击顾虑的，不是装饰。
              DEMO_URL 为空时第一颗不渲染，主 CTA 自动落到"5 分钟安装"上。 */}
          <div className={styles.ctas}>
            {hasDemo && (
              <div className={styles.ctaCol}>
                <Link className="n9e-btn n9e-btn--primary n9e-btn--lg" to={withDemoUtm('home-hero', locale)}>
                  {hero.demoLabel}
                </Link>
                <span className={styles.ctaNote}>{hero.demoNote}</span>
              </div>
            )}
            <div className={styles.ctaCol}>
              <Link
                className={clsx(
                  'n9e-btn n9e-btn--lg',
                  hasDemo ? 'n9e-btn--ghost' : 'n9e-btn--primary',
                )}
                to={hero.ctaPrimary.href}
              >
                {hero.ctaPrimary.label}
              </Link>
              <span className={styles.ctaNote}>{hero.ctaPrimaryNote}</span>
            </div>
            <div className={styles.ctaCol}>
              <Link className="n9e-btn n9e-btn--ghost n9e-btn--lg" to={hero.ctaSecondary.href}>
                {hero.ctaSecondary.label}
                <span className={styles.ghostCount}>★ {compact(repo.stars)}</span>
              </Link>
            </div>
          </div>

          <div className={styles.install}>
            <p className={styles.installCaption}>{hero.installCaption}</p>
            <div className={styles.installBox}>
              <code className={styles.installCode}>
                {hero.installLines.map((line) => (
                  <span key={line} className={styles.installLine}>
                    {line}
                  </span>
                ))}
              </code>
              <button type="button" className={styles.copyBtn} data-growth-cta="install-copy" onClick={copyInstall}>
                {copied ? hero.copied : hero.copy}
              </button>
            </div>
          </div>
        </div>

        <div className={styles.heroVisual}>
          <div className={styles.browser}>
            <div className={styles.browserBar} aria-hidden="true">
              <span className={styles.browserDot} />
              <span className={styles.browserDot} />
              <span className={styles.browserDot} />
              <span className={styles.browserUrl}>n9e.example.com/dashboards</span>
            </div>
            <DashboardPreview alt={hero.shotAlt} />
          </div>

          {/* 一条真实形态的告警：级别色条、标签、触发时间、送达渠道 */}
          <article className={styles.alertCard}>
            <span className={styles.sevBar} aria-hidden="true" />
            <div className={styles.alertBody}>
              <div className={styles.alertHead}>
                <span className="n9e-sev n9e-sev--s1">{hero.alert.severity}</span>
                <span className={styles.alertRule}>{hero.alert.rule}</span>
              </div>
              <div className={styles.alertLabels}>
                {hero.alert.labels.map((label) => (
                  <span key={label} className={styles.alertLabel}>
                    {label}
                  </span>
                ))}
              </div>
              <div className={styles.alertMeta}>
                <span>
                  {hero.alert.firedAtLabel} <b>{hero.alert.firedAt}</b>
                </span>
                <span>
                  {hero.alert.durationLabel} <b>{hero.alert.duration}</b>
                </span>
              </div>
              <div className={styles.notifyRow}>
                <span className={styles.notifyLabel}>{hero.notify.label}</span>
                {hero.notify.channels.map((channel) => (
                  <img
                    key={channel.name}
                    className={styles.notifyChip}
                    src={withBaseUrl(channel.logo)}
                    alt={channel.name}
                    width={20}
                    height={20}
                  />
                ))}
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
