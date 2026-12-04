import React from 'react';
import Link from '@docusaurus/Link';
import { useBaseUrlUtils } from '@docusaurus/useBaseUrl';
import clsx from 'clsx';
import type { IntegrationItem } from '@site/src/content/types';
import ChannelIcon from './ChannelIcon';
import styles from './home.module.css';

export default function IntegrationTile({ item }: { item: IntegrationItem }): React.ReactElement {
  const { withBaseUrl } = useBaseUrlUtils();
  const label = (
    <>
      {item.logo ? (
        <img src={withBaseUrl(item.logo)} alt="" loading="lazy" />
      ) : (
        item.icon && <ChannelIcon name={item.icon} className={styles.intgIcon} />
      )}
      <span>{item.name}</span>
    </>
  );

  return item.href ? (
    <li>
      <Link className={clsx(styles.intgItem, styles.intgLink)} to={item.href}>
        {label}
      </Link>
    </li>
  ) : (
    <li className={styles.intgItem}>{label}</li>
  );
}
