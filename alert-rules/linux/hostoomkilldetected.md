# HostOomKillDetected alert: what it means and how to fix it

What the HostOomKillDetected Prometheus alert means, common causes, PromQL rule, runbook steps to fix it and ready-to-use YAML.

Last reviewed 2026-12-21

[↓ Download linux.yml](https://n9e.io/alert-rules/linux.yml)[Import in Nightingale](https://n9e.io/docs/data/integrations/import.md)[Try live demo](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=alert-rules\&utm_content=en%2Flinux%2Fhostoomkilldetected)

The Linux kernel `oom_kill` counter in `/proc/vmstat` incremented over the last minute (`increase(node_vmstat_oom_kill[1m]) > 0`). At least one process or container on this host was forcefully killed with `SIGKILL` because either host physical RAM + swap ran out, or a cgroup memory limit was exceeded.

* **Severity**: Warning (`warning`)
* **Fires after**: —
* Part of the [Linux alert rules](https://n9e.io/alert-rules/linux.md)
* **Download & import**: [`linux.yml`](https://n9e.io/alert-rules/linux.yml) (all Linux rules in Prometheus YAML) · [Import in Nightingale](https://n9e.io/docs/data/integrations/import.md) · [Nightingale on GitHub](https://github.com/ccfos/nightingale)

## The rule[​](#the-rule "Direct link to The rule")

```
increase(node_vmstat_oom_kill[1m]) > 0
```

Alert message: `Host OOM kill detected (instance {{ $labels.instance }})`

## Common causes[​](#common-causes "Direct link to Common causes")

* A container on a Kubernetes or Docker host exceeded its cgroup `memory.max` / `resources.limits.memory`, triggering a cgroup-scoped OOM kill even while host RAM still had headroom.
* Host-wide memory and swap were completely exhausted, forcing the global kernel OOM killer to sacrifice the process with the highest `oom_score`.
* JVM `-Xmx` (plus metaspace, thread stacks and direct buffers) was set equal to or above the container memory limit instead of leaving 20–25% headroom.
* An unbounded query, export job or log batch loaded an entire result set into memory at once.

## How to fix it[​](#how-to-fix-it "Direct link to How to fix it")

1. Run dmesg -T | grep -i 'killed process' to see which process was killed and how much memory it held;
2. Match it against kubectl get pod -A to find the Pod and whether its limit is set too low;
3. If the node is tight overall, move Pods off or add capacity;
4. Repeated kills require finding the application memory leak — raising the limit alone will just recur.

## Identify the killed process and cgroup scope[​](#identify-the-killed-process-and-cgroup-scope "Direct link to Identify the killed process and cgroup scope")

Kernel ring buffer logs record the exact victim PID, process name, RSS and whether the kill was global or cgroup-constrained:

```
dmesg -T | grep -iE 'out of memory|oom-kill|killed process|memory cgroup' | tail -n 30

journalctl -k --since "30 minutes ago" | grep -iE 'oom|killed process'
```

Look for `Memory cgroup out of memory` (a container hit its own limit — tune the container limit or heap size) versus `Out of memory: Killed process` without a cgroup line (the entire host ran out of RAM).

## Notes[​](#notes "Direct link to Notes")

* `node_vmstat_oom_kill` counts both host-level and container cgroup OOM kills on most Linux kernels. Pair this rule with `KubePodCrashLooping` or container `OOMKilled` termination alerts so application owners and node owners each get the right signal.

## Metrics it uses[​](#metrics-it-uses "Direct link to Metrics it uses")

* `node_vmstat_oom_kill` (node\_exporter)

## Related alerts[​](#related-alerts "Direct link to Related alerts")

* [HostOutOfMemory](https://n9e.io/alert-rules/linux/hostoutofmemory.md): Node out of memory (instance …)
* [HostHighCpuLoad](https://n9e.io/alert-rules/linux/hosthighcpuload.md): Host high CPU load (instance …)

## Prometheus rule YAML[​](#prometheus-rule-yaml "Direct link to Prometheus rule YAML")

Add this to a rules file loaded through `rule_files`, or download every Linux rule at once as [`linux.yml`](https://n9e.io/alert-rules/linux.yml).

```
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

**With Nightingale**: this rule ships in the [Kubernetes integration](https://n9e.io/integrations/kubernetes.md) template; [import it into a business group](https://n9e.io/docs/data/integrations/import.md) and Nightingale attaches the runbook to every alert it sends.

## Sources and license[​](#sources-and-license "Direct link to Sources and license")

The rule expression is adapted from [awesome-prometheus-alerts](https://github.com/samber/awesome-prometheus-alerts) (CC BY 4.0). The runbook steps come from [Nightingale's integration templates](https://github.com/ccfos/nightingale/tree/main/integrations) (Apache-2.0); the explanation and causes are written for this page.
