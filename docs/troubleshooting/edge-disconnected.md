# Why does the edge lose contact with the center?

Use heartbeats, local evaluations, receiver logs and history to distinguish a lost center link from an edge that never started.

Last reviewed 2026-12-18

When the center stops receiving heartbeats, first check that the edge process is still running. Then check evaluation, delivery and event persistence separately. A local notification can reach its receiver without leaving a corresponding event at the center.

## First: a partition, or never connected at all[​](#first-a-partition-or-never-connected-at-all "Direct link to First: a partition, or never connected at all")

| Observation                        | Where to start                                                               |
| ---------------------------------- | ---------------------------------------------------------------------------- |
| A heartbeat was previously visible | Check process health, the last configuration sync and the link to the center |
| No heartbeat since deployment      | Check startup flags, the service API, authentication and local Redis         |

A running edge can keep using its in-memory configuration. A cold start requires a full sync. If the initial rule sync fails, the process exits. Save the logs and avoid restarting during a partition. The edge also needs its own reachable Redis at startup.

## What keeps working during a partition, and what does not[​](#what-keeps-working-during-a-partition-and-what-does-not "Direct link to What keeps working during a partition, and what does not")

The edge pulls configuration from the center every 9 seconds and holds it in memory. **When a pull fails the cache keeps the last good copy and is never cleared**, and the consistent hash ring is not rebuilt either, so rule ownership is frozen for the duration. Both are deliberate.

| Capability                       | During a partition                                                              |
| -------------------------------- | ------------------------------------------------------------------------------- |
| Rule evaluation                  | **Continues**, on the last synced rules, against the site's own data sources    |
| Muting, subscriptions, workflows | **Continue**, on the last synced config                                         |
| Sending notifications            | **Continues, and goes out directly from the edge**, not via the center          |
| Evaluation records (evallog)     | **Continue**, written to the edge's own local disk                              |
| Creating or editing rules        | Stops. A rule changed centrally is invisible to the edge until the link returns |

"Notifications go out directly from the edge" carries a network prerequisite people miss: **the edge site must be able to reach DingTalk, Feishu, WeCom, your SMTP server and your webhook endpoints directly.** A firewall that only permits edge → center still leaves you unable to notify.

## Missing or duplicate history during a partition[​](#missing-or-duplicate-history-during-a-partition "Direct link to Missing or duplicate history during a partition")

The edge sends events to `/v1/n9e/event-persist`. After three failed rounds it logs the failure and can still send a notification with event ID 0. There is no durable replay of failed writes. A retry after a lost response can also leave a duplicate in central history.

**How to confirm it is this**: on **the edge's own** `/metrics` (port 19000):

```
curl -s --noproxy '*' http://n9e-edge:19000/metrics \

  | grep 'n9e_alert_rule_eval_error_total' | grep 'persist_event'
```

The `stage="persist_event"` dimension **only increments when an event fails to persist**, so it counts unconfirmed writes. It cannot tell you how many rows are missing after reconnection. The edge log carries the matching line:

```
ERROR event:<event hash> persist err:<error>
```

The consumer keeps draining the queue during a partition. Persistence retries can delay delivery. The queue does not retain failed writes for replay.

## Common root causes, and how to confirm each[​](#common-root-causes-and-how-to-confirm-each "Direct link to Common root causes, and how to confirm each")

### `APIForService` is off at the center — and off is the shipped default[​](#apiforservice-is-off-at-the-center--and-off-is-the-shipped-default "Direct link to apiforservice-is-off-at-the-center--and-off-is-the-shipped-default")

The edge pulls configuration from the center's `/v1/n9e/*`, a group of endpoints governed by `[HTTP.APIForService]` — whose **shipped value in `etc/config.toml` is `Enable = false`**. Which makes this by far the most common cause of "a newly deployed edge has never connected".

**How to confirm**: the edge log repeatedly shows failed requests against `/v1/n9e/...`; at the center the endpoint simply does not exist. A BasicAuth mismatch gives 401 instead.

**How to fix**: configure both sides, with matching credentials:

```
# the center's etc/config.toml

[HTTP.APIForService]

Enable = true

[HTTP.APIForService.BasicAuth]

user001 = "<replace the shipped default>"
```

```
# the edge's etc/edge/edge.toml

[CenterApi]

Addrs = ["http://n9e:17000"]

BasicAuthUser = "user001"

BasicAuthPass = "<the same as above>"

Timeout = 9000
```

