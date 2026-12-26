# 11 posts tagged with "Alerting"

Designing alert rules that page for the right reasons.

[View all tags](https://n9e.io/blog/tags.md)

## [How to manage Prometheus alert rules across multiple Kubernetes clusters](https://n9e.io/blog/prometheus-alert-rules-multiple-clusters.md)

December 26, 2026 ·

<!-- -->

7 min read

Eric Qin

We wanted the payments team to change a threshold once, without editing a YAML file in every cluster. We registered two Prometheus servers in Nightingale and selected both as data sources for **one rule**. Each server answered its own PromQL query.

East was missing two replicas and West was missing one. We changed the threshold from **more than one missing replica** to **any missing replica**. West started alerting. We reverted the edit and replayed the same fault. West stayed quiet again.

![One Nightingale rule checks a replica deficit above one. East has two missing replicas and fires. West has one and stays quiet.](https://n9e.io/assets/images/prometheus-alert-rules-multiple-clusters-d60ff4ea105111e662e2943a1d93bbaf.webp)

**Tags:**

* [Prometheus](https://n9e.io/blog/tags/prometheus.md "Prometheus metrics, rules and operations.")
* [Kubernetes](https://n9e.io/blog/tags/kubernetes.md "Monitoring and alerting on Kubernetes clusters.")
* [Alerting](https://n9e.io/blog/tags/alerting.md "Designing alert rules that page for the right reasons.")

[**Read more**](https://n9e.io/blog/prometheus-alert-rules-multiple-clusters.md)

## [Prometheus alerts during a network partition with Nightingale Edge](https://n9e.io/blog/prometheus-edge-network-partition.md)

December 18, 2026 ·

<!-- -->

7 min read

Eric Qin

Both Prometheus servers had a reading of **75**. Site A sent an alert. Site B stayed quiet. They were running the same rule ID, edited once at the center. Only B had received the edit.

![Nightingale updates the threshold to 90. The isolated site still evaluates 75 against 50, while the connected site evaluates it against 90.](https://n9e.io/assets/images/prometheus-edge-network-partition-0a3f96e7327e7f1d2f675c0bf912e6e4.webp)

**Tags:**

* [Prometheus](https://n9e.io/blog/tags/prometheus.md "Prometheus metrics, rules and operations.")
* [Alerting](https://n9e.io/blog/tags/alerting.md "Designing alert rules that page for the right reasons.")
* [High availability](https://n9e.io/blog/tags/high-availability.md "Keeping monitoring and alerting up when parts of it fail.")

[**Read more**](https://n9e.io/blog/prometheus-edge-network-partition.md)

## [From a Categraf CPU metric to an on-call alert in Flashduty](https://n9e.io/blog/categraf-nightingale-flashduty.md)

December 4, 2026 ·

<!-- -->

2 min read

Eric Qin

A monitoring stack can show healthy dashboards while its route to the on-call engineer is broken. You can check that route with one test host, a short-lived Nightingale rule, and a Flashduty channel reserved for testing.

**Tags:**

* [Prometheus](https://n9e.io/blog/tags/prometheus.md "Prometheus metrics, rules and operations.")
* [Alerting](https://n9e.io/blog/tags/alerting.md "Designing alert rules that page for the right reasons.")

[**Read more**](https://n9e.io/blog/categraf-nightingale-flashduty.md)

## [Grafana Alerting vs Alertmanager: rules, routing and coexistence](https://n9e.io/blog/grafana-alerting-vs-alertmanager.md)

November 5, 2026 ·

<!-- -->

8 min read

Eric Qin

![Two alerting paths: Prometheus rules and Grafana-managed rules can both send alerts to an external Alertmanager](https://n9e.io/assets/images/grafana-alerting-vs-alertmanager-41493bc27d0f814667ae50923227c1ad.webp)

**Choose Prometheus with Alertmanager when your rules belong with your metrics and are maintained as code. Choose Grafana-managed alerting when you need Grafana to evaluate queries across supported data sources and manage conditions through its UI or provisioning tools.** You can also keep Prometheus rules, add Grafana-managed rules for other data, and use the same external Alertmanager for notification delivery.

The important decision is where a rule runs and who owns its notifications. Here is how to make those choices without evaluating the same condition twice.

**Tags:**

* [Prometheus](https://n9e.io/blog/tags/prometheus.md "Prometheus metrics, rules and operations.")
* [Alerting](https://n9e.io/blog/tags/alerting.md "Designing alert rules that page for the right reasons.")
* [Grafana](https://n9e.io/blog/tags/grafana.md "Grafana Alerting, data sources and notification workflows.")

[**Read more**](https://n9e.io/blog/grafana-alerting-vs-alertmanager.md)

## [SQL query alerting: monitor failed orders in MySQL](https://n9e.io/blog/sql-query-alerting-mysql.md)

November 5, 2026 ·

<!-- -->

8 min read

Eric Qin

![A MySQL order-outcomes table feeds a five-minute count query, a threshold and a notification](https://n9e.io/assets/images/sql-query-alerting-mysql-1a36bfcd85b83b15713a2d585902f4b7.webp)

**SQL query alerting runs a query on a schedule and checks a numeric result against a condition.** It is useful when the number you care about already lives in a business database: failed orders, overdue jobs or a queue that has stopped draining.

This example counts failed orders in MySQL over the last five minutes and configures Nightingale to alert when that count stays at five or more for two minutes. It also handles the quiet case: no failed orders should produce a numeric zero that lets the alert recover.

**Tags:**

* [SQL](https://n9e.io/blog/tags/sql.md "Alerting on business data with SQL queries.")
* [Alerting](https://n9e.io/blog/tags/alerting.md "Designing alert rules that page for the right reasons.")

[**Read more**](https://n9e.io/blog/sql-query-alerting-mysql.md)

## [How long should a Prometheus alert wait? Data from 692 rules](https://n9e.io/blog/prometheus-alert-for-duration.md)

November 1, 2026 ·

<!-- -->

9 min read

Eric Qin

![A histogram of for durations across 692 alert rule templates, with 304 rules at 60 seconds](https://n9e.io/assets/images/alert-for-duration-8a11aeeb3b53ac4cd26ec55c82f56d39.webp)

Every alert rule answers two questions: what counts as bad, and how long it has to stay bad. Most review effort goes into the first one, the expression and the threshold. The second is the `for` duration, and it often gets whatever value the tool filled in.

We wanted to know how often that happens, so we counted. Nightingale ships alert rule templates for 49 integrations. **692 rules, and 304 of them (44%) have a `for` duration of exactly 60 seconds**, which is the default in Nightingale's rule editor. This post walks through what the numbers show and what `for` value suits which kind of alert.

**Tags:**

* [Alerting](https://n9e.io/blog/tags/alerting.md "Designing alert rules that page for the right reasons.")
* [Prometheus](https://n9e.io/blog/tags/prometheus.md "Prometheus metrics, rules and operations.")
* [Data](https://n9e.io/blog/tags/data.md "Posts built on numbers from Nightingale's own templates and rule library.")

[**Read more**](https://n9e.io/blog/prometheus-alert-for-duration.md)

## [kube-state-metrics vs metrics-server: which should you use?](https://n9e.io/blog/kube-state-metrics-vs-metrics-server-vs-cadvisor-vs-node-exporter.md)

November 1, 2026 ·

<!-- -->

9 min read

Eric Qin

![Four Kubernetes metric sources: kube-state-metrics, cAdvisor, node\_exporter and metrics-server](https://n9e.io/assets/images/kubernetes-metrics-sources-29962af59a23c3f84206f81323ffa542.webp)

**kube-state-metrics exposes Kubernetes object state for monitoring; metrics-server supplies recent CPU and memory usage through the Metrics API for autoscaling and `kubectl top`.** A Deployment's missing replicas and a Pod's current CPU usage are different questions. A cluster that needs both autoscaling and object-state alerts will commonly use both components.

For a full monitoring setup, add the other two sources: cAdvisor for container resource usage and node\_exporter for the host underneath. This post explains which component answers each question, where to scrape it, and the metric renames that can break an otherwise valid alert query.

**Tags:**

* [Kubernetes](https://n9e.io/blog/tags/kubernetes.md "Monitoring and alerting on Kubernetes clusters.")
* [Prometheus](https://n9e.io/blog/tags/prometheus.md "Prometheus metrics, rules and operations.")
* [Alerting](https://n9e.io/blog/tags/alerting.md "Designing alert rules that page for the right reasons.")

[**Read more**](https://n9e.io/blog/kube-state-metrics-vs-metrics-server-vs-cadvisor-vs-node-exporter.md)

## [MCP server for alerting: six design decisions](https://n9e.io/blog/mcp-server-for-alerting.md)

November 1, 2026 ·

<!-- -->

7 min read

Eric Qin

![An AI client asking which alerts are firing, connected with a user\&#39;s token to Nightingale\&#39;s MCP endpoint](https://n9e.io/assets/images/mcp-server-design-c8e30bb02b115a796a5092ccdd548d47.webp)

Since v9, the Nightingale process is also an MCP server. Claude Code, Cursor or any other MCP client can connect to `/mcp` and ask which alerts are firing, which rules are noisiest, or what a metric did over the last hour.

The tool list was the easy part. The hard questions were about trust. Whose permissions does the AI client have? What can it change? How do you find out afterwards what it did? This post walks through the six decisions we made, and one caveat we haven't solved.

**Tags:**

* [AI and MCP](https://n9e.io/blog/tags/ai.md "AI assistants, MCP servers and how they touch production systems.")
* [Alerting](https://n9e.io/blog/tags/alerting.md "Designing alert rules that page for the right reasons.")

[**Read more**](https://n9e.io/blog/mcp-server-for-alerting.md)

## [Prometheus high availability: storage vs alerting](https://n9e.io/blog/prometheus-high-availability.md)

November 1, 2026 ·

<!-- -->

7 min read

Eric Qin

![Two Prometheus replicas writing to deduplicated storage and sending alerts to a clustered Alertmanager](https://n9e.io/assets/images/prometheus-high-availability-116818454807068016c0d755e596c981.webp)

Ask how to make Prometheus highly available and the usual answer is "run two of them". That is correct, and it is only half the job. Two replicas give you two copies of every alert and two slightly different copies of every time series. Each needs its own fix, and the fixes don't share a configuration.

This post separates the two problems: keeping alerts flowing exactly once, and keeping the data queryable without gaps. It ends with a checklist.

**Tags:**

* [Prometheus](https://n9e.io/blog/tags/prometheus.md "Prometheus metrics, rules and operations.")
* [High availability](https://n9e.io/blog/tags/high-availability.md "Keeping monitoring and alerting up when parts of it fail.")
* [Alerting](https://n9e.io/blog/tags/alerting.md "Designing alert rules that page for the right reasons.")

[**Read more**](https://n9e.io/blog/prometheus-high-availability.md)

## [Symptom-based alerting with Prometheus](https://n9e.io/blog/symptom-based-alerting.md)

November 1, 2026 ·

<!-- -->

7 min read

Eric Qin

![A greyed-out CPU alert next to a highlighted checkout error-rate alert](https://n9e.io/assets/images/symptom-based-alerting-f69a35ab01ce77da6511c872a7877225.webp)

At 3 a.m. an alert says CPU is at 92% on `db-3`. The on-call engineer opens the dashboards. Checkout is fast, errors are flat, and nobody is affected. The alert was true and useless.

A week later, checkout fails for 20 minutes because a dependency returns errors. CPU is fine, memory is fine, every host looks healthy. No alert fires.

Both failures have the same root cause: the rules watch *causes*, not *symptoms*. This post explains the difference, shows what symptom rules look like in PromQL, and explains where cause alerts still earn their place.

**Tags:**

* [Alerting](https://n9e.io/blog/tags/alerting.md "Designing alert rules that page for the right reasons.")
* [Prometheus](https://n9e.io/blog/tags/prometheus.md "Prometheus metrics, rules and operations.")

[**Read more**](https://n9e.io/blog/symptom-based-alerting.md)

[Older entries](https://n9e.io/blog/tags/alerting/page/2.md)
