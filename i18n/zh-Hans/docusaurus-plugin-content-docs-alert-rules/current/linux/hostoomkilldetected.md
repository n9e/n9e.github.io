---
title: "HostOomKillDetected 告警：含义、常见原因与处置"
sidebar_label: "HostOomKillDetected"
sidebar_position: 3
description: "Prometheus 告警 HostOomKillDetected 是什么意思、常见原因有哪些、PromQL 规则怎么写、响了怎么处置，附可直接使用的规则 YAML。"
last_reviewed: 2026-10-13
custom_edit_url: https://github.com/n9e/n9e.github.io/blob/main/scripts/alert-rules/alerts.mjs
toc_max_heading_level: 2
mdx:
  format: md
---

过去 1 分钟内内核 `/proc/vmstat` 中的 `oom_kill` 计数发生增长（`increase(node_vmstat_oom_kill[1m]) > 0`），说明这台机器上至少有一个宿主机进程或容器因整机物理内存耗尽，或触及 cgroup 内存上限，被 Linux 内核直接发送 `SIGKILL` 强行终止。

- **级别**：警告（`warning`）
- **持续**：—
- 属于 [Linux 告警规则](/alert-rules/linux)
- **下载与导入**：[`linux.yml`](pathname:///alert-rules/linux.yml)（全部 Linux Prometheus 规则）· [导入夜莺](/docs/data/integrations/import) · [夜莺 GitHub](https://github.com/ccfos/nightingale)

## 规则

```promql
increase(node_vmstat_oom_kill[1m]) > 0
```

告警信息：`检测到主机 OOM 终止 (instance {{ $labels.instance }})`

## 常见原因

- Kubernetes 或 Docker 容器突破了自身的 cgroup `memory.max` / `resources.limits.memory`（此时宿主机整体空闲内存可能仍然充裕，但单容器已触发 cgroup OOM）。
- 整机物理内存与 Swap 彻底耗尽，触发全局 OOM Killer 按 `oom_score` 挑选占用最大的进程强杀。
- JVM 的 `-Xmx` 设得与容器内存上限几乎相等，没给堆外内存（Metaspace、线程栈、Direct Buffer）预留 20%–25% 余量。
- 慢查询、大报表导出或批处理任务一次性把海量结果集拉进内存。

## 处置步骤

1. 用 dmesg -T | grep -i 'killed process' 确认被杀进程与当时内存；
1. 对照 kubectl get pod -A 找出对应的 Pod，看是否是 limit 设置过低；
1. 节点整体内存紧张的迁走部分 Pod 或扩容；
1. 反复被杀的必须在应用侧定位内存泄漏，只调 limit 会反复复发。

## 确认被杀进程与触发层级（整机还是单容器）

从内核日志读取精确的被杀 PID、进程名、物理页占用以及是否属于 cgroup 限制：

```bash
dmesg -T | grep -iE 'out of memory|oom-kill|killed process|memory cgroup' | tail -n 30
journalctl -k --since "30 minutes ago" | grep -iE 'oom|killed process'
```

若日志包含 `Memory cgroup out of memory`，说明是单个容器突破自身限额（应调优该负载内存配置）；若无 cgroup 字样而直接打印 `Out of memory: Killed process`，说明宿主机全局内存被打穿。

## 补充说明

- 在主流内核版本中，容器级 cgroup OOM 同样会累加宿主机的 `node_vmstat_oom_kill`。建议在 K8s 场景下配合 Pod `OOMKilled` / `KubePodCrashLooping` 一起定位到具体业务命名空间。

## 用到的指标

- `node_vmstat_oom_kill`（node_exporter）

## 相关告警

- [HostOutOfMemory](/alert-rules/linux/hostoutofmemory)：节点内存不足 (instance …)
- [HostHighCpuLoad](/alert-rules/linux/hosthighcpuload)：主机 CPU 负载高 (instance …)

## Prometheus 规则 YAML

加到通过 `rule_files` 加载的规则文件里即可；也可以一次下载全部 Linux 规则：[`linux.yml`](pathname:///alert-rules/linux.yml)。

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

整包 YAML 保留了原始告警名（`HostOomKill detected`）。按 `alertname` 路由时，请核对实际加载的文件中的名称。

**用夜莺**：这条规则内置在 [Kubernetes 集成](/integrations/kubernetes)模板里，[导入到业务组](/docs/data/integrations/import)后，夜莺发出的每条告警都会带上处置步骤。

## 来源与许可

规则表达式改编自 [awesome-prometheus-alerts](https://github.com/samber/awesome-prometheus-alerts)（CC BY 4.0）。处置步骤来自[夜莺的集成模板](https://github.com/ccfos/nightingale/tree/main/integrations)（Apache-2.0），含义和常见原因为本页撰写。
