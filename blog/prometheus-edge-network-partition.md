# Prometheus alerts during a network partition with Nightingale Edge

December 18, 2026 ·

<!-- -->

7 min read

Eric Qin

Both Prometheus servers had a reading of **75**. Site A sent an alert. Site B stayed quiet. They were running the same rule ID, edited once at the center. Only B had received the edit.

![Nightingale updates the threshold to 90. The isolated site still evaluates 75 against 50, while the connected site evaluates it against 90.](https://n9e.io/assets/images/prometheus-edge-network-partition-0a3f96e7327e7f1d2f675c0bf912e6e4.webp)

The harder question came after we reconnected A. Could we reconstruct the incident from the central event list? We counted the notifications at each receiver first, then looked up the corresponding events at the center. The two records disagreed.

## What survives a network partition?[​](#outcome "Direct link to What survives a network partition?")

We disconnected the edge from the center only. The local Prometheus, Redis, rule engine and webhook receiver stayed reachable. These observations apply to an already running edge.

| Question                                     | Observed in two complete runs                                                                                           |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Can the isolated site still evaluate alerts? | Yes. Its Prometheus query log still showed the last synced threshold, 50.                                               |
| Can it notify locally?                       | Yes. The local receiver recorded two firings and two recoveries per run.                                                |
| Does the central history catch up?           | Neither run recovered those two offline incidents by the final check. A separate pilot produced duplicate history rows. |
| When did the new rule take effect?           | The first query using 90 appeared about 14–15 seconds after reconnecting in these runs.                                 |

If the center can reach all your Prometheus servers, start with the simpler [one-rule, two-cluster test](https://n9e.io/blog/prometheus-alert-rules-multiple-clusters.md). For sites that must work offline, [reproduce the partition](#reproduce-the-test) below.

## What we disconnected[​](#what-we-disconnected "Direct link to What we disconnected")

We ran [Nightingale v9.4.0](https://github.com/ccfos/nightingale/releases/tag/v9.4.0) on one ARM64 Docker host. Two isolated networks stood in for two data centers. The center joined both. Each network had its own **n9e-edge**, **Prometheus 2.54.1**, **Redis 7.4.11** and a small Python service. That service exposed a gauge for Prometheus to scrape and a webhook that logged each notification. No messages went to people.

```
                        n9e center

                   rule + event history

                  /                    \

       link removed                     link kept

               /                          \

       edge-a + Redis A             edge-b + Redis B

          |          |                 |          |

     Prometheus A   hook A        Prometheus B   hook B
```

The edges pulled configuration from the center. Each queried its local Prometheus and sent notifications directly to its local webhook. Both used `http://fixture:8080/hook`, a name that resolved to a different container on each network.

We registered `prom-a` with the `edge-a` engine cluster and `prom-b` with `edge-b`. We selected both data sources in a single rule, evaluated every five seconds with no pending period. Prometheus scraped the gauge every second.

```
lab_pressure > 50
```

The lab waited until **both** [Prometheus query logs](https://prometheus.io/docs/guides/query-log/) showed that expression. It then disconnected the center container from network A. Neither edge restarted. The local networks, scrapers and receivers stayed up.

## How we proved which version ran[​](#how-we-proved-which-version-ran "Direct link to How we proved which version ran")

The first test at A went from 0 to 75 and back to 0. Its receiver got a firing notification and a recovery. Both carried event ID `0`. The edge had failed to get a stored event ID from the center.

We edited the same rule through the center API, changing the threshold to 90. Once B actually queried the new expression, we set **both** gauges to 75. Here's the sequence from the first complete run on December 18, 2026, in UTC. Times use the query log or receiver clock when available.

| Time                | Observation                                                                  |
| ------------------- | ---------------------------------------------------------------------------- |
| 09:24:06            | Both sites query the original rule. We cut the link to A.                    |
| 09:24:11 / 09:24:16 | A's webhook receives the first firing and recovery.                          |
| 09:24:17            | The center confirms the edit to `lab_pressure > 90`.                         |
| 09:24:33            | B queries the new rule.                                                      |
| 09:24:35            | Both Prometheus servers report 75.                                           |
| 09:24:36 / 09:24:38 | A queries `> 50` and sends a notification. B queries `> 90` and stays quiet. |
| 09:24:48            | Raising B alone to 100 produces a notification with event ID 1.              |
| 09:24:51 / 09:24:53 | After both gauges return to 0, A and B each deliver a recovery.              |
| 09:24:54            | We reconnect A. The center has just two rows, both from B.                   |
| 09:25:09            | A first queries `> 90`. It stays quiet at 75 for two more evaluations.       |
| 09:25:24 / 09:25:29 | A fires at 100 and recovers at 0. The center assigns IDs 3 and 4.            |

The positive test at B matters. A missed notification at 75 could also mean a broken webhook. Seeing B query `> 90` and then deliver at 100 checks both the expression and the delivery path.

Selected observations from the runner, with the polling timestamps and container addresses omitted:

```
09:24:36.005Z  A  lab_pressure > 50

09:24:38.003Z  B  lab_pressure > 90

09:24:56.003Z  A  lab_pressure > 50

09:25:01.008Z  A  lab_pressure > 50

09:25:09.002Z  A  lab_pressure > 90
```

A ran the old rule twice **after** the link came back. We observed about 15 seconds from reconnection to the first new query, and about 14 seconds in a second run that waited 30 seconds before the first fault stimulus. These are observations from this configuration. The [configuration refresh](https://github.com/ccfos/nightingale/blob/v9.4.0/memsto/alert_rule_cache.go) and [worker schedule](https://github.com/ccfos/nightingale/blob/v9.4.0/alert/eval/alert_rule.go) run independently. A new heartbeat alone cannot tell you when the new threshold took effect.

## Four local deliveries missing from history[​](#four-local-deliveries-missing-from-history "Direct link to Four local deliveries missing from history")

During each complete run A delivered two firing notifications and two recoveries while disconnected. The edge logged four failures after exhausting three rounds of event persistence. At the final check we found **zero** matching history rows for A's two offline trigger times. The four rows we did find were B's online firing and recovery and A's pair after reconnection.

An earlier pilot turned up a different failure mode. Our initial check assumed the receiver count at A would still be four after reconnection. It was **five**. The extra delivery was a recovery. Two central firing rows shared the first offline trigger time, followed by one recovery. There was no matching pair for the second offline trigger. We kept the failed check in the lab bundle.

A request timeout does not prove the server discarded the request. The [retry code](https://github.com/ccfos/nightingale/blob/v9.4.0/pkg/poster/post.go) allows a repeated write, and the [event handler](https://github.com/ccfos/nightingale/blob/v9.4.0/models/alert_his_event.go#L363-L380) inserts a history row on every persistence attempt it processes. We did not trace the two requests end to end, so the precise cause of the pilot duplicates remains open. Neither outcome shows reliable replay.

## Reproduce the test[​](#reproduce-the-test "Direct link to Reproduce the test")

Download the [scripts, Compose topology and three log files](https://n9e.io/labs/n9e-edge-v9.4.0.zip). On a machine with Python 3.9+, Docker Compose, curl and unzip, run these commands from the directory containing the ZIP. The script checks the official Linux archive against its expected SHA-256 before extracting the edge binary.

```
unzip n9e-edge-v9.4.0.zip

cd n9e-edge-v9.4.0

arch=$(docker version --format '{{.Server.Arch}}')

pkg="n9e-v9.4.0-linux-${arch}.tar.gz"

curl -fLO "https://github.com/ccfos/nightingale/releases/download/v9.4.0/$pkg"

python3 run.py "$pkg"

SETTLE_SECONDS=30 python3 run.py "$pkg"
```

Read the `query`, `webhook`, `history` and `offline trigger` lines together. A passing run checks local delivery, the split in rule versions, and new events after reconnection. It reports late history rows separately. The runner tears down its own containers, networks and volumes on exit.

## Before relying on this in production[​](#before-relying-on-this-in-production "Direct link to Before relying on this in production")

* Keep a working path from each site to its data source, Redis and receiver. We tested a local webhook. We did not disconnect the site's internet uplink or test external chat delivery.
* Keep the edge running. A cold start [requires a successful sync](https://github.com/ccfos/nightingale/blob/v9.4.0/memsto/alert_rule_cache.go#L85-L102).
* Keep receiver receipts and local evaluation logs for the outage window. After the link returns, check the actual PromQL and reconcile trigger times before trusting a count from the central UI.

For the deployment steps and the trade-offs with GitOps, see [managing Prometheus alerts across data centers](https://n9e.io/docs/install/edge.md).

**Nightingale (n9e)** is an Apache-2.0 open-source alerting engine — evaluate and route alert rules across Prometheus, VictoriaMetrics, Loki, Elasticsearch and SQL stores in one web UI.

[Try Live Demo](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=blog\&utm_content=prometheus-edge-network-partition)[5-min Quick Start](https://n9e.io/download.md)[238 Alert Rules](https://n9e.io/alert-rules.md)

**Tags:**

* [Prometheus](https://n9e.io/blog/tags/prometheus.md "Prometheus metrics, rules and operations.")
* [Alerting](https://n9e.io/blog/tags/alerting.md "Designing alert rules that page for the right reasons.")
* [High availability](https://n9e.io/blog/tags/high-availability.md "Keeping monitoring and alerting up when parts of it fail.")

[Edit this page](https://github.com/n9e/n9e.github.io/edit/main/blog/2026-12-18-prometheus-edge-network-partition/index.md)[Report a problem](https://github.com/n9e/n9e.github.io/issues/new?title=Docs%20feedback%3A%20%2Fblog%2Fprometheus-edge-network-partition\&body=Page%3A%20https%3A%2F%2Fn9e.io%2Fblog%2Fprometheus-edge-network-partition%0A%0A)

[Newer post](https://n9e.io/blog/prometheus-alert-rules-multiple-clusters.md)

[How to manage Prometheus alert rules across multiple Kubernetes clusters](https://n9e.io/blog/prometheus-alert-rules-multiple-clusters.md)

[Older post](https://n9e.io/blog/categraf-nightingale-flashduty.md)

[From a Categraf CPU metric to an on-call alert in Flashduty](https://n9e.io/blog/categraf-nightingale-flashduty.md)
