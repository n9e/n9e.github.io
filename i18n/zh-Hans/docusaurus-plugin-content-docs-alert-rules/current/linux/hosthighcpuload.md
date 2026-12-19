---
title: "HostHighCpuLoad 告警：含义、常见原因与处置"
sidebar_label: "HostHighCpuLoad"
sidebar_position: 2
description: "Prometheus 告警 HostHighCpuLoad 是什么意思、常见原因有哪些、PromQL 规则怎么写、响了怎么处置，附可直接使用的规则 YAML。"
last_reviewed: 2026-10-13
custom_edit_url: https://github.com/n9e/n9e.github.io/blob/main/scripts/alert-rules/alerts.mjs
toc_max_heading_level: 2
mdx:
  format: md
---

主机最近 2 分钟全核平均非空闲 CPU 占比超过 80%（`100 - avg(rate(node_cpu_seconds_total{mode="idle"}[2m])) * 100 > 80`）。注意“非空闲”不仅包含用户态计算（`user`），还包含内核态（`system`）、磁盘等待（`iowait`）、软中断（`softirq`）以及云主机虚拟化抢占（`steal`），排障时第一步要先看是哪一种模式冲高。

- **级别**：警告（`warning`）
- **持续**：—
- 属于 [Linux 告警规则](/alert-rules/linux)
- **下载与导入**：[`linux.yml`](pathname:///alert-rules/linux.yml)（全部 Linux Prometheus 规则）· [导入夜莺](/docs/data/integrations/import) · [夜莺 GitHub](https://github.com/ccfos/nightingale)

## 规则

```promql
100 - (avg by(instance) (rate(node_cpu_seconds_total{mode="idle"}[2m])) * 100) > 80
```

告警信息：`主机 CPU 负载高 (instance {{ $labels.instance }})`

## 常见原因

- 用户态算力打满（`mode="user"`）：流量洪峰、死循环/复杂正则回溯、JVM 内存不足引发频繁 Full GC，或本地数据库全表扫描。
- I/O 等待冲高（`mode="iowait"`）：磁盘吞吐见顶或网络存储卡顿，大量线程挂在磁盘 I/O 等待上把非空闲比例拉高。
- 内核态或软中断异常（`mode="system"` / `mode="softirq"`）：海量连接短连接建连、高频上下文切换或高 PPS 小包冲击。
- 云宿主机争抢（`mode="steal"`）：共享型云主机上邻居超卖抢占物理核，或触发积分型实例限频。

## 处置步骤

1. 用 uptime 看 1/5/15 分钟趋势判断是突发还是持续；
1. top 里看 %wa，高说明瓶颈在磁盘而非 CPU；
1. vmstat 1 用 r/b 列区分 CPU 密集与 IO 阻塞；
1. K8s 节点上用 kubectl top pod 定位高负载 Pod 并考虑迁走。

## 区分 CPU 消耗模式并抓出热点线程

先用 `mpstat` / `vmstat` 看是 `%us`、`%sy`、`%wa` 还是 `%st` 高，再定位到具体进程与线程：

```bash
mpstat -P ALL 1 3
vmstat 1 5
pidstat -u -t 1 3 | head -n 25
```

若 `%wa` 占大头，应转查 `iostat -xz 1 3` 看磁盘延迟；若 `%us` 集中在某个业务进程，重启止血前先抓一份 30 秒火焰图（Go pprof、Java async-profiler 或 `perf`）留存根因证据。

## 补充说明

- 模板默认 `for: 0` 以便开箱验证；生产环境强烈建议设为持续 5–10 分钟（`for: 5m`），过滤短时毛刺和定时任务，并优先配合业务延迟/错误率判断是否需要夜间叫醒。详见[高 CPU 告警设计指南](/docs/faq/cpu-alerting)。

## 用到的指标

- `node_cpu_seconds_total`（node_exporter）

## 相关告警

- [HostOutOfMemory](/alert-rules/linux/hostoutofmemory)：节点内存不足 (instance …)
- [NodeFilesystemAlmostOutOfSpace](/alert-rules/linux/nodefilesystemalmostoutofspace)：Filesystem on … at … has only …% available space left.

## Prometheus 规则 YAML

加到通过 `rule_files` 加载的规则文件里即可；也可以一次下载全部 Linux 规则：[`linux.yml`](pathname:///alert-rules/linux.yml)。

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

整包 YAML 保留了原始告警名（`Node CPU load high`）。按 `alertname` 路由时，请核对实际加载的文件中的名称。

**用夜莺**：这条规则内置在 [Kubernetes 集成](/integrations/kubernetes)模板里，[导入到业务组](/docs/data/integrations/import)后，夜莺发出的每条告警都会带上处置步骤。

## 来源与许可

规则表达式改编自 [awesome-prometheus-alerts](https://github.com/samber/awesome-prometheus-alerts)（CC BY 4.0）。处置步骤来自[夜莺的集成模板](https://github.com/ccfos/nightingale/tree/main/integrations)（Apache-2.0），含义和常见原因为本页撰写。
