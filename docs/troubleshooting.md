* [](https://n9e.io/index.md)
* Troubleshooting

# Troubleshooting

Organised by symptom, not by component: find the line that matches what you are seeing.

## [Why does a data source connect but return no data?](https://n9e.io/docs/troubleshooting/no-data.md)

[A source passes its test but returns nothing: check write, store and query in turn — nothing written, time range past the last point, label mismatch, wrong store.](https://n9e.io/docs/troubleshooting/no-data.md)

## [Why does a Categraf target show as offline?](https://n9e.io/docs/troubleshooting/categraf-offline.md)

[A target shows offline when its heartbeat has not reached Redis in time — clock skew, a wrong heartbeat URL or network policy; update time is not a liveness signal.](https://n9e.io/docs/troubleshooting/categraf-offline.md)

## [Why does the alert not fire when the query returns results?](https://n9e.io/docs/troubleshooting/alert-not-firing.md)

[Query returns data but no alert fires: check evaluation records for unmet for-duration, datasource filters, window mismatch, disabled or muted rules.](https://n9e.io/docs/troubleshooting/alert-not-firing.md)

## [Why are evaluation records missing or dropped?](https://n9e.io/docs/troubleshooting/evaluation-missing.md)

[Missing evaluation records point to four causes: not recorded, not evaluated, query rejected or cycle skipped — usually overload or datasource timeouts.](https://n9e.io/docs/troubleshooting/evaluation-missing.md)

## [Why does an alert fire repeatedly or never recover?](https://n9e.io/docs/troubleshooting/alert-flapping.md)

[Flapping or never-recovering alerts usually come from a threshold sitting on the data, a data gap read as recovery, a changing label set, or no recovery condition.](https://n9e.io/docs/troubleshooting/alert-flapping.md)

## [Why is there an alert event but no notification?](https://n9e.io/docs/troubleshooting/no-notification.md)

[Event but no message: in the notification log, no record means a mute or notification rule stopped it; a failure points at the channel, a success at the receiver.](https://n9e.io/docs/troubleshooting/no-notification.md)

## [Why does notification template rendering fail?](https://n9e.io/docs/troubleshooting/template-errors.md)

[A message body that is error text, or a field that is empty, is a template rendering problem that still logs as success; preview against a real event to catch it.](https://n9e.io/docs/troubleshooting/template-errors.md)

## [Why does the event pipeline route to the wrong destination?](https://n9e.io/docs/troubleshooting/wrong-routing.md)

[Wrong recipients usually mean the destination was decided earlier than expected: processor order, a label rewrite before the match, or the two mount points' scopes.](https://n9e.io/docs/troubleshooting/wrong-routing.md)

## [Why does a workflow Try run succeed but production execution fail?](https://n9e.io/docs/troubleshooting/workflow-prod-fails.md)

[Pipeline Try run passes but production fails: real events may lack mock labels, and the alert process executes workflows under its own network and perms.](https://n9e.io/docs/troubleshooting/workflow-prod-fails.md)

## [Why is embedded TSDB data fragmented or missing?](https://n9e.io/docs/troubleshooting/embedded-tsdb-data.md)

[Embedded TSDB gaps rarely log errors — check retention, disk pressure and restarts, plus three timestamp metrics that isolate write vs query gaps.](https://n9e.io/docs/troubleshooting/embedded-tsdb-data.md)

## [Why does the edge lose contact with the center?](https://n9e.io/docs/troubleshooting/edge-disconnected.md)

[Use heartbeats, local evaluations, receiver logs and history to distinguish a lost center link from an edge that never started.](https://n9e.io/docs/troubleshooting/edge-disconnected.md)

## [Why does MCP authentication fail?](https://n9e.io/docs/troubleshooting/mcp-auth.md)

[MCP authentication fails at the gateway, the token check or OAuth — the status code says which; usual causes: wrong header name, expired token, bad redirect URL.](https://n9e.io/docs/troubleshooting/mcp-auth.md)

## [Why are MCP tools missing or denied?](https://n9e.io/docs/troubleshooting/mcp-tools-missing.md)

["No such tool" in MCP comes from disabled write tools, a disabled toolset, or missing token user permissions — use tools/list to tell them apart.](https://n9e.io/docs/troubleshooting/mcp-tools-missing.md)

## [Why does an upgrade or database migration fail?](https://n9e.io/docs/troubleshooting/upgrade-fails.md)

[Unknown column errors, blank pages or startup hangs after an upgrade indicate an incomplete schema migration, usually from missing DB privileges.](https://n9e.io/docs/troubleshooting/upgrade-fails.md)

## [Why is Nightingale slow or backlogged?](https://n9e.io/docs/troubleshooting/performance.md)

[Late alerts, growing queues and high database CPU each map to one built-in metric that localises the cause; pick the metric by symptom, then work back to the root.](https://n9e.io/docs/troubleshooting/performance.md)

[Previous](https://n9e.io/docs/operations/disaster-recovery.md)

[Disaster recovery](https://n9e.io/docs/operations/disaster-recovery.md)

[Next](https://n9e.io/docs/troubleshooting/no-data.md)

[Why does a data source connect but return no data?](https://n9e.io/docs/troubleshooting/no-data.md)

© 2026 Nightingale Contributors · Apache-2.0 License

[English](https://n9e.io/docs/troubleshooting.md)[简体中文](https://n9e.io/zh/docs/troubleshooting)
