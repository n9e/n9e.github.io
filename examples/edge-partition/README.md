# 多机房 Prometheus 断网实验：同一条规则，为什么只有 A 报警？

两个机房的 Prometheus 都读到 **75**，A 的 Webhook 收到报警，B 没有。中心的规则 ID 只有一个。
查询日志给出了答案：A 仍在用断链前的阈值 50，B 已经改用了 90。

![中心把阈值改为 90。断链的机房 A 仍用 50，本地告警触发。机房 B 用 90，保持安静。](../../static/img/blog/prometheus-edge-network-partition.webp)

## 实验拓扑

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

## 让同一个读数跨过旧阈值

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

## 本地收到四条，中心能查到几条？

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

## 在隔离环境复现

[下载配置、脚本与三份日志](https://n9e.io/labs/n9e-edge-v9.4.0.zip)。在装有 Docker Compose、Python 3.9+、curl 和 unzip 的机器上，从 ZIP 所在目录执行：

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

## 文件与运行条件

- [compose.yaml](compose.yaml) 在容器内调整随包提供的 TOML。两张网络都是 internal，未映射主机端口。使用全新的临时中心和初始化账号，服务间口令每次随机生成。不要连接生产实例或挂载已有数据卷。
- [prometheus.yml](prometheus.yml) 开启查询日志。[fixture.py](fixture.py) 提供测试指标和通知回执，限定在实验网络中运行。
- [configure.py](configure.py) 仅在实验容器里调用中心 API，创建两个数据源、一个通知媒介、消息模板、通知规则和告警规则。实验脚本按夜莺 9.4.0 的接口编写。
- [run.py](run.py) 在宿主机执行，要求本地 Docker 引擎可以挂载当前目录和临时目录。脚本校验 Linux arm64 或 amd64 包，实测平台是 arm64。
- 两轮执行记录分别为[立即触发](evidence/run1.txt)和[等 30 秒后触发](evidence/run2.txt)。日志最左侧是脚本观察时间，Webhook 的 ts 是实际接收时间，evidence 行中第二个时间戳为 Prometheus 记录时间，均为 UTC。
- [预跑记录](evidence/pilot.txt)保留早期断言、接收端输出、中心 API 查询和超时摘录。本地路径已简化。正式脚本保留对规则、发送端和状态的校验，另列重连后出现的旧记录，避免假设重连时中心一定为空。
- 若已经解压本包，从 README 所在目录开始，跳过 unzip 和 cd。使用 Docker Compose v2 或更高版本。不要使用 Python 的 -O 选项，否则无法执行断言。退出后脚本调用 Compose down 清理它创建的资源。

[English article](https://n9e.io/blog/prometheus-edge-network-partition) · [部署指南](https://n9e.io/zh/docs/install/edge)
