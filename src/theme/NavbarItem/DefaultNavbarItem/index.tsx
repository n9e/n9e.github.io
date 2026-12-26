import React, { type ReactNode } from 'react';
import { useLocation } from '@docusaurus/router';
import DefaultNavbarItem from '@theme-original/NavbarItem/DefaultNavbarItem';
import type { Props } from '@theme/NavbarItem/DefaultNavbarItem';
import { rulePage } from '@site/src/data/ruleAttribution';
import { zabbixGuideContent } from '@site/src/lib/growth';
import { withDemoUtm } from '@site/src/data/site';

const navbarDemo = withDemoUtm('navbar');

// Keep the navbar medium distinct, including on mobile and after SPA navigation.
export default function NavbarItem(props: Props): ReactNode {
  const { pathname } = useLocation();
  const rule = rulePage(pathname);
  const content = rule?.slug ? rule.content : zabbixGuideContent(pathname);
  if (content && navbarDemo && props.href === navbarDemo) {
    return <DefaultNavbarItem {...props} href={withDemoUtm('navbar', content)} />;
  }
  return <DefaultNavbarItem {...props} />;
}
