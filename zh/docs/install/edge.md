# 多机房 Prometheus 告警如何统一管理？断网期间如何保证本地告警？

对比中心判定、GitOps 分发和夜莺 n9e-edge。以两个机房为例，配置本地 Prometheus、独立 Redis 和通知通路，验证与中心失联时哪一版规则生效。

最后校对于 2026-12-18

按这份指南，你可以在夜莺中心维护一条 PromQL 告警规则，让两个机房各自查询本地 Prometheus。 机房 A 与中心断开时，**运行中的 n9e-edge 会继续执行最后同步成功的规则**。 要让机房里的人收到通知，还得保证 A 能直达通知服务。

这里的“断网”只指机房与中心之间的链路中断。机房内的 Prometheus、Redis、边缘引擎和通知接收端都仍然可用。

## 先选规则在哪里执行[​](#choose "先选规则在哪里执行的直接链接")

| 能力                 | 中心统一判定   | GitOps + 各机房 Prometheus | 夜莺 + n9e-edge                                                  |
| -------------------- | -------------- | -------------------------- | ---------------------------------------------------------------- |
| 规则统一管理         | 中心配置       | Git 仓库，按机房分发       | 中心 Web 界面                                                    |
| 与中心断链后本地判定 | 无本地执行器   | 继续执行已加载的规则       | 运行中的边缘引擎继续执行已同步的规则                             |
| 业务团队自助配置     | 取决于平台     | 可提交变更，网页自助需另配 | 在业务组内配置                                                   |
| 按业务组授权         | 取决于平台     | 需设计仓库或命名空间权限   | [业务组授权](https://n9e.io/zh/docs/security/business-groups.md) |
| 本地发送通知         | 取决于通知架构 | 可配本地 Alertmanager      | 边缘直接投递，接收端须可达                                       |

如果 SRE 已经用 Git 审核和下发 [Prometheus 规则](https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/)，本地执行可以沿用。 当多个业务团队需要从同一页面改规则、各自管理权限时，可以按下面的方式部署夜莺。 依赖跨机房数据的全局规则应单独设计。把执行器放到 A，不能让 A 在断网时读到 B 的指标。

## 1. 准备中心和两个机房[​](#topology "1. 准备中心和两个机房的直接链接")

以下使用 [Nightingale v9.4.0 Linux 发布包](https://github.com/ccfos/nightingale/releases/tag/v9.4.0)。 中心运行 `n9e`，每个机房从同一版本的发布包取 `n9e-edge` 和 `etc/edge/`。已有的采集和存储保持不变。

| 机房 | 引擎集群名 | Prometheus 数据源 | 本地依赖                |
| ---- | ---------- | ----------------- | ----------------------- |
| A    | `edge-a`   | `prom-a`          | A 的 Redis 和通知接收端 |
| B    | `edge-b`   | `prom-b`          | B 的 Redis 和通知接收端 |

分别从 A、B 确认中心服务、各自的 Prometheus 查询接口和本地 Redis 可达。 **不要让两个机房共用一个引擎集群名**，否则同一集群内的实例可以分担规则，判定可能落到另一机房。

## 2. 开启中心服务接口[​](#center "2. 开启中心服务接口的直接链接")

编辑中心的 `etc/config.toml`，修改已有配置段。替换示例口令，限制接口只供受信任的服务访问。 示例的 HTTP 地址仅供隔离实验使用，跨网络传递凭据要启用 TLS 或使用受保护的通道。

```
[HTTP.APIForService]

Enable = true



[HTTP.APIForService.BasicAuth]

user001 = "<专用随机口令>"
```

让配置生效。预期结果是边缘能通过认证拉取配置。中心的服务接口默认关闭，边缘无需连接中心数据库。

## 3. 启动本地告警引擎[​](#edge "3. 启动本地告警引擎的直接链接")

在 A 修改 `etc/edge/edge.toml` 的以下字段，保留文件中其他设置。 把 `center`、`cache` 换成实际可达的地址，口令与中心一致。在 B 将引擎集群名改成 `edge-b`，指向 B 自己的 Redis。

```
[CenterApi]

Addrs = ["http://center:17000"]

BasicAuthUser = "user001"

BasicAuthPass = "<专用随机口令>"

Timeout = 9000



[Alert.Heartbeat]

EngineName = "edge-a"



[Redis]

Address = "cache:6379"

RedisType = "standalone"
```

从发布包解压目录启动。默认的 `etc` 是中心配置目录，务必显式指定 `etc/edge`。

```
./n9e-edge --configs etc/edge
```

预期中心能看到 `edge-a` 和 `edge-b` 的心跳。首次启动要从中心同步配置。 如果实例一直没有出现，先查服务接口认证、地址解析和本地 Redis，见 [Edge 失联排查](https://n9e.io/zh/docs/troubleshooting/edge-disconnected.md)。

## 4. 绑定数据源和通知路径[​](#routing "4. 绑定数据源和通知路径的直接链接")

1. 注册两个 [Prometheus 数据源](https://n9e.io/zh/docs/data/prometheus.md)。把 `prom-a` 的**关联告警引擎集群**设为 `edge-a`，`prom-b` 设为 `edge-b`。 如果中心和边缘访问 Prometheus 的地址不同，在**时序库内网地址**填边缘可用的地址。
2. 在测试业务组[新建一条指标规则](https://n9e.io/zh/docs/alerting/first-rule.md)，明确选中这两个数据源。用两边都有的指标，先确认每边都能查到样本。
3. 绑定[通知规则](https://n9e.io/zh/docs/notifications/rules.md)，只发到测试接收端。按需使用各机房独立解析的本地地址。若 Webhook、DNS 或代理必须经过中心，断链时可能有告警而收不到通知。

预期两边的查询日志各有本地引擎发出的 PromQL，接收端能辨认请求来自哪个机房。 同一批规则若仍由 Prometheus 原生执行，切换前保留一条正式通知路径，避免重复通知。

## 5. 验证断链和恢复[​](#verify "5. 验证断链和恢复的直接链接")

在隔离环境用两个机房都能采集的测试指标。让两边先执行 `lab_pressure > 50`， 只断开 A 与中心的连接，再把中心阈值改为 90。等 B 的查询日志出现新表达式后，两边都给 75。

* **A** 仍查询 `lab_pressure > 50`，应收到本地触发通知。
* **B** 已查询 `lab_pressure > 90`，75 不触发。将 B 提至 100，确认通知链路本身正常。
* **重连后**，等 A 实际查询新表达式，再用 75 和 100 分别验证。单看心跳恢复不足以证明规则已更新。

断链期间的三个限制

中心的新配置无法到达 A。不要在此时重启边缘进程，冷启动需要中心。 事件上报失败后没有可靠的历史补传，中心记录可能缺失或重复。保留本地判定日志和接收端回执。

## 下一步[​](#next "下一步的直接链接")

* [查看两机房断网实验的配置、日志和结果](https://n9e.io/zh/docs/operations/edge-partition.md#lab)
* [下载可复现实验包](https://n9e.io/zh/labs/n9e-edge-v9.4.0.zip)
* [规划高可用与故障域](https://n9e.io/zh/docs/operations/high-availability.md)
