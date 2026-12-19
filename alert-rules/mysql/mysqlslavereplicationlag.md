# MysqlSlaveReplicationLag alert: what it means and how to fix it

What the MysqlSlaveReplicationLag Prometheus alert means, common causes, PromQL rule, runbook steps to fix it and ready-to-use YAML.

Last reviewed 2026-12-19

[↓ Download mysql.yml](https://n9e.io/alert-rules/mysql.yml)[Import in Nightingale](https://n9e.io/docs/data/integrations/import.md)[Try live demo](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=alert-rules\&utm_content=en%2Fmysql%2Fmysqlslavereplicationlag)

A MySQL replica (`mysql_slave_status_master_server_id > 0`) is more than 30 seconds behind its primary after subtracting any intentional delayed-replication window (`mysql_slave_status_seconds_behind_master - mysql_slave_status_sql_delay > 30`) for at least 1 minute. Read traffic routed to this replica sees stale data, and failover readiness is degraded until the replica catches up.

* **Severity**: Critical (`critical`)
* **Fires after**: 1m
* Part of the [MySQL alert rules](https://n9e.io/alert-rules/mysql.md)
* **Download & import**: [`mysql.yml`](https://n9e.io/alert-rules/mysql.yml) (all MySQL rules in Prometheus YAML) · [Import in Nightingale](https://n9e.io/docs/data/integrations/import.md) · [Nightingale on GitHub](https://github.com/ccfos/nightingale)

## The rule[​](#the-rule "Direct link to The rule")

```
mysql_slave_status_master_server_id > 0 and ON (instance) (mysql_slave_status_seconds_behind_master - mysql_slave_status_sql_delay) > 30
```

## Common causes[​](#common-causes "Direct link to Common causes")

* A single large transaction on the primary (`ALTER TABLE`, bulk `DELETE`/`UPDATE` without batching) took minutes and is replaying serially on the replica.
* Single-threaded SQL replay (`replica_parallel_workers = 0` or `1`) cannot keep up with highly concurrent primary writes.
* A table on the primary lacks a primary key or unique index under `ROW`-format binlog, forcing the replica SQL thread to do a full table scan for every updated/deleted row.
* Replica disk I/O saturation, heavy analytical reporting queries holding locks on the replica, or insufficient `innodb_buffer_pool_size` on a smaller replica host.
* Network bandwidth throttling between primary and replica slowed the IO thread fetching bulky row binlogs.

## How to fix it[​](#how-to-fix-it "Direct link to How to fix it")

1. Run SHOW SLAVE STATUS\G and read Seconds\_Behind\_Master together with the event the SQL thread is currently applying;
2. On the primary, run SHOW PROCESSLIST to check for a large transaction or a bulk DML loading data;
3. If the replica applies single-threaded, enable parallel replication (slave\_parallel\_workers / slave\_parallel\_type=LOGICAL\_CLOCK);
4. If the lag keeps growing, move read traffic back to the primary or to another replica.

## Inspect replica thread state and current binlog event[​](#inspect-replica-thread-state-and-current-binlog-event "Direct link to Inspect replica thread state and current binlog event")

Log in to the lagging replica and check whether the IO thread is behind in fetching binlogs or the SQL workers are slow applying them:

```
SHOW REPLICA STATUS\G

-- (On MySQL 5.7 / older 8.0: SHOW SLAVE STATUS\G)

SHOW FULL PROCESSLIST;
```

Compare `Master_Log_File` / `Read_Master_Log_Pos` against `Relay_Master_Log_File` / `Exec_Master_Log_Pos`, and inspect `State` on the SQL worker threads in `SHOW FULL PROCESSLIST` (for example `System lock` or `Executing event` on a table missing an index).

## Notes[​](#notes "Direct link to Notes")

* Subtracting `mysql_slave_status_sql_delay` ensures an intentionally delayed disaster-recovery replica (configured via `MASTER_DELAY = 3600`) only alerts when it falls >30s behind its scheduled delay.
* If the IO or SQL thread stops completely (`Slave_IO_Running: No` or `Slave_SQL_Running: No`), MySQL reports `Seconds_Behind_Master` as `NULL`, so pair this rule with `MysqlSlaveIoThreadNotRunning` and `MysqlSlaveSqlThreadNotRunning`.

## Metrics it uses[​](#metrics-it-uses "Direct link to Metrics it uses")

* `mysql_slave_status_master_server_id` (mysqld\_exporter)
* `ON`
* `instance`
* `mysql_slave_status_seconds_behind_master` (mysqld\_exporter)
* `mysql_slave_status_sql_delay` (mysqld\_exporter)

## Related alerts[​](#related-alerts "Direct link to Related alerts")

* [MysqlDown](https://n9e.io/alert-rules/mysql/mysqldown.md)
* [MysqlSlowQueries](https://n9e.io/alert-rules/mysql/mysqlslowqueries.md): MySQL slow queries are piling up over the last 5 minutes

## Prometheus rule YAML[​](#prometheus-rule-yaml "Direct link to Prometheus rule YAML")

Add this to a rules file loaded through `rule_files`, or download every MySQL rule at once as [`mysql.yml`](https://n9e.io/alert-rules/mysql.yml).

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

The full YAML file keeps the original alert names (`MysqlSlaveReplicationLag - exporter`). If you route by `alertname`, check the name in the file you load.

**With Nightingale**: this rule ships in the [MySQL integration](https://n9e.io/integrations/mysql.md) template; [import it into a business group](https://n9e.io/docs/data/integrations/import.md) and Nightingale attaches the runbook to every alert it sends.

## Sources and license[​](#sources-and-license "Direct link to Sources and license")

The runbook steps and the remaining rules come from Nightingale's integration templates ([MySQL](https://github.com/ccfos/nightingale/tree/main/integrations/MySQL), Apache-2.0). Corrections are welcome as pull requests there.
