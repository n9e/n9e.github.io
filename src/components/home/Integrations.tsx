import React from 'react';
import Link from '@docusaurus/Link';
import { useCopy } from '@site/src/content';
import IntegrationTile from './IntegrationTile';
import styles from './home.module.css';

export default function Integrations(): React.ReactElement {
  const { integrations } = useCopy();

  return (
    <section className="n9e-section" id="integrations">
      <div className="n9e-container">
        <header>
          <p className="n9e-eyebrow">{integrations.eyebrow}</p>
          <h2 className="n9e-h2">{integrations.title}</h2>
          <p className="n9e-lead">{integrations.lead}</p>
        </header>

        {integrations.groups.map((group) => (
          <div key={group.label} className={styles.intgGroup}>
            <p className={styles.intgLabel}>
              {group.label} · {group.title}
            </p>
            <ul className={styles.intgGrid}>
              {group.items.map((item) => (
                <IntegrationTile key={item.name} item={item} />
              ))}
            </ul>
          </div>
        ))}

        <p className={styles.intgMore}>
          <Link to={integrations.more.href}>{integrations.more.label} →</Link>
        </p>
      </div>
    </section>
  );
}
