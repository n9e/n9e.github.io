# HostHighCpuLoad alert: what it means and how to fix it

What the HostHighCpuLoad Prometheus alert means, common causes, PromQL rule, runbook steps to fix it and ready-to-use YAML.

Last reviewed 2026-12-26

[↓ Download linux.yml](https://n9e.io/alert-rules/linux.yml)[Import in Nightingale](https://n9e.io/docs/data/integrations/import.md)[Try live demo](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=alert-rules\&utm_content=en%2Flinux%2Fhosthighcpuload)

Average non-idle CPU utilization across all cores on the host has exceeded 80% over the last 2 minutes (`100 - avg(rate(node_cpu_seconds_total{mode="idle"}[2m])) * 100 > 80`). Notice that non-idle time includes `user`, `system`, `iowait`, `softirq` and `steal` — so a firing alert can mean hot application threads, kernel lock/syscall contention, disks stalling threads in I/O wait, or hypervisor CPU throttling.

* **Severity**: Warning (`warning`)
* **Fires after**: —
* Part of the [Linux alert rules](https://n9e.io/alert-rules/linux.md)
* **Download & import**: [`linux.yml`](https://n9e.io/alert-rules/linux.yml) (all Linux rules in Prometheus YAML) · [Import in Nightingale](https://n9e.io/docs/data/integrations/import.md) · [Nightingale on GitHub](https://github.com/ccfos/nightingale)

## The rule[​](#the-rule "Direct link to The rule")

```
100 - (avg by(instance) (rate(node_cpu_seconds_total{mode="idle"}[2m])) * 100) > 80
```

Alert message: `Host high CPU load (instance {{ $labels.instance }})`

## Common causes[​](#common-causes "Direct link to Common causes")

* User-space compute saturation (`mode="user"`): traffic spike, expensive regex/serialization loops, GC thrashing (often right before an OOM), or unindexed local database scans.
* High I/O wait (`mode="iowait"`): threads are blocked waiting on slow disks or network filesystems while CPU cores appear non-idle.
* Kernel / interrupt overhead (`mode="system"` or `mode="softirq"`): massive context switching, high packet-per-second network floods, or short-lived process fork storms.
* Hypervisor steal (`mode="steal"`): noisy neighbors on shared cloud VMs or host-level CPU quota throttling.

## How to fix it[​](#how-to-fix-it "Direct link to How to fix it")

1. Run uptime to see the 1/5/15 minute trend and judge spike versus sustained;
2. Check %wa in top — high means the bottleneck is disk rather than CPU;
3. Use the r/b columns in vmstat 1 to separate CPU-bound from IO-blocked;
4. On Kubernetes nodes use kubectl top pod to find the heavy Pods and consider moving them.

## Break down CPU mode and hot threads[​](#break-down-cpu-mode-and-hot-threads "Direct link to Break down CPU mode and hot threads")

First check which CPU mode dominates (`%us`, `%sy`, `%wa`, `%st`), then list the top threads:

```
mpstat -P ALL 1 3

vmstat 1 5

pidstat -u -t 1 3 | head -n 25
```

If `%wa` is high, switch to `iostat -xz 1 3` rather than profiling CPU code; if `%us` is high on a single process, capture a 30-second CPU profile (pprof, async-profiler or `perf top`) before restarting it.

## Notes[​](#notes "Direct link to Notes")

* In the template this rule ships with `for: 0` as a sensitive starting point. In production, set `for: 5m` (or `10m` on batch worker nodes) so brief compilation, GC or cron bursts do not page on-call engineers. See [High CPU Load Alerting Design](https://n9e.io/docs/faq/cpu-alerting.md) for threshold guidance.

## Metrics it uses[​](#metrics-it-uses "Direct link to Metrics it uses")

* `node_cpu_seconds_total` (node\_exporter)

## Related alerts[​](#related-alerts "Direct link to Related alerts")

* [HostOutOfMemory](https://n9e.io/alert-rules/linux/hostoutofmemory.md): Node out of memory (instance …)
* [NodeFilesystemAlmostOutOfSpace](https://n9e.io/alert-rules/linux/nodefilesystemalmostoutofspace.md): Filesystem on … at … has only …% available space left.

## Prometheus rule YAML[​](#prometheus-rule-yaml "Direct link to Prometheus rule YAML")

Add this to a rules file loaded through `rule_files`, or download every Linux rule at once as [`linux.yml`](https://n9e.io/alert-rules/linux.yml).

```
- alert: HostHighCpuLoad

  expr: |-

    100 - (avg by(instance) (rate(node_cpu_seconds_total{mode="idle"}[2m])) * 100) > 80

  labels:

    severity: warning

  annotations:

    summary: "Host high CPU load (instance {{ $labels.instance }})"

    runbook_url: "https://n9e.io/alert-rules/linux/hosthighcpuload"
```

The full YAML file keeps the original alert names (`Node CPU load high`). If you route by `alertname`, check the name in the file you load.

**With Nightingale**: this rule ships in the [Kubernetes integration](https://n9e.io/integrations/kubernetes.md) template; [import it into a business group](https://n9e.io/docs/data/integrations/import.md) and Nightingale attaches the runbook to every alert it sends.

## Sources and license[​](#sources-and-license "Direct link to Sources and license")

The rule expression is adapted from [awesome-prometheus-alerts](https://github.com/samber/awesome-prometheus-alerts) (CC BY 4.0). The runbook steps come from [Nightingale's integration templates](https://github.com/ccfos/nightingale/tree/main/integrations) (Apache-2.0); the explanation and causes are written for this page.
