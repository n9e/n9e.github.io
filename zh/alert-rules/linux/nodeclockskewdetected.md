# NodeClockSkewDetected 告警：含义、常见原因与处置

Prometheus 告警 NodeClockSkewDetected 是什么意思、常见原因有哪些、PromQL 规则怎么写、响了怎么处置，附可直接使用的规则 YAML。

最后校对于 2026-12-25

[↓ 下载 linux.yml](https://n9e.io/zh/alert-rules/linux.yml)[导入夜莺业务组](https://n9e.io/zh/docs/data/integrations/import.md)[在线体验](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=alert-rules\&utm_content=zh%2Flinux%2Fnodeclockskewdetected)

主机系统时钟与 NTP 参考源的偏差超过 50 毫秒（`0.05s`），且最近 5 分钟偏差没有向 0 收敛（`deriv(node_timex_offset_seconds[5m])` 与偏移同号），持续 2 分钟。分布式数据库事务一致性（TiDB、CockroachDB、Cassandra）、AWS SigV4 / OAuth / Kerberos 签名校验、短期证书生效判定以及跨机日志/链路时间对齐都会被时钟漂移直接打坏。

* **级别**：警告（`warning`）
* **持续**：2 分钟
* 属于 [Linux 告警规则](https://n9e.io/zh/alert-rules/linux.md)
* **下载与导入**：[`linux.yml`](https://n9e.io/zh/alert-rules/linux.yml)（全部 Linux Prometheus 规则）· [导入夜莺](https://n9e.io/zh/docs/data/integrations/import.md) · [夜莺 GitHub](https://github.com/ccfos/nightingale)

## 规则[​](#规则 "规则的直接链接")

```
(node_timex_offset_seconds > 0.05 and deriv(node_timex_offset_seconds[5m]) >= 0) or (node_timex_offset_seconds < -0.05 and deriv(node_timex_offset_seconds[5m]) <= 0)
```

告警信息：`主机时钟偏差 (instance {{ $labels.instance }})`

## 常见原因[​](#常见原因 "常见原因的直接链接")

* 主机上的时间同步服务（`chronyd`、`ntpd` 或 `systemd-timesyncd`）未启动、异常退出或开机自启未打开。
* 防火墙、安全组或内网路由拦截了访问上游 NTP 服务器的出向 `UDP 123` 端口。
* 虚拟机刚经历热迁移、挂起恢复或宿主机严重 CPU 超卖，导致客机时钟跳变幅度超过渐进调频（slew）速度。
* 上游内网 NTP 源自身失步（变为 `stratum 16`）或全部不可达。

## 处置步骤[​](#处置步骤 "处置步骤的直接链接")

1. 用 chronyc tracking 确认偏移量与上游源状态；
2. 确认 chronyd/ntpd 服务在运行且开机自启；
3. 检查到 NTP 服务器的网络是否放行 123/UDP；
4. 偏移过大用 chronyc makestep 强制对时，之后确认所有节点时间一致。

## 核查时间同步状态与 NTP 上游连通性[​](#核查时间同步状态与-ntp-上游连通性 "核查时间同步状态与 NTP 上游连通性的直接链接")

检查当前时钟偏移量、Stratum 层级以及上游源可达掩码（正常稳定时 `Reach` 为八进制 `377`）：

```
timedatectl status

chronyc tracking

chronyc sources -v
```

若 `Reach` 为 `0`，优先打通内网 NTP 源的 `UDP 123` 网络策略并恢复 `chronyd`；如果该节点正在运行对时间回拨敏感的数据库，应让 `chronyd` 平滑渐进追平，避免直接强制向后跳变系统时间。

## 补充说明[​](#补充说明 "补充说明的直接链接")

* 表达式同时判断了 `deriv(node_timex_offset_seconds[5m])` 的方向：如果偏差虽大于 50ms 但正在由 `chronyd` 正常往 0 收敛，规则不会误报；只有在偏差停滞或继续扩大时才触发。

## 用到的指标[​](#用到的指标 "用到的指标的直接链接")

* `node_timex_offset_seconds`（node\_exporter）

## 相关告警[​](#相关告警 "相关告警的直接链接")

* [HostHighCpuLoad](https://n9e.io/zh/alert-rules/linux/hosthighcpuload.md)：主机 CPU 负载高 (instance …)

## Prometheus 规则 YAML[​](#prometheus-规则-yaml "Prometheus 规则 YAML的直接链接")

加到通过 `rule_files` 加载的规则文件里即可；也可以一次下载全部 Linux 规则：[`linux.yml`](https://n9e.io/zh/alert-rules/linux.yml)。

```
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

整包 YAML 保留了原始告警名（`Host clock skew`）。按 `alertname` 路由时，请核对实际加载的文件中的名称。

**用夜莺**：这条规则内置在 [Kubernetes 集成](https://n9e.io/zh/integrations/kubernetes.md)模板里，[导入到业务组](https://n9e.io/zh/docs/data/integrations/import.md)后，夜莺发出的每条告警都会带上处置步骤。

## 来源与许可[​](#来源与许可 "来源与许可的直接链接")

规则表达式改编自 [awesome-prometheus-alerts](https://github.com/samber/awesome-prometheus-alerts)（CC BY 4.0）。处置步骤来自[夜莺的集成模板](https://github.com/ccfos/nightingale/tree/main/integrations)（Apache-2.0），含义和常见原因为本页撰写。
