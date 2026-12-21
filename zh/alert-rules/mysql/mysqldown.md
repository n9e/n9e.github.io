# MysqlDown 告警：含义、常见原因与处置

Prometheus 告警 MysqlDown 是什么意思、常见原因有哪些、PromQL 规则怎么写、响了怎么处置，附可直接使用的规则 YAML。

最后校对于 2026-12-21

[↓ 下载 mysql.yml](https://n9e.io/zh/alert-rules/mysql.yml)[导入夜莺业务组](https://n9e.io/zh/docs/data/integrations/import.md)[在线体验](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=alert-rules\&utm_content=zh%2Fmysql%2Fmysqldown)

Prometheus 能正常抓取 `mysqld_exporter`，但 exporter 连接目标 MySQL 实例失败（`mysql_up == 0`）。这意味着要么 `mysqld` 数据库进程已停机/崩溃，要么网络与 Socket 不通，要么实例连接池彻底耗尽连监控探活账号都无法建连。

* **级别**：紧急（`critical`）
* **持续**：—
* 属于 [MySQL 告警规则](https://n9e.io/zh/alert-rules/mysql.md)
* **下载与导入**：[`mysql.yml`](https://n9e.io/zh/alert-rules/mysql.yml)（全部 MySQL Prometheus 规则）· [导入夜莺](https://n9e.io/zh/docs/data/integrations/import.md) · [夜莺 GitHub](https://github.com/ccfos/nightingale)

## 规则[​](#规则 "规则的直接链接")

```
mysql_up == 0
```

## 常见原因[​](#常见原因 "常见原因的直接链接")

* `mysqld` 因 `innodb_buffer_pool_size` + 连接线程内存超出宿主机/容器上限被内核 OOM Killer 强杀，或触发内部断言崩溃。
* 业务连接打满 `max_connections`（报 `Too many connections`），未走独立 `admin_port` 的 exporter 同样进不去，导致 `mysql_up` 跌为 0。
* `datadir`、`tmpdir` 或 `binlog` 所在磁盘写满（`ENOSPC`），导致实例挂起或异常退出。
* exporter 使用的监控账号密码过期、权限被回收，或触发 `Host is blocked because of many connection errors`。
* 监控远端 RDS / 云数据库时，白名单、安全组或 TLS 证书变更阻断了 exporter 访问。

## 处置步骤[​](#处置步骤 "处置步骤的直接链接")

1. 登录主机用 systemctl status mysqld 或 docker ps 确认进程是否存活；
2. 进程存活则用 mysql -h\<host> -P\<port> -u\<user> -p 手工连一次，区分是实例夯住还是网络/账号问题；
3. 进程不在则先看 error log 尾部定位崩溃原因（OOM、磁盘满、数据文件损坏）再拉起，不要盲目重启；
4. 有主从的立即评估是否需要切主，并确认应用已摘除该节点。

## 区分数据库真宕机与连接满/鉴权报错[​](#区分数据库真宕机与连接满鉴权报错 "区分数据库真宕机与连接满/鉴权报错的直接链接")

先看 `mysqld_exporter` 自身日志里的具体报错（一眼就能区分 `connection refused`、`Too many connections` 与密码错误），再查数据库进程和宿主机资源：

```
journalctl -u mysqld_exporter -n 30 --no-pager

systemctl status mysqld || systemctl status mysql

dmesg -T | grep -iE 'oom|killed process.*mysqld' | tail -n 10

df -h
```

若确认 `mysqld` 进程已退出，拉起前务必先看 MySQL 错误日志（`log_error`）末尾 100 行和磁盘空间，避免在磁盘 100% 满的情况下反复重启失败。

## 补充说明[​](#补充说明 "补充说明的直接链接")

* 注意：如果 `mysqld_exporter` 进程本身挂掉，`mysql_up` 指标会直接断流（没有样本）而不是等于 `0`。生产中应同时保留采集目标存活告警 `up{job=~".*mysql.*"} == 0` 与本规则互补。

## 用到的指标[​](#用到的指标 "用到的指标的直接链接")

* `mysql_up`（mysqld\_exporter）

## 相关告警[​](#相关告警 "相关告警的直接链接")

* [MysqlSlaveReplicationLag](https://n9e.io/zh/alert-rules/mysql/mysqlslavereplicationlag.md)
* [MysqlSlowQueries](https://n9e.io/zh/alert-rules/mysql/mysqlslowqueries.md)：MySQL slow queries are piling up over the last 5 minutes

## Prometheus 规则 YAML[​](#prometheus-规则-yaml "Prometheus 规则 YAML的直接链接")

加到通过 `rule_files` 加载的规则文件里即可；也可以一次下载全部 MySQL 规则：[`mysql.yml`](https://n9e.io/zh/alert-rules/mysql.yml)。

```
- alert: MysqlDown

  expr: |-

    mysql_up == 0

  labels:

    severity: critical

  annotations:

    runbook_url: "https://n9e.io/alert-rules/mysql/mysqldown"
```

整包 YAML 保留了原始告警名（`The MySQL instance is down`）。按 `alertname` 路由时，请核对实际加载的文件中的名称。

**用夜莺**：这条规则内置在 [MySQL 集成](https://n9e.io/zh/integrations/mysql.md)模板里，[导入到业务组](https://n9e.io/zh/docs/data/integrations/import.md)后，夜莺发出的每条告警都会带上处置步骤。

## 来源与许可[​](#来源与许可 "来源与许可的直接链接")

处置步骤和其余规则来自夜莺的集成模板（[MySQL](https://github.com/ccfos/nightingale/tree/main/integrations/MySQL)，Apache-2.0），欢迎在那里提 PR 修正。
