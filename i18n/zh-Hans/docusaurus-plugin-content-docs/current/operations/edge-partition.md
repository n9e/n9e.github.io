---
title: "夜莺边缘机房（n9e-edge）断网自治与同步行为"
sidebar_label: "边缘断网行为"
description: "n9e-edge 失联时会怎样：判定继续、通知走本地、之后什么会同步回来。"
last_reviewed: 2026-12-18
---

中心失联后，可以用边缘判定日志、通知接收端回执和中心事件历史核对同一次告警。
[两机房断网实验](#lab)记录了这三处结果不一致的情况。

## 正常时边缘在做什么

边缘进程自己不连数据库。它每 9 秒从中心拉一次配置——告警规则、屏蔽规则、订阅规则、
业务组、设备、通知规则、通知媒介、消息模板、数据源、用户和团队——全部缓存在内存里。

这些请求打的是中心的 `/v1/n9e/*`，所以中心必须打开：

```toml
# 中心的 etc/config.toml
[HTTP.APIForService]
Enable = true
[HTTP.APIForService.BasicAuth]
user001 = "<换掉这个默认口令>"
```

边缘用 `[CenterApi]` 里的同一组用户名口令去认证：

```toml
# 边缘的 etc/edge/edge.toml
[CenterApi]
Addrs = ["http://n9e:17000"]
BasicAuthUser = "user001"
BasicAuthPass = "<同上>"
Timeout = 9000
```

`Addrs` 配多个地址时是**随机选一个起点，再依次尝试，成功即停**，不是并发广播。

## 断链时还在做的事

| 能力 | 断链时 |
|---|---|
| 规则判定 | **继续**，用最后一次同步到的规则集，查本机房的数据源 |
| 屏蔽、订阅、事件流水线 | **继续**，同样用最后一次同步到的配置 |
| 发通知 | **继续**，而且是**从边缘直接发出去的**，不经过中心 |
| 判定记录（evallog） | **继续**，写在边缘本地磁盘上 |
| 规则的增删改 | 停止——中心改了规则，边缘看不到，直到链路恢复 |

配置缓存在拉取失败时**保留上一次的好数据，不会被清空**；
一致性哈希环也不会重建，所以规则归属在断链期间是冻结的。这些都是刻意设计的。

「通知从边缘直接发出去」这条有一个网络含义经常被漏掉：
**边缘机房必须能直接访问钉钉、飞书、企业微信、SMTP 服务器、你的 webhook 地址**。
只放通了「边缘 → 中心」的防火墙策略，断链时通知照样发不出去。

## 中心历史可能缺失或重复

边缘将告警事件 POST 到中心的 `/v1/n9e/event-persist`。
v9.4.0 [最多尝试 3 轮](https://github.com/ccfos/nightingale/blob/v9.4.0/alert/dispatch/consume.go#L187-L222)，单次超时 2 秒，轮间等待 100、200 毫秒。
未拿到中心返回的 ID 时，通知里的事件 ID 可能为 0。中心落库失败不阻止边缘尝试通知，但重试会增加等待时间。

投递队列不会把上报失败的事件持久保存到重连后再发送。通知记录也依赖中心。
请求已到达而响应丢失时，重试可能重复写入。排查时对照本地判定时间、规则、标签和接收端回执，不要仅靠事件 ID 统计次数。

## 断链期间不要重启边缘

运行中的边缘使用内存缓存。启动时必须完成首次配置同步，[规则同步失败会退出](https://github.com/ccfos/nightingale/blob/v9.4.0/memsto/alert_rule_cache.go#L85-L102)。
链路恢复前避免升级和重启，检查进程守护策略是否会因为中心失联重启边缘。本地 Redis 也要保持可用。

## 恢复之后

先确认中心收到边缘心跳，再核对配置拉取和实际的判定日志。新的配置到达后，规则工作进程还需要重新调度。
如果断链期间改过阈值，检查 Prometheus 查询日志中的表达式，并确认新告警在中心有记录。历史缺口需要用本地证据核对。

想在中心的界面上看边缘的判定记录，边缘那边也要打开 `[HTTP.APIForService] Enable = true`
（示例配置里默认是 `false`），并且它的 BasicAuth 用户名口令要和中心的那组一致——
中心是拿自己的凭据去转发请求的。

## 怎么判断断没断

| 看哪里 | 断链的样子 |
|---|---|
| 系统配置 → 告警引擎 | 边缘那个实例的「上次心跳时间」停住，超过 30 秒就消失 |
| 边缘的日志 | 反复出现 `/v1/n9e/...` 的请求失败 |
| 边缘的判定记录 | 仍在正常产生——这正是它该有的样子 |
| 中心的事件列表 | 边缘机房的告警没有新增，但机房里的人收到了通知 |

最后一行是最典型的症状：**有人收到告警，系统里查无此事**。

## 实验：同一条规则，两个机房，为什么只有 A 报警？ {#lab}

两个机房的 Prometheus 都读到 **75**，A 的 Webhook 收到报警，B 没有。中心的规则 ID 只有一个。
查询日志给出了答案：A 仍在用断链前的阈值 50，B 已经改用了 90。

![中心把阈值改为 90。断链的机房 A 仍用 50，本地告警触发。机房 B 用 90，保持安静。](/img/blog/prometheus-edge-network-partition.webp)

### 实验拓扑 {#lab-topology}

2026 年 12 月 18 日，我们在一台 ARM64 主机上用两张隔离的 Docker 网络模拟两个机房。
中心是唯一同时接入两张网络的容器。断链时只把中心从 A 的网络移除，两个边缘进程都不重启。

```text
                      n9e 中心
                  规则配置与事件历史
                  /              \
             断开 A                保留 B
              /                      \
      edge-a + Redis A         edge-b + Redis B
         |          |             |          |
    Prometheus A   回执 A    Prometheus B   回执 B
```

中心和边缘使用夜莺 v9.4.0，各机房单独运行 Prometheus 2.54.1 和 Redis 7.4.11。
每个机房各有一个 Python 服务，既暴露测试指标 `lab_pressure`，也接收本地 Webhook。
两边都写 `http://fixture:8080/hook`，在各自的网络内解析到不同容器。没有把消息发到真实值班群。

在中心把 `prom-a`、`prom-b` 分别关联到 `edge-a`、`edge-b`，一条规则同时选中两个数据源。
Prometheus 每秒抓取，边缘每 5 秒判定一次，不设持续时长，开启恢复通知。
等两边的 [Prometheus 查询日志](https://prometheus.io/docs/guides/query-log/)都出现 `lab_pressure > 50`，再断开 A。

### 让同一个读数跨过旧阈值 {#lab-test}

第一轮完整实验的时间如下，均为 UTC。查询和通知取服务端记录时间，网络操作取脚本记录时间。

| 时间 | 操作与观察 |
| --- | --- |
| 09:24:06 | A、B 都执行 `> 50`，断开 A 与中心的连接。 |
| 09:24:11、09:24:16 | 单独把 A 从 0 调到 75 再调回 0。A 收到触发和恢复通知，两次事件 ID 都是 0。 |
| 09:24:17 | 在中心把同一条规则改为 `lab_pressure > 90`。 |
| 09:24:33 | B 开始执行新表达式。 |
| 09:24:35 | 确认两边的 Prometheus 都读到了 75。 |
| 09:24:36、09:24:38 | A 按 50 判定并通知，B 按 90 判定，没有通知。 |
| 09:24:48 | 只把 B 提到 100。B 收到触发通知，事件 ID 为 1，证明之前的沉默并非接收端故障。 |
| 09:24:51、09:24:53 | 两边回到 0。A、B 先后收到恢复通知。 |
| 09:24:54 | 中心历史只有 B 的两条记录。重新接通 A。 |
| 09:25:09 | A 首次执行新表达式。再次给 75，连续两个判定周期都没触发。 |
| 09:25:24、09:25:29 | A 升到 100 再回到 0，触发与恢复事件在中心拿到了 ID 3 和 4。 |

从 `run1.txt` 中提取查询时间、机房和表达式：

```text
09:24:36.005Z  A  lab_pressure > 50
09:24:38.003Z  B  lab_pressure > 90
09:24:56.003Z  A  lab_pressure > 50
09:25:01.008Z  A  lab_pressure > 50
09:25:09.002Z  A  lab_pressure > 90
```

**网络接通后，A 又按旧阈值执行了两次。** 这次从重连到首次查询新表达式约 15 秒。
第二轮断链后先等 30 秒再触发，重连后约 14 秒看到新表达式。
[配置同步](https://github.com/ccfos/nightingale/blob/v9.4.0/memsto/alert_rule_cache.go)和[规则调度](https://github.com/ccfos/nightingale/blob/v9.4.0/alert/eval/alert_rule.go)各有周期。这两个观测值不能当成同步时限。

### 本地收到四条，中心能查到几条？ {#lab-history}

两轮完整实验中，A 在断链期间都收到两次触发、两次恢复。每轮都记录到 4 次上报失败。
按这两次触发的时间和旧表达式查中心历史，到各轮结束都没有匹配记录。
中心最后的 4 条记录分别来自联网的 B 和重连后的 A。

预跑还出现了一次例外。我们原以为 A 重连后仍只有 4 条回执，实际收到了第 5 条恢复通知。
中心出现两条触发时间相同的历史记录，随后又有一条恢复记录。第二次离线告警仍然缺失。
原始断言失败、中心查询结果和接收端日志保留在 `pilot.txt` 中。

首次触发时有两次请求超时。超时只能说明边缘没及时拿到响应。
[重试代码](https://github.com/ccfos/nightingale/blob/v9.4.0/pkg/poster/post.go)允许再次提交，
[中心持久化逻辑](https://github.com/ccfos/nightingale/blob/v9.4.0/models/alert_his_event.go#L363-L380)每次处理都会写历史。
本次没有逐请求追踪，无法确定两条重复记录的精确成因。不能据此推断存在可靠的离线补传。

### 在隔离环境复现 {#lab-run}

[下载配置、脚本与三份日志](pathname:///labs/n9e-edge-v9.4.0.zip)。在装有 Docker Compose、Python 3.9+、curl 和 unzip 的机器上，从 ZIP 所在目录执行：

```bash
unzip n9e-edge-v9.4.0.zip
cd n9e-edge-v9.4.0
arch=$(docker version --format '{{.Server.Arch}}')
pkg="n9e-v9.4.0-linux-${arch}.tar.gz"
curl -fLO "https://github.com/ccfos/nightingale/releases/download/v9.4.0/$pkg"
python3 run.py "$pkg"
SETTLE_SECONDS=30 python3 run.py "$pkg"
```

脚本校验发布包，建立独立的 Compose 项目，退出时清理本次容器、网络和卷。
预期末行有 `PASS`。核对 `query`、`webhook`、`history` 三组记录，`offline trigger` 会单列断链时的触发在中心查到了哪些 ID。

这次只验证了本地 Webhook。若生产通知依赖跨机房的 DNS、代理或外部 IM，还要分别确认它们的可达性。

## 相关

- [边缘机房](../install/edge.md)
- [生产拓扑](./topology.md)
- [边缘节点失联](../troubleshooting/edge-disconnected.md)
- [高可用与故障域](./high-availability.md)
