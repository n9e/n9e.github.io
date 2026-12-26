# How to manage Prometheus alert rules across multiple Kubernetes clusters

December 26, 2026 ·

<!-- -->

7 min read

Eric Qin

We wanted the payments team to change a threshold once, without editing a YAML file in every cluster. We registered two Prometheus servers in Nightingale and selected both as data sources for **one rule**. Each server answered its own PromQL query.

East was missing two replicas and West was missing one. We changed the threshold from **more than one missing replica** to **any missing replica**. West started alerting. We reverted the edit and replayed the same fault. West stayed quiet again.

![One Nightingale rule checks a replica deficit above one. East has two missing replicas and fires. West has one and stays quiet.](https://n9e.io/assets/images/prometheus-alert-rules-multiple-clusters-d60ff4ea105111e662e2943a1d93bbaf.webp)

[Download the lab with two recorded runs](https://n9e.io/labs/prometheus-multi-cluster-v9.4.1.zip) or [jump to the results](#results).

## Who should own the rule, and where should it run?[​](#choose "Direct link to Who should own the rule, and where should it run?")

If the team is happy reviewing changes in Git, a shared rule definition with an automated rollout may solve the entire problem. If teams need to edit thresholds themselves, the choice also depends on who can change a rule and which servers it should query.

| Approach                                                                                                  | Where you change the rule                                                | Where evaluation happens                                       | What to check before choosing                                                                                                                                                                                 |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [GitOps with Prometheus Operator](https://prometheus-operator.dev/docs/getting-started/design/)           | A shared template in Git, deployed as a `PrometheusRule` in each cluster | Each Prometheus instance that selects those rules              | Confirm each target selects the intended namespace and rule labels. Check rollout status in every cluster.                                                                                                    |
| [Grafana-managed alert rules](https://grafana.com/docs/grafana/latest/alerting/fundamentals/alert-rules/) | Grafana UI or provisioning                                               | Grafana queries the configured backends                        | A good starting point for teams already working in Grafana. Verify [folder access](https://grafana.com/docs/grafana/latest/alerting/set-up/configure-rbac/access-folders/) and data source access separately. |
| [Thanos Ruler](https://thanos.io/tip/components/rule.md/)                                                 | Rule files supplied to the Ruler                                         | Ruler runs queries through the configured Query API            | Useful when a rule needs a global view. Check how partial results and a lost query path affect the decision.                                                                                                  |
| [Nightingale with multiple data sources](https://n9e.io/docs/alerting/scope.md)                           | One business group's rule in the UI or API                               | A separate evaluation for every matched Prometheus data source | Use this when each cluster should have its own incident. Start with an explicit list of sources.                                                                                                              |

Suppose East is missing two replicas and West is missing one. A rule that fires when **a cluster** is missing more than one should fire only in East. A rule about **the total deficit across the fleet** needs a query path that can see both clusters together. Selecting two data sources in Nightingale does not add their results together.

## Set up one rule for two clusters[​](#setup "Direct link to Set up one rule for two clusters")

1. [Register both Prometheus query endpoints](https://n9e.io/docs/data/prometheus.md). Call them `east` and `west`. Keep their scrapes and storage in place. Check the same query against each endpoint.
2. [Give the payments team write access](https://n9e.io/docs/security/business-groups.md#team-check) to its own business group. Give the inventory team its own group. Use an ordinary account to verify each boundary. Rule ownership alone does not restrict which time series a shared data source can return.
3. Create a Prometheus alert in the payments group. Select **Exact match → In** and put both sources **in one selector**. Separate selector rows are intersected. Two rows that each select a different single source would match neither.
4. Attach a test receiver and include the cluster, namespace and deployment in the message. If Prometheus already evaluates this rule, leave the existing on-call path in place while you [compare both systems](https://n9e.io/docs/migration/from-zabbix.md#lab).

Here is the expression from the experiment. It checks the `checkout` Deployment in the `payments` namespace.

```
(

  kube_deployment_spec_replicas{namespace="payments",deployment="checkout"}

  - kube_deployment_status_replicas_available{namespace="payments",deployment="checkout"}

) > 1
```

The lab attaches the `cluster` label at scrape time. Check that it exists on the series returned by each endpoint. A cluster name in a dashboard or a remote-write configuration alone does not verify that.

This small rule deliberately ignores rollout state. For an alert that accounts for an update in progress, see [KubeDeploymentReplicasMismatch](https://n9e.io/alert-rules/kubernetes/kubedeploymentreplicasmismatch.md). If either input series disappears, subtraction can produce no result. Check scrape health and absent metrics separately.

## Reproduce the test[​](#run "Direct link to Reproduce the test")

Unzip the [experiment bundle](https://n9e.io/labs/prometheus-multi-cluster-v9.4.1.zip) and run these commands with Python 3.9+ and Docker Compose v2+.

```
cd prometheus-multi-cluster-v9.4.1

python3 run.py
```

The runner creates a private network with Nightingale v9.4.1, two independent Prometheus v2.54.1 servers and a Python fixture. The fixture supplies synthetic kube-state-metrics gauges and records every webhook. You do not need a Kubernetes cluster, credentials for your production systems or a real notification channel.

The script [imports a Prometheus rule](https://n9e.io/docs/alerting/import-export.md#import-prometheus-alerting-rules) **once** into Nightingale. Neither Prometheus server loads a rule file. Both scrape every second. Nightingale evaluates every five seconds with a ten-second hold. The runner waits for two evaluations of the expected expression on **each** source before introducing the fault.

We kept a second `checkout` Deployment in the `inventory` namespace at zero available replicas throughout the experiment. If the rule lost its namespace filter, that Deployment would also match. We also tried to disable the payments rule using the inventory account. The API returned HTTP 403 and the rule remained enabled.

## What actually fired?[​](#results "Direct link to What actually fired?")

Each phase started with three available replicas in each cluster. We dropped East to one and West to two, then restored both to three. These are the receiver timestamps from the first run on December 26, 2026 (UTC). Each pair shows firing → recovery.

| Rule ID | Threshold   | East                | West                | Webhooks |
| ------- | ----------- | ------------------- | ------------------- | -------- |
| 1       | Deficit > 1 | 05:09:41 → 05:09:46 | Quiet               | 2        |
| 1       | Deficit > 0 | 05:10:26 → 05:10:31 | 05:10:26 → 05:10:31 | 4        |
| 1       | Back to > 1 | 05:11:11 → 05:11:16 | Quiet               | 2        |

The important check was **why West stayed quiet**. Its evaluation records showed the updated expression running against its own data source, with zero matches in the first and last phases. During the middle phase the same source produced an alert and a recovery. That positive check ruled out a broken receiver as the explanation.

Both runs produced eight webhooks and matching event history. No notification came from the inventory namespace. See the `evaluation` and `delivery` lines in the bundled logs. The times will differ on your machine.

## What changes if a cluster loses connectivity?[​](#partition "Direct link to What changes if a cluster loses connectivity?")

In this experiment the central engine could reach both Prometheus servers. If you need a site to keep evaluating during a network partition, put a running [Nightingale edge engine](https://n9e.io/docs/install/edge.md) near its data source and give it a reachable local notification path.

In our [separate network partition test](https://n9e.io/blog/prometheus-edge-network-partition.md), an isolated site kept its previous threshold while the connected site received a new one. The local receiver saw events that were missing from the center's history. Verify both paths before promising a complete incident timeline.

## Roll out one team at a time[​](#rollout "Direct link to Roll out one team at a time")

* Compare both the expression and the data source ID in [evaluation records](https://n9e.io/docs/alerting/execution-records.md). Check a cluster that should fire and one that should stay quiet.
* Keep a copy of the previous rule and its selector. Revert the threshold and replay the same inputs before widening the scope.
* Estimate query load per data source. A rule covering 20 sources causes 20 independent evaluations per interval. An expensive query will run on every matched source.
* If two endpoints are replicas of the same Prometheus deployment, [check the HA and deduplication design](https://n9e.io/blog/prometheus-high-availability.md) before selecting both. Two data sources can create two incidents for the same series.

**Nightingale (n9e)** is an Apache-2.0 open-source alerting engine — evaluate and route alert rules across Prometheus, VictoriaMetrics, Loki, Elasticsearch and SQL stores in one web UI.

[Try Live Demo](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=blog\&utm_content=prometheus-alert-rules-multiple-clusters)[5-min Quick Start](https://n9e.io/download.md)[238 Alert Rules](https://n9e.io/alert-rules.md)

**Tags:**

* [Prometheus](https://n9e.io/blog/tags/prometheus.md "Prometheus metrics, rules and operations.")
* [Kubernetes](https://n9e.io/blog/tags/kubernetes.md "Monitoring and alerting on Kubernetes clusters.")
* [Alerting](https://n9e.io/blog/tags/alerting.md "Designing alert rules that page for the right reasons.")

[Edit this page](https://github.com/n9e/n9e.github.io/edit/main/blog/2026-12-26-prometheus-alert-rules-multiple-clusters/index.md)[Report a problem](https://github.com/n9e/n9e.github.io/issues/new?title=Docs%20feedback%3A%20%2Fblog%2Fprometheus-alert-rules-multiple-clusters\&body=Page%3A%20https%3A%2F%2Fn9e.io%2Fblog%2Fprometheus-alert-rules-multiple-clusters%0A%0A)

[Older post](https://n9e.io/blog/prometheus-edge-network-partition.md)

[Prometheus alerts during a network partition with Nightingale Edge](https://n9e.io/blog/prometheus-edge-network-partition.md)
