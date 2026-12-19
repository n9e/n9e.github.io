# NodeFilesystemAlmostOutOfSpace 告警：含义、常见原因与处置

Prometheus 告警 NodeFilesystemAlmostOutOfSpace 是什么意思、常见原因有哪些、PromQL 规则怎么写、响了怎么处置，附可直接使用的规则 YAML。

最后校对于 2026-12-19

[↓ 下载 linux.yml](https://n9e.io/zh/alert-rules/linux.yml)[导入夜莺业务组](https://n9e.io/zh/docs/data/integrations/import.md)[在线体验](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=alert-rules\&utm_content=zh%2Flinux%2Fnodefilesystemalmostoutofspace)

某个可写挂载点（`node_filesystem_readonly == 0`）的可用空间比例连续 1 小时低于 5%（警告）或 3%（紧急）。一旦根分区、数据库目录或容器运行时分区真正写满到 0，业务写入会直接报 `ENOSPC`，数据库事务日志可能卡死甚至损坏，Kubernetes 节点也会触发 `DiskPressure` 驱逐 Pod。

* 属于 [Linux 告警规则](https://n9e.io/zh/alert-rules/linux.md)
* **下载与导入**：[`linux.yml`](https://n9e.io/zh/alert-rules/linux.yml)（全部 Linux Prometheus 规则）· [导入夜莺](https://n9e.io/zh/docs/data/integrations/import.md) · [夜莺 GitHub](https://github.com/ccfos/nightingale)

## 规则[​](#规则 "规则的直接链接")

模板把这个告警按阈值、时间窗口和级别拆成了 2 条规则，请一起加载。

### Node disk almost full - S2 - space - 5[​](#node-disk-almost-full---s2---space---5 "Node disk almost full - S2 - space - 5的直接链接")

警告（`warning`） · 持续：60 分钟

```
(

  node_filesystem_avail_bytes{job="node-exporter",fstype!=""} / node_filesystem_size_bytes{job="node-exporter",fstype!=""} * 100 < 5

and

  node_filesystem_readonly{job="node-exporter",fstype!=""} == 0

)
```

### Node disk almost full - S1 - space - 3[​](#node-disk-almost-full---s1---space---3 "Node disk almost full - S1 - space - 3的直接链接")

紧急（`critical`） · 持续：60 分钟

```
(

  node_filesystem_avail_bytes{job="node-exporter",fstype!=""} / node_filesystem_size_bytes{job="node-exporter",fstype!=""} * 100 < 3

and

  node_filesystem_readonly{job="node-exporter",fstype!=""} == 0

)
```

告警信息：`Filesystem on {{ $labels.device }} at {{ $labels.instance }} has only {{ printf "%.2f" $value }}% available space left.`

## 常见原因[​](#常见原因 "常见原因的直接链接")

* 应用日志未配置 `logrotate` 轮转、线上误开 Debug 日志，或 `/var/log/journal` 持续膨胀。
* `/var/lib/docker` 或 `/var/lib/containerd` 下堆积了大量旧镜像层、退出的容器日志或残留 overlay2 目录。
* MySQL `binlog`、PostgreSQL 因失效复制槽阻塞而无法回收的 WAL 日志，或留在本地磁盘的备份文件占满分区。
* 大文件被 `rm` 删除后仍被运行中的进程句柄占用，导致 `df` 显示磁盘已满但 `du` 统计不到对应大小。
* 进程崩溃产生的 core dump 文件或 `/tmp`、`/var/tmp` 下的临时排序/上传文件未清理。

## 处置步骤[​](#处置步骤 "处置步骤的直接链接")

1. 用 df -h 定位挂载点，用 du -x --max-depth=1 逐层找占用大的目录；
2. 容器运行时目录（/var/lib/containerd 或 /var/lib/docker）用 crictl rmi --prune 清理无用镜像；
3. 清理容器日志（/var/log/pods），并确认日志轮转配置生效；
4. 用 lsof +L1 检查已删除但句柄未释放的文件。

## 快速定位占用目录与未释放句柄的已删大文件[​](#快速定位占用目录与未释放句柄的已删大文件 "快速定位占用目录与未释放句柄的已删大文件的直接链接")

在目标挂载点上加 `-x`（不跨文件系统）逐层统计目录大小，并同时排查被进程占住的已删除文件：

```
df -hT

du -xh --max-depth=2 /var | sort -hr | head -n 20

lsof +L1 2>/dev/null | head -n 20
```

若 `lsof +L1` 查出已删除的大日志文件，通知该进程 reload（如 `kill -USR1`）或重启释放句柄即可立即回收空间；切勿手动删除数据库的 WAL / binlog 数据文件。

## 补充说明[​](#补充说明 "补充说明的直接链接")

* 表达式限定了 `node_filesystem_readonly == 0`，会自动排除只读的 squashfs / snap 软件包挂载点和光盘镜像，避免它们因恒为 100% 占用而误报。
* `node_filesystem_avail_bytes` 统计的是非 root 用户可用空间（扣除了 ext4 默认给 root 预留的 5% 块），因此普通账号运行的业务进程会在该指标归零时立即遇到 `ENOSPC`。
* 表达式里限定了 `job="node-exporter"`。如果你的采集任务或命名空间叫别的名字，要改掉这些匹配条件，否则规则永远匹配不到数据。

## 用到的指标[​](#用到的指标 "用到的指标的直接链接")

* `node_filesystem_avail_bytes`（node\_exporter）
* `node_filesystem_size_bytes`（node\_exporter）
* `node_filesystem_readonly`（node\_exporter）

## 相关告警[​](#相关告警 "相关告警的直接链接")

* [HostOutOfMemory](https://n9e.io/zh/alert-rules/linux/hostoutofmemory.md)：节点内存不足 (instance …)
* [HostHighCpuLoad](https://n9e.io/zh/alert-rules/linux/hosthighcpuload.md)：主机 CPU 负载高 (instance …)

## Prometheus 规则 YAML[​](#prometheus-规则-yaml "Prometheus 规则 YAML的直接链接")

加到通过 `rule_files` 加载的规则文件里即可；也可以一次下载全部 Linux 规则：[`linux.yml`](https://n9e.io/zh/alert-rules/linux.yml)。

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

整包 YAML 保留了原始告警名（`Node disk almost full - S2 - space - 5`、`Node disk almost full - S1 - space - 3`）。按 `alertname` 路由时，请核对实际加载的文件中的名称。

**用夜莺**：这条规则内置在 [Kubernetes 集成](https://n9e.io/zh/integrations/kubernetes.md)模板里，[导入到业务组](https://n9e.io/zh/docs/data/integrations/import.md)后，夜莺发出的每条告警都会带上处置步骤。

## 来源与许可[​](#来源与许可 "来源与许可的直接链接")

规则表达式改编自 [awesome-prometheus-alerts](https://github.com/samber/awesome-prometheus-alerts)（CC BY 4.0）。处置步骤来自[夜莺的集成模板](https://github.com/ccfos/nightingale/tree/main/integrations)（Apache-2.0），含义和常见原因为本页撰写。
