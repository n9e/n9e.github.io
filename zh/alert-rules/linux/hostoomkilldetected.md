# HostOomKillDetected 告警：含义、常见原因与处置

Prometheus 告警 HostOomKillDetected 是什么意思、常见原因有哪些、PromQL 规则怎么写、响了怎么处置，附可直接使用的规则 YAML。

最后校对于 2026-12-26

[↓ 下载 linux.yml](https://n9e.io/zh/alert-rules/linux.yml)[导入夜莺业务组](https://n9e.io/zh/docs/data/integrations/import.md)[在线体验](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=alert-rules\&utm_content=zh%2Flinux%2Fhostoomkilldetected)

过去 1 分钟内内核 `/proc/vmstat` 中的 `oom_kill` 计数发生增长（`increase(node_vmstat_oom_kill[1m]) > 0`），说明这台机器上至少有一个宿主机进程或容器因整机物理内存耗尽，或触及 cgroup 内存上限，被 Linux 内核直接发送 `SIGKILL` 强行终止。

* **级别**：警告（`warning`）
* **持续**：—
* 属于 [Linux 告警规则](https://n9e.io/zh/alert-rules/linux.md)
* **下载与导入**：[`linux.yml`](https://n9e.io/zh/alert-rules/linux.yml)（全部 Linux Prometheus 规则）· [导入夜莺](https://n9e.io/zh/docs/data/integrations/import.md) · [夜莺 GitHub](https://github.com/ccfos/nightingale)

## 规则[​](#规则 "规则的直接链接")

```
increase(node_vmstat_oom_kill[1m]) > 0
```

告警信息：`检测到主机 OOM 终止 (instance {{ $labels.instance }})`

## 常见原因[​](#常见原因 "常见原因的直接链接")

* Kubernetes 或 Docker 容器突破了自身的 cgroup `memory.max` / `resources.limits.memory`（此时宿主机整体空闲内存可能仍然充裕，但单容器已触发 cgroup OOM）。
* 整机物理内存与 Swap 彻底耗尽，触发全局 OOM Killer 按 `oom_score` 挑选占用最大的进程强杀。
* JVM 的 `-Xmx` 设得与容器内存上限几乎相等，没给堆外内存（Metaspace、线程栈、Direct Buffer）预留 20%–25% 余量。
* 慢查询、大报表导出或批处理任务一次性把海量结果集拉进内存。

## 处置步骤[​](#处置步骤 "处置步骤的直接链接")

1. 用 dmesg -T | grep -i 'killed process' 确认被杀进程与当时内存；
2. 对照 kubectl get pod -A 找出对应的 Pod，看是否是 limit 设置过低；
3. 节点整体内存紧张的迁走部分 Pod 或扩容；
4. 反复被杀的必须在应用侧定位内存泄漏，只调 limit 会反复复发。

## 确认被杀进程与触发层级（整机还是单容器）[​](#确认被杀进程与触发层级整机还是单容器 "确认被杀进程与触发层级（整机还是单容器）的直接链接")

从内核日志读取精确的被杀 PID、进程名、物理页占用以及是否属于 cgroup 限制：

```
dmesg -T | grep -iE 'out of memory|oom-kill|killed process|memory cgroup' | tail -n 30

journalctl -k --since "30 minutes ago" | grep -iE 'oom|killed process'
```

若日志包含 `Memory cgroup out of memory`，说明是单个容器突破自身限额（应调优该负载内存配置）；若无 cgroup 字样而直接打印 `Out of memory: Killed process`，说明宿主机全局内存被打穿。

## 补充说明[​](#补充说明 "补充说明的直接链接")

* 在主流内核版本中，容器级 cgroup OOM 同样会累加宿主机的 `node_vmstat_oom_kill`。建议在 K8s 场景下配合 Pod `OOMKilled` / `KubePodCrashLooping` 一起定位到具体业务命名空间。

## 用到的指标[​](#用到的指标 "用到的指标的直接链接")

* `node_vmstat_oom_kill`（node\_exporter）

## 相关告警[​](#相关告警 "相关告警的直接链接")

* [HostOutOfMemory](https://n9e.io/zh/alert-rules/linux/hostoutofmemory.md)：节点内存不足 (instance …)
* [HostHighCpuLoad](https://n9e.io/zh/alert-rules/linux/hosthighcpuload.md)：主机 CPU 负载高 (instance …)

## Prometheus 规则 YAML[​](#prometheus-规则-yaml "Prometheus 规则 YAML的直接链接")

加到通过 `rule_files` 加载的规则文件里即可；也可以一次下载全部 Linux 规则：[`linux.yml`](https://n9e.io/zh/alert-rules/linux.yml)。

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

整包 YAML 保留了原始告警名（`HostOomKill detected`）。按 `alertname` 路由时，请核对实际加载的文件中的名称。

**用夜莺**：这条规则内置在 [Kubernetes 集成](https://n9e.io/zh/integrations/kubernetes.md)模板里，[导入到业务组](https://n9e.io/zh/docs/data/integrations/import.md)后，夜莺发出的每条告警都会带上处置步骤。

## 来源与许可[​](#来源与许可 "来源与许可的直接链接")

规则表达式改编自 [awesome-prometheus-alerts](https://github.com/samber/awesome-prometheus-alerts)（CC BY 4.0）。处置步骤来自[夜莺的集成模板](https://github.com/ccfos/nightingale/tree/main/integrations)（Apache-2.0），含义和常见原因为本页撰写。
