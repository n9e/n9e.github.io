# HostOutOfMemory alert: what it means and how to fix it

What the HostOutOfMemory Prometheus alert means, common causes, PromQL rule, runbook steps to fix it and ready-to-use YAML.

Last reviewed 2026-12-19

[↓ Download linux.yml](https://n9e.io/alert-rules/linux.yml)[Import in Nightingale](https://n9e.io/docs/data/integrations/import.md)[Try live demo](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=alert-rules\&utm_content=en%2Flinux%2Fhostoutofmemory)

Available host memory (`MemAvailable` from `/proc/meminfo`, exported by node\_exporter) has stayed below 10% of total physical RAM for 2 minutes. Unlike `MemFree`, `MemAvailable` already counts reclaimable page cache and slab caches that the kernel can free without swapping. Crossing below 10% means genuine memory exhaustion is close: the kernel is forced into direct reclaim, I/O stalls climb, and the Linux OOM killer may terminate processes next.

* **Severity**: Warning (`warning`)
* **Fires after**: 2m
* Part of the [Linux alert rules](https://n9e.io/alert-rules/linux.md)
* **Download & import**: [`linux.yml`](https://n9e.io/alert-rules/linux.yml) (all Linux rules in Prometheus YAML) · [Import in Nightingale](https://n9e.io/docs/data/integrations/import.md) · [Nightingale on GitHub](https://github.com/ccfos/nightingale)

## The rule[​](#the-rule "Direct link to The rule")

```
node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes * 100 < 10
```

Alert message: `Node out of memory (instance {{ $labels.instance }})`

## Common causes[​](#common-causes "Direct link to Common causes")

* A resident application (JVM, Go service, Python worker, database buffer pool) has a memory leak or a heap/cache limit sized larger than physical RAM.
* On a Kubernetes node, Pods without memory limits or an overcommitted node schedule more working-set memory than the host can hold.
* Large `tmpfs` mounts (`/dev/shm`, `/run`, in-memory build directories) are holding unswappable pages that count against `MemAvailable`.
* Kernel slab caches (`dentry`, `inode_cache`) or hugepages (`HugePages_Total`) reserve physical memory that user processes cannot reclaim.
* A sudden burst of concurrent worker processes (PHP-FPM, Celery, cron batch jobs) multiplied per-process RSS simultaneously.

## How to fix it[​](#how-to-fix-it "Direct link to How to fix it")

1. On the node run free -h to check available memory and swap;
2. Run ps aux --sort=-%mem | head for the biggest consumers;
3. On Kubernetes nodes, prefer kubectl top pod -A --sort-by=memory to find the Pod;
4. For a leak, fix it in the application; for capacity, move Pods off or add nodes.

## Inspect memory consumers on the host[​](#inspect-memory-consumers-on-the-host "Direct link to Inspect memory consumers on the host")

Read `/proc/meminfo` and rank resident processes before restarting anything:

```
free -h

awk '/MemTotal|MemFree|MemAvailable|Buffers|^Cached|Slab|Shmem|HugePages_Total/ {print}' /proc/meminfo

ps -eo pid,ppid,user,%mem,rss,comm --sort=-rss | head -n 15
```

Compare `Shmem` and `Slab` against process `RSS`: if process RSS does not add up to used memory, check `df -h -t tmpfs` for full `tmpfs` mounts or `slabtop -o` for kernel slab growth.

## Notes[​](#notes "Direct link to Notes")

* Never rewrite this rule against `node_memory_MemFree_bytes`: Linux deliberately uses free RAM for page cache, so `MemFree < 10%` fires constantly on healthy servers while `MemAvailable` remains high.

## Metrics it uses[​](#metrics-it-uses "Direct link to Metrics it uses")

* `node_memory_MemAvailable_bytes` (node\_exporter)
* `node_memory_MemTotal_bytes` (node\_exporter)

## Related alerts[​](#related-alerts "Direct link to Related alerts")

* [HostOomKillDetected](https://n9e.io/alert-rules/linux/hostoomkilldetected.md): Host OOM kill detected (instance …)
* [HostHighCpuLoad](https://n9e.io/alert-rules/linux/hosthighcpuload.md): Host high CPU load (instance …)
* [NodeFilesystemAlmostOutOfSpace](https://n9e.io/alert-rules/linux/nodefilesystemalmostoutofspace.md): Filesystem on … at … has only …% available space left.

## Prometheus rule YAML[​](#prometheus-rule-yaml "Direct link to Prometheus rule YAML")

Add this to a rules file loaded through `rule_files`, or download every Linux rule at once as [`linux.yml`](https://n9e.io/alert-rules/linux.yml).

```
- alert: HostOutOfMemory

  expr: |-

    node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes * 100 < 10

  for: 2m

  labels:

    severity: warning

  annotations:

    summary: "Node out of memory (instance {{ $labels.instance }})"

    runbook_url: "https://n9e.io/alert-rules/linux/hostoutofmemory"
```

The full YAML file keeps the original alert names (`Host out of memory`). If you route by `alertname`, check the name in the file you load.

**With Nightingale**: this rule ships in the [Kubernetes integration](https://n9e.io/integrations/kubernetes.md) template; [import it into a business group](https://n9e.io/docs/data/integrations/import.md) and Nightingale attaches the runbook to every alert it sends.

## Sources and license[​](#sources-and-license "Direct link to Sources and license")

The rule expression is adapted from [awesome-prometheus-alerts](https://github.com/samber/awesome-prometheus-alerts) (CC BY 4.0). The runbook steps come from [Nightingale's integration templates](https://github.com/ccfos/nightingale/tree/main/integrations) (Apache-2.0); the explanation and causes are written for this page.
