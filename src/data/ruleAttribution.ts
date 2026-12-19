/** Use only the normalized public route. Never forward location.search or user input. */
export function rulePage(pathname: string) {
  const match = /^\/(zh\/)?alert-rules\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?\/?$/.exec(pathname);
  if (!match) return null;
  const [, zh, service, slug] = match;
  const locale = zh ? 'zh' : 'en';
  return { locale, service, slug, content: slug ? [locale, service, slug].join('/') : service };
}

export function ruleImportEvent(page: string, target: string, inHeader: boolean) {
  const rule = rulePage(page);
  if (!rule?.slug) return null;
  const dest = target.replace(/^\/zh\//, '/').replace(/\/$/, '');
  const method =
    dest === '/docs/alerting/import-export' ? 'yaml' : dest === '/docs/data/integrations/import' ? 'template' : null;
  if (!method) return null;
  const placement = inHeader ? 'header' : 'body';
  return {
    name: `rule_import_${method}_${placement}`,
    params: {
      rule_slug: rule.slug,
      rule_service: rule.service,
      rule_locale: rule.locale,
      import_method: method,
      placement,
    },
  };
}
