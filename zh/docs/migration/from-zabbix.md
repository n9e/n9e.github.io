# 从 Zabbix 迁移到夜莺，保留网络监控并分批切换告警

Zabbix 继续管交换机和路由器，夜莺直接查询已有 Prometheus。用一条 Kubernetes 告警验证业务组权限、双跑、通知切换与回退。

最后校对于 2026-12-25

[在线体验夜莺（只读）](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=doc-header\&utm_content=zabbix-migration-zh)

## Zabbix 继续管网络设备，Kubernetes 已有 Prometheus，怎么逐步迁移告警？[​](#keep-zabbix "Zabbix 继续管网络设备，Kubernetes 已有 Prometheus，怎么逐步迁移告警？的直接链接")

**先迁一个团队的一条 Kubernetes 告警。** 网络设备保持原样，Prometheus 继续抓取和存储指标。 让夜莺先把判定结果发到测试通道，核对触发和恢复后，再切换这条规则的正式通知。

| 组件       | 继续负责或接手的工作                                                       |
| ---------- | -------------------------------------------------------------------------- |
| Zabbix     | 交换机、路由器和其他网络设备的 SNMP 监控。保留原有触发器、维护期和通知动作 |
| Prometheus | Kubernetes 指标的采集与存储。保留记录规则和未迁移的告警规则                |
| 夜莺       | 按业务组授权各团队管理规则，直接查询 Prometheus，判定异常并发送通知        |

