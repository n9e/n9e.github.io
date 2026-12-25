# 迁移一条 Kubernetes 告警，验证切换和回退

一个 Prometheus 为两个团队采集指标，两个业务组各自导入并管理一条
`KubeDeploymentReplicasMismatch` 规则。实验把 A 的正式通知从 Alertmanager 切给夜莺，
B 始终走 Alertmanager。第三轮再切回去。网络设备继续由原有 Zabbix 监控，实验无需访问它。

## 复跑

在解压目录或源码的 `examples/zabbix-coexistence/` 下执行以下命令。
需要 Python 3.9+、Docker 和 Docker Compose v2 或更高版本。首次运行会拉取镜像。

```sh
python3 run.py
```

默认约 3 至 5 分钟。希望使用原始规则的 15 分钟持续条件时，运行
`python3 run.py --full`，三次触发至少需要 45 分钟。两种模式的判定周期均为 5 秒。
需要保存记录时可用 `python3 run.py > my-run.txt`，同时检查退出码和最后一行。

```text
PASS: 12 production and 10 shadow receipts, zero missing or duplicate notifications
```

每次创建独立的 Compose 项目和内部网络，不发布宿主机端口。使用一次性 SQLite 和内置 Redis。
脚本通过新实例的初始管理员配置数据源、测试接收器和权限，两个普通账号的密码随机生成。
禁止将实验指向已有夜莺或值班通道。正常退出或断言失败时，脚本只清理本轮项目及其卷。
如果宿主机被强制关机，可用首行打印的项目名查找本轮残留资源。

## 两个引擎读同一份数据

```text
fixture /metrics  <--- Prometheus v2.54.1 ----> Alertmanager v0.28.1 ---> /production
                            ↑ PromQL
                        夜莺 v9.4.1  --------------------------> /shadow 或 /production
```

`fixture.py` 使用 Python 3.13 容器模拟 kube-state-metrics 指标，并保留每次 HTTP 送达记录。
两个接收路径仅在实验网络中可达。这里没有使用真实 Kubernetes 集群、Zabbix 服务器或外部消息服务。

- 两个命名空间分别为 `team-a`、`team-b`，集群均为 `lab`，Deployment 均为 `web`。
  `spec_replicas` 和 `status_replicas_updated` 始终是 3。
  每阶段只把 `status_replicas_available` 从 3 改到 1，待双方触发后再恢复到 3。
- `run.py` 从 [rule.yml.in](rule.yml.in) 生成两份原生 YAML。每份都由 Prometheus 加载，
  再由同名团队的普通账号通过夜莺的 `alert-rules/import-prom-rule` 接口导入。
  规则改编自[官网规则库](https://n9e.io/alert-rules/kubernetes.yml)和
  [kubernetes-mixin](https://github.com/kubernetes-monitoring/kubernetes-mixin)（Apache-2.0）。
  在三个指标上增加命名空间限定，保留 `changes(...[10m]) == 0`，快速版将 `for` 缩短为 15 秒。
- 脚本验证导入时规则已停用且未绑定通知，再由规则所有者绑定测试通知并启用。
  两个账号属于不同团队，在对应业务组有读写权限。交叉禁用另一组规则都必须返回 HTTP 403，
  且原规则仍启用。该检查只验证规则写权限，不验证共享指标库的租户隔离。

## 如何读日志

先看 [run1.txt](evidence/run1.txt) 和 [run2.txt](evidence/run2.txt)。两份均使用快速模式。
`evaluation` 行在阶段结束时打印，行首是打印时间。读取 `prom` 和 `n9e` 后各自的触发、恢复时间（UTC）。
Prometheus 来自每秒轮询规则 API 时首次观察到 firing 和 inactive 的 `lastEvaluation`，
夜莺来自历史事件的 `trigger_time` 和 `recover_time`，精度为秒。
`receipt` 后面紧跟的是本地接收器的实际收件时间。判定和收件分开核对。

| 阶段 | A 正式 | B 正式 | 测试通道 | 预期回执 |
| --- | --- | --- | --- | ---: |
| parallel | Alertmanager | Alertmanager | 夜莺 A、B | 8 |
| cutover | 夜莺 | Alertmanager | 夜莺 B | 6 |
| rollback | Alertmanager | Alertmanager | 夜莺 A、B | 8 |

每个有效目的地都应收到 firing、resolved 各一次。接收器逐条记录，没有去重。
切换时仅在 Alertmanager 静默以下标签组合，并检查 A、B 两条告警各自的静默状态。

```text
alertname=KubeDeploymentReplicasMismatch
cluster=lab
namespace=team-a
deployment=web
```

两个引擎始终保留规则。只有 A 的夜莺通知规则从测试改到正式，回退时解除静默并改回测试。
切换前等待健康判定，恢复后额外观察 10 秒，并在下一轮开始前检查有无迟到的回执。
一小时静默只用于本实验。长期接管须在静默到期前处理旧路由，避免重新双发。
这里验证的是健康状态下切换的三个有限窗口，不涵盖活动告警切换、网络失败或长时间重复通知。

## 排查

- 容器未就绪时，检查 Docker 引擎、镜像平台和临时目录的挂载权限。
- 没有判定记录时，检查每份规则的 `namespace`、采集任务名和数据源所属引擎。
- 若脚本报缺失、重复或通道不符，先按阶段、团队、来源和事件状态对照回执，不要只看总条数。

## Reproduce the cutover

Run `python3 run.py` in this directory with Python 3.9+ and Docker Compose v2+.
The lab runs real Prometheus, Alertmanager and Nightingale against synthetic Kubernetes metrics
on an internal network. It does not connect to Zabbix. Production and shadow are local HTTP paths.
The default hold is 15 seconds. Use `--full` for the original 15 minutes per incident.

Each team imports its own YAML and can edit only its own rule. The runner checks both denied writes,
then tests parallel evaluation, a team A cutover and rollback. Team B stays on Alertmanager.
Look for 8, 6 and 8 notifications including recoveries across both destinations.
The two timestamps after each engine name in an `evaluation` line are firing and recovery in UTC.
Each `receipt` records delivery separately. A passing run exits with status zero and prints the
PASS line above. Containers and volumes are removed on exit.
