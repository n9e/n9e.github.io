---
title: "NodeClockSkewDetected alert: what it means and how to fix it"
sidebar_label: "NodeClockSkewDetected"
sidebar_position: 4
description: "What the NodeClockSkewDetected Prometheus alert means, common causes, PromQL rule, runbook steps to fix it and ready-to-use YAML."
last_reviewed: 2026-10-13
custom_edit_url: https://github.com/n9e/n9e.github.io/blob/main/scripts/alert-rules/alerts.mjs
toc_max_heading_level: 2
mdx:
  format: md
---

The host system clock has drifted more than 50 milliseconds (`0.05s`) away from its NTP reference AND the offset is not converging (`deriv(node_timex_offset_seconds[5m])` has the same sign as the offset) for 2 minutes. Even sub-second clock skew breaks distributed databases (CockroachDB, TiDB, Cassandra last-write-wins), Kerberos/OAuth/AWS SigV4 request signatures, TLS short-lived certificates, and cross-node log/trace ordering.

- **Severity**: Warning (`warning`)
- **Fires after**: 2m
- Part of the [Linux alert rules](/alert-rules/linux)
- **Download & import**: [`linux.yml`](pathname:///alert-rules/linux.yml) (all Linux rules in Prometheus YAML) · [Import in Nightingale](/docs/data/integrations/import) · [Nightingale on GitHub](https://github.com/ccfos/nightingale)

## The rule

```promql
(node_timex_offset_seconds > 0.05 and deriv(node_timex_offset_seconds[5m]) >= 0) or (node_timex_offset_seconds < -0.05 and deriv(node_timex_offset_seconds[5m]) <= 0)
```

Alert message: `Host clock skew (instance {{ $labels.instance }})`

## Common causes

- `chronyd` or `systemd-timesyncd` / `ntpd` stopped, crashed, or was never enabled on the host.
- Outbound UDP port `123` to upstream NTP servers is blocked by a firewall, security group or air-gapped VPC route.
- A virtual machine resumed from pause/live-migration or suffered severe hypervisor CPU steal, causing the guest clock to jump faster than NTP slewing can correct.
- All configured NTP peers became unreachable or lost quorum (`stratum 16` / unsynchronized upstream).

## How to fix it

1. Run chronyc tracking to check the offset and upstream source state;
1. Confirm chronyd/ntpd is running and enabled at boot;
1. Check that 123/UDP to the NTP server is allowed;
1. For a large offset use chronyc makestep, then confirm all nodes agree on the time.

## Check NTP daemon status and upstream reachability

Inspect current offset, stratum and peer reachability (`Reach` should be non-zero, ideally `377` octal):

```bash
timedatectl status
chronyc tracking
chronyc sources -v
```

If `chronyd` is stopped or `Reach` is `0`, restore network access to UDP/123 on your internal NTP servers and restart `chronyd` (avoid forcing a backward `makestep` jump while transactional databases are actively writing on the host).

## Notes

- Including `deriv(node_timex_offset_seconds[5m])` prevents false alarms right after NTP reconnects: if the offset is 80ms but actively shrinking back toward zero, the rule stays quiet and only fires when drift is holding steady or worsening.

## Metrics it uses

- `node_timex_offset_seconds` (node_exporter)

## Related alerts

- [HostHighCpuLoad](/alert-rules/linux/hosthighcpuload): Host high CPU load (instance …)

## Prometheus rule YAML

Add this to a rules file loaded through `rule_files`, or download every Linux rule at once as [`linux.yml`](pathname:///alert-rules/linux.yml).

```yaml
- alert: NodeClockSkewDetected
  expr: |-
    (node_timex_offset_seconds > 0.05 and deriv(node_timex_offset_seconds[5m]) >= 0) or (node_timex_offset_seconds < -0.05 and deriv(node_timex_offset_seconds[5m]) <= 0)
  for: 2m
  labels:
    severity: warning
  annotations:
    summary: "Host clock skew (instance {{ $labels.instance }})"
    runbook_url: "https://n9e.io/alert-rules/linux/nodeclockskewdetected"
```

The full YAML file keeps the original alert names (`Host clock skew`). If you route by `alertname`, check the name in the file you load.

**With Nightingale**: this rule ships in the [Kubernetes integration](/integrations/kubernetes) template; [import it into a business group](/docs/data/integrations/import) and Nightingale attaches the runbook to every alert it sends.

## Sources and license

The rule expression is adapted from [awesome-prometheus-alerts](https://github.com/samber/awesome-prometheus-alerts) (CC BY 4.0). The runbook steps come from [Nightingale's integration templates](https://github.com/ccfos/nightingale/tree/main/integrations) (Apache-2.0); the explanation and causes are written for this page.
