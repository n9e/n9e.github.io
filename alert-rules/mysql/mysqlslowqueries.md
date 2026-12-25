# MysqlSlowQueries alert: what it means and how to fix it

What the MysqlSlowQueries Prometheus alert means, common causes, PromQL rule, runbook steps to fix it and ready-to-use YAML.

Last reviewed 2026-12-25

[↓ Download mysql.yml](https://n9e.io/alert-rules/mysql.yml)[Import in Nightingale](https://n9e.io/docs/data/integrations/import.md)[Try live demo](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=alert-rules\&utm_content=en%2Fmysql%2Fmysqlslowqueries)

MySQL recorded more than 10 slow queries over a 5-minute window (`increase(mysql_global_status_slow_queries[5m]) > 10`) for 2 minutes in a row. A query increments `Slow_queries` whenever its execution time exceeds `long_query_time` (or when `log_queries_not_using_indexes` is enabled). Sustained growth usually precedes thread-pool saturation, lock contention and connection exhaustion.

* **Severity**: Warning (`warning`)
* **Fires after**: 2m
* Part of the [MySQL alert rules](https://n9e.io/alert-rules/mysql.md)
* **Download & import**: [`mysql.yml`](https://n9e.io/alert-rules/mysql.yml) (all MySQL rules in Prometheus YAML) · [Import in Nightingale](https://n9e.io/docs/data/integrations/import.md) · [Nightingale on GitHub](https://github.com/ccfos/nightingale)

## The rule[​](#the-rule "Direct link to The rule")

```
increase(mysql_global_status_slow_queries[5m]) > 10
```

Alert message: `MySQL slow queries are piling up over the last 5 minutes`

## Common causes[​](#common-causes "Direct link to Common causes")

* A recent deployment introduced a query missing a composite index, or data growth pushed an existing query over a plan flip into a full table/index scan.
* Row-lock or metadata-lock contention (`Waiting for table metadata lock` during DDL or long uncommitted transactions) made normally fast queries wait past `long_query_time`.
* Buffer pool thrashing or disk I/O latency spikes slowed down physical page reads across many queries at once.
* `log_queries_not_using_indexes = ON` is enabled in MySQL, causing fast small-table scans to count toward `Slow_queries`.

## How to fix it[​](#how-to-fix-it "Direct link to How to fix it")

1. Run SHOW FULL PROCESSLIST to find long-running SQL and KILL \<id> to stop the bleeding if needed;
2. Use mysqldumpslow -s t -t 10 \<slow\_log> or pt-query-digest to find the top slow queries;
3. Run EXPLAIN on the queries you found to inspect the plan, then add indexes or rewrite them;
4. If the noise comes from long\_query\_time being set too low, tune that parameter instead of ignoring the alert.

## Group active and recent slow SQL fingerprints[​](#group-active-and-recent-slow-sql-fingerprints "Direct link to Group active and recent slow SQL fingerprints")

Check currently blocked or long-running sessions first, then aggregate top slow query fingerprints from `performance_schema`:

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

Look for high `SUM_ROWS_EXAMINED` relative to rows returned (missing index) versus many sessions stuck in `Waiting for ... lock` in `SHOW FULL PROCESSLIST` (lock blocker).

## Notes[​](#notes "Direct link to Notes")

* Verify `SHOW GLOBAL VARIABLES LIKE 'long_query_time'`: the MySQL default is `10` seconds, whereas many production teams tune it to `0.5` or `1` second — adjust the `> 10` threshold in the rule to match your `long_query_time` setting.

## Metrics it uses[​](#metrics-it-uses "Direct link to Metrics it uses")

* `mysql_global_status_slow_queries` (mysqld\_exporter)

## Related alerts[​](#related-alerts "Direct link to Related alerts")

* [MysqlDown](https://n9e.io/alert-rules/mysql/mysqldown.md)
* [MysqlSlaveReplicationLag](https://n9e.io/alert-rules/mysql/mysqlslavereplicationlag.md)

## Prometheus rule YAML[​](#prometheus-rule-yaml "Direct link to Prometheus rule YAML")

Add this to a rules file loaded through `rule_files`, or download every MySQL rule at once as [`mysql.yml`](https://n9e.io/alert-rules/mysql.yml).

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

The full YAML file keeps the original alert names (`MySQL slow queries are piling up`). If you route by `alertname`, check the name in the file you load.

**With Nightingale**: this rule ships in the [MySQL integration](https://n9e.io/integrations/mysql.md) template; [import it into a business group](https://n9e.io/docs/data/integrations/import.md) and Nightingale attaches the runbook to every alert it sends.

## Sources and license[​](#sources-and-license "Direct link to Sources and license")

The runbook steps and the remaining rules come from Nightingale's integration templates ([MySQL](https://github.com/ccfos/nightingale/tree/main/integrations/MySQL), Apache-2.0). Corrections are welcome as pull requests there.
