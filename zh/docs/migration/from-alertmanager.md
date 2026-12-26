# 从 Prometheus 和 Alertmanager 迁移到夜莺：如何只切一条告警

保留 Prometheus 采集和存储，按团队迁移告警规则。未迁出的规则可长期由 Alertmanager 分发通知。

最后校对于 2026-12-26

**可以只迁一条规则，长期保留 Alertmanager。** 先把一个团队的规则导入夜莺，由夜莺查询现有 Prometheus。 其他团队仍由 Prometheus 判定、Alertmanager 通知。Zabbix 可以继续管理网络设备，原有触发器和通知动作保持不变。

[单条告警切换与回退实验](https://n9e.io/zh/docs/migration/from-zabbix.md#lab)中，两组规则同名。切换 A 组时，B 组的告警和恢复仍由 Alertmanager 发送。 下面只拆解准备迁出的那批规则用到的 `rules.yml` 和 `alertmanager.yml` 配置。

## 同名规则只切一个团队，怎样避免重复通知？[​](#single-rule "同名规则只切一个团队，怎样避免重复通知？的直接链接")

以 `KubeDeploymentReplicasMismatch` 为例。两个命名空间都有名为 `web` 的 Deployment。 先在 Alertmanager 核对实际告警标签，再用下面四个精确条件一起匹配试点对象。

```
alertname="KubeDeploymentReplicasMismatch"

cluster="lab"

namespace="team-a"

deployment="web"
```

只按规则名静默会影响另一个团队。试点时让夜莺先发往测试通道，确认没有未恢复的告警，再对上面的对象临时静默并切换正式通知。 [实测记录](https://n9e.io/zh/docs/migration/from-zabbix.md#lab)中，A 组由夜莺发出一次触发和一次恢复，B 组仍由 Alertmanager 发出一对通知。 回退时先解除这次静默并验证旧通道，再把夜莺切回测试通道。长期接管要在静默到期前处理旧路由。

## 什么留着，什么被替掉[​](#什么留着什么被替掉 "什么留着，什么被替掉的直接链接")

| 你现在跑的                                      | 迁移后                                                             |
| ----------------------------------------------- | ------------------------------------------------------------------ |
| Prometheus 抓取（`scrape_configs`）             | **不动**，一行不改                                                 |
| Prometheus 存储、`remote_write`、Thanos / Mimir | **不动**，夜莺注册成数据源在原地查                                 |
| exporter、Grafana 面板                          | **不动**                                                           |
| `rule_files` 里的**记录规则**                   | **不动**，继续由 Prometheus 算                                     |
| `rule_files` 里的**告警规则**                   | 并行验证后只移走选中的告警规则，其他规则继续判定                   |
| `alertmanager.yml` 和运行中的静默               | 按迁移范围配置通知规则、屏蔽规则、媒介和模板。跨规则抑制需单独评估 |
| Alertmanager 进程本身                           | 保留给其他规则和告警源。全部迁完且没有依赖时，才考虑停用           |

判定从 Prometheus 挪到了夜莺：告警引擎按周期向 Prometheus 发 instant query， 把返回的每条序列当成一个异常点。只要 Prometheus 还能被查，判定就照常。

**开源夜莺不能直接接收 Alertmanager 的 Webhook。** 要接手判定，可以[导入 Prometheus 告警规则](https://n9e.io/zh/docs/alerting/import-export.md#%E5%AF%BC%E5%85%A5-prometheus-%E5%8E%9F%E7%94%9F%E5%91%8A%E8%AD%A6%E8%A7%84%E5%88%99)，再为它们配置通知。只想改变收件人时，调整现有路由即可。

## 对象映射[​](#对象映射 "对象映射的直接链接")

### 规则与表达式[​](#规则与表达式 "规则与表达式的直接链接")

| Prometheus                          | 夜莺                                                                         |
| ----------------------------------- | ---------------------------------------------------------------------------- |
| `groups[].rules[].alert`            | 规则名称                                                                     |
| `expr`                              | 规则里唯一的那条查询（阈值同样写在 PromQL 里，`... > 0.5`）                  |
| `for`                               | 持续时长 `prom_for_duration`，单位秒；解析失败或缺省回落 60 秒               |
| group 的 `interval`                 | 执行频率，写成 `@every Ns`；缺省 60 秒                                       |
| `labels.severity`                   | 级别 S1 / S2 / S3，按关键字映射；认不出来的一律 S2，且这个标签不再进附加标签 |
| `labels` 里其余项                   | 附加标签 `key=value`，**键和值里的空格会被直接删掉**                         |
| `annotations`                       | 注释，原样带过来                                                             |
| 同一文件里的 `record:` 条目         | **静默跳过**，见[记录规则](https://n9e.io/zh/docs/query/recording-rules.md)  |
| `keep_firing_for`、group 的 `limit` | **不转换**                                                                   |

整份 `rules.yml` 可以直接粘进「规则管理 → 导入 → 导入 Prometheus 告警规则」， 边界情况见[导入、导出与复用](https://n9e.io/zh/docs/alerting/import-export.md)。注意导入时 「重复通知频率」被固定写成 60 分钟、「留观时长」写成 0——这两个值不来自 YAML，导完要复核。

### 路由与接收器[​](#路由与接收器 "路由与接收器的直接链接")

| Alertmanager                                 | 夜莺                                                           | 说明                                                                                                  |
| -------------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `receivers[]` 里的一个接收器                 | 一条**通知规则**里的一份通知配置                               | 媒介 + 参数 + 收件人                                                                                  |
| 接收器的类型（webhook / 邮件 / 钉钉…）       | **通知媒介**                                                   | 「怎么发」，见[钉钉 / 飞书 / 企业微信](https://n9e.io/zh/docs/notifications/dingtalk-feishu-wecom.md) |
| `templates` 里的 Go 模板                     | **消息模板**                                                   | 见[模板与变量](https://n9e.io/zh/docs/notifications/templates.md)                                     |
| `route.matchers`                             | 通知配置上的「适用标签」「适用属性」                           | 全部 AND                                                                                              |
| `route` 的树形结构、`continue`               | **没有对应物**                                                 | 见下一节                                                                                              |
| `group_by` / `group_wait` / `group_interval` | **没有对应物**                                                 | 夜莺一次通知只装一个事件，不按标签聚合成一条消息                                                      |
| `repeat_interval`                            | 告警规则上的「重复通知频率」，单位**分钟**；为 0 表示不重复发  | 另有 Alertmanager 没有的「最大通知次数」封顶                                                          |
| `send_resolved`                              | 「恢复时通知」开关                                             |                                                                                                       |
| `resolve_timeout`（近似）                    | 「留观时长」，单位**秒**：异常消失后再观察这么久无异常才判恢复 |                                                                                                       |
| Alertmanager 集群（gossip 去重）             | 多个告警引擎实例按规则分片                                     | 不需要 gossip                                                                                         |

### 静默与抑制[​](#静默与抑制 "静默与抑制的直接链接")

| Alertmanager                             | 夜莺                                          | 差别                                                                                                            |
| ---------------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Silence（UI / API / `amtool`）           | **屏蔽规则**                                  | 屏蔽规则**必须属于一个业务组**，只对该组的事件生效；Alertmanager 的静默是全局的                                 |
| Silence 的 matcher（`=` `!=` `=~` `!~`） | 六个操作符：`==` `!=` `=~` `!~` `in` `not in` | 夜莺多两个集合操作符，但缺失标签的语义不同，见后文                                                              |
| 静默的起止时间                           | 「固定时间」屏蔽                              | 另有「周期时间」屏蔽（每周几、每天几点到几点），Alertmanager 那边要靠 route 上的 `mute_time_intervals` 才能表达 |
| （无对应）                               | 「屏蔽方式」可选「只屏蔽通知」，事件照常留档  | Alertmanager 的静默只有这一种语义                                                                               |
| `inhibit_rules`（跨规则抑制）            | **没有对应物**                                | 见下                                                                                                            |

规则表单里那个叫「级别抑制」的开关**不是** `inhibit_rules`：它只在**同一条规则的同一轮判定内** 生效——指标名和标签完全相同的曲线同时命中多档阈值时，高级别把低级别压掉。 跨规则的「机房挂了就别报机器挂了」，夜莺没有声明式写法；最接近的做法是给下游规则挂一个 带丢弃处理器的[事件 Pipeline](https://n9e.io/zh/docs/events/pipelines.md)，按上游写进来的标签丢事件。 这是一次改写，不是一次配置，迁移前先认下这笔账。

## 把路由树拍平[​](#把路由树拍平 "把路由树拍平的直接链接")

Alertmanager 的路由是一棵树，从根往下逐层匹配，默认命中即停（`continue: false`）。 夜莺是平铺的：**一条告警规则上挂几条通知规则，每条规则里又有几份通知配置， 每份配置各自做「时段 ∧ 级别 ∧ 标签 ∧ 属性」四条件 AND 判定，命中的全部各发一次**， 没有先后，也没有「命中就不再往下走」。

拍平的做法：**对树上每一条从根到叶的路径，把沿途所有 matcher AND 起来，做成一份通知配置。**

```
# alertmanager.yml

route:

  receiver: default-chat

  routes:

    - matchers: [ 'env="prod"' ]

      receiver: prod-chat

      routes:

        - matchers: [ 'severity="critical"' ]

          receiver: prod-oncall-phone

          continue: true
```

拍平成三条通知规则：

| 通知规则            | 适用级别 | 适用标签      | 媒介     |
| ------------------- | -------- | ------------- | -------- |
| `prod-oncall-phone` | S1       | `env == prod` | 电话     |
| `prod-chat`         | S1 S2 S3 | `env == prod` | 群机器人 |
| `default-chat`      | S1 S2 S3 | `env != prod` | 群机器人 |

四点要注意：

* 上例里 `continue: true`，所以 critical 同时进电话和群——平铺模型天然就是这个行为，不用配。 反过来，**默认的 `continue: false` 才需要你动手模拟**：把兄弟分支写成互斥条件 （用 `!=` / `not in` / `!~` 排除更具体的分支），否则一个事件会命中两条、发两遍。
* 上表最后一行的 `env != prod` **只在事件一定带 `env` 标签时才靠谱**。原因见下一节。
* 根路由的兜底接收器还有一种更稳的写法：做一条过滤条件全空的 [订阅规则](https://n9e.io/zh/docs/events/subscriptions.md)——它的语义就是「所有事件我都要」，天然兜底， 而且不依赖任何标签存在。
* 通知规则**不是全局生效的**。Alertmanager 里所有告警都流进同一棵树；夜莺里事件只发给 这条告警规则上明确挂了的通知规则。批量挂载用「规则管理 → 更多 → 更新告警规则」。 **规则建完不挂通知规则，事件只会躺在事件列表里。**

## 四个会咬人的不对称[​](#四个会咬人的不对称 "四个会咬人的不对称的直接链接")

1. **空的匹配条件，两边含义相反。** Alertmanager 里不写 matcher 表示不限制； 夜莺通知配置里的「适用级别」三个复选框**一个都不勾等于谁都不匹配**，这份配置直接失效。 照着路由树机械翻译最容易踩这个。「适用标签」「适用时段」倒是留空即不限制，只有级别是反的。
2. **事件没有这个标签，一律判为不匹配——`!=` 和 `!~` 也一样。** 夜莺的标签过滤先查 key 存不存在，不存在直接返回不匹配（`alert/common/key.go` 的 `MatchTags`）。 Alertmanager 把缺失的标签当空串，所以 `env!="prod"` 对不带 `env` 的告警是**命中**的。 凡是用 `!=` / `!~` / `not in` 写排除条件的静默和路由，搬过来之前先确认目标标签一定存在—— 最省事的办法是在告警规则的附加标签里把这个维度补齐，见[标签与级别](https://n9e.io/zh/docs/alerting/labels-severity.md)。
3. **屏蔽规则有业务组边界。** 一条静默在 Alertmanager 里能盖住全站；夜莺的屏蔽规则 只作用于它所属的那个业务组。变更窗口跨多个业务组时，要建多条。
4. **恢复语义。** Prometheus 类型的规则阈值写在 PromQL 里，序列消失和跌破阈值 在夜莺看来是同一件事，都算恢复；exporter 挂掉会让告警「自动恢复」。 这和 Alertmanager 的行为一致，但切换前值得跟值班同学讲一遍。 细节见[判定与恢复](https://n9e.io/zh/docs/alerting/evaluation.md)。

## 迁移顺序[​](#迁移顺序 "迁移顺序的直接链接")

每一步都能单独验证，出问题就停在那一步。

1. **注册数据源。** 集成中心 → 数据源 → 添加 → Prometheus，URL 填 Prometheus 的查询地址。 *验证*：保存后连通性检查通过。字段逐个解释见 [Prometheus](https://n9e.io/zh/docs/data/prometheus.md)。
2. **建通知媒介和消息模板。** 只配置这批规则需要的接收器，先使用测试地址。 *验证*：保存前点「测试」，真的收到一条消息。
3. **建通知规则，把路由树拍平。** 按上一节的表格逐条建。 *验证*：每份通知配置点「发送测试」，先用「使用模拟事件」确认地址通， 再用「选择历史事件」确认过滤条件放行了该放行的。见[测试通知](https://n9e.io/zh/docs/notifications/test.md)。
4. **导入告警规则，先不启用。** 选好业务组 → 导入 → 导入 Prometheus 告警规则， 粘贴 `rules.yml`，「是否启用」保持关闭。 *验证*：导入结果表每行的结果列为空即成功。
5. **挂通知规则，挑一组先开。** 批量给这批规则挂上通知规则，只启用一个业务组做金丝雀。 *验证*：对其中一条规则点[试运行](https://n9e.io/zh/docs/alerting/test-fire.md)，看查询→阈值→事件→通知各段是否都通。
6. **搬静默。** 把适用于这批规则且**还没过期**的静默重建成屏蔽规则，已过期的不用管。 *验证*：屏蔽规则表单上的「测试」按钮会拿现有事件跑一遍匹配，看它到底会吞掉什么。
7. **并行核对。** 旧链路通知值班人，夜莺只发到测试通道。核对触发、恢复和接收人，见[并行运行与回退方案](https://n9e.io/zh/docs/migration/coexistence.md)。
8. **按规则切换。** 确认没有待处理事件，保存原配置，限定规则名、集群和命名空间，只切换该范围的正式通知。 验证其他团队仍能收到通知。若用临时静默过渡，到期前调整旧路由或仅移除对应告警规则并重新加载。 保留记录规则、同文件的其他告警和共用接收器。

## 回退[​](#回退 "回退的直接链接")

原通知仍在运行时，停用夜莺的试验规则即可。切换后先恢复对应的 Prometheus 告警规则、Alertmanager 路由和接收器， 解除本次静默并验证送达，再将夜莺改回测试通道。两侧配置生效时间不同，逐条核查切换期间的活跃告警和恢复消息。

## 下一步[​](#下一步 "下一步的直接链接")

* 还在纠结换不换：[夜莺 vs Prometheus + Alertmanager](https://n9e.io/zh/comparisons/prometheus-alertmanager.md)
* 更大范围的开源告警工具对比：[5 款开源告警管理平台与 Alertmanager 替代方案](https://n9e.io/zh/comparisons/open-source-alerting-platforms.md)
* 两边同时跑、怎么对比：[并行运行与回退方案](https://n9e.io/zh/docs/migration/coexistence.md)
* 事件在夜莺里被处理的完整顺序：[降噪与路由模型](https://n9e.io/zh/docs/concepts/noise-routing.md)
* 规则该归哪个业务组：[业务组与数据源范围](https://n9e.io/zh/docs/alerting/scope.md)
