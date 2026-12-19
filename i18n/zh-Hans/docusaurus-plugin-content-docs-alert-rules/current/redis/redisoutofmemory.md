---
title: "RedisOutOfMemory 告警：含义、常见原因与处置"
sidebar_label: "RedisOutOfMemory"
sidebar_position: 1
description: "Prometheus 告警 RedisOutOfMemory 是什么意思、常见原因有哪些、PromQL 规则怎么写、响了怎么处置，附可直接使用的规则 YAML。"
last_reviewed: 2026-10-13
custom_edit_url: https://github.com/n9e/n9e.github.io/blob/main/scripts/alert-rules/alerts.mjs
toc_max_heading_level: 2
mdx:
  format: md
---

配置了内存上限（`redis_memory_max_bytes > 0`）的 Redis 实例，已用内存占 `maxmemory` 的比例连续 1 分钟超过 85%（`redis_memory_used_bytes / redis_memory_max_bytes > 0.85`）。一旦触顶到 100%，在 `noeviction` 策略下所有写命令会直接报错 `OOM command not allowed`；在 LRU/LFU 淘汰策略下则会在每次写入时高频驱逐数据，导致缓存命中率跳水、尾延迟升高。

- **级别**：警告（`warning`）
- **持续**：1 分钟
- 属于 [Redis 告警规则](/alert-rules/redis)
- **下载与导入**：[`redis.yml`](pathname:///alert-rules/redis.yml)（全部 Redis Prometheus 规则）· [导入夜莺](/docs/data/integrations/import) · [夜莺 GitHub](https://github.com/ccfos/nightingale)

## 规则

```promql
redis_memory_max_bytes > 0 and (redis_memory_used_bytes / redis_memory_max_bytes) > 0.85
```

## 常见原因

- 新业务写入大量未设置过期时间（TTL）的 Key，把缓存实例当成了无上限持久化库。
- 存在体积失控的 BigKey（百万级元素的 Hash / Set / ZSet / List 或大体积 Value）。
- 主从全量同步重连、慢 Pub/Sub 订阅端或误开 `MONITOR`，导致复制输出缓冲区（Client Output Buffer）暴涨占满 `used_memory`。
- 缓存版本切换（更换 Key 前缀）或大促预热使新旧两份数据在过期窗口内同时驻留。

## 处置步骤

1. INFO memory 确认 used_memory_rss 与碎片率 mem_fragmentation_ratio，碎片高可开启 activedefrag；
1. 用 redis-cli --bigkeys / --memkeys 定位大 key 并拆分或补 TTL；
1. 检查是否有未设过期时间的 key 在持续堆积；
1. 确认 maxmemory-policy 后按需扩容内存或分片。

## 核查内存分项构成、淘汰策略与大 Key 分布

先通过 `INFO memory` 区分是业务数据集膨胀还是客户端/复制缓冲区占用（严禁在线上执行 `KEYS *`）：

```bash
redis-cli INFO memory | grep -E 'used_memory_human|used_memory_rss_human|used_memory_dataset_perc|maxmemory_human|maxmemory_policy|mem_fragmentation_ratio'
redis-cli INFO stats | grep -E 'evicted_keys'
redis-cli --memkeys
```

`--memkeys` 基于渐进式 `SCAN` 采样分析内存分布；在延迟极敏感的核心主库上，建议优先在从库执行大 Key 扫描。

## 补充说明

- 表达式开头的 `redis_memory_max_bytes > 0` 用于过滤未配置 `maxmemory`（值为 0）的实例。生产环境务必显式配置 `maxmemory`（通常预留机器/容器内存的 25%–30% 给主从复制缓冲与持久化 fork 写时复制），并同时开启主机级 `HostOutOfMemory` 告警。

## 用到的指标

- `redis_memory_max_bytes`（redis_exporter）
- `redis_memory_used_bytes`（redis_exporter）

## 相关告警

- [RedisRejectedConnections](/alert-rules/redis/redisrejectedconnections)

## Prometheus 规则 YAML

加到通过 `rule_files` 加载的规则文件里即可；也可以一次下载全部 Redis 规则：[`redis.yml`](pathname:///alert-rules/redis.yml)。

```yaml
- alert: RedisOutOfMemory
  expr: |-
    redis_memory_max_bytes > 0 and (redis_memory_used_bytes / redis_memory_max_bytes) > 0.85
  for: 1m
  labels:
    severity: warning
  annotations:
    runbook_url: "https://n9e.io/alert-rules/redis/redisoutofmemory"
```

整包 YAML 保留了原始告警名（`High Redis memory usage rate - exporter`）。按 `alertname` 路由时，请核对实际加载的文件中的名称。

**用夜莺**：这条规则内置在 [Redis 集成](/integrations/redis)模板里，[导入到业务组](/docs/data/integrations/import)后，夜莺发出的每条告警都会带上处置步骤。

## 来源与许可

处置步骤和其余规则来自夜莺的集成模板（[Redis](https://github.com/ccfos/nightingale/tree/main/integrations/Redis)，Apache-2.0），欢迎在那里提 PR 修正。
