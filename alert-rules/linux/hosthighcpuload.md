---
title: "HostHighCpuLoad alert: what it means and how to fix it"
sidebar_label: "HostHighCpuLoad"
sidebar_position: 2
description: "What the HostHighCpuLoad Prometheus alert means, common causes, PromQL rule, runbook steps to fix it and ready-to-use YAML."
last_reviewed: 2026-10-13
custom_edit_url: https://github.com/n9e/n9e.github.io/blob/main/scripts/alert-rules/alerts.mjs
toc_max_heading_level: 2
mdx:
  format: md
---

Average non-idle CPU utilization across all cores on the host has exceeded 80% over the last 2 minutes (`100 - avg(rate(node_cpu_seconds_total{mode="idle"}[2m])) * 100 > 80`). Notice that non-idle time includes `user`, `system`, `iowait`, `softirq` and `steal` — so a firing alert can mean hot application threads, kernel lock/syscall contention, disks stalling threads in I/O wait, or hypervisor CPU throttling.

- **Severity**: Warning (`warning`)
- **Fires after**: —
- Part of the [Linux alert rules](/alert-rules/linux)
- **Download & import**: [`linux.yml`](pathname:///alert-rules/linux.yml) (all Linux rules in Prometheus YAML) · [Import in Nightingale](/docs/data/integrations/import) · [Nightingale on GitHub](https://github.com/ccfos/nightingale)

## The rule

```promql
100 - (avg by(instance) (rate(node_cpu_seconds_total{mode="idle"}[2m])) * 100) > 80
```

Alert message: `Host high CPU load (instance {{ $labels.instance }})`

## Common causes

- User-space compute saturation (`mode="user"`): traffic spike, expensive regex/serialization loops, GC thrashing (often right before an OOM), or unindexed local database scans.
- High I/O wait (`mode="iowait"`): threads are blocked waiting on slow disks or network filesystems while CPU cores appear non-idle.
- Kernel / interrupt overhead (`mode="system"` or `mode="softirq"`): massive context switching, high packet-per-second network floods, or short-lived process fork storms.
- Hypervisor steal (`mode="steal"`): noisy neighbors on shared cloud VMs or host-level CPU quota throttling.

## How to fix it

1. Run uptime to see the 1/5/15 minute trend and judge spike versus sustained;
1. Check %wa in top — high means the bottleneck is disk rather than CPU;
1. Use the r/b columns in vmstat 1 to separate CPU-bound from IO-blocked;
1. On Kubernetes nodes use kubectl top pod to find the heavy Pods and consider moving them.

## Break down CPU mode and hot threads

First check which CPU mode dominates (`%us`, `%sy`, `%wa`, `%st`), then list the top threads:

```bash
mpstat -P ALL 1 3
vmstat 1 5
pidstat -u -t 1 3 | head -n 25
```

If `%wa` is high, switch to `iostat -xz 1 3` rather than profiling CPU code; if `%us` is high on a single process, capture a 30-second CPU profile (pprof, async-profiler or `perf top`) before restarting it.

## Notes

- In the template this rule ships with `for: 0` as a sensitive starting point. In production, set `for: 5m` (or `10m` on batch worker nodes) so brief compilation, GC or cron bursts do not page on-call engineers. See [High CPU Load Alerting Design](/docs/faq/cpu-alerting) for threshold guidance.

## Metrics it uses

- `node_cpu_seconds_total` (node_exporter)

## Related alerts

- [HostOutOfMemory](/alert-rules/linux/hostoutofmemory): Node out of memory (instance …)
- [NodeFilesystemAlmostOutOfSpace](/alert-rules/linux/nodefilesystemalmostoutofspace): Filesystem on … at … has only …% available space left.

## Prometheus rule YAML

Add this to a rules file loaded through `rule_files`, or download every Linux rule at once as [`linux.yml`](pathname:///alert-rules/linux.yml).

```yaml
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

**With Nightingale**: this rule ships in the [Kubernetes integration](/integrations/kubernetes) template; [import it into a business group](/docs/data/integrations/import) and Nightingale attaches the runbook to every alert it sends.

## Sources and license

The rule expression is adapted from [awesome-prometheus-alerts](https://github.com/samber/awesome-prometheus-alerts) (CC BY 4.0). The runbook steps come from [Nightingale's integration templates](https://github.com/ccfos/nightingale/tree/main/integrations) (Apache-2.0); the explanation and causes are written for this page.
