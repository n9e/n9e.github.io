---
title: "MysqlSlowQueries alert: what it means and how to fix it"
sidebar_label: "MysqlSlowQueries"
sidebar_position: 1
description: "What the MysqlSlowQueries Prometheus alert means, common causes, PromQL rule, runbook steps to fix it and ready-to-use YAML."
last_reviewed: 2026-10-13
custom_edit_url: https://github.com/n9e/n9e.github.io/blob/main/scripts/alert-rules/alerts.mjs
toc_max_heading_level: 2
mdx:
  format: md
---

MySQL recorded more than 10 slow queries over a 5-minute window (`increase(mysql_global_status_slow_queries[5m]) > 10`) for 2 minutes in a row. A query increments `Slow_queries` whenever its execution time exceeds `long_query_time` (or when `log_queries_not_using_indexes` is enabled). Sustained growth usually precedes thread-pool saturation, lock contention and connection exhaustion.

- **Severity**: Warning (`warning`)
- **Fires after**: 2m
- Part of the [MySQL alert rules](/alert-rules/mysql)
- **Download & import**: [`mysql.yml`](pathname:///alert-rules/mysql.yml) (all MySQL rules in Prometheus YAML) · [Import in Nightingale](/docs/data/integrations/import) · [Nightingale on GitHub](https://github.com/ccfos/nightingale)

## The rule

```promql
increase(mysql_global_status_slow_queries[5m]) > 10
```

Alert message: `MySQL slow queries are piling up over the last 5 minutes`

## Common causes

- A recent deployment introduced a query missing a composite index, or data growth pushed an existing query over a plan flip into a full table/index scan.
- Row-lock or metadata-lock contention (`Waiting for table metadata lock` during DDL or long uncommitted transactions) made normally fast queries wait past `long_query_time`.
- Buffer pool thrashing or disk I/O latency spikes slowed down physical page reads across many queries at once.
- `log_queries_not_using_indexes = ON` is enabled in MySQL, causing fast small-table scans to count toward `Slow_queries`.

## How to fix it

1. Run SHOW FULL PROCESSLIST to find long-running SQL and KILL \<id> to stop the bleeding if needed;
1. Use mysqldumpslow -s t -t 10 \<slow_log> or pt-query-digest to find the top slow queries;
1. Run EXPLAIN on the queries you found to inspect the plan, then add indexes or rewrite them;
1. If the noise comes from long_query_time being set too low, tune that parameter instead of ignoring the alert.

## Group active and recent slow SQL fingerprints

Check currently blocked or long-running sessions first, then aggregate top slow query fingerprints from `performance_schema`:

```sql
SHOW FULL PROCESSLIST;

SELECT DIGEST_TEXT, COUNT_STAR,
       ROUND(SUM_TIMER_WAIT / 1e12, 2) AS total_sec,
       ROUND(AVG_TIMER_WAIT / 1e12, 3) AS avg_sec,
       SUM_ROWS_EXAMINED
FROM performance_schema.events_statements_summary_by_digest
ORDER BY SUM_TIMER_WAIT DESC
LIMIT 10;
```

Look for high `SUM_ROWS_EXAMINED` relative to rows returned (missing index) versus many sessions stuck in `Waiting for ... lock` in `SHOW FULL PROCESSLIST` (lock blocker).

## Notes

- Verify `SHOW GLOBAL VARIABLES LIKE 'long_query_time'`: the MySQL default is `10` seconds, whereas many production teams tune it to `0.5` or `1` second — adjust the `> 10` threshold in the rule to match your `long_query_time` setting.

## Metrics it uses

- `mysql_global_status_slow_queries` (mysqld_exporter)

## Related alerts

- [MysqlDown](/alert-rules/mysql/mysqldown)
- [MysqlSlaveReplicationLag](/alert-rules/mysql/mysqlslavereplicationlag)

## Prometheus rule YAML

Add this to a rules file loaded through `rule_files`, or download every MySQL rule at once as [`mysql.yml`](pathname:///alert-rules/mysql.yml).

```yaml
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

The full YAML file keeps the original alert names (`MySQL slow queries are piling up`). If you route by `alertname`, check the name in the file you load.

**With Nightingale**: this rule ships in the [MySQL integration](/integrations/mysql) template; [import it into a business group](/docs/data/integrations/import) and Nightingale attaches the runbook to every alert it sends.

## Sources and license

The runbook steps and the remaining rules come from Nightingale's integration templates ([MySQL](https://github.com/ccfos/nightingale/tree/main/integrations/MySQL), Apache-2.0). Corrections are welcome as pull requests there.
