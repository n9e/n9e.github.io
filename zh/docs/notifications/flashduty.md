# 将夜莺告警接入 Flashduty

用夜莺内置的 Flashduty 通知媒介发送测试告警，验证认领和恢复。

最后校对于 2026-12-04

完成后，你会在 Flashduty 里看到一条夜莺告警，并确认恢复事件自动关闭了对应故障。夜莺负责计算规则、派发事件，Flashduty On-call 负责值班排班、认领和升级。

你需要能编辑夜莺的通知媒介和规则，并能在 Flashduty 中创建集成。准备一个测试协作空间，提前告知会收到通知的成员。

## 创建 Flashduty 集成[​](#create-integration "创建 Flashduty 集成的直接链接")

1. 打开 Flashduty 的**集成中心 → 告警事件**，选择**夜莺 / Flashcat** 集成。
2. 将默认路由指向测试协作空间，保存后复制生成的**推送地址**。

复制到的应该是带有 `integration_key` 的完整 URL。这个参数是凭据的一部分，避免出现在截图或共享日志中。

## 配置夜莺通知媒介和规则[​](#configure-nightingale "配置夜莺通知媒介和规则的直接链接")

1. 在夜莺进入**告警通知 → 通知媒介**，打开内置的 **Flashduty**，在 **URL** 中粘贴完整推送地址并保存。已有生产配置时，另建一个媒介用于测试。
2. 新建通知规则，选择该媒介。**协作空间**留空时走 Flashduty 的默认路由，也可以显式选择测试空间。让测试告警的级别和当前时间落在通知规则的匹配范围内。
3. 在测试业务组里选一条告警规则，绑定这条通知规则并开启恢复通知。触发和恢复事件都发往同一个空间。

保存后检查通知媒介里填的是完整地址，告警规则里显示的是刚绑定的通知规则。

## 发送测试并确认收到[​](#test-delivery "发送测试并确认收到的直接链接")

从[通知测试](https://n9e.io/zh/docs/notifications/test.md)发送一条模拟事件或历史事件。去 Flashduty 查看集成的**最近事件时间**，并在测试协作空间里找到它。正式使用前，再让夜莺用同一条规则、同一组标签实际产生一次触发和一次恢复，确认故障打开，收到恢复事件后自动关闭。

如果对端没收到，先核对完整 URL、夜莺服务端的出网连通性，以及协作空间或默认路由。对实际触发的告警，打开**事件 → 事件详情 → 通知记录**查看响应体。发送状态只能作为排查线索，最终以 Flashduty 侧的入站事件为准。

## 用 Categraf CPU 指标走一遍[​](#categraf-example "用 Categraf CPU 指标走一遍的直接链接")

先[接入 Categraf 并导入 Linux 集成](https://n9e.io/zh/docs/get-started/choose-your-path/categraf.md)，确认测试主机的 `cpu_usage_idle{cpu="cpu-total"}` 有数据。新建一条名为 **Categraf CPU 投递测试**的指标规则，选这台主机的数据源，绑定上一节的通知规则。

等通知配置准备好后，把 `YOUR_HOST` 换成测试主机的 `ident`，将命令输出填入规则的 PromQL 查询。命令会生成一条五分钟后停止匹配的测试表达式。

```
test_host='YOUR_HOST'

test_deadline=$(($(date +%s) + 300))

printf '(100 - cpu_usage_idle{ident="%s",cpu="cpu-total"}) + 1000 * (time() > bool %s) < 101\n' "$test_host" "$test_deadline"
```

将规则的持续时长设为小于五分钟，保存并启用。测试窗口内，正常 CPU 数值也会触发告警。在 Flashduty 测试空间认领故障，等窗口结束后夜莺再次完成一次规则评估，确认同一故障已恢复，然后停用测试规则。

## 下一步[​](#next "下一步的直接链接")

* [了解 Flashduty On-call](https://www.flashduty.com/zh/products/on-call?from=n9e\&utm_source=n9e\&utm_medium=referral\&utm_campaign=nightingale_integration\&utm_content=setup-guide) 的排班、认领与升级。
* 早期夜莺版本的配置和字段映射见 [Flashduty 集成参考](https://docs.flashduty.com/zh/on-call/integration/alert-integration/alert-sources/flashcat)。
