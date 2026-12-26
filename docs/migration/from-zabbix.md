# Migrate alerts to Nightingale while keeping Zabbix for network monitoring

Keep Zabbix for SNMP and Prometheus for Kubernetes. Import one rule into Nightingale, test team permissions, compare firing and recovery, then switch notifications and roll back.

Last reviewed 2026-12-25

[Explore the read-only demo](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=doc-header\&utm_content=zabbix-migration-en)

## How do I migrate alerts if Zabbix monitors the network and Kubernetes already uses Prometheus?[​](#keep-zabbix "Direct link to How do I migrate alerts if Zabbix monitors the network and Kubernetes already uses Prometheus?")

**Start with one Kubernetes alert for one team.** Keep your network monitoring and Prometheus storage in place. Send Nightingale notifications to a test receiver first. Compare firing and recovery on both sides before switching the on-call destination for that rule.

| Component   | Responsibility                                                                                                                             |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Zabbix      | Monitor switches, routers and other SNMP devices. Keep their triggers, maintenance windows and notification actions                        |
| Prometheus  | Scrape and store Kubernetes metrics. Keep recording rules and alerts outside the migration                                                 |
| Nightingale | Give each team write access to its own rules through business groups. Query Prometheus, evaluate the selected rules and send notifications |

If both systems just need to reach the same on-call team, keep both sets of rules and adjust routing. If teams need to manage thresholds, mutes or subscriptions themselves, try the steps below. Nightingale OSS v9.4.1 cannot ingest Alertmanager webhooks. See [what moves from Alertmanager](https://n9e.io/docs/migration/from-alertmanager.md).

[Run the single-rule lab](#lab) · [Map objects when replacing Zabbix checks](#the-object-mapping)

### Import and verify a rule for each business group[​](#ownership "Direct link to Import and verify a rule for each business group")

1. [Connect your existing Prometheus](https://n9e.io/docs/data/prometheus.md) and query available replicas in both namespaces. Verify that the expected Deployments appear. Check the `job` and `namespace` labels before adding any collectors.
2. Create a [business group](https://n9e.io/docs/security/business-groups.md) per team. Grant each team write access only to its own group. Verify with ordinary accounts that each can edit its own rules and cannot change the other team's. [Rule ownership and query scope](https://n9e.io/docs/alerting/scope.md) are separate. Group permissions alone do not isolate metrics in a shared data source.
3. [Import one Prometheus alerting rule](https://n9e.io/docs/alerting/import-export.md#import-prometheus-alerting-rules) per group and leave it disabled. For a Kubernetes `PrometheusRule`, extract the contents of `spec` so that `groups:` is at the top level. Check the expression, evaluation interval, `for` and severity. Leave recording rules in Prometheus and check recovery separately if you use `keep_firing_for`.
4. Attach a test receiver and enable the imported rule. Prometheus and Alertmanager still handle on-call notifications. Match events by cluster, namespace and Deployment. Compare firing and recovery times and recipients. If no incident occurs, reproduce one in an isolated environment.

## Test a single-rule cutover and rollback with two teams[​](#lab "Direct link to Test a single-rule cutover and rollback with two teams")

[Download the lab and two recorded runs](https://n9e.io/labs/n9e-zabbix-coexistence-v9.4.1.zip). Unzip the archive and run these commands with Docker Compose v2+ and Python 3.9+. Allow about three minutes after pulling the images.

```
cd n9e-zabbix-coexistence-v9.4.1

python3 run.py
```

The lab runs Nightingale v9.4.1, Prometheus v2.54.1 and Alertmanager v0.28.1. A fixture exposes three synthetic kube-state-metrics gauges for a `web` Deployment in each of two namespaces, `team-a` and `team-b`. Zabbix stays outside the test. Both the production and shadow receivers are local HTTP endpoints on an isolated network. Neither can page a real on-call team.

Each team uses the Nightingale API to import the same YAML file that Prometheus reads. Both engines use the same [KubeDeploymentReplicasMismatch rule](https://n9e.io/alert-rules/kubernetes/kubedeploymentreplicasmismatch.md) scoped to each namespace. Both evaluate every 5 seconds. The 10-minute window for changes in updated replicas stays intact. The default run shortens `for` from 15 minutes to 15 seconds. Run `python3 run.py --full` to restore the 15-minute hold.

In each phase, available replicas drop from 3 to 1 in both namespaces and then return to 3. Desired and updated replicas stay at 3. Both engines keep evaluating throughout.

| Phase    | Team A production | Team B production | Nightingale shadow |
| -------- | ----------------- | ----------------- | ------------------ |
| Parallel | Alertmanager      | Alertmanager      | A and B            |
| Cutover  | Nightingale       | Alertmanager      | B                  |
| Rollback | Alertmanager      | Alertmanager      | A and B            |

**Team A in run 1**, December 25, 2026, UTC. Each pair is firing → recovery. The first two time columns come from the rule engines. The last records delivery at the production receiver.

| Phase    | Prometheus evaluation       | Nightingale evaluation | Production delivery         |
| -------- | --------------------------- | ---------------------- | --------------------------- |
| Parallel | 15:00:39.975 → 15:00:44.975 | 15:00:37 → 15:00:47    | 15:00:41.002 → 15:00:44.997 |
| Cutover  | 15:01:24.975 → 15:01:29.975 | 15:01:22 → 15:01:32    | 15:01:22.129 → 15:01:32.114 |
| Rollback | 15:02:09.975 → 15:02:14.975 | 15:02:07 → 15:02:17    | 15:02:10.989 → 15:02:14.990 |

In both short runs, each team imported and enabled its own rule. Both attempts to disable the other team's rule returned HTTP 403. Each run delivered **12 production and 10 shadow notifications**. Each team received exactly one firing and one recovery on the production channel per phase. The receiver recorded every delivery without deduplication.

The same `for: 15s` can yield different timestamps. The engines schedule evaluations independently, and Nightingale v9.4.1 [includes one evaluation interval](https://github.com/ccfos/nightingale/blob/v9.4.1/alert/process/process.go#L470-L486) in the hold calculation. Match each object's incident and recovery before comparing notification times.

### Switch and roll back in your own environment[​](#cutover "Direct link to Switch and roll back in your own environment")

* **Before switching**, save the original configuration and check for open incidents. The lab temporarily silences the exact alert name, cluster, namespace and Deployment in Alertmanager, then moves team A's Nightingale rule to the production receiver. A silence on the alert name alone would also mute team B.
* **After switching**, verify that team A receives one firing and one resolved notification from Nightingale and that team B still hears from Alertmanager. Silences expire. For a permanent cutover, change the old route or remove only the migrated alert rule before expiry. Leave unrelated rules in place.
* **To roll back**, restore the old rule and routing, remove the temporary silence, verify the old path and return Nightingale to its test receiver. Trigger and resolve another test incident to confirm delivery by Alertmanager. The two configuration changes are not atomic. Reconcile any incidents active during the switch.

## Which Zabbix objects need rebuilding?[​](#rebuild "Direct link to Which Zabbix objects need rebuilding?")

If Zabbix will keep monitoring your network, you can stop here. The rest of the guide covers only the checks you plan to retire from Zabbix.

**Nightingale cannot directly import Zabbix XML or YAML templates or triggers.** Consolidate checks with the same intent. A single query can usually replace the same disk threshold applied to 1,000 hosts. Nightingale evaluates each returned series separately.

Keep historical data in Zabbix's `history` and `trends` tables. Leave collection, writes and notifications enabled for any devices that still depend on Zabbix.

## The object mapping[​](#the-object-mapping "Direct link to The object mapping")

### Collection and storage[​](#collection-and-storage "Direct link to Collection and storage")

| Zabbix                            | Nightingale                                                                                                                                                                                  |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Zabbix Server                     | Nightingale plus a time-series database. The [embedded TSDB](https://n9e.io/docs/install/embedded-tsdb.md) is on by default and enough to start with; at scale, forward to an external store |
| Zabbix Agent                      | [Categraf](https://n9e.io/docs/data/categraf/install.md), or the exporters you already run                                                                                                   |
| Zabbix Proxy                      | Conceptually closest to `n9e-edge`, but not the same thing: a Proxy is a collection relay, edge **pushes evaluation down** — see [Edge data centers](https://n9e.io/docs/install/edge.md)    |
| `history` / `trends` tables       | An external store, or the [embedded TSDB](https://n9e.io/docs/data/embedded-tsdb.md)                                                                                                         |
| Item                              | **No equivalent.** What gets collected is decided by the collector's config; Nightingale does not define items                                                                               |
| Item key (`vfs.fs.size[/,pfree]`) | A metric name plus labels (`disk_used_percent{path="/"}`)                                                                                                                                    |
| The Zabbix API                    | Nightingale's HTTP API                                                                                                                                                                       |

### Hosts and grouping[​](#hosts-and-grouping "Direct link to Hosts and grouping")

| Zabbix                                  | Nightingale                                                                                                                                                                      |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Host                                    | A row in the host list, keyed on `ident` (the hostname Categraf reports)                                                                                                         |
| Host group                              | A **business group** — but it is also the **permission boundary**, not just a grouping. See [Business groups](https://n9e.io/docs/concepts/business-groups.md)                   |
| Host macros / inventory                 | Custom tags and notes on the target, plus the labels the collector reports in `[global.labels]`                                                                                  |
| Template                                | A **component in the template center**: <!-- -->83<!-- --> components ship, <!-- -->63<!-- --> of them with alert rule templates and <!-- -->51<!-- --> with dashboard templates |
| Template inheritance / nested templates | **No equivalent.** Importing a component is a one-time copy; changing the template does not flow back into copies already imported                                               |
| LLD (low-level discovery)               | **No equivalent**, and usually not needed: however many series a query returns is how many objects you have, so a new mount point or NIC simply shows up in the result           |

### Triggers and alerting[​](#triggers-and-alerting "Direct link to Triggers and alerting")

| Zabbix                         | Nightingale                                                                                                                                                                                                                                                                       |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Trigger                        | An [alert rule](https://n9e.io/docs/alerting/first-rule.md). One rule covers **every** object its query can return                                                                                                                                                                |
| Trigger expression             | The rule's query (PromQL / SQL / LogQL, depending on the source type)                                                                                                                                                                                                             |
| Recovery expression (OK event) | The **Recovery configuration** dropdown on log and SQL rules, which allows asymmetric thresholds. A Prometheus rule keeps its threshold inside the expression and has no separate recovery expression — see [Evaluation and recovery](https://n9e.io/docs/alerting/evaluation.md) |
| Six severity levels            | **Three**: S1 / S2 / S3. Suggested mapping: Disaster and High → S1; Average and Warning → S2; Information and Not classified → S3                                                                                                                                                 |
| Trigger dependencies           | **No equivalent.** The nearest thing is attaching an [event pipeline](https://n9e.io/docs/events/pipelines.md) with a drop processor to the downstream rule, dropping on a label the upstream event wrote                                                                         |
| The `nodata()` function        | The **No data** switch on log and SQL rules. Prometheus rules need a separate rule (`target_up == 0`)                                                                                                                                                                             |
| Trigger hysteresis             | An asymmetric threshold in the recovery condition, or a recover duration                                                                                                                                                                                                          |

### Notification and maintenance[​](#notification-and-maintenance "Direct link to Notification and maintenance")

| Zabbix                     | Nightingale                                                                                                                                                                                                                                         |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Action + Operation         | [Notification rules](https://n9e.io/docs/notifications/rules.md)                                                                                                                                                                                    |
| Media type                 | [Media types](https://n9e.io/docs/notifications/dingtalk-feishu-wecom.md)                                                                                                                                                                           |
| Message template           | [Message templates](https://n9e.io/docs/notifications/templates.md)                                                                                                                                                                                 |
| Escalation steps           | Partly: a subscription rule's **Duration** gives you "still not recovered after N seconds, copy in the team lead" — see [Alert subscriptions](https://n9e.io/docs/events/subscriptions.md). Zabbix's multi-step escalation ladder has no equivalent |
| User / User group          | Users / Teams                                                                                                                                                                                                                                       |
| Maintenance windows        | [Mute rules](https://n9e.io/docs/events/mute-rules.md), which additionally offer periodic windows and a notify-only mode                                                                                                                            |
| Graph / Screen / Dashboard | [Dashboards](https://n9e.io/docs/query/dashboards.md)                                                                                                                                                                                               |

## Where the two models really differ[​](#where-the-two-models-really-differ "Direct link to Where the two models really differ")

Three points. Understand these and the rest of the mapping is a lookup table:

1. **Zabbix is host- and item-centric; Nightingale is query-centric.** In Zabbix you first declare "this host collects this item", then write a trigger against that item. In Nightingale you write a query and monitor whatever it returns. So the action "add an item to this host" **does not exist** on the Nightingale side — collecting one more metric means changing the collector's config, not Nightingale's.
2. **Rules are one-to-many.** One Zabbix trigger covers one host; one Nightingale rule covers every series its query returns. So start each translation by merging: fold the N triggers that share a metric and a threshold into one rule, then peel the exceptions back out with labels (tag the special machines `disk_threshold=high` and give them their own rule).
3. **The business group is a permission boundary.** Zabbix host groups are mostly organisation and permissions; a Nightingale business group additionally decides who can see a rule, who can edit it, and where a mute rule applies. **Plan business groups more carefully than you planned host groups.**

## The order to rebuild in[​](#the-order-to-rebuild-in "Direct link to The order to rebuild in")

Pick one batch of hosts to move. If Nightingale can already query their metrics, start at step 2.

1. **Install Categraf.** Put the collector on a batch of machines with its write URL pointing at Nightingale. Leave the Zabbix Agent installed. *Verify*: those machines appear under **Infrastructure → Hosts** with a ticking heartbeat. See [Install Categraf](https://n9e.io/docs/data/categraf/install.md) and [Targets and heartbeat](https://n9e.io/docs/data/categraf/targets.md).
2. **Settle storage.** At small scale use the embedded TSDB; if you already run Prometheus or VictoriaMetrics, register it as a data source. *Verify*: `cpu_usage_active` plots under **Explorer → Metrics**.
3. **Import the bundled templates.** Find the matching component under **Integrations → Components** and import its dashboards and alert rules into a business group, leaving the rules **disabled**. This step absorbs most of what your Zabbix templates were doing. *Verify*: the dashboards have data. See [Import dashboards and rules](https://n9e.io/docs/data/integrations/import.md).
4. **Translate the remaining triggers.** Rewrite the custom triggers the bundled templates do not cover, merging as described above. *Verify*: [test fire](https://n9e.io/docs/alerting/test-fire.md) each rule to confirm the query and threshold.
5. **Build notification.** Media type → message template → notification rule, then attach it to the rules. *Verify*: **Run test** on the notification rule and actually receive a message.
6. **Move maintenance windows.** Rebuild the long-lived Zabbix maintenance periods as mute rules. *Verify*: the **Test** button on the mute form runs the match against existing events.
7. **Run both.** See the next section.
8. **Retire only the migrated checks.** After reconciling the results, exclude these objects from the old notification action but keep evaluating for rollback. Leave shared Actions enabled for other devices. After a week, check that no remaining checks require the host's Zabbix Agent before stopping it.

## Comparing during the parallel run[​](#comparing-during-the-parallel-run "Direct link to Comparing during the parallel run")

Both sides evaluate and both notify. The cheapest way to compare is to **send Nightingale's notifications to one dedicated room or mailbox** and do a daily diff:

* **Zabbix fired, Nightingale did not**: usually a trigger missed in step 4, or a metric Categraf never collected. Confirm the metric exists in the Metrics explorer first, then look at the rule.
* **Nightingale fired, Zabbix did not**: check you did not mistype the threshold. If it is right, there is probably a trigger dependency or a maintenance window on the Zabbix side that you had not noticed.
* **Both fired at different severities**: squeezing six levels into three loses information by definition. Walk the mapping table above.

The full parallel-run and rollback method is in [Coexistence and rollback plan](https://n9e.io/docs/migration/coexistence.md). While the original route is live, disable the trial rules in Nightingale to roll back. After cutover, restore the Zabbix checks and notifications first. Confirm delivery before withdrawing the corresponding Nightingale notifications.

## Next[​](#next "Direct link to Next")

* Deciding whether to switch at all: [Nightingale vs Zabbix](https://n9e.io/comparisons/zabbix.md) and [open-source alternatives](https://n9e.io/comparisons/zabbix-alternatives.md)
* Running both and cutting over: [Coexistence and rollback plan](https://n9e.io/docs/migration/coexistence.md)
* Which business group a rule belongs to: [Scope by business group and data source](https://n9e.io/docs/alerting/scope.md)
* Configuring collector plugins: [Categraf plugins](https://n9e.io/docs/data/categraf/plugins.md)