如果只想让两边的告警发给同一批值班人，可以保留原有规则，调整通知路由即可。 如果业务团队要自己改阈值、配置屏蔽或订阅，按下面的步骤试迁。 夜莺开源版 v9.4.1 不直接接收 Alertmanager 的 Webhook。[查看告警与通知的分工](https://n9e.io/zh/docs/migration/from-alertmanager.md)。

[复跑单条规则实验](#lab) · [需要替换 Zabbix 监控项时，查看对象映射](#%E5%AF%B9%E8%B1%A1%E6%98%A0%E5%B0%84)

### 按业务组导入和验证规则[​](#ownership "按业务组导入和验证规则的直接链接")

1. [接入已有 Prometheus](https://n9e.io/zh/docs/data/prometheus.md)，分别查两个命名空间的可用副本数。 应该能查到目标 Deployment 的指标。先核对 `job` 和 `namespace` 标签，不用为这条规则另装采集器。
2. 为两个团队各建一个[业务组](https://n9e.io/zh/docs/security/business-groups.md)，只给本组读写权限。用普通账号验证能改自己的规则，不能改另一组的规则。 [业务组决定谁能改，数据源和 PromQL 决定查什么](https://n9e.io/zh/docs/alerting/scope.md)。共享数据源时，业务组权限不保证底层指标隔离。
3. 每组先[导入一条 Prometheus 告警规则](https://n9e.io/zh/docs/alerting/import-export.md#%E5%AF%BC%E5%85%A5-prometheus-%E5%8E%9F%E7%94%9F%E5%91%8A%E8%AD%A6%E8%A7%84%E5%88%99)，保持停用。如果手上是 Kubernetes 的 `PrometheusRule`，取出 `spec` 的内容，让 `groups:` 位于顶层。 核对表达式、判定周期、`for` 和级别。记录规则留在 Prometheus，`keep_firing_for` 需要另行核对恢复行为。
4. 给新规则绑定测试通知并启用。原 Prometheus 和 Alertmanager 继续负责正式通知。按集群、命名空间、Deployment 核对两边的触发、恢复时间和收件人。没有发生过故障时，应在隔离环境中演练一次。

## 用两个团队验证单条告警的切换和回退[​](#lab "用两个团队验证单条告警的切换和回退的直接链接")

[下载实验包和两次实测日志](https://n9e.io/zh/labs/n9e-zabbix-coexistence-v9.4.1.zip)。解压后，在安装了 Docker Compose v2 或更高版本和 Python 3.9+ 的机器上执行以下命令。首次拉取镜像后，快速实验约需 3 分钟。

```
cd n9e-zabbix-coexistence-v9.4.1

python3 run.py
```

实验运行夜莺 v9.4.1、Prometheus v2.54.1 和 Alertmanager v0.28.1。脚本模拟 kube-state-metrics 的三项指标，`team-a` 和 `team-b` 两个命名空间各有一个 `web` Deployment。网络侧的 Zabbix 不参与实验。正式和测试通道都是隔离网络内的 HTTP 接收地址，不会联系真实值班人。

脚本分别用两个团队的普通账号调用夜莺接口，导入 Prometheus 正在使用的 YAML。两边使用同一条 [KubeDeploymentReplicasMismatch 规则](https://n9e.io/zh/alert-rules/kubernetes/kubedeploymentreplicasmismatch.md)，按命名空间限定范围。 每 5 秒判定一次，保留 10 分钟的更新副本数变化窗口。为便于复跑，默认将 `for` 从 15 分钟缩短到 15 秒。用 `python3 run.py --full` 可恢复 15 分钟的等待条件。

每一轮都把 A、B 两组的可用副本从 3 降到 1，再恢复到 3。期望副本和已更新副本始终为 3。两个引擎全程都在判定。

| 阶段 | A 组正式通知 | B 组正式通知 | 夜莺测试通道 |
| ---- | ------------ | ------------ | ------------ |
| 并行 | Alertmanager | Alertmanager | A、B         |
| 切换 | 夜莺         | Alertmanager | B            |
| 回退 | Alertmanager | Alertmanager | A、B         |

**第一轮实测，A 组**（2026 年 12 月 25 日，UTC）。每格按“触发 → 恢复”排列。前两组时间来自引擎判定，最后一列是正式通道实际收到消息的时间。

| 阶段 | Prometheus 判定             | 夜莺判定            | 正式通道收件                |
| ---- | --------------------------- | ------------------- | --------------------------- |
| 并行 | 15:00:39.975 → 15:00:44.975 | 15:00:37 → 15:00:47 | 15:00:41.002 → 15:00:44.997 |
| 切换 | 15:01:24.975 → 15:01:29.975 | 15:01:22 → 15:01:32 | 15:01:22.129 → 15:01:32.114 |
| 回退 | 15:02:09.975 → 15:02:14.975 | 15:02:07 → 15:02:17 | 15:02:10.989 → 15:02:14.990 |

两次快速实验中，两个团队都能导入、启用自己的规则，互相禁用对方规则均返回 HTTP 403。 每次实验共收到 **12 条正式通知、10 条测试通知**。正式通道在每个阶段、每个团队都只收到一次触发和一次恢复。接收器逐条记录，不做去重。

同样的 `for: 15s` 并不保证同秒触发。两边各自调度，夜莺 v9.4.1 在[计算持续时长](https://github.com/ccfos/nightingale/blob/v9.4.1/alert/process/process.go#L470-L486)时会计入一个判定周期。对账时要比较同一对象的异常和恢复过程，不能只看群消息时间。

### 在自己的环境切换和回退[​](#cutover "在自己的环境切换和回退的直接链接")

* **切换前**先确认没有正在处理的告警，保存旧配置。实验在 Alertmanager 上精确匹配规则名、集群、命名空间和 Deployment，临时静默 A 组这一个目标，再把夜莺 A 组规则改发正式通道。只匹配规则名会连 B 组一起静默。
* **切换后**验证 A 组正式通道只收到夜莺的一次触发和一次恢复，B 组仍由 Alertmanager 通知。静默会过期，长期接管要在到期前调整旧路由或移除已迁走的那条告警规则，保留其他规则。
* **回退时**恢复旧规则和路由，解除本次静默，确认旧链路可用，再把夜莺改回测试通道。重新触发并恢复一次，确认正式通知已回到 Alertmanager。两侧配置不会同时生效，若期间带着未恢复的告警切换，需逐条核查有无漏发或重发。

## 哪些 Zabbix 对象需要重建？[​](#rebuild "哪些 Zabbix 对象需要重建？的直接链接")

如果网络设备继续由 Zabbix 管理，到这里就可以停。下面只讨论计划迁出的对象。

**夜莺不能直接导入 Zabbix 的 XML 或 YAML 模板和触发器。** 可以按监控目的合并规则。例如，同一个磁盘阈值应用到 1000 台主机时，夜莺通常只需执行一条查询，再按返回的时间序列分别判定。

历史数据留在 Zabbix 的 `history` 和 `trends` 中。只要还有设备依赖 Zabbix，就保留它的采集、写入和通知能力。

## 对象映射[​](#对象映射 "对象映射的直接链接")

### 采集与存储[​](#采集与存储 "采集与存储的直接链接")

| Zabbix                             | 夜莺                                                                                                                             |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Zabbix Server                      | 夜莺 + 时序库。[内置时序库](https://n9e.io/zh/docs/install/embedded-tsdb.md)默认开启、起步够用；规模上来后转发到外部时序库       |
| Zabbix Agent                       | [Categraf](https://n9e.io/zh/docs/data/categraf/install.md)，或者你已有的 exporter                                               |
| Zabbix Proxy                       | 概念上最接近 `n9e-edge`，但语义不同：Proxy 是采集代理，edge 是**判定下沉**，见[边缘机房](https://n9e.io/zh/docs/install/edge.md) |
| `history` / `trends` 表            | 外部时序库，或[内置时序库](https://n9e.io/zh/docs/data/embedded-tsdb.md)                                                         |
| Item（监控项）                     | **没有对应物。** 采集什么由采集器的配置决定，夜莺侧不定义监控项                                                                  |
| Item key（`vfs.fs.size[/,pfree]`） | 指标名 + 标签（`disk_used_percent{path="/"}`）                                                                                   |
| Zabbix API                         | 夜莺的 HTTP API                                                                                                                  |

### 主机与分组[​](#主机与分组 "主机与分组的直接链接")

| Zabbix                  | 夜莺                                                                                                                                  |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Host                    | 设备列表里的一条记录，唯一标识是 `ident`（Categraf 上报的 hostname）                                                                  |
| Host group              | **业务组**——但它同时是**权限边界**，不只是分组，见[业务组](https://n9e.io/zh/docs/concepts/business-groups.md)                        |
| Host 上的宏 / inventory | 设备上的自定义标签、备注，以及采集器 `[global.labels]` 上报的标签                                                                     |
| Template（模板）        | **模板中心里的组件**：夜莺内置 <!-- -->83<!-- --> 个组件，其中 <!-- -->63<!-- --> 个带告警规则模板、<!-- -->51<!-- --> 个带仪表盘模板 |
| 模板继承 / 嵌套模板     | **没有对应物。** 组件导入是一次性拷贝，改了模板不会回流到已导入的副本                                                                 |
| LLD（低级别自动发现）   | **没有对应物**，但通常也不需要：一条查询返回几条序列就是几个对象，新挂载点、新网卡自动出现在结果里                                    |

### 触发器与告警[​](#触发器与告警 "触发器与告警的直接链接")

| Zabbix                             | 夜莺                                                                                                                                                                    |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Trigger                            | [告警规则](https://n9e.io/zh/docs/alerting/first-rule.md)。一条规则覆盖查询能返回的**所有**对象                                                                         |
| Trigger expression                 | 规则里的查询（PromQL / SQL / LogQL，取决于数据源类型）                                                                                                                  |
| Recovery expression（OK event）    | 日志类和 SQL 类规则的「恢复条件」下拉框，可以配非对称阈值；Prometheus 类规则阈值在表达式里，无独立恢复式，见[判定与恢复](https://n9e.io/zh/docs/alerting/evaluation.md) |
| 6 档严重性                         | **3 档**：S1 / S2 / S3。建议映射：Disaster、High → S1；Average、Warning → S2；Information、Not classified → S3                                                          |
| Trigger dependencies（触发器依赖） | **没有对应物。** 最接近的是给下游规则挂一个带丢弃处理器的[事件 Pipeline](https://n9e.io/zh/docs/events/pipelines.md)，按上游事件写进来的标签丢事件                      |
| `nodata()` 函数                    | 日志类和 SQL 类规则的「无数据」开关；Prometheus 类要单写一条规则（`target_up == 0`）                                                                                    |
| Trigger 的 hysteresis              | 「恢复条件」里的非对称阈值，或「留观时长」                                                                                                                              |

### 通知与维护[​](#通知与维护 "通知与维护的直接链接")

| Zabbix                     | 夜莺                                                                                                                                                                       |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Action + Operation         | [通知规则](https://n9e.io/zh/docs/notifications/rules.md)                                                                                                                  |
| Media type                 | [通知媒介](https://n9e.io/zh/docs/notifications/dingtalk-feishu-wecom.md)                                                                                                  |
| Message template           | [消息模板](https://n9e.io/zh/docs/notifications/templates.md)                                                                                                              |
| Escalation（升级步骤）     | 部分对应：订阅规则的「持续时长」可以做「超过 N 秒还没恢复就抄送给主管」，见[订阅规则](https://n9e.io/zh/docs/events/subscriptions.md)。Zabbix 那种多步骤升级阶梯没有对应物 |
| User / User group          | 用户 / 团队                                                                                                                                                                |
| Maintenance（维护期）      | [屏蔽规则](https://n9e.io/zh/docs/events/mute-rules.md)。夜莺额外支持「周期时间」屏蔽和「只屏蔽通知」                                                                      |
| Graph / Screen / Dashboard | [仪表盘](https://n9e.io/zh/docs/query/dashboards.md)                                                                                                                       |

## 两套模型的根本差别[​](#两套模型的根本差别 "两套模型的根本差别的直接链接")

三点，理解了这三点，剩下的映射都是查表：

1. **Zabbix 以主机和监控项为中心，夜莺以查询为中心。** Zabbix 里你先声明「这台机器采集这个监控项」，再对这个监控项写触发器； 夜莺里你写一条查询，它返回什么就监控什么。所以夜莺侧**不存在「给这台机器加个监控项」这个动作**—— 要多采一个指标，改的是采集器的配置，不是夜莺的配置。
2. **规则是一对多的。** 一条 Zabbix 触发器对一台主机；一条夜莺规则对查询返回的所有序列。 翻译触发器时先做归并：把「同一个指标、同一个阈值」的 N 个触发器合成一条规则， 再用标签把例外拆出去（比如给特例机器打 `disk_threshold=high` 标签，单写一条规则）。
3. **业务组是权限边界。** Zabbix 的主机组主要用于组织和权限；夜莺的业务组同时决定 谁能看到规则、谁能改规则、屏蔽规则作用在哪。**规划业务组比规划主机组要更认真一点。**

## 重建顺序[​](#重建顺序 "重建顺序的直接链接")

只选一批准备迁出的主机。已有指标可供夜莺查询时，直接从第 2 步开始。

1. **装 Categraf。** 在一批机器上装采集器，写入地址指向夜莺。Zabbix Agent 不用卸。 *验证*：「基础设施 → 设备列表」里出现这些机器，心跳时间在刷新。 见 [Categraf 安装](https://n9e.io/zh/docs/data/categraf/install.md)和[对象与心跳](https://n9e.io/zh/docs/data/categraf/targets.md)。
2. **定存储。** 小规模直接用内置时序库；已有 Prometheus / VictoriaMetrics 就注册成数据源。 *验证*：在「数据查询 → 指标」里查 `cpu_usage_active` 能出图。
3. **导内置模板。** 「集成中心 → 模板中心」找到对应组件，把仪表盘和告警规则模板 导进业务组，告警规则**保持禁用**。这一步顶掉了 Zabbix 模板的大部分工作量。 *验证*：仪表盘里有数据。见[导入仪表盘与规则](https://n9e.io/zh/docs/data/integrations/import.md)。
4. **翻译剩下的触发器。** 内置模板覆盖不到的自定义触发器，按上一节的归并方法逐条重写。 *验证*：每条规则用[试运行](https://n9e.io/zh/docs/alerting/test-fire.md)确认查询和阈值都对。
5. **建通知。** 通知媒介 → 消息模板 → 通知规则，然后挂到规则上。 *验证*：在通知规则上点「发送测试」，真的收到消息。
6. **搬维护期。** 把 Zabbix 里长期有效的维护期重建成屏蔽规则。 *验证*：屏蔽规则表单上的「测试」会拿现有事件跑一遍匹配。
7. **并行跑。** 见下一节。
8. **只停用已迁出的检查。** 对账通过后，把这批对象从原通知动作中排除，保留判定以便回退。不要关闭其他设备共用的 Action。 观察一周后，确认主机上没有依赖 Zabbix Agent 的检查，再考虑停用 Agent。

## 并行期怎么比[​](#并行期怎么比 "并行期怎么比的直接链接")

两边都在判定、都在发通知，最省事的对法是**先让夜莺只发到一个专用的群或邮箱**， 然后每天比一次：

* **Zabbix 报了、夜莺没报**：多半是第 4 步漏了触发器，或者指标压根没被 Categraf 采到。 先去即时查询确认指标存在，再查规则。
* **夜莺报了、Zabbix 没报**：先确认不是阈值抄错了；确认没抄错的话， 多半是 Zabbix 那边有个你没注意到的触发器依赖或维护期在压着。
* **两边都报但级别不同**：6 档压到 3 档必然有信息损失，按上表核对一遍映射即可。

完整的并行与回退做法见[并行运行与回退方案](https://n9e.io/zh/docs/migration/coexistence.md)。 原通知仍在运行时，可以直接禁用夜莺的试验规则。切换后要先恢复 Zabbix 的检查和通知，核对接收端，再撤回夜莺对应的正式通知。

## 下一步[​](#下一步 "下一步的直接链接")

* 评估是否迁移：[夜莺 vs Zabbix](https://n9e.io/zh/comparisons/zabbix.md)和[开源替代方案](https://n9e.io/zh/comparisons/zabbix-alternatives.md)
* 两边同时跑、怎么切：[并行运行与回退方案](https://n9e.io/zh/docs/migration/coexistence.md)
* 规则该归哪个业务组：[业务组与数据源范围](https://n9e.io/zh/docs/alerting/scope.md)
* 采集器怎么配插件：[Categraf 采集插件](https://n9e.io/zh/docs/data/categraf/plugins.md)
