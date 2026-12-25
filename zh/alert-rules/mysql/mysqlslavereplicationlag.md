# MysqlSlaveReplicationLag 告警：含义、常见原因与处置

Prometheus 告警 MysqlSlaveReplicationLag 是什么意思、常见原因有哪些、PromQL 规则怎么写、响了怎么处置，附可直接使用的规则 YAML。

最后校对于 2026-12-25

[↓ 下载 mysql.yml](https://n9e.io/zh/alert-rules/mysql.yml)[导入夜莺业务组](https://n9e.io/zh/docs/data/integrations/import.md)[在线体验](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=alert-rules\&utm_content=zh%2Fmysql%2Fmysqlslavereplicationlag)

MySQL 从库（`mysql_slave_status_master_server_id > 0`）在扣除人为设置的延迟复制时间后，主从复制延迟连续 1 分钟超过 30 秒（`mysql_slave_status_seconds_behind_master - mysql_slave_status_sql_delay > 30`）。期间路由到该从库的读请求会读到旧数据，且主库故障时的主从切换 RTO 与数据一致性风险显著上升。

* **级别**：紧急（`critical`）
* **持续**：1 分钟
* 属于 [MySQL 告警规则](https://n9e.io/zh/alert-rules/mysql.md)
* **下载与导入**：[`mysql.yml`](https://n9e.io/zh/alert-rules/mysql.yml)（全部 MySQL Prometheus 规则）· [导入夜莺](https://n9e.io/zh/docs/data/integrations/import.md) · [夜莺 GitHub](https://github.com/ccfos/nightingale)

## 规则[​](#规则 "规则的直接链接")

```
mysql_slave_status_master_server_id > 0 and ON (instance) (mysql_slave_status_seconds_behind_master - mysql_slave_status_sql_delay) > 30
```

## 常见原因[​](#常见原因 "常见原因的直接链接")

* 主库执行了大事务（未分批的大表 `DELETE` / `UPDATE` 或非 Online DDL），binlog 在从库回放耗时数分钟。
* 从库未开启多线程并行复制（`replica_parallel_workers` / `slave_parallel_workers` 仍为 0 或过小），单线程追不上主库高并发写入。
* `ROW` 格式 binlog 下某张被频繁更新/删除的表缺少主键或唯一索引，导致从库每回放一行都要做一次全表扫描。
* 从库机器规格偏小、磁盘 IOPS 打满，或从库上正在跑慢报表查询阻塞了回放线程。
* 跨机房主从链路带宽受限，IO 线程拉取大体积 binlog 滞后。

## 处置步骤[​](#处置步骤 "处置步骤的直接链接")

1. SHOW SLAVE STATUS\G 看 Seconds\_Behind\_Master 与 SQL 线程当前正在执行的事件；
2. 到主库用 SHOW PROCESSLIST 找是否有大事务或批量 DML 正在灌数据；
3. 从库若是单线程回放，开启并行复制（slave\_parallel\_workers / slave\_parallel\_type=LOGICAL\_CLOCK）；
4. 延迟持续扩大时先把读流量切回主库或其他从库。

## 判断是 IO 拉取慢还是 SQL 回放慢[​](#判断是-io-拉取慢还是-sql-回放慢 "判断是 IO 拉取慢还是 SQL 回放慢的直接链接")

登录告警从库，检查复制状态与当前回放线程卡在哪条事件或表上：

```
SHOW REPLICA STATUS\G

-- （MySQL 5.7 或旧版使用 SHOW SLAVE STATUS\G）

SHOW FULL PROCESSLIST;
```

对比 `Read_Master_Log_Pos` 与 `Exec_Master_Log_Pos` 是否拉开差距，并在 `SHOW FULL PROCESSLIST` 中查看 SQL Worker 线程的 `State` 与耗时（无主键表回放常见长时间停在 `Executing event` / `System lock`）。

## 补充说明[​](#补充说明 "补充说明的直接链接")

* 表达式减去了 `mysql_slave_status_sql_delay`，因此故意设置了 `MASTER_DELAY`（如防误删延迟 1 小时）的灾备从库不会误报，只有超出约定延迟 30 秒以上才会告警。
* 一旦 IO 线程或 SQL 线程彻底报错停止（`No`），MySQL 的 `Seconds_Behind_Master` 会变成 `NULL`，因此务必同时启用 `MysqlSlaveIoThreadNotRunning` 与 `MysqlSlaveSqlThreadNotRunning` 两条规则。

## 用到的指标[​](#用到的指标 "用到的指标的直接链接")

* `mysql_slave_status_master_server_id`（mysqld\_exporter）
* `ON`
* `instance`
* `mysql_slave_status_seconds_behind_master`（mysqld\_exporter）
* `mysql_slave_status_sql_delay`（mysqld\_exporter）

## 相关告警[​](#相关告警 "相关告警的直接链接")

* [MysqlDown](https://n9e.io/zh/alert-rules/mysql/mysqldown.md)
* [MysqlSlowQueries](https://n9e.io/zh/alert-rules/mysql/mysqlslowqueries.md)：MySQL slow queries are piling up over the last 5 minutes

## Prometheus 规则 YAML[​](#prometheus-规则-yaml "Prometheus 规则 YAML的直接链接")

加到通过 `rule_files` 加载的规则文件里即可；也可以一次下载全部 MySQL 规则：[`mysql.yml`](https://n9e.io/zh/alert-rules/mysql.yml)。

```
- alert: MysqlSlaveReplicationLag

  expr: |-

    mysql_slave_status_master_server_id > 0 and ON (instance) (mysql_slave_status_seconds_behind_master - mysql_slave_status_sql_delay) > 30

  for: 1m

  labels:

    severity: critical

  annotations:

    runbook_url: "https://n9e.io/alert-rules/mysql/mysqlslavereplicationlag"
```

整包 YAML 保留了原始告警名（`MysqlSlaveReplicationLag - exporter`）。按 `alertname` 路由时，请核对实际加载的文件中的名称。

**用夜莺**：这条规则内置在 [MySQL 集成](https://n9e.io/zh/integrations/mysql.md)模板里，[导入到业务组](https://n9e.io/zh/docs/data/integrations/import.md)后，夜莺发出的每条告警都会带上处置步骤。

## 来源与许可[​](#来源与许可 "来源与许可的直接链接")

处置步骤和其余规则来自夜莺的集成模板（[MySQL](https://github.com/ccfos/nightingale/tree/main/integrations/MySQL)，Apache-2.0），欢迎在那里提 PR 修正。
