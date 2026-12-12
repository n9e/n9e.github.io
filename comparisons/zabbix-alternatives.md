# Open-source Zabbix alternatives: pick by scenario, not by ranking

Searching for "Zabbix alternatives" returns ten-item lists with two sentences per tool. This page goes the other way: start with the scenario that fits your stack, then check why you want to leave, where your data and objects would go, and where each candidate does not fit. Nightingale (n9e, 夜莺) is our own project; it appears only in the rows where it genuinely belongs.

## Choose by scenario[​](#choose-by-scenario "Direct link to Choose by scenario")

| Your situation                                                                      | Better fit                                     | Why                                                           |
| ----------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------- |
| Mostly network gear, SNMP, IPMI                                                     | Stay on Zabbix; LibreNMS for pure network      | Discovery and device template libraries are their home ground |
| Metrics already in Prometheus / VictoriaMetrics, lots of Kubernetes                 | Nightingale, or Prometheus + Alertmanager      | Alert on the stores you have; no second collection stack      |
| The team already lives in Grafana, modest alert volume                              | Grafana Alerting                               | One system fewer                                              |
| Product teams configure rules in a UI, permissions by business group, phone and SMS | Nightingale                                    | Those are the things it is built around                       |
| Unified APM with traces, metrics and logs                                           | SigNoz                                         | OpenTelemetry-native                                          |
| A few dozen hosts, want charts right after install                                  | Netdata; or Nightingale with its embedded TSDB | Zero-config start                                             |
| Traditional IT, just want a nicer interface                                         | Checkmk Community (formerly Checkmk Raw)       | Same model family as Zabbix, lowest concept migration cost    |

## 30-minute pilot checklist before you switch[​](#30-minute-pilot-checklist-before-you-switch "Direct link to 30-minute pilot checklist before you switch")

Before committing to a full migration, run one parallel check that matches your workload while Zabbix stays untouched:

