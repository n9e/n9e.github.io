# MysqlSlowQueries 告警：含义、常见原因与处置

Prometheus 告警 MysqlSlowQueries 是什么意思、常见原因有哪些、PromQL 规则怎么写、响了怎么处置，附可直接使用的规则 YAML。

最后校对于 2026-12-25

[↓ 下载 mysql.yml](https://n9e.io/zh/alert-rules/mysql.yml)[导入夜莺业务组](https://n9e.io/zh/docs/data/integrations/import.md)[在线体验](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=alert-rules\&utm_content=zh%2Fmysql%2Fmysqlslowqueries)

MySQL 实例最近 5 分钟新增慢查询超过 10 条（`increase(mysql_global_status_slow_queries[5m]) > 10`），且持续 2 分钟。每当 SQL 执行耗时超过 `long_query_time`（或开启了记录未走索引查询）时该计数器就会累加；慢查询持续堆积往往是活跃线程暴涨、行锁阻塞乃至连接池打满的前兆。

* **级别**：警告（`warning`）
* **持续**：2 分钟
* 属于 [MySQL 告警规则](https://n9e.io/zh/alert-rules/mysql.md)
* **下载与导入**：[`mysql.yml`](https://n9e.io/zh/alert-rules/mysql.yml)（全部 MySQL Prometheus 规则）· [导入夜莺](https://n9e.io/zh/docs/data/integrations/import.md) · [夜莺 GitHub](https://github.com/ccfos/nightingale)

## 规则[​](#规则 "规则的直接链接")

```
increase(mysql_global_status_slow_queries[5m]) > 10
```

告警信息：`MySQL slow queries are piling up over the last 5 minutes`

## 常见原因[​](#常见原因 "常见原因的直接链接")

* 新上线功能漏建联合索引，或表数据量跨过临界点后优化器执行计划突变，退化为全表扫描。
* 长事务未提交或 DDL 引发元数据锁（`Waiting for table metadata lock`）/ 行锁等待，把原本几毫秒的正常 SQL 拖成慢查询。
* 底层磁盘 I/O 抖动或缓冲池命中率骤降，物理读延迟把整批查询耗时拉高。
* 实例开启了 `log_queries_not_using_indexes = ON`，导致极快的小表全扫也被计入 `Slow_queries`。

## 处置步骤[​](#处置步骤 "处置步骤的直接链接")

1. SHOW FULL PROCESSLIST 找当前长时间运行的 SQL，必要时 KILL \<id> 先止血；
2. 用 mysqldumpslow -s t -t 10 \<slow\_log> 或 pt-query-digest 定位 TOP 慢 SQL；
3. 对定位到的 SQL 执行 EXPLAIN 看执行计划，补索引或改写；
4. 若是 long\_query\_time 设置过低导致的噪音，调整该参数而不是忽略告警。

## 查看现场活跃会话与 Top 慢 SQL 指纹[​](#查看现场活跃会话��与-top-慢-sql-指纹 "查看现场活跃会话与 Top 慢 SQL 指纹的直接链接")

先看当前是否有长耗时 SQL 或锁等待阻塞现场，再按 SQL 指纹汇总总耗时与扫描行数最高的语句：

```
SHOW FULL PROCESSLIST;



SELECT DIGEST_TEXT, COUNT_STAR,

       ROUND(SUM_TIMER_WAIT / 1e12, 2) AS total_sec,

       ROUND(AVG_TIMER_WAIT / 1e12, 3) AS avg_sec,

       SUM_ROWS_EXAMINED

FROM performance_schema.events_statements_summary_by_digest

ORDER BY SUM_TIMER_WAIT DESC

LIMIT 10;
```

若 `SUM_ROWS_EXAMINED`（扫描行数）远大于返回行数，优先用 `EXPLAIN` 补索引；若 `SHOW FULL PROCESSLIST` 中大量会话卡在锁等待，优先查出阻塞源事务处理。

## 补充说明[​](#补充说明 "补充说明的直接链接")

* 启用前建议核对实例的 `long_query_time`（MySQL 默认 10 秒，生产常调为 0.5s 或 1s），按你的慢日志口径相应微调规则中的 `> 10` 阈值。

## 用到的指标[​](#用到的指标 "用到的指标的直接链接")

* `mysql_global_status_slow_queries`（mysqld\_exporter）

## 相关告警[​](#相关告警 "相关告警的直接链接")

* [MysqlDown](https://n9e.io/zh/alert-rules/mysql/mysqldown.md)
* [MysqlSlaveReplicationLag](https://n9e.io/zh/alert-rules/mysql/mysqlslavereplicationlag.md)

## Prometheus 规则 YAML[​](#prometheus-规则-yaml "Prometheus 规则 YAML的直接链接")

加到通过 `rule_files` 加载的规则文件里即可；也可以一次下载全部 MySQL 规则：[`mysql.yml`](https://n9e.io/zh/alert-rules/mysql.yml)。

```
- alert: MysqlSlowQueries

  expr: |-

    increase(mysql_global_status_slow_queries[5m]) > 10

  for: 2m

  labels:

    severity: warning

  annotations:

    summary: "MySQL slow queries are piling up over the last 5 minutes"

    runbook_url: "https://n9e.io/alert-rules/mysql/mysqlslowqueries"
```

整包 YAML 保留了原始告警名（`MySQL slow queries are piling up`）。按 `alertname` 路由时，请核对实际加载的文件中的名称。

**用夜莺**：这条规则内置在 [MySQL 集成](https://n9e.io/zh/integrations/mysql.md)模板里，[导入到业务组](https://n9e.io/zh/docs/data/integrations/import.md)后，夜莺发出的每条告警都会带上处置步骤。

## 来源与许可[​](#来源与许可 "来源与许可的直接链接")

处置步骤和其余规则来自夜莺的集成模板（[MySQL](https://github.com/ccfos/nightingale/tree/main/integrations/MySQL)，Apache-2.0），欢迎在那里提 PR 修正。
