# Centralized Prometheus Alert Management with Local Rule Evaluation Across Multiple Data Centers

Compare central evaluation, GitOps and Nightingale. Configure n9e-edge at two Prometheus sites and verify which rules run and which notifications arrive during a network partition.

Last reviewed 2026-12-18

Manage one PromQL alert rule in Nightingale and have two sites evaluate it against their own Prometheus servers. When site A loses its link to the center, **a running n9e-edge keeps evaluating the last rules it synced**. To reach the people on call, it also needs a working route to the notification service.

This guide covers a break in the link to the center. Prometheus, Redis, the edge process and the local receiver at each site stay up.

## Choose where rules run[​](#choose "Direct link to Choose where rules run")

| Capability                          | Central evaluation                       | GitOps + Prometheus at each site                           | Nightingale + n9e-edge                                                        |
| ----------------------------------- | ---------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Manage rules centrally              | Central configuration                    | Git repository with per-site delivery                      | Central web UI                                                                |
| Local evaluation during a partition | No local evaluator                       | Continues with loaded rules                                | Running edges use the last synced rules                                       |
| Team self-service                   | Depends on the platform                  | Teams can submit changes. A web editor needs extra tooling | Teams manage their own business groups                                        |
| Permissions per team                | Depends on the platform                  | Design repository or namespace access                      | [Business group permissions](https://n9e.io/docs/security/business-groups.md) |
| Local notification delivery         | Depends on the notification architecture | Use a local Alertmanager                                   | Edge sends directly to reachable receivers                                    |

If your SREs already review and distribute [Prometheus rules](https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/) through Git, you can keep that workflow. Choose the edge setup below when teams need a shared UI to edit rules with separate permissions. Plan global queries separately. An evaluator at A cannot retrieve metrics from B if the link between them fails.

## 1. Prepare the center and two sites[​](#topology "Direct link to 1. Prepare the center and two sites")

This example uses the [Nightingale v9.4.0 Linux release](https://github.com/ccfos/nightingale/releases/tag/v9.4.0). Run `n9e` at the center. Take `n9e-edge` and `etc/edge/` from the matching archive for each site. Keep your existing scrapers and storage.

| Site | Engine cluster name | Prometheus data source | Local dependencies        |
| ---- | ------------------- | ---------------------- | ------------------------- |
| A    | `edge-a`            | `prom-a`               | Redis and a receiver at A |
| B    | `edge-b`            | `prom-b`               | Redis and a receiver at B |

Check that each edge can reach the center, its own Prometheus query endpoint and its own Redis. **Give the sites different engine cluster names.** Instances in a single cluster share evaluation work, which could assign a rule to a different site.

## 2. Enable the center's service API[​](#center "Direct link to 2. Enable the center's service API")

Edit the existing sections in the center's `etc/config.toml`. Replace the placeholder and restrict access to trusted services. The example uses HTTP on an isolated network. Use TLS or a protected transport when sending credentials across networks.

```
[HTTP.APIForService]

Enable = true



[HTTP.APIForService.BasicAuth]

user001 = "<dedicated random secret>"
```

Apply the configuration. The edges should now be able to authenticate and pull configuration. The service API is off by default. The edges do not need direct access to the center's database.

## 3. Start the local evaluators[​](#edge "Direct link to 3. Start the local evaluators")

At A, edit the following fields in `etc/edge/edge.toml`, leaving the other settings intact. Replace `center` and `cache` with addresses reachable from A. Use the same credentials as on the center. At B, change the engine name to `edge-b` and point Redis at B's local instance.

```
[CenterApi]

Addrs = ["http://center:17000"]

BasicAuthUser = "user001"

BasicAuthPass = "<dedicated random secret>"

Timeout = 9000



[Alert.Heartbeat]

EngineName = "edge-a"



[Redis]

Address = "cache:6379"

RedisType = "standalone"
```

Run this from the extracted release directory. The default `etc` directory holds the center configuration. Pass `etc/edge` explicitly.

```
./n9e-edge --configs etc/edge
```

Check that the center sees heartbeats from both `edge-a` and `edge-b`. Startup requires a full configuration sync. If an edge never appears, check service authentication, name resolution and local Redis. See [Troubleshoot a disconnected edge](https://n9e.io/docs/troubleshooting/edge-disconnected.md).

## 4. Associate data sources and route notifications[​](#routing "Direct link to 4. Associate data sources and route notifications")

1. Register two [Prometheus data sources](https://n9e.io/docs/data/prometheus.md). Set **Associated alerting engine cluster** to `edge-a` for `prom-a` and `edge-b` for `prom-b`. If an edge needs a different URL than the center, enter it under **Internal address of the time series database**.
2. [Create a metric alert rule](https://n9e.io/docs/alerting/first-rule.md) in a test business group. Select these two data sources explicitly. Pick a metric available at both sites and check that each query returns a sample.
3. Attach a [notification rule](https://n9e.io/docs/notifications/rules.md) that delivers only to a test receiver. A site-local DNS name can resolve to a different receiver at each site. If the webhook, resolver or proxy depends on the center, local evaluation can continue while delivery fails.

Check for the PromQL request from the local evaluator in each query log and identify the sender at each receiver. If Prometheus still evaluates the same rule, keep just one production notification path during the cutover.

## 5. Verify a partition and recovery[​](#verify "Direct link to 5. Verify a partition and recovery")

Use an isolated environment. Start with `lab_pressure > 50` at both sites. Disconnect only A from the center and raise the threshold to 90 at the center. Wait for B's query log to show the change, then set both gauges to 75.

* **A** still queries `lab_pressure > 50`. Its local receiver should get a firing notification.
* **B** now queries `lab_pressure > 90`. A value of 75 should stay quiet. Raise B to 100 to check that delivery works.
* **After reconnection**, wait for A to query the new expression. Test 75 and 100 again. A heartbeat alone does not prove the new rule is running.

Three limits during a partition

A cannot receive new configuration. Keep the edge running because a cold start needs the center. Failed writes have no durable replay guarantee. Central history can have gaps or duplicates. Retain local evaluation logs and receiver receipts.

## Next[​](#next "Direct link to Next")

* [Read the two-site experiment and its logs](https://n9e.io/blog/prometheus-edge-network-partition.md)
* [Download the reproducible lab](https://n9e.io/labs/n9e-edge-v9.4.0.zip)
* [Check partition behavior](https://n9e.io/docs/operations/edge-partition.md#lab)
* [Plan high availability and failure domains](https://n9e.io/docs/operations/high-availability.md)
