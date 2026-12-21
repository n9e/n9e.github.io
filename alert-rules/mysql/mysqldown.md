# MysqlDown alert: what it means and how to fix it

What the MysqlDown Prometheus alert means, common causes, PromQL rule, runbook steps to fix it and ready-to-use YAML.

Last reviewed 2026-12-21

[↓ Download mysql.yml](https://n9e.io/alert-rules/mysql.yml)[Import in Nightingale](https://n9e.io/docs/data/integrations/import.md)[Try live demo](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=alert-rules\&utm_content=en%2Fmysql%2Fmysqldown)

`mysqld_exporter` is reachable by Prometheus, but its own ping/query to the target MySQL instance failed (`mysql_up == 0`). That means either the `mysqld` server process has crashed or stopped, the MySQL port/socket is unreachable from the exporter, or the database cannot accept new connections (for example `Too many connections` or expired exporter credentials).

* **Severity**: Critical (`critical`)
* **Fires after**: —
* Part of the [MySQL alert rules](https://n9e.io/alert-rules/mysql.md)
* **Download & import**: [`mysql.yml`](https://n9e.io/alert-rules/mysql.yml) (all MySQL rules in Prometheus YAML) · [Import in Nightingale](https://n9e.io/docs/data/integrations/import.md) · [Nightingale on GitHub](https://github.com/ccfos/nightingale)

## The rule[​](#the-rule "Direct link to The rule")

```
mysql_up == 0
```

## Common causes[​](#common-causes "Direct link to Common causes")

* `mysqld` crashed (assertion failure, corrupted page) or was killed by the Linux OOM killer because `innodb_buffer_pool_size` + connection buffers exceeded host/container RAM.
* All client slots are exhausted (`max_connections` reached), preventing even `mysqld_exporter` from opening a session unless it connects via MySQL 8.0+ `admin_port`.
* Disk space on `datadir`, `tmpdir` or the binlog partition hit 100% (`ENOSPC`), freezing or aborting `mysqld`.
* The monitoring user credentials expired, lost privileges, or hit `max_user_connections` / host-block limits (`Host is blocked because of many connection errors`).
* Network ACLs, security groups or TLS certificate changes broke connectivity between `mysqld_exporter` and a remote RDS / MySQL endpoint.

## How to fix it[​](#how-to-fix-it "Direct link to How to fix it")

1. Log in to the host and run systemctl status mysqld or docker ps to confirm the process is alive;
2. If it is alive, connect by hand with mysql -h\<host> -P\<port> -u\<user> -p to tell a hung instance apart from a network or account problem;
3. If it is not running, read the tail of the error log to identify the cause (OOM, full disk, corrupted data files) before starting it — do not blindly restart;
4. If replication is in use, immediately assess whether to fail over, and confirm the application has taken this node out of rotation.

## Distinguish a dead mysqld from exporter connection failure[​](#distinguish-a-dead-mysqld-from-exporter-connection-failure "Direct link to Distinguish a dead mysqld from exporter connection failure")

First confirm whether `mysqld_exporter` itself is logging a connection error (such as `Too many connections` vs `connection refused`):

```
journalctl -u mysqld_exporter -n 30 --no-pager

systemctl status mysqld || systemctl status mysql

dmesg -T | grep -iE 'oom|killed process.*mysqld' | tail -n 10

df -h
```

If `mysqld` is down, read the last 100 lines of the MySQL `log_error` file before restarting so you know whether crash recovery or full disk must be cleared first.

## Notes[​](#notes "Direct link to Notes")

* If `mysqld_exporter` itself crashes or becomes unreachable from Prometheus, `mysql_up` disappears rather than turning `0` — pair `MysqlDown` (`mysql_up == 0`) with a scrape-target `up{job=~".*mysql.*"} == 0` rule so neither failure mode goes unnoticed.

## Metrics it uses[​](#metrics-it-uses "Direct link to Metrics it uses")

* `mysql_up` (mysqld\_exporter)

## Related alerts[​](#related-alerts "Direct link to Related alerts")

* [MysqlSlaveReplicationLag](https://n9e.io/alert-rules/mysql/mysqlslavereplicationlag.md)
* [MysqlSlowQueries](https://n9e.io/alert-rules/mysql/mysqlslowqueries.md): MySQL slow queries are piling up over the last 5 minutes

## Prometheus rule YAML[​](#prometheus-rule-yaml "Direct link to Prometheus rule YAML")

Add this to a rules file loaded through `rule_files`, or download every MySQL rule at once as [`mysql.yml`](https://n9e.io/alert-rules/mysql.yml).

```
- alert: MysqlDown

  expr: |-

    mysql_up == 0

  labels:

    severity: critical

  annotations:

    runbook_url: "https://n9e.io/alert-rules/mysql/mysqldown"
```

The full YAML file keeps the original alert names (`The MySQL instance is down`). If you route by `alertname`, check the name in the file you load.

**With Nightingale**: this rule ships in the [MySQL integration](https://n9e.io/integrations/mysql.md) template; [import it into a business group](https://n9e.io/docs/data/integrations/import.md) and Nightingale attaches the runbook to every alert it sends.

## Sources and license[​](#sources-and-license "Direct link to Sources and license")

The runbook steps and the remaining rules come from Nightingale's integration templates ([MySQL](https://github.com/ccfos/nightingale/tree/main/integrations/MySQL), Apache-2.0). Corrections are welcome as pull requests there.