* **Network gear & SNMP estate**: point the candidate at 5 representative switches or routers and verify SNMP discovery, interface naming, and trap/OID template coverage. If discovery or templates fall short, keep Zabbix or LibreNMS on network gear and split cloud workloads out.
* **Prometheus & Kubernetes stack**: pick one noisy production rule from your Prometheus `rule_files`, run it in parallel in Nightingale or Grafana Alerting to a dedicated test channel for 48 hours, and compare firing timing, recovery behavior, and label payloads against Zabbix.
* **Traditional hosts & maintenance windows**: install the new agent (such as Categraf or the Checkmk agent) alongside the existing Zabbix agent on 2–3 non-critical hosts, confirm core checks (disk, memory, process, port) plus one recurring mute window, and verify that rollback is a single bulk disable. See [From Zabbix](https://n9e.io/docs/migration/from-zabbix.md) and [Coexistence and rollback plan](https://n9e.io/docs/migration/coexistence.md).

## Why people leave Zabbix[​](#why-people-leave-zabbix "Direct link to Why people leave Zabbix")

Three common reasons, and one counter-example that gets skipped too often.

* **The database becomes the bottleneck.** The `history` and `trends` tables grow with hosts times items; partitioning, the housekeeper and TimescaleDB are all ways of fighting that. Metric time-series stores were built for exactly this data.
* **The environment went cloud-native.** Kubernetes pods appear and vanish by the minute; a host-and-item model needs discovery and agents to keep up, and the metrics for these environments usually already live in Prometheus or VictoriaMetrics. Collecting them again with Zabbix means running two collection stacks.
* **The alerting layer has new requirements.** Noise reduction, permissions by business group, phone and SMS, chat tools, self-healing, AI-assisted investigation. Zabbix can do parts of it, but through script media types and outside systems.

The counter-example: **if the estate is mostly network gear, SNMP and IPMI, the team has years of Zabbix experience and the system runs stably, there is no reason to move.** Two decades of work in that space has no complete open-source substitute.

## Three questions before switching[​](#three-questions-before-switching "Direct link to Three questions before switching")

1. **Where is the data now?** If metrics are already in Prometheus or VictoriaMetrics and logs in Elasticsearch or Loki, the replacement should read those stores rather than collect again. If the data exists only inside Zabbix, the replacement needs its own collection.
2. **What are you monitoring?** Switches, routers and out-of-band IPMI are one world; Kubernetes, cloud databases and microservices are another. The first is about discovery and device templates, the second about query languages and multiple data sources.
3. **Who maintains the alert rules?** SREs only: config files plus GitOps are enough. Product teams: a UI and a permission boundary are hard requirements.

## The seven candidates, one at a time[​](#the-seven-candidates-one-at-a-time "Direct link to The seven candidates, one at a time")

### Prometheus + Alertmanager (Apache-2.0)[​](#prometheus--alertmanager-apache-20 "Direct link to Prometheus + Alertmanager (Apache-2.0)")

The de facto standard for cloud-native metrics: pull model, exporter ecosystem, PromQL. Rules live in YAML and are evaluated by Prometheus; Alertmanager groups, inhibits, silences and routes. It shines exactly where Zabbix struggles: dynamic environments, service discovery, high-cardinality labels. The price is no UI for rules, no permission model, and webhook-first delivery with phone, SMS and most chat tools left to third parties. At moderate scale with a GitOps-comfortable team it is the leanest choice.

### Nightingale (Apache-2.0)[​](#nightingale-apache-20 "Direct link to Nightingale (Apache-2.0)")

An open-source alerting engine hosted by the China Computer Federation's open-source committee. It does not need the data moved: Prometheus, VictoriaMetrics, Elasticsearch, ClickHouse and other sources (<!-- -->10+<!-- --> types) are registered and queried in place; Categraf fills the gaps, with <!-- -->83<!-- --> built-in integrations bundling collector config, dashboards and rules. Rules are configured in the UI, business groups are the permission boundary, phone, SMS, DingTalk, Feishu and WeCom are among <!-- -->20<!-- --> built-in channels, and an AI assistant with <!-- -->74<!-- --> MCP tools runs in-process. Not its ground: network device discovery, Zabbix-style multi-step escalation ladders, and it is not an aggregation layer, so it cannot receive alerts from other systems. Full comparison: [Nightingale vs Zabbix](https://n9e.io/comparisons/zabbix.md).

### Grafana Alerting (AGPL-3.0)[​](#grafana-alerting-agpl-30 "Direct link to Grafana Alerting (AGPL-3.0)")

Grafana's built-in unified alerting: rules across many data sources, an Alertmanager-style notification policy tree, contact points for the main chat tools. If the team already lives in Grafana it is the one-system-fewer option. Watch the OSS permission granularity (fine-grained RBAC is Enterprise), the lack of phone and SMS contact points, and the fact that Grafana OnCall OSS was archived in March 2026 with on-call living in Grafana Cloud. See [Nightingale vs Grafana Alerting](https://n9e.io/comparisons/grafana-alerting.md).

### Checkmk Community (formerly Checkmk Raw, GPL-2.0)[​](#checkmk-community-formerly-checkmk-raw-gpl-20 "Direct link to Checkmk Community (formerly Checkmk Raw, GPL-2.0)")

The same generation of model as Zabbix: agents plus automatic service discovery, thousands of check plugins, complete SNMP and traditional-IT coverage, and a more modern interface. It is the lowest-cost move when what you want is "a nicer Zabbix". Checkmk renamed the open-source Raw Edition to **Checkmk Community** in 2.5 ([Checkmk 2.5 release notes](https://checkmk.com/product/release-notes/2-5-0)); the [Checkmk Micro Core (CMC)](https://docs.checkmk.com/latest/en/cmc.html) and several enterprise features remain commercial.

### Netdata (GPL-3.0)[​](#netdata-gpl-30 "Direct link to Netdata (GPL-3.0)")

Per-second collection, auto-configured dashboards, usable minutes after a single-host install, low footprint. Good for a few dozen machines and teams that want to see charts first; often used alongside Zabbix rather than instead of it. Multi-node views and long retention go through Netdata Cloud, which has free and paid tiers.

### LibreNMS (GPL-3.0)[​](#librenms-gpl-30 "Direct link to LibreNMS (GPL-3.0)")

SNMP-centred network monitoring: discovery, device templates, topology, traffic graphs, alert rules. If Zabbix is mainly your switch-and-router view, LibreNMS is the closest open-source replacement; it is not a general metrics or log alerting platform.

### SigNoz (Apache-2.0)[​](#signoz-apache-20 "Direct link to SigNoz (Apache-2.0)")

An OpenTelemetry-native observability platform with traces, metrics and logs in ClickHouse and built-in alerting. It solves unified APM rather than infrastructure monitoring; "Zabbix alternative" only holds when what you really want is APM.

## What moving from Zabbix to Nightingale involves[​](#what-moving-from-zabbix-to-nightingale-involves "Direct link to What moving from Zabbix to Nightingale involves")

It is a rebuild, not a move: Nightingale has no importer for Zabbix templates or triggers. The work is smaller than it looks, because one Nightingale rule covers every series its query returns; the thousand trigger sets a template generates on a thousand hosts are usually one rule. The order: install Categraf (the Zabbix agent stays), settle the storage, import built-in templates, translate the remaining triggers, build notifications, move maintenance windows, compare in parallel, then stop Zabbix actions first and agents a week later. Every step verifies on its own; rolling back is disabling the Nightingale rules in bulk. Step by step: [From Zabbix](https://n9e.io/docs/migration/from-zabbix.md) and [Coexistence and rollback plan](https://n9e.io/docs/migration/coexistence.md).

## Questions[​](#questions "Direct link to Questions")

**Can Nightingale read Zabbix data directly?**

No. Nightingale data sources are query backends such as Prometheus, VictoriaMetrics and Elasticsearch; the Zabbix history and trends tables are not among them. Leave the history in Zabbix as a read-only archive; nothing has to be moved.

**How long does leaving Zabbix take?**

It depends on the number of custom triggers. Built-in templates cover most of the standard ones; custom triggers and notification actions are rewritten one by one. The usual approach is one business group at a time, each running in parallel for a week or two, with Zabbix never stopping.

**Is there one open-source tool for both network gear and cloud-native alerting?**

None is home ground on both sides. In practice the work is split: Zabbix or LibreNMS keeps the switches, routers and IPMI, Nightingale or Prometheus takes Kubernetes and applications, and notifications land in the same channels.

**Did the Zabbix license change?**

Yes. Zabbix 7.0 moved from GPL-2.0 to AGPL-3.0. Nothing changes for internal deployments; if you embed it in a service offered to others, read the AGPL network clause.

***

Based on each project's public documentation and open-source edition (originally compiled October 2026; Checkmk naming updated December 2026); a guide, not a verdict. Nightingale figures come from build-time data. If something here is out of date, open an issue on [GitHub](https://github.com/n9e/n9e.github.io/issues).

On this page

* [Choose by scenario](#choose-by-scenario)

* [30-minute pilot checklist before you switch](#30-minute-pilot-checklist-before-you-switch)

* [Why people leave Zabbix](#why-people-leave-zabbix)

* [Three questions before switching](#three-questions-before-switching)

* [The seven candidates, one at a time](#the-seven-candidates-one-at-a-time)

  * [Prometheus + Alertmanager (Apache-2.0)](#prometheus--alertmanager-apache-20)
  * [Nightingale (Apache-2.0)](#nightingale-apache-20)
  * [Grafana Alerting (AGPL-3.0)](#grafana-alerting-agpl-30)
  * [Checkmk Community (formerly Checkmk Raw, GPL-2.0)](#checkmk-community-formerly-checkmk-raw-gpl-20)
  * [Netdata (GPL-3.0)](#netdata-gpl-30)
  * [LibreNMS (GPL-3.0)](#librenms-gpl-30)
  * [SigNoz (Apache-2.0)](#signoz-apache-20)

* [What moving from Zabbix to Nightingale involves](#what-moving-from-zabbix-to-nightingale-involves)

* [Questions](#questions)
