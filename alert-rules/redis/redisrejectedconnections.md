---
title: "RedisRejectedConnections alert: what it means and how to fix it"
sidebar_label: "RedisRejectedConnections"
sidebar_position: 2
description: "What the RedisRejectedConnections Prometheus alert means, common causes, PromQL rule, runbook steps to fix it and ready-to-use YAML."
last_reviewed: 2026-10-13
custom_edit_url: https://github.com/n9e/n9e.github.io/blob/main/scripts/alert-rules/alerts.mjs
toc_max_heading_level: 2
mdx:
  format: md
---

Redis rejected one or more incoming client connections over the last 5 minutes (`rate(redis_rejected_connections_total[5m]) > 0`) because `connected_clients` hit the configured `maxclients` ceiling. Unlike a network timeout, Redis accepted the TCP handshake and immediately closed the connection with `-ERR max number of clients reached`, causing immediate application errors.

- **Severity**: Warning (`warning`)
- **Fires after**: —
- Part of the [Redis alert rules](/alert-rules/redis)
- **Download & import**: [`redis.yml`](pathname:///alert-rules/redis.yml) (all Redis rules in Prometheus YAML) · [Import in Nightingale](/docs/data/integrations/import) · [Nightingale on GitHub](https://github.com/ccfos/nightingale)

## The rule

```promql
(rate(redis_rejected_connections_total[5m])) > 0
```

## Common causes

- An application or serverless function opens a fresh Redis connection per request instead of reusing a bounded connection pool, or leaks connections on error paths.
- Horizontal autoscaling (for example Kubernetes HPA multiplying Pod replicas) scaled total `pool_size × pod_count` past `maxclients`.
- Idle client connections never close because Redis `timeout` is `0` (disabled) and application pools do not evict idle sockets.
- The OS open-file limit (`ulimit -n` / systemd `LimitNOFILE`) on the `redis-server` process silently capped `maxclients` far below the value written in `redis.conf` (for example down to `1024 - 32 = 992`).

## How to fix it

1. Compare connected_clients from INFO clients against CONFIG GET maxclients;
1. Use CLIENT LIST grouped by source address to find the application leaking connections;
1. As an emergency measure run CONFIG SET maxclients \<larger value>, confirming the system ulimit -n is high enough;
1. For the root cause, cap the application connection pool and enable connection reuse.

## Check effective maxclients, LimitNOFILE and top client IPs

Verify both the effective `maxclients` inside Redis (which Redis lowers automatically if OS `LimitNOFILE` is too small) and which client IPs hold the connections:

```bash
redis-cli INFO clients
redis-cli CONFIG GET maxclients timeout
redis-cli CLIENT LIST | awk '{for(i=1;i<=NF;i++) if($i~/^addr=/) {sub(/addr=/,"",$i); sub(/:[0-9]+$/,"",$i); print $i}}' | sort | uniq -c | sort -rn | head -n 15
```

If `maxclients` is unexpectedly low (like `992` or `4064`), check `cat /proc/$(pidof redis-server)/limits | grep "Max open files"` and raise `LimitNOFILE` in the systemd unit before raising `maxclients`.

## Notes

- To recover an instance immediately without restarting Redis, you can raise `CONFIG SET timeout 300` to drop long-idle leaked connections or `CONFIG SET maxclients <n>` (up to `LimitNOFILE - 32`) while rolling back the leaking client service.

## Metrics it uses

- `redis_rejected_connections_total` (redis_exporter)

## Related alerts

- [RedisOutOfMemory](/alert-rules/redis/redisoutofmemory)

## Prometheus rule YAML

Add this to a rules file loaded through `rule_files`, or download every Redis rule at once as [`redis.yml`](pathname:///alert-rules/redis.yml).

```yaml
- alert: RedisRejectedConnections
  expr: |-
    (rate(redis_rejected_connections_total[5m])) > 0
  labels:
    severity: warning
  annotations:
    runbook_url: "https://n9e.io/alert-rules/redis/redisrejectedconnections"
```

The full YAML file keeps the original alert names (`Redis connection refused - exporter`). If you route by `alertname`, check the name in the file you load.

**With Nightingale**: this rule ships in the [Redis integration](/integrations/redis) template; [import it into a business group](/docs/data/integrations/import) and Nightingale attaches the runbook to every alert it sends.

## Sources and license

The runbook steps and the remaining rules come from Nightingale's integration templates ([Redis](https://github.com/ccfos/nightingale/tree/main/integrations/Redis), Apache-2.0). Corrections are welcome as pull requests there.
