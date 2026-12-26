# Coexistence and rollback plan

Compare firing and recovery for selected rules, switch notification channels and roll back. Keep Zabbix and Alertmanager for other devices and teams.

Last reviewed 2026-12-26

**Select a team or rule before switching notifications.** Network devices can stay in Zabbix indefinitely. Other teams can keep their Prometheus rules and Alertmanager routes. [Run the two-team lab to switch one rule and roll back](https://n9e.io/docs/migration/from-zabbix.md#lab).

## What is actually running in parallel[​](#what-is-actually-running-in-parallel "Direct link to What is actually running in parallel")

For rules using existing Prometheus metrics, both engines can query the same data. Zabbix continues monitoring and notifying independently for network devices.

```
collection and storage (one copy, shared by both)

        │

        ├──> old system evaluates ──> old system notifies ──> the real on-call room / phone

        │

        └──> Nightingale evaluates ──> Nightingale notifies ──> a shadow channel (nobody paged)
```

Budget for the extra queries from both engines. If a metric exists only in Zabbix, [plan collection and rebuild the check](https://n9e.io/docs/migration/from-zabbix.md#rebuild) first. Verify storage changes separately from the alert cutover.

## Step 1: keep Nightingale away from people[​](#step-1-keep-nightingale-away-from-people "Direct link to Step 1: keep Nightingale away from people")

Sending to the on-call room on day one means validating your configuration with a production incident. Let it idle for a while first.

Two ways, depending on what you want to compare:

* **A shadow channel** (recommended): create one notification rule whose media points at a dedicated room, mailbox, or a Callback URL that only writes a log, and attach the whole batch of new rules to it. The upside is that the delivery chain — media, template, filters — gets validated too.
* **Events without notifications**: enable the rules normally and cover the business group with a **mute notifications only** [mute rule](https://n9e.io/docs/events/mute-rules.md). Events are produced and recorded as usual, they just are not sent. No shadow media to build, but the notification side is not exercised at all.

Either works, but **do not use "mute events and notifications"** — that produces no events, and then there is nothing to compare.

*Verify*: Nightingale's events show up under **Alerts & Notifications → Events**, and not one of its messages has reached the on-call room.

## Step 2: reconcile three buckets[​](#step-2-reconcile-three-buckets "Direct link to Step 2: reconcile three buckets")

Every day (or every shift) pull both sides' results and sort them into three buckets. On the Nightingale side the source is the historical [alert events](https://n9e.io/docs/events/active-historical.md) list, filtered by business group and time range.

| Bucket                         | What it means                                                                                                | Look at first                                                                                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Only the old system fired**  | A rule was missed, or the metric was never queried at all                                                    | Confirm the data exists in the Metrics explorer or Log explorer, then read the rule's [evaluation records](https://n9e.io/docs/alerting/execution-records.md) |
| **Only Nightingale fired**     | A mistyped threshold, or an inhibition, dependency or maintenance window on the old side you had not noticed | [Test fire](https://n9e.io/docs/alerting/test-fire.md) the rule and read the actual value at each stage                                                       |
| **Both fired but differently** | Severity mapping, for-duration, or recovery condition drift                                                  | Walk them item by item; squeezing six severity levels into three loses information by definition                                                              |

Evaluation records are the most useful thing here: they persist what **each round** queried and how it judged, on the alerting engine's local disk, so "why did this round not fire" is an answerable question rather than a guess.

**The third bucket is the one people wave through.** Both fired, so it looks fine — but a for-duration that differs by 30 seconds, or a different recovery condition, shows up during a real incident as "one side paged ten minutes earlier" or "one side never recovered".

Run for a full business cycle before moving on — at least a week, covering a weekend and a release.

## Step 3: cut over channel by channel[​](#step-3-cut-over-channel-by-channel "Direct link to Step 3: cut over channel by channel")

Apply each tier only to the selected rules. You can start with one rule for one team. For each channel, decide which system will notify the on-call team.

| Tier | Nightingale sends to             | Old system sends to               | Watch                                                  |
| ---- | -------------------------------- | --------------------------------- | ------------------------------------------------------ |
| 0    | Shadow channel                   | Every real channel                | Reconcile, per step 2                                  |
| 1    | Group bot / chat (low intrusion) | Phone, SMS, email                 | On-call starts actually reading Nightingale's messages |
| 2    | Chat + email                     | Phone and SMS only                | One week                                               |
| 3    | Everything                       | **Evaluates but does not notify** | One week                                               |
| 4    | Everything                       | Stop evaluating this batch only   | Batch complete                                         |

Leave at least a week between tiers. Moving from tier 1 to tier 2 is a **notification rule** change, not an alert rule change: use **Alert rules → More → Update alert rules** to swap the attached notification rule across the whole batch in one operation. See [Notification rules](https://n9e.io/docs/notifications/rules.md).

At tier 3, keep evaluation running for comparison. Limit the old notifications by the exact Alertmanager label set or exclude just the migrated objects from a Zabbix action. Leave shared receivers and actions enabled. Temporary silences expire, so adjust routing for a permanent cutover.

## Two things that must never run in parallel[​](#two-things-that-must-never-run-in-parallel "Direct link to Two things that must never run in parallel")

* **Anything that acts on its own.** [Self-healing](https://n9e.io/docs/events/self-healing.md) scripts, callbacks in event pipelines, automatic ticket creation — only one side may have these on. With both on they can cause duplicate restarts or tickets. **Keep Nightingale's automated actions off for the trial rules** until tier 4. Check that the old executor has stopped before enabling its replacement.
* **The same phone or SMS channel.** Phone and SMS are usually billed per message and they wake people up. Two systems dialling the same number costs real money and real credibility. From tier 0 to tier 2, do **not** put phone or SMS media on the Nightingale notification rules.

## The rollback for each tier[​](#the-rollback-for-each-tier "Direct link to The rollback for each tier")

Roll back only this batch. Reconcile any active alerts and recoveries during the change.

| Tier | Restore the old path first                                                   | Then change Nightingale                                    |
| ---- | ---------------------------------------------------------------------------- | ---------------------------------------------------------- |
| 0    | Confirm delivery still works                                                 | Disable the trial rules or keep them on the shadow channel |
| 1–3  | Restore the affected channels, remove temporary silences and verify delivery | Return those notifications to the shadow receiver          |
| 4    | Restore evaluation and notification for this batch and verify delivery       | Withdraw production notifications for this batch           |

Three disciplines:

1. **Keep a snapshot of the old configuration and routes.** Limit changes to this batch. Retain shared routes for all other teams.
2. **Export a snapshot of the Nightingale rules as JSON before each tier.** **Alert rules → More → Export rules JSON**, into version control. Note that the export drops the effective time window — see [Import, export and reuse](https://n9e.io/docs/alerting/import-export.md).
3. **Backing out is not a failure.** Dropping a tier, fixing the divergence and cutting again is far cheaper than pushing through tier 3 with a known difference.

## When it counts as done[​](#when-it-counts-as-done "Direct link to When it counts as done")

Apply these checks to this batch only. Other devices and teams can continue using the old system.

* two consecutive weeks with nothing actionable in any of step 2's three buckets;
* on-call responds to Nightingale's messages **only**, with nobody double-checking the old UI;
* old notifications for this batch have been off for at least a week with no missed alerts.
* If using automated remediation or callbacks, verify them in a test environment and assign one executor.

With all four true, go to tier 4, then walk the [production checklist](https://n9e.io/docs/get-started/production-checklist.md) over the new system's own reliability.

## Next[​](#next "Direct link to Next")

* Everything to check before going live: [Production checklist](https://n9e.io/docs/get-started/production-checklist.md)
* How events are processed in Nightingale: [Noise reduction and routing model](https://n9e.io/docs/concepts/noise-routing.md)
* The per-system guides: [From Prometheus + Alertmanager](https://n9e.io/docs/migration/from-alertmanager.md), [From Zabbix](https://n9e.io/docs/migration/from-zabbix.md), [From Grafana Alerting](https://n9e.io/docs/migration/from-grafana-alerting.md)
* Evaluating options before migrating: [7 open-source Zabbix alternatives](https://n9e.io/comparisons/zabbix-alternatives.md) and [5 open-source alert management & Alertmanager alternatives](https://n9e.io/comparisons/open-source-alerting-platforms.md)
