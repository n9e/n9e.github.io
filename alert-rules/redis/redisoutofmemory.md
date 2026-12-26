# RedisOutOfMemory alert: what it means and how to fix it

What the RedisOutOfMemory Prometheus alert means, common causes, PromQL rule, runbook steps to fix it and ready-to-use YAML.

Last reviewed 2026-12-26

[↓ Download redis.yml](https://n9e.io/alert-rules/redis.yml)[Import in Nightingale](https://n9e.io/docs/data/integrations/import.md)[Try live demo](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=alert-rules\&utm_content=en%2Fredis%2Fredisoutofmemory)

A Redis instance with a configured memory cap (`redis_memory_max_bytes > 0`) has used more than 85% of `maxmemory` for 1 minute (`redis_memory_used_bytes / redis_memory_max_bytes > 0.85`). Once usage hits 100%, Redis either rejects all write commands with `OOM command not allowed when used memory > 'maxmemory'` (under `noeviction`) or aggressively evicts keys on every write, hurting latency and cache hit ratio.

* **Severity**: Warning (`warning`)
* **Fires after**: 1m
* Part of the [Redis alert rules](https://n9e.io/alert-rules/redis.md)
* **Download & import**: [`redis.yml`](https://n9e.io/alert-rules/redis.yml) (all Redis rules in Prometheus YAML) · [Import in Nightingale](https://n9e.io/docs/data/integrations/import.md) · [Nightingale on GitHub](https://github.com/ccfos/nightingale)

## The rule[​](#the-rule "Direct link to The rule")

```
redis_memory_max_bytes > 0 and (redis_memory_used_bytes / redis_memory_max_bytes) > 0.85
```

## Common causes[​](#common-causes "Direct link to Common causes")

* Keys are written without a TTL (`EXPIRE`), turning a cache cluster into unbounded permanent storage.
* One or more hot "big keys" (multi-megabyte hashes, lists, sets or sorted sets) grew unexpectedly.
* Client output buffers (`client-output-buffer-limit`) or replication backlog buffers swelled because a slow replica, `MONITOR` session or Pub/Sub consumer fell behind.
* A traffic surge or cache-key prefix migration doubled active keys before old keys expired.

## How to fix it[​](#how-to-fix-it "Direct link to How to fix it")

1. Check used\_memory\_rss and the fragmentation ratio mem\_fragmentation\_ratio in INFO memory — enable activedefrag if fragmentation is high;
2. Use redis-cli --bigkeys / --memkeys to find big keys and split them or add TTLs;
3. Check whether keys without an expiry are piling up;
4. Confirm maxmemory-policy, then scale up memory or shard as needed.

## Check memory breakdown, eviction policy and big keys[​](#check-memory-breakdown-eviction-policy-and-big-keys "Direct link to Check memory breakdown, eviction policy and big keys")

Inspect `INFO memory` to separate dataset memory from replication/client buffers and fragmentation, then sample key sizes safely (never run `KEYS *` in production):

```
redis-cli INFO memory | grep -E 'used_memory_human|used_memory_rss_human|used_memory_dataset_perc|maxmemory_human|maxmemory_policy|mem_fragmentation_ratio'

redis-cli INFO stats | grep -E 'evicted_keys'

redis-cli --memkeys
```

Note that `--memkeys` uses non-blocking `SCAN` sampling; run it against a read replica during peak hours if the primary is latency-sensitive.

## Notes[​](#notes "Direct link to Notes")

* The `redis_memory_max_bytes > 0` guard is deliberate: when `maxmemory` is unset (`0`, the default on 64-bit Redis without an explicit cap), `redis_memory_max_bytes` reports `0`. Set `maxmemory` explicitly on every production Redis instance and monitor host `HostOutOfMemory` alongside this rule.
* Also watch `used_memory_rss` vs `used_memory`: during `BGSAVE` or `BGREWRITEAOF`, copy-on-write fork pages can push OS RSS well past `maxmemory` even when `used_memory` sits at 80%.

## Metrics it uses[​](#metrics-it-uses "Direct link to Metrics it uses")

* `redis_memory_max_bytes` (redis\_exporter)
* `redis_memory_used_bytes` (redis\_exporter)

## Related alerts[​](#related-alerts "Direct link to Related alerts")

* [RedisRejectedConnections](https://n9e.io/alert-rules/redis/redisrejectedconnections.md)

## Prometheus rule YAML[​](#prometheus-rule-yaml "Direct link to Prometheus rule YAML")

Add this to a rules file loaded through `rule_files`, or download every Redis rule at once as [`redis.yml`](https://n9e.io/alert-rules/redis.yml).

```
- alert: RedisOutOfMemory

  expr: |-

    redis_memory_max_bytes > 0 and (redis_memory_used_bytes / redis_memory_max_bytes) > 0.85

  for: 1m

  labels:

    severity: warning

  annotations:

    runbook_url: "https://n9e.io/alert-rules/redis/redisoutofmemory"
```

The full YAML file keeps the original alert names (`High Redis memory usage rate - exporter`). If you route by `alertname`, check the name in the file you load.

**With Nightingale**: this rule ships in the [Redis integration](https://n9e.io/integrations/redis.md) template; [import it into a business group](https://n9e.io/docs/data/integrations/import.md) and Nightingale attaches the runbook to every alert it sends.

## Sources and license[​](#sources-and-license "Direct link to Sources and license")

The runbook steps and the remaining rules come from Nightingale's integration templates ([Redis](https://github.com/ccfos/nightingale/tree/main/integrations/Redis), Apache-2.0). Corrections are welcome as pull requests there.
