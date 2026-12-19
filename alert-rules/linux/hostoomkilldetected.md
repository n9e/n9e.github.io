---
title: "HostOomKillDetected alert: what it means and how to fix it"
sidebar_label: "HostOomKillDetected"
sidebar_position: 3
description: "What the HostOomKillDetected Prometheus alert means, common causes, PromQL rule, runbook steps to fix it and ready-to-use YAML."
last_reviewed: 2026-10-13
custom_edit_url: https://github.com/n9e/n9e.github.io/blob/main/scripts/alert-rules/alerts.mjs
toc_max_heading_level: 2
mdx:
  format: md
---

The Linux kernel `oom_kill` counter in `/proc/vmstat` incremented over the last minute (`increase(node_vmstat_oom_kill[1m]) > 0`). At least one process or container on this host was forcefully killed with `SIGKILL` because either host physical RAM + swap ran out, or a cgroup memory limit was exceeded.

- **Severity**: Warning (`warning`)
- **Fires after**: —
- Part of the [Linux alert rules](/alert-rules/linux)
- **Download & import**: [`linux.yml`](pathname:///alert-rules/linux.yml) (all Linux rules in Prometheus YAML) · [Import in Nightingale](/docs/data/integrations/import) · [Nightingale on GitHub](https://github.com/ccfos/nightingale)

## The rule

```promql
increase(node_vmstat_oom_kill[1m]) > 0
```

Alert message: `Host OOM kill detected (instance {{ $labels.instance }})`

## Common causes

- A container on a Kubernetes or Docker host exceeded its cgroup `memory.max` / `resources.limits.memory`, triggering a cgroup-scoped OOM kill even while host RAM still had headroom.
- Host-wide memory and swap were completely exhausted, forcing the global kernel OOM killer to sacrifice the process with the highest `oom_score`.
- JVM `-Xmx` (plus metaspace, thread stacks and direct buffers) was set equal to or above the container memory limit instead of leaving 20–25% headroom.
- An unbounded query, export job or log batch loaded an entire result set into memory at once.

## How to fix it

1. Run dmesg -T | grep -i 'killed process' to see which process was killed and how much memory it held;
1. Match it against kubectl get pod -A to find the Pod and whether its limit is set too low;
1. If the node is tight overall, move Pods off or add capacity;
1. Repeated kills require finding the application memory leak — raising the limit alone will just recur.

## Identify the killed process and cgroup scope

Kernel ring buffer logs record the exact victim PID, process name, RSS and whether the kill was global or cgroup-constrained:

```bash
dmesg -T | grep -iE 'out of memory|oom-kill|killed process|memory cgroup' | tail -n 30
journalctl -k --since "30 minutes ago" | grep -iE 'oom|killed process'
```

Look for `Memory cgroup out of memory` (a container hit its own limit — tune the container limit or heap size) versus `Out of memory: Killed process` without a cgroup line (the entire host ran out of RAM).

## Notes

- `node_vmstat_oom_kill` counts both host-level and container cgroup OOM kills on most Linux kernels. Pair this rule with `KubePodCrashLooping` or container `OOMKilled` termination alerts so application owners and node owners each get the right signal.

## Metrics it uses

- `node_vmstat_oom_kill` (node_exporter)

## Related alerts

- [HostOutOfMemory](/alert-rules/linux/hostoutofmemory): Node out of memory (instance …)
- [HostHighCpuLoad](/alert-rules/linux/hosthighcpuload): Host high CPU load (instance …)

## Prometheus rule YAML

Add this to a rules file loaded through `rule_files`, or download every Linux rule at once as [`linux.yml`](pathname:///alert-rules/linux.yml).

```yaml
- alert: HostOomKillDetected
  expr: |-
    increase(node_vmstat_oom_kill[1m]) > 0
  labels:
    severity: warning
  annotations:
    summary: "Host OOM kill detected (instance {{ $labels.instance }})"
    runbook_url: "https://n9e.io/alert-rules/linux/hostoomkilldetected"
```

The full YAML file keeps the original alert names (`HostOomKill detected`). If you route by `alertname`, check the name in the file you load.

**With Nightingale**: this rule ships in the [Kubernetes integration](/integrations/kubernetes) template; [import it into a business group](/docs/data/integrations/import) and Nightingale attaches the runbook to every alert it sends.

## Sources and license

The rule expression is adapted from [awesome-prometheus-alerts](https://github.com/samber/awesome-prometheus-alerts) (CC BY 4.0). The runbook steps come from [Nightingale's integration templates](https://github.com/ccfos/nightingale/tree/main/integrations) (Apache-2.0); the explanation and causes are written for this page.