Several `Addrs` are tried **one after another, first success wins** — not broadcast in parallel.

One more instance of the same setting is easy to miss: to read the edge's **evaluation records** from the center's UI, **the edge's own** `[HTTP.APIForService]` also needs `Enable = true` (its shipped value is likewise `false`), with credentials matching the center's — the center forwards that request using its own.

### The wrong config directory at startup[​](#the-wrong-config-directory-at-startup "Direct link to The wrong config directory at startup")

```
n9e-edge --configs etc/edge
```

**`--configs` defaults to `etc`**, which holds the **center's** `config.toml`. Point it there and the edge loads the center's configuration — **with no error**, and completely wrong behaviour.

**How to confirm**: look at the process command line, then at the port the edge is listening on. It should be 19000 (`[HTTP] Port` in `etc/edge/edge.toml`); listening on 17000 means it loaded the center's file. The heartbeat cluster name is a second clue: `etc/edge/edge.toml` sets `EngineName = "edge"` while the center's sets `"default"` — **which engine cluster the instance appears under on the alerting engines page tells you directly which file it read.**

**How to fix**: add `--configs etc/edge` and restart.

### The network from the edge to the notification channels is closed[​](#the-network-from-the-edge-to-the-notification-channels-is-closed "Direct link to The network from the edge to the notification channels is closed")

**How to confirm**: from **the edge machine itself**, curl the webhook address or telnet the SMTP port. The center being able to reach them proves nothing — during a partition the edge is the sender.

**How to fix**: open the egress policy for the edge site, not for the center.

### Somebody restarted the edge during the partition[​](#somebody-restarted-the-edge-during-the-partition "Direct link to Somebody restarted the edge during the partition")

**A running edge survives a partition; one restart and it will not come back** until the link returns. This turns "still alerting" into "not alerting at all", and it is the most damaging item on this page.

**How to confirm**: the process is simply gone, and the log ends with a config sync failure during startup.

**How to fix**: **do not restart, upgrade, or edit the edge's config file while the link is down.** Check the auto-restart policy of whatever supervises it, so it does not helpfully restart the process for you mid-partition.

## Confirming recovery[​](#confirming-recovery "Direct link to Confirming recovery")

Check each step after the link returns.

1. **System → Alerting engines**: the edge instance reappears under the cluster named by `EngineName`, with **Last heartbeat** ticking over. (A row with no heartbeat for 30 seconds is removed from the list, so "the row is there and the time is moving" is the hard signal;)
2. Verify that configuration requests succeed and the local query log shows the latest expression.
3. `n9e_alert_rule_eval_error_total{stage="persist_event"}` **stops climbing**;
4. The center's event list shows **newly produced** events from that site;
5. Trigger a real firing and recovery in an isolated test rule. Compare the query, webhook receipts and stored events. A simulated test fire does not write an event row.

If rows are missing or duplicated, compare trigger times, rule names and labels as in the [two-site experiment](https://n9e.io/docs/operations/edge-partition.md#lab).

## Collect this before you ask[​](#collect-this-before-you-ask "Direct link to Collect this before you ask")

1. The edge's startup command line (especially `--configs`) and the full `etc/edge/edge.toml`;
2. The `[HTTP.APIForService]` section from the center's `etc/config.toml`;
3. The edge log covering the partition, especially the `/v1/n9e/` and `persist err:` lines;
4. `curl --noproxy '*' http://n9e-edge:19000/metrics | grep n9e_alert_rule_eval_error_total`;
5. The alerting engines row for this instance (instance, cluster name, last heartbeat).

**Redacting**: replace `BasicAuthPass`, the Redis password and channel webhooks and tokens; write addresses as placeholders like `n9e-edge:19000` and `n9e:17000`. Keep the value after `stage=` and the error text verbatim.

## Next[​](#next "Direct link to Next")

* The full partition behaviour model: [Edge network partition behavior](https://n9e.io/docs/operations/edge-partition.md)
* Deploying an edge: [Edge data centers](https://n9e.io/docs/install/edge.md)
* Choosing a deployment shape: [Production topology](https://n9e.io/docs/operations/topology.md)
* The event exists but nothing was sent: [Why is there an alert event but no notification?](https://n9e.io/docs/troubleshooting/no-notification.md)
* No data at the center either: [Why does a data source connect but return no data?](https://n9e.io/docs/troubleshooting/no-data.md)
