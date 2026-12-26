# One alert rule across two Prometheus servers

Run `python3 run.py` here with Python 3.9+ and Docker Compose v2+. The first run pulls three public images. Allow about three minutes after the pull. Output goes to standard output. Use `python3 run.py > my-run.txt` for a copy. The runner creates a unique Compose project and tears down that project's containers, internal network and volumes on exit. There are no published ports or external notification destinations.

- `east.yml` and `west.yml` are scrape configurations for independent Prometheus 2.54.1 instances. The two endpoints represent separate clusters. The inputs are synthetic, not live Kubernetes workloads.
- `fixture.py` exposes the desired and available replica counts for two namespaces on each endpoint. Each server adds its own cluster label. The same fixture records HTTP notifications, without deduplication.
- `configure.py` creates ordinary payments and inventory accounts with separate business groups inside the disposable Nightingale 9.4.1 container. No production credentials are needed. Never point this lab at an existing instance.
- `experiment.py` imports [rule.yml](rule.yml) into the payments group through the normal HTTP API. One exact-match selector contains both data source IDs. The inventory user's attempted update must fail with HTTP 403. Group membership limits rule edits. A label matcher limits the query to the payments namespace.
- The central Nightingale evaluator queries both Prometheus servers. The lab checks that Prometheus has no native rule groups at the start and the end. It changes the threshold on the same Nightingale rule ID, then rolls the edit back.

## Check the outcome

Both Deployments named checkout in payments have a desired count of 3. Each round starts healthy, lowers East's available count to 1 and West's to 2, then restores both. The inventory namespace stays at 0 available and must not trigger this rule.

| Phase | Threshold | East deficit 2 | West deficit 1 | Deliveries including recovery |
| --- | --- | --- | --- | ---: |
| Initial | > 1 | Fires | Quiet | 2 |
| Edit | > 0 | Fires | Fires | 4 |
| Rollback | > 1 | Fires | Quiet | 2 |

A successful run prints the following result.

```text
PASS: one rule ID, two sources, 2 + 4 + 2 deliveries, no Prometheus rule groups
```

See [run 1](evidence/run1.txt) and [run 2](evidence/run2.txt). The leading timestamp shows when the runner printed the row. Use `ts_ms` for the sampled evaluation and `at` for the actual webhook receipt. All printed times use UTC. IDs and timestamps can vary. The two servers check availability, the receiver shows delivery, and the Nightingale event history provides the independent count per data source.

The accelerated rule uses a 5-second evaluation interval and a 10-second hold. It does not suppress rolling deployments or detect missing metrics. The experiment does not test WAN failures.

## 中文复跑说明

在本目录执行 `python3 run.py`。依赖 Python 3.9+ 和 Docker Compose v2+。实验用两个真实 Prometheus 和模拟的 Kubernetes 指标，使用隔离的夜莺实例，所有通知只发到实验内的 HTTP 接收器。

核对三阶段回执数依次为 2、4、2。第二阶段东西两区均触发和恢复，回退后仅东区触发和恢复。若某区没有通知，先查 `evaluation` 中的数据源 ID 和匹配数，再看 `delivery`，避免把没有执行误判为没有异常。
