# n9e-edge Network Partition & Local Alerting

What n9e-edge does when it loses the center: evaluation continues, notifications go local, and what syncs back later.

Last reviewed 2026-12-18

Compare local evaluations and receiver receipts with the history stored at the center. The [two-site experiment](#lab) shows how these records can diverge during a network partition.

## What the edge does normally[​](#what-the-edge-does-normally "Direct link to What the edge does normally")

The edge process never talks to the database. Every 9 seconds it pulls configuration from the center — alert rules, muting rules, subscriptions, business groups, targets, notification rules, channels, message templates, data sources, users and teams — and holds it all in memory.

Those requests hit the center's `/v1/n9e/*`, so the center must have it enabled:

```
# the center's etc/config.toml

[HTTP.APIForService]

Enable = true

[HTTP.APIForService.BasicAuth]

user001 = "<replace this default>"
```

The edge authenticates with the same pair under `[CenterApi]`:

```
# the edge's etc/edge/edge.toml

[CenterApi]

Addrs = ["http://n9e:17000"]

BasicAuthUser = "user001"

BasicAuthPass = "<same as above>"

Timeout = 9000
```

With several `Addrs`, the edge starts at a random address and tries each in turn until one succeeds.

## What keeps working during a partition[​](#what-keeps-working-during-a-partition "Direct link to What keeps working during a partition")

| Capability                             | During a partition                                                                |
| -------------------------------------- | --------------------------------------------------------------------------------- |
| Rule evaluation                        | **Continues**, using the last synced rule set against the site's own data sources |
| Muting, subscriptions, event pipelines | **Continue**, on the last synced config                                           |
| Sending notifications                  | **Continues, and goes out directly from the edge**, not via the center            |
| Evaluation records (evallog)           | **Continue**, written to the edge's local disk                                    |
| Creating or editing rules              | Stops — a rule changed centrally is invisible to the edge until the link returns  |

When a config pull fails the cache **keeps the last good copy and is never cleared**, and the consistent hash ring is not rebuilt either, so rule ownership is frozen for the duration. Both are deliberate.

"Notifications go out directly from the edge" carries a network requirement people miss: **the edge site must be able to reach DingTalk, Feishu, WeCom, your SMTP server and your webhook endpoints directly**. A firewall that only permits edge → center still leaves you unable to notify during a partition.

## Why central history can have gaps or duplicates[​](#why-central-history-can-have-gaps-or-duplicates "Direct link to Why central history can have gaps or duplicates")

An edge sends each event to `/v1/n9e/event-persist`. Nightingale v9.4.0 [tries up to three rounds](https://github.com/ccfos/nightingale/blob/v9.4.0/alert/dispatch/consume.go#L187-L222) with a two-second timeout per attempt and waits of 100 and 200 ms. The retries can delay notification. If the edge never gets a stored event ID back, it can still notify with ID 0.

The dispatch queue does not durably spool failed writes for replay. Notification records also depend on the center. A retry can write a duplicate if the center accepted the first request but the response was lost. Compare the rule, labels and trigger time with the receiver's own log.

## Keep a running edge up during a partition[​](#keep-a-running-edge-up-during-a-partition "Direct link to Keep a running edge up during a partition")

A running edge can use its in-memory configuration. A cold start requires a successful initial sync. [If the rule sync fails, the process exits](https://github.com/ccfos/nightingale/blob/v9.4.0/memsto/alert_rule_cache.go#L85-L102). Defer restarts and upgrades. Check that a lost heartbeat at the center will not cause a supervisor to restart the edge. Keep local Redis available.

## After the link comes back[​](#after-the-link-comes-back "Direct link to After the link comes back")

Check for a fresh heartbeat, successful configuration pulls and a new evaluation. The scheduler still needs to apply the updated rule after it arrives. If you changed a threshold, verify the expression in the Prometheus query log and confirm that new events reach central history. Reconcile earlier gaps with the edge's local evaluation records and receiver receipts.

To read those records from the center's UI, the edge also needs `[HTTP.APIForService] Enable = true` (the sample config ships `false`), with a basic auth user and password matching the center's — the center forwards the request using its own credentials.

## Telling whether you are partitioned[​](#telling-whether-you-are-partitioned "Direct link to Telling whether you are partitioned")

| Where to look                 | What a partition looks like                                                              |
| ----------------------------- | ---------------------------------------------------------------------------------------- |
| System → Alerting engines     | The edge instance's **Last heartbeat** freezes, then the row disappears after 30 seconds |
| The edge's log                | Repeated request failures against `/v1/n9e/...`                                          |
| The edge's evaluation records | Still being produced normally — which is exactly right                                   |
| The center's event list       | No new alerts from that site, while people at the site are getting notified              |

That last row is the signature symptom: **someone got paged and the system has no record of it**.

## Lab results from two Prometheus sites[​](#lab "Direct link to Lab results from two Prometheus sites")

### Topology[​](#lab-topology "Direct link to Topology")

We ran one Nightingale v9.4.0 center and two isolated networks. Each had its own n9e-edge, Redis, Prometheus and webhook receiver. We removed the center from A's network and left B connected.

### One reading, two thresholds[​](#lab-test "Direct link to One reading, two thresholds")

With A disconnected, we changed the threshold at the center from 50 to 90. At a reading of 75, A still queried `lab_pressure > 50` and notified. B executed `lab_pressure > 90` and stayed quiet. We then raised B to 100 and confirmed delivery. After reconnection, A took about 15 seconds in one run and 14 in the other to issue its first query with the new threshold.

### Local receipts and central history[​](#lab-history "Direct link to Local receipts and central history")

In each complete run A delivered four notifications while disconnected. At the final check, neither offline trigger time had a matching history row. An earlier pilot did show two rows for one trigger and an extra recovery notification. Keep receipts to reconcile discrepancies.

### Reproduce the test[​](#lab-run "Direct link to Reproduce the test")

The [full experiment](https://n9e.io/blog/prometheus-edge-network-partition.md) includes a timeline, the query log and the failed pilot check. [Download the lab bundle](https://n9e.io/labs/n9e-edge-v9.4.0.zip) to run it with Docker Compose and Python 3.9+.

## Related[​](#related "Direct link to Related")

* [Edge data centers](https://n9e.io/docs/install/edge.md)
* [Production topology](https://n9e.io/docs/operations/topology.md)
* [An edge node has gone offline](https://n9e.io/docs/troubleshooting/edge-disconnected.md)
* [High availability and failure domains](https://n9e.io/docs/operations/high-availability.md)
