BLOG

# Nightingale Blog

Notes on alerting, Prometheus and Kubernetes monitoring from the Nightingale maintainers: data from our rule library, migration guides and design write-ups.

[Alerting](https://n9e.io/blog/tags/alerting.md)[Prometheus](https://n9e.io/blog/tags/prometheus.md)[Kubernetes](https://n9e.io/blog/tags/kubernetes.md)[High availability](https://n9e.io/blog/tags/high-availability.md)[Grafana](https://n9e.io/blog/tags/grafana.md)[SQL](https://n9e.io/blog/tags/sql.md)[Data](https://n9e.io/blog/tags/data.md)[AI and MCP](https://n9e.io/blog/tags/ai.md)

[![](https://n9e.io/img/blog/prometheus-alert-rules-multiple-clusters.webp)](https://n9e.io/blog/prometheus-alert-rules-multiple-clusters.md)

## [How to manage Prometheus alert rules across multiple Kubernetes clusters](https://n9e.io/blog/prometheus-alert-rules-multiple-clusters.md)

Apply one PromQL alert to two Prometheus servers, change its threshold once and roll it back. Compare GitOps, Grafana Alerting, Thanos Ruler and Nightingale.

Dec 26, 2026·7

<!-- -->

min read

* [Prometheus](https://n9e.io/blog/tags/prometheus.md)
* [Kubernetes](https://n9e.io/blog/tags/kubernetes.md)
* [Alerting](https://n9e.io/blog/tags/alerting.md)

[![](https://n9e.io/img/blog/prometheus-edge-network-partition.webp)](https://n9e.io/blog/prometheus-edge-network-partition.md)

## [Prometheus alerts during a network partition with Nightingale Edge](https://n9e.io/blog/prometheus-edge-network-partition.md)

What happens to local Prometheus alerts when a site loses its link to the center? Compare rule versions, four webhook receipts and missing history in a two-site lab.

Dec 18, 2026·7

<!-- -->

min read

* [Prometheus](https://n9e.io/blog/tags/prometheus.md)
* [Alerting](https://n9e.io/blog/tags/alerting.md)
* [High availability](https://n9e.io/blog/tags/high-availability.md)

[![](https://n9e.io/img/og-en.png)](https://n9e.io/blog/categraf-nightingale-flashduty.md)

## [From a Categraf CPU metric to an on-call alert in Flashduty](https://n9e.io/blog/categraf-nightingale-flashduty.md)

Follow a single CPU alert from Categraf collection through Nightingale evaluation to acknowledgment and recovery in Flashduty On-call.

Dec 4, 2026·2

<!-- -->

min read

* [Prometheus](https://n9e.io/blog/tags/prometheus.md)
* [Alerting](https://n9e.io/blog/tags/alerting.md)

[![](https://n9e.io/img/blog/grafana-alerting-vs-alertmanager.webp)](https://n9e.io/blog/grafana-alerting-vs-alertmanager.md)

## [Grafana Alerting vs Alertmanager: rules, routing and coexistence](https://n9e.io/blog/grafana-alerting-vs-alertmanager.md)

Grafana Alerting vs Alertmanager (Grafana alerts vs Prometheus alerts): compare rule evaluation, routing, external Alertmanager forwarding and coexistence.

Nov 5, 2026·8

<!-- -->

min read

* [Prometheus](https://n9e.io/blog/tags/prometheus.md)
* [Alerting](https://n9e.io/blog/tags/alerting.md)
* [Grafana](https://n9e.io/blog/tags/grafana.md)

[![](https://n9e.io/img/blog/sql-query-alerting-mysql.webp)](https://n9e.io/blog/sql-query-alerting-mysql.md)

## [SQL query alerting: monitor failed orders in MySQL](https://n9e.io/blog/sql-query-alerting-mysql.md)

Build a MySQL query alert for failed orders in Nightingale: bounded SQL window, numeric fields, stable labels, zero-row recovery and query-cost checks.

Nov 5, 2026·8

<!-- -->

min read

* [SQL](https://n9e.io/blog/tags/sql.md)
* [Alerting](https://n9e.io/blog/tags/alerting.md)

[![](https://n9e.io/img/blog/alert-for-duration.webp)](https://n9e.io/blog/prometheus-alert-for-duration.md)

## [How long should a Prometheus alert wait? Data from 692 rules](https://n9e.io/blog/prometheus-alert-for-duration.md)

We counted the for duration and severity of 692 alert rule templates. 44% use the 60s default. Here is when for: 0, 60s, 15m and 1h are the right choice.

Nov 1, 2026·9

<!-- -->

min read

* [Alerting](https://n9e.io/blog/tags/alerting.md)
* [Prometheus](https://n9e.io/blog/tags/prometheus.md)
* [Data](https://n9e.io/blog/tags/data.md)

[![](https://n9e.io/img/blog/kubernetes-metrics-sources.webp)](https://n9e.io/blog/kube-state-metrics-vs-metrics-server-vs-cadvisor-vs-node-exporter.md)

## [kube-state-metrics vs metrics-server: which should you use?](https://n9e.io/blog/kube-state-metrics-vs-metrics-server-vs-cadvisor-vs-node-exporter.md)

Compare kube-state-metrics and metrics-server, then see where cAdvisor and node\_exporter fit for autoscaling, resource monitoring and Kubernetes alerts.

Nov 1, 2026·9

<!-- -->

min read

* [Kubernetes](https://n9e.io/blog/tags/kubernetes.md)
* [Prometheus](https://n9e.io/blog/tags/prometheus.md)
* [Alerting](https://n9e.io/blog/tags/alerting.md)

[![](https://n9e.io/img/blog/mcp-server-design.webp)](https://n9e.io/blog/mcp-server-for-alerting.md)

## [MCP server for alerting: six design decisions](https://n9e.io/blog/mcp-server-for-alerting.md)

How Nightingale's built-in MCP server handles permissions, write access and audit: token RBAC, opt-in write tools, no delete tools, and one caveat.

Nov 1, 2026·7

<!-- -->

min read

* [AI and MCP](https://n9e.io/blog/tags/ai.md)
* [Alerting](https://n9e.io/blog/tags/alerting.md)

[![](https://n9e.io/img/blog/prometheus-high-availability.webp)](https://n9e.io/blog/prometheus-high-availability.md)

## [Prometheus high availability: storage vs alerting](https://n9e.io/blog/prometheus-high-availability.md)

Running two Prometheus replicas is half of HA. See how Alertmanager clustering, replica labels and Thanos, Mimir or VictoriaMetrics deduplication fit.

Nov 1, 2026·7

<!-- -->

min read

* [Prometheus](https://n9e.io/blog/tags/prometheus.md)
* [High availability](https://n9e.io/blog/tags/high-availability.md)
* [Alerting](https://n9e.io/blog/tags/alerting.md)

[![](https://n9e.io/img/blog/symptom-based-alerting.webp)](https://n9e.io/blog/symptom-based-alerting.md)

## [Symptom-based alerting with Prometheus](https://n9e.io/blog/symptom-based-alerting.md)

Symptom-based vs cause-based alerting with PromQL examples: error ratio, latency and probe rules that page, plus where CPU, disk and cert alerts fit.

Nov 1, 2026·7

<!-- -->

min read

* [Alerting](https://n9e.io/blog/tags/alerting.md)
* [Prometheus](https://n9e.io/blog/tags/prometheus.md)

[Older entries](https://n9e.io/blog/page/2.md)
