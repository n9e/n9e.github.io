# RedisRejectedConnections 告警：含义、常见原因与处置

Prometheus 告警 RedisRejectedConnections 是什么意思、常见原因有哪些、PromQL 规则怎么写、响了怎么处置，附可直接使用的规则 YAML。

最后校对于 2026-12-19

[↓ 下载 redis.yml](https://n9e.io/zh/alert-rules/redis.yml)[导入夜莺业务组](https://n9e.io/zh/docs/data/integrations/import.md)[在线体验](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=alert-rules\&utm_content=zh%2Fredis%2Fredisrejectedconnections)

最近 5 分钟内 Redis 出现了拒绝客户端新建连接的情况（`rate(redis_rejected_connections_total[5m]) > 0`），原因是当前连接数触达了 `maxclients` 上限。此时客户端已建立连接却立即收到 `-ERR max number of clients reached` 并被断开，业务侧会直接报错。

* **级别**：警告（`warning`）
* **持续**：—
* 属于 [Redis 告警规则](https://n9e.io/zh/alert-rules/redis.md)
* **下载与导入**：[`redis.yml`](https://n9e.io/zh/alert-rules/redis.yml)（全部 Redis Prometheus 规则）· [导入夜莺](https://n9e.io/zh/docs/data/integrations/import.md) · [夜莺 GitHub](https://github.com/ccfos/nightingale)

## 规则[​](#规则 "规则的直接链接")

```
(rate(redis_rejected_connections_total[5m])) > 0
```

## 常见原因[​](#常见原因 "常见原因的直接链接")

* 业务代码或 Serverless 函数每次请求新建连接而未复用连接池，或在异常分支发生连接泄漏。
* 业务容器在流量高峰横向扩容（HPA 副本数翻倍），`单实例连接池大小 × Pod 副本数` 超过了 Redis 的 `maxclients`。
* Redis `timeout` 设为 `0`（不主动断开空闲连接），客户端退场或网络闪断留下的大量死连接长期占满槽位。
* 操作系统或 systemd 给 `redis-server` 进程配置的 `LimitNOFILE`（`ulimit -n`）过小，导致 Redis 启动时自动把实际生效的 `maxclients` 压低（例如被压到 `1024 - 32 = 992`）。

## 处置步骤[​](#处置步骤 "处置步骤的直接链接")

1. INFO clients 对比 connected\_clients 与 CONFIG GET maxclients；
2. 用 CLIENT LIST 按来源地址统计，定位连接泄漏的应用；
3. 应急执行 CONFIG SET maxclients <更大值>，同时确认系统 ulimit -n 足够；
4. 根因侧收敛应用连接池大小、开启连接复用。

## 核查实际生效的 maxclients 与来源客户端分布[​](#核查实际生效的-maxclients-与来源客户端分布 "核查实际��生效的 maxclients 与来源客户端分布的直接链接")

先对比 `connected_clients` 与实际生效的 `maxclients`（看是否被系统文件句柄数截断），再按来源 IP 统计是谁占满了连接：

```
redis-cli INFO clients

redis-cli CONFIG GET maxclients timeout

redis-cli CLIENT LIST | awk '{for(i=1;i<=NF;i++) if($i~/^addr=/) {sub(/addr=/,"",$i); sub(/:[0-9]+$/,"",$i); print $i}}' | sort | uniq -c | sort -rn | head -n 15
```

若 `CONFIG GET maxclients` 返回 `992` 或 `4064` 等异常偏小的值，执行 `cat /proc/$(pidof redis-server)/limits | grep "Max open files"` 检查进程句柄上限，调高 systemd 的 `LimitNOFILE`。

## 补充说明[​](#补充说明 "补充说明的直接链接")

* 应急止血时无需重启 Redis：若存在大量空闲死连接（`CLIENT LIST` 中 `idle=` 很大），可动态执行 `CONFIG SET timeout 300` 让服务端自动回收空闲连接，并在句柄允许范围内用 `CONFIG SET maxclients` 临时扩容。

## 用到的指标[​](#用到的指标 "用到的指标的直接链接")

* `redis_rejected_connections_total`（redis\_exporter）

## 相关告警[​](#相关告警 "相关告警的直接链接")

* [RedisOutOfMemory](https://n9e.io/zh/alert-rules/redis/redisoutofmemory.md)

## Prometheus 规则 YAML[​](#prometheus-规则-yaml "Prometheus 规则 YAML的直接链接")

加到通过 `rule_files` 加载的规则文件里即可；也可以一次下载全部 Redis 规则：[`redis.yml`](https://n9e.io/zh/alert-rules/redis.yml)。

```
- alert: RedisRejectedConnections

  expr: |-

    (rate(redis_rejected_connections_total[5m])) > 0

  labels:

    severity: warning

  annotations:

    runbook_url: "https://n9e.io/alert-rules/redis/redisrejectedconnections"
```

整包 YAML 保留了原始告警名（`Redis connection refused - exporter`）。按 `alertname` 路由时，请核对实际加载的文件中的名称。

**用夜莺**：这条规则内置在 [Redis 集成](https://n9e.io/zh/integrations/redis.md)模板里，[导入到业务组](https://n9e.io/zh/docs/data/integrations/import.md)后，夜莺发出的每条告警都会带上处置步骤。

## 来源与许可[​](#来源与许可 "来源与许可的直接链接")

处置步骤和其余规则来自夜莺的集成模板（[Redis](https://github.com/ccfos/nightingale/tree/main/integrations/Redis)，Apache-2.0），欢迎在那里提 PR 修正。
