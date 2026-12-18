# How to choose an open-source alerting platform

IT alerting platforms — often searched as **open-source alert management** or **Alertmanager alternatives** — compare across three layers once telemetry exists: **rule evaluation** (querying metrics, logs and SQL with team RBAC), **alert aggregation** (deduplicating and correlating events across tools), and **on-call delivery** (schedules, escalations and voice/SMS wake-ups). Below, the leading open-source choices are grouped by layer and compared by deployment and operating requirements.

## Three kinds of tool[​](#three-kinds-of-tool "Direct link to Three kinds of tool")

| Kind              | What it does                                                                       | Examples                                                                                                     |
| ----------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Alerting engine   | Runs queries itself, evaluates, cuts noise, delivers                               | Prometheus + Alertmanager, Grafana Alerting, Nightingale                                                     |
| Aggregation layer | Receives alerts other systems already produced; deduplicates, correlates, delivers | Keep, Alerta                                                                                                 |
| On-call delivery  | Schedules, escalations, phone wake-ups                                             | [GoAlert](https://github.com/target/goalert) (open source); commercial tools; Grafana OnCall OSS is archived |

Step one is deciding which layer you lack. Data with no alerts yet: an engine. Three systems each already alerting: an aggregation layer. Alerts accurate enough but nobody answering the phone: on-call delivery.

## Do rules live in files or in a UI?[​](#do-rules-live-in-files-or-in-a-ui "Direct link to Do rules live in files or in a UI?")

In the Alertmanager world, rules are Prometheus YAML managed by reload and GitOps, with no UI editing and no permission model. Grafana Alerting and Nightingale both configure in the UI and both export and import. Ownership differs: Grafana uses folders and org roles, with fine-grained RBAC in Enterprise; Nightingale uses business groups, which are also the permission boundary and decide who can see, who can edit and where mutes apply. If only SREs maintain rules, files plus GitOps are the leanest option; if product teams configure their own, a UI and a permission boundary are hard requirements.

## Alertmanager alternatives: UI add-on vs replacing the alerting layer[​](#alertmanager-alternatives-ui-add-on-vs-replacing-the-alerting-layer "Direct link to Alertmanager alternatives: UI add-on vs replacing the alerting layer")

Most people searching for an Alertmanager UI or an Alertmanager alternative want one of two things, and they lead to different architectures.

* **A better view of firing alerts (keep Alertmanager).** Alertmanager's built-in web UI (port 9093) lists alerts and lets you create silences. [karma](https://github.com/prymitive/karma) adds grouping and a dashboard across several Alertmanagers, and Grafana can add Alertmanager as a data source to browse alerts and manage silences. All of these sit on top of Alertmanager and keep your existing YAML files, `group_by` rules and `inhibit_rules` intact.

* **Editing rules, routing and mutes in a UI with team permissions (replace Alertmanager).** None of the dashboards above edit Prometheus rule files or `alertmanager.yml`. To move authoring and access control into a UI, replace the alerting layer itself:

  <!-- -->

  * **Grafana Alerting** works well as an Alertmanager alternative if your team already lives in Grafana, needs multi-source rules, and org/folder permissions plus standard chat contact points are enough.
  * **Nightingale (n9e)** fits when multiple product teams need business-group RBAC, rules across Prometheus, logs and SQL databases, built-in phone/SMS/IM delivery, or AI-assisted investigation. It queries Prometheus directly and replaces Alertmanager rather than receiving alerts from it — see [Nightingale vs Prometheus + Alertmanager](https://n9e.io/comparisons/prometheus-alertmanager.md) and [Migrating from Prometheus + Alertmanager](https://n9e.io/docs/migration/from-alertmanager.md).

## Is the data in one place or several?[​](#is-the-data-in-one-place-or-several "Direct link to Is the data in one place or several?")

For the evaluation and delivery choices within the Prometheus ecosystem, see [Grafana Alerting vs Alertmanager](https://n9e.io/blog/grafana-alerting-vs-alertmanager.md), including a setup where both evaluators share an external Alertmanager.

Prometheus evaluates PromQL rules and sends firing alerts to Alertmanager; Grafana-managed rules and Loki or Mimir rulers can also forward alerts into a configured external Alertmanager for unified grouping and routing (see [Grafana's external Alertmanager configuration](https://grafana.com/docs/grafana/latest/alerting/set-up/configure-alertmanager/)). Alertmanager itself does not query any data source. Grafana Alerting spans any data source it supports alerting on. Nightingale registers Prometheus, VictoriaMetrics, Elasticsearch, Loki, ClickHouse, MySQL and others, <!-- -->10+<!-- --> types, so metric, log and SQL rules all live in one place. Keep and Alerta do not query data; they only receive alerts.

For a concrete business-database example, [SQL query alerting with MySQL](https://n9e.io/blog/sql-query-alerting-mysql.md) covers counting failed orders, preserving zero values and checking recovery.

## Can a site still alert if it loses the link to the center?[​](#multi-site "Direct link to Can a site still alert if it loses the link to the center?")

For a rule such as “the local API is down”, check where the query runs and whether the receiver is reachable from that site.

| Architecture                                                      | What happens during a partition?                                                                                | When to choose it                                                                |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| A central evaluator queries remote Prometheus servers             | The center can no longer query the isolated site. A failed query alone cannot tell you whether the API is down. | Rules need a global view and the link is reliable.                               |
| GitOps distributes rules to each local Prometheus                 | Each site keeps evaluating its loaded rules. A local Alertmanager can deliver to reachable receivers.           | The team already reviews and ships YAML through Git.                             |
| Nightingale manages rules centrally, with `n9e-edge` at each site | A running edge continues with its last synced rules and local data. New edits wait for reconnection.            | Teams want a shared web UI with business-group permissions and local evaluation. |

In our [two-site test](https://n9e.io/blog/prometheus-edge-network-partition.md), both sites read 75. The isolated site fired at its old threshold of 50, while the connected site had already switched to 90. The [edge deployment guide](https://n9e.io/docs/install/edge.md) covers local dependencies, cold starts and gaps in central history.

## What cuts the noise: grouping, inhibition, mutes, subscriptions[​](#what-cuts-the-noise-grouping-inhibition-mutes-subscriptions "Direct link to What cuts the noise: grouping, inhibition, mutes, subscriptions")

This is where the three engines differ most.

* **Alertmanager**: label-based grouping into one message (`group_by`), cross-rule inhibition (`inhibit_rules`), one-off silences, recurring mute intervals on routes. A clean model, all in config files.
* **Grafana Alerting**: embeds an Alertmanager, so grouping and silences match, but Grafana-managed alerts do not support inhibition rules.
* **Nightingale**: no label grouping, one event per notification. Noise is cut by merging at the rule level (one rule covers every series its query returns), fixed and recurring mutes (optionally muting notifications while keeping the event), subscription rules (conditional copies, timeout escalation) and event pipelines (processors that rewrite, drop or call back). Cross-rule inhibition has no declarative form; it is a pipeline rewrite.
* **Keep / Alerta**: deduplication and correlation are their main job, on alerts some other system produced.

If the on-call flow depends on seeing a group of alerts in one message, the Alertmanager family fits better. If events must be routed to different people by business condition and rewritten before delivery, Nightingale fits better.

## How does the on-call person get woken up?[​](#how-does-the-on-call-person-get-woken-up "Direct link to How does the on-call person get woken up?")

Among the open-source engines only Nightingale ships phone and SMS media types, alongside DingTalk, Feishu, WeCom, Slack, Telegram and others, <!-- -->20<!-- --> channels in total. Alertmanager receivers are email, Slack, PagerDuty and webhooks first; Grafana contact points cover the main chat tools and also lack phone and SMS. None of the three engines includes on-call rotation schedules: teams needing self-hosted rotations pair them with an open-source scheduler such as [GoAlert](https://github.com/target/goalert) or a commercial on-call product, as Grafana OnCall OSS was archived in March 2026.

## Who can change a rule, and where is the boundary?[​](#who-can-change-a-rule-and-where-is-the-boundary "Direct link to Who can change a rule, and where is the boundary?")

Alertmanager and Prometheus have no authentication or permissions; isolation happens at the deployment level. Grafana OSS has org roles and folder permissions. Nightingale has users, teams and business groups; rules, mutes, subscriptions and targets belong to a business group, and data sources can be granted per group. When several product teams share one alerting platform, this question usually decides.

For example, a payments team and a checkout team each hold write permission on their own business group so neither can edit or silence the other's rules, while a shared SRE or on-call team gets cross-group read-only access to review firing alerts and runbooks. See [Business group authorization](https://n9e.io/docs/security/business-groups.md) for the setup steps.

## What can AI do here?[​](#what-can-ai-do-here "Direct link to What can AI do here?")

Alertmanager has no built-in AI. Grafana Assistant is Cloud-only; OSS relies on the LLM plugin and a separate MCP server. Nightingale runs an AI assistant and <!-- -->74<!-- --> MCP tools in-process across <!-- -->13<!-- --> toolsets, read tools on by default, write tools off, no delete tools; clients such as Claude Code and Cursor connect to the `/mcp` endpoint directly and inherit the user's token permissions. Keep applies AI to alert correlation.

## One table[​](#one-table "Direct link to One table")

| Dimension                 | Prometheus + Alertmanager                                               | Grafana Alerting            | Nightingale                           | Keep                                   | Alerta            |
| ------------------------- | ----------------------------------------------------------------------- | --------------------------- | ------------------------------------- | -------------------------------------- | ----------------- |
| Kind                      | Engine                                                                  | Engine                      | Engine                                | Aggregation                            | Aggregation       |
| Where rules live          | YAML files                                                              | UI + provisioning           | UI + import/export                    | Does not evaluate                      | Does not evaluate |
| Data sources              | Prometheus (external Alertmanager can also receive from Grafana / Loki) | Any alerting-capable source | 10+<!-- --> types: metrics, logs, SQL | Receives alerts                        | Receives alerts   |
| Grouping into one message | Yes                                                                     | Yes                         | No                                    | Correlation                            | Correlation       |
| Cross-rule inhibition     | Yes                                                                     | No                          | Pipeline rewrite                      | Correlation rules                      | Correlation rules |
| Phone and SMS             | Third party                                                             | Third party                 | Built in                              | Third party                            | Third party       |
| Permission model          | None                                                                    | Roles + folders             | Business-group RBAC                   | Yes                                    | Yes               |
| Built-in AI               | None                                                                    | Cloud only                  | Assistant + MCP                       | Alert correlation                      | None              |
| License                   | Apache-2.0                                                              | AGPL-3.0                    | Apache-2.0                            | Open core with an enterprise directory | Apache-2.0        |

## Recommendations by team profile[​](#recommendations-by-team-profile "Direct link to Recommendations by team profile")

* **Small team, all data in Prometheus, comfortable with GitOps**: Prometheus + Alertmanager. Fewest components, cleanest model.
* **Heavy Grafana users, moderate alert volume, contact points suffice**: Grafana Alerting. One system fewer.
* **Several data sources, product teams configuring their own rules, phone and SMS and chat tools required, AI-assisted investigation wanted**: Nightingale. Full comparisons: [Nightingale vs Prometheus + Alertmanager](https://n9e.io/comparisons/prometheus-alertmanager.md) and [Nightingale vs Grafana Alerting](https://n9e.io/comparisons/grafana-alerting.md).
* **Three monitoring systems already alerting, want one inbox**: an aggregation layer such as Keep or Alerta. Nightingale is not one.
* **Coming from Zabbix**: start with [Zabbix alternatives](https://n9e.io/comparisons/zabbix-alternatives.md), then [Nightingale vs Zabbix](https://n9e.io/comparisons/zabbix.md).

## Questions[​](#questions "Direct link to Questions")

**Is an alerting platform the same thing as a monitoring system?**

No. A monitoring system usually has four layers: collection, storage, visualization and alerting. This page is about the last one only: evaluation, noise reduction, delivery. Prometheus is storage plus evaluation, Grafana is visualization plus an alerting module, Nightingale is an engine built for the alerting layer alone.

**Can Nightingale receive alerts from Alertmanager or Zabbix?**

No. Nightingale is an alerting engine that runs its own queries; it has no inbound alert endpoint. To consolidate alerts other systems already produce, look at aggregation layers such as Keep or Alerta.

**Is there a UI for Alertmanager?**

Alertmanager ships a web UI for viewing alerts and creating silences, and karma or Grafana add richer alert dashboards on top. None of them edit alert rules or routing; those stay in YAML files. If you want rules, routing and mutes managed in a UI with permissions, the alerting layer itself has to change, for example to Grafana Alerting or Nightingale.

**Do the open-source editions have phone and SMS?**

Nightingale does; phone and SMS are built-in media types in its open-source edition. Alertmanager and Grafana OSS have neither and rely on third parties or a separate open-source on-call tool such as GoAlert; Grafana OnCall OSS was archived in March 2026.

***

Based on each project's public documentation and open-source edition as of October 2026; a guide, not a verdict. Nightingale figures come from build-time data. If something here is out of date, open an issue on [GitHub](https://github.com/n9e/n9e.github.io/issues).

On this page

* [Three kinds of tool](#three-kinds-of-tool)
* [Do rules live in files or in a UI?](#do-rules-live-in-files-or-in-a-ui)
* [Alertmanager alternatives: UI add-on vs replacing the alerting layer](#alertmanager-alternatives-ui-add-on-vs-replacing-the-alerting-layer)
* [Is the data in one place or several?](#is-the-data-in-one-place-or-several)
* [Can a site still alert if it loses the link to the center?](#multi-site)
* [What cuts the noise: grouping, inhibition, mutes, subscriptions](#what-cuts-the-noise-grouping-inhibition-mutes-subscriptions)
* [How does the on-call person get woken up?](#how-does-the-on-call-person-get-woken-up)
* [Who can change a rule, and where is the boundary?](#who-can-change-a-rule-and-where-is-the-boundary)
* [What can AI do here?](#what-can-ai-do-here)
* [One table](#one-table)
* [Recommendations by team profile](#recommendations-by-team-profile)
* [Questions](#questions)
