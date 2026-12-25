# HostOutOfMemory 告警：含义、常见原因与处置

Prometheus 告警 HostOutOfMemory 是什么意思、常见原因有哪些、PromQL 规则怎么写、响了怎么处置，附可直接使用的规则 YAML。

最后校对于 2026-12-25

[↓ 下载 linux.yml](https://n9e.io/zh/alert-rules/linux.yml)[导入夜莺业务组](https://n9e.io/zh/docs/data/integrations/import.md)[在线体验](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=alert-rules\&utm_content=zh%2Flinux%2Fhostoutofmemory)

主机可用内存（`/proc/meminfo` 中的 `MemAvailable`，由 node\_exporter 暴露）连续 2 分钟低于物理总内存的 10%。与 `MemFree` 不同，`MemAvailable` 已经把内核无需换页即可回收的 Page Cache 和可回收 Slab 算了进去。跌破 10% 代表可用内存真正见底：内核会进入直接内存回收（direct reclaim）导致业务延迟陡增，下一步往往触发内核 OOM Killer 强杀进程。

* **级别**：警告（`warning`）
* **持续**：2 分钟
* 属于 [Linux 告警规则](https://n9e.io/zh/alert-rules/linux.md)
* **下载与导入**：[`linux.yml`](https://n9e.io/zh/alert-rules/linux.yml)（全部 Linux Prometheus 规则）· [导入夜莺](https://n9e.io/zh/docs/data/integrations/import.md) · [夜莺 GitHub](https://github.com/ccfos/nightingale)

## 规则[​](#规则 "规则的直接链接")

```
node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes * 100 < 10
```

告警信息：`节点内存不足 (instance {{ $labels.instance }})`

## 常见原因[​](#常见原因 "常见原因的直接链接")

* 常驻业务进程（JVM 堆/堆外内存、Go 服务、Python Worker、数据库缓冲池）存在内存泄漏，或配置上限超过物理内存。
* Kubernetes 节点上存在未设 `resources.limits.memory` 的 Pod，或节点整体内存超卖后多个负载同时吃满工作集。
* `tmpfs` 内存盘（`/dev/shm`、`/run` 或内存临时目录）写入了大量文件，占用了无法释放的匿名页。
* 内核 Slab 缓存（`dentry`、`inode_cache`）或预留大页内存（`HugePages_Total`）锁死了物理内存。
* 批处理定时任务或突发流量在短时间内拉起大量子进程，单进程 RSS 叠加打满机器内存。

## 处置步骤[​](#处置步骤 "处置步骤的直接链接")

1. 登录节点用 free -h 确认 available 与 swap；
2. ps aux --sort=-%mem | head 找出占用最高的进程；
3. K8s 节点上优先用 kubectl top pod -A --sort-by=memory 定位是哪个 Pod；
4. 泄漏的在应用侧定位，容量不足的迁走部分 Pod 或扩容节点。

## 定位内存占用大户[​](#定位内存占用大户 "定位内存占用大户的直接链接")

重启服务前先保留现场，核对 `/proc/meminfo` 分项与进程 RSS 排行：

```
free -h

awk '/MemTotal|MemFree|MemAvailable|Buffers|^Cached|Slab|Shmem|HugePages_Total/ {print}' /proc/meminfo

ps -eo pid,ppid,user,%mem,rss,comm --sort=-rss | head -n 15
```

如果排名前列进程的 `RSS` 之和远小于已用内存，重点检查 `Shmem`（用 `df -h -t tmpfs` 查内存盘文件）与 `Slab`（用 `slabtop -o` 查看内核对象占用）。

## 补充说明[​](#补充说明 "补充说明的直接链接")

* 不要把表达式改成 `node_memory_MemFree_bytes`：Linux 会主动用空闲内存做磁盘缓存，健康机器的 `MemFree` 常年低于 10%，只有 `MemAvailable` 才能反映真实可用水位。

## 用到的指标[​](#用到的指标 "用到的指标的直接链接")

* `node_memory_MemAvailable_bytes`（node\_exporter）
* `node_memory_MemTotal_bytes`（node\_exporter）

## 相关告警[​](#相关告警 "相关告警的直接链接")

* [HostOomKillDetected](https://n9e.io/zh/alert-rules/linux/hostoomkilldetected.md)：检测到主机 OOM 终止 (instance …)
* [HostHighCpuLoad](https://n9e.io/zh/alert-rules/linux/hosthighcpuload.md)：主机 CPU 负载高 (instance …)
* [NodeFilesystemAlmostOutOfSpace](https://n9e.io/zh/alert-rules/linux/nodefilesystemalmostoutofspace.md)：Filesystem on … at … has only …% available space left.

## Prometheus 规则 YAML[​](#prometheus-规则-yaml "Prometheus 规则 YAML的直接链接")

加到通过 `rule_files` 加载的规则文件里即可；也可以一次下载全部 Linux 规则：[`linux.yml`](https://n9e.io/zh/alert-rules/linux.yml)。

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

整包 YAML 保留了原始告警名（`Host out of memory`）。按 `alertname` 路由时，请核对实际加载的文件中的名称。

**用夜莺**：这条规则内置在 [Kubernetes 集成](https://n9e.io/zh/integrations/kubernetes.md)模板里，[导入到业务组](https://n9e.io/zh/docs/data/integrations/import.md)后，夜莺发出的每条告警都会带上处置步骤。

## 来源与许可[​](#来源与许可 "来源与许可的直接链接")

规则表达式改编自 [awesome-prometheus-alerts](https://github.com/samber/awesome-prometheus-alerts)（CC BY 4.0）。处置步骤来自[夜莺的集成模板](https://github.com/ccfos/nightingale/tree/main/integrations)（Apache-2.0），含义和常见原因为本页撰写。
