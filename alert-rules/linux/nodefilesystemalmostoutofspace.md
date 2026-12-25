# NodeFilesystemAlmostOutOfSpace alert: what it means and how to fix it

What the NodeFilesystemAlmostOutOfSpace Prometheus alert means, common causes, PromQL rule, runbook steps to fix it and ready-to-use YAML.

Last reviewed 2026-12-25

[↓ Download linux.yml](https://n9e.io/alert-rules/linux.yml)[Import in Nightingale](https://n9e.io/docs/data/integrations/import.md)[Try live demo](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=alert-rules\&utm_content=en%2Flinux%2Fnodefilesystemalmostoutofspace)

A mounted writable filesystem (`node_filesystem_readonly == 0`) has less than 5% (Warning) or 3% (Critical) free space remaining for 1 hour. When a root, database or container runtime partition hits 0 bytes available, writes fail with `ENOSPC`, write-ahead logs stall or corrupt, systemd journals stop recording, and kubelet begins evicting Pods under `DiskPressure`.

* Part of the [Linux alert rules](https://n9e.io/alert-rules/linux.md)
* **Download & import**: [`linux.yml`](https://n9e.io/alert-rules/linux.yml) (all Linux rules in Prometheus YAML) · [Import in Nightingale](https://n9e.io/docs/data/integrations/import.md) · [Nightingale on GitHub](https://github.com/ccfos/nightingale)

## The rule[​](#the-rule "Direct link to The rule")

The template splits this alert into 2 rules with different thresholds, windows and severities. Load all of them together.

### Node disk almost full - S2 - space - 5[​](#node-disk-almost-full---s2---space---5 "Direct link to Node disk almost full - S2 - space - 5")

Warning (`warning`) · Fires after: 60m

```
(

  node_filesystem_avail_bytes{job="node-exporter",fstype!=""} / node_filesystem_size_bytes{job="node-exporter",fstype!=""} * 100 < 5

and

  node_filesystem_readonly{job="node-exporter",fstype!=""} == 0

)
```

### Node disk almost full - S1 - space - 3[​](#node-disk-almost-full---s1---space---3 "Direct link to Node disk almost full - S1 - space - 3")

Critical (`critical`) · Fires after: 60m

```
(

  node_filesystem_avail_bytes{job="node-exporter",fstype!=""} / node_filesystem_size_bytes{job="node-exporter",fstype!=""} * 100 < 3

and

  node_filesystem_readonly{job="node-exporter",fstype!=""} == 0

)
```

Alert message: `Filesystem on {{ $labels.device }} at {{ $labels.instance }} has only {{ printf "%.2f" $value }}% available space left.`

## Common causes[​](#common-causes "Direct link to Common causes")

* Unrotated application logs, `/var/log/journal` growth, or verbose debug logging left enabled in production.
* Unused container images, stopped containers, build caches or orphaned overlay2 directories under `/var/lib/docker` or `/var/lib/containerd`.
* Database write-ahead logs, MySQL binary logs (`binlog`), PostgreSQL WAL segments waiting on an inactive replication slot, or local backup dumps.
* A deleted large file is still held open by a running process: `df` shows the disk full while `du` shows plenty of room.
* Core dumps (`/var/lib/systemd/coredump`) or temporary upload/sort files in `/tmp` or `/var/tmp` were never cleaned up.

## How to fix it[​](#how-to-fix-it "Direct link to How to fix it")

1. Run df -h to find the mount point and du -x --max-depth=1 to drill into the largest directories;
2. For the container runtime directory (/var/lib/containerd or /var/lib/docker) run crictl rmi --prune to clean unused images;
3. Clean container logs (/var/log/pods) and confirm log rotation is working;
4. Use lsof +L1 for deleted files whose handles are still open.

## Locate the largest directories and unlinked open files[​](#locate-the-largest-directories-and-unlinked-open-files "Direct link to Locate the largest directories and unlinked open files")

Check both directory usage on the affected mount point and deleted files still held open by file descriptors:

```
df -hT

du -xh --max-depth=2 /var | sort -hr | head -n 20

lsof +L1 2>/dev/null | head -n 20
```

If `lsof +L1` lists a huge deleted log file, truncate its descriptor cleanly or restart/reload the process holding it (never `rm` active database data or WAL files manually).

## Notes[​](#notes "Direct link to Notes")

* The rule ignores read-only mounts (`node_filesystem_readonly == 0`), which automatically filters out immutable squashfs/snap mounts and ISO images that always report 0% free.
* `node_filesystem_avail_bytes` measures blocks available to non-root users (excluding ext4's default 5% reserved blocks), so non-root services hit `ENOSPC` right when this metric reaches 0.
* The expression selects `job="node-exporter"`. If your scrape job or namespace is named differently, change these matchers or the rule never matches.

## Metrics it uses[​](#metrics-it-uses "Direct link to Metrics it uses")

* `node_filesystem_avail_bytes` (node\_exporter)
* `node_filesystem_size_bytes` (node\_exporter)
* `node_filesystem_readonly` (node\_exporter)

## Related alerts[​](#related-alerts "Direct link to Related alerts")

* [HostOutOfMemory](https://n9e.io/alert-rules/linux/hostoutofmemory.md): Node out of memory (instance …)
* [HostHighCpuLoad](https://n9e.io/alert-rules/linux/hosthighcpuload.md): Host high CPU load (instance …)

## Prometheus rule YAML[​](#prometheus-rule-yaml "Direct link to Prometheus rule YAML")

Add this to a rules file loaded through `rule_files`, or download every Linux rule at once as [`linux.yml`](https://n9e.io/alert-rules/linux.yml).

```
- alert: NodeFilesystemAlmostOutOfSpace

  expr: |-

    (

      node_filesystem_avail_bytes{job="node-exporter",fstype!=""} / node_filesystem_size_bytes{job="node-exporter",fstype!=""} * 100 < 5

    and

      node_filesystem_readonly{job="node-exporter",fstype!=""} == 0

    )

  for: 60m

  labels:

    severity: warning

  annotations:

    summary: "Filesystem on {{ $labels.device }} at {{ $labels.instance }} has only {{ printf \"%.2f\" $value }}% available space left."

    runbook_url: "https://n9e.io/alert-rules/linux/nodefilesystemalmostoutofspace"

- alert: NodeFilesystemAlmostOutOfSpace

  expr: |-

    (

      node_filesystem_avail_bytes{job="node-exporter",fstype!=""} / node_filesystem_size_bytes{job="node-exporter",fstype!=""} * 100 < 3

    and

      node_filesystem_readonly{job="node-exporter",fstype!=""} == 0

    )

  for: 60m

  labels:

    severity: critical

  annotations:

    summary: "Filesystem on {{ $labels.device }} at {{ $labels.instance }} has only {{ printf \"%.2f\" $value }}% available space left."

    runbook_url: "https://n9e.io/alert-rules/linux/nodefilesystemalmostoutofspace"
```

The full YAML file keeps the original alert names (`Node disk almost full - S2 - space - 5`, `Node disk almost full - S1 - space - 3`). If you route by `alertname`, check the name in the file you load.

**With Nightingale**: this rule ships in the [Kubernetes integration](https://n9e.io/integrations/kubernetes.md) template; [import it into a business group](https://n9e.io/docs/data/integrations/import.md) and Nightingale attaches the runbook to every alert it sends.

## Sources and license[​](#sources-and-license "Direct link to Sources and license")

The rule expression is adapted from [awesome-prometheus-alerts](https://github.com/samber/awesome-prometheus-alerts) (CC BY 4.0). The runbook steps come from [Nightingale's integration templates](https://github.com/ccfos/nightingale/tree/main/integrations) (Apache-2.0); the explanation and causes are written for this page.
