* [](https://n9e.io/zh/index.md)
* 迁移与对比

# 迁移与对比

从别的告警栈或从夜莺 v8 过来：什么对应什么，切换期间怎么两边并行。

## [v8 升级 v9](https://n9e.io/zh/docs/migration/v8-to-v9.md)

[v8 升 v9 换二进制即可，表结构启动时自动迁移；但有几段新配置必须手工补上，否则新功能静默不生效，部分功能也改了位置。](https://n9e.io/zh/docs/migration/v8-to-v9.md)

## [从 Prometheus + Alertmanager 迁移](https://n9e.io/zh/docs/migration/from-alertmanager.md)

[保留 Prometheus 采集和存储，按团队迁移告警规则。未迁出的规则可长期由 Alertmanager 分发通知。](https://n9e.io/zh/docs/migration/from-alertmanager.md)

## [从 Zabbix 迁移](https://n9e.io/zh/docs/migration/from-zabbix.md)

[Zabbix 继续管交换机和路由器，夜莺直接查询已有 Prometheus。用一条 Kubernetes 告警验证业务组权限、双跑、通知切换与回退。](https://n9e.io/zh/docs/migration/from-zabbix.md)

## [从 Grafana Alerting 迁移](https://n9e.io/zh/docs/migration/from-grafana-alerting.md)

[Grafana 仪表盘留着；搬告警规则和联系点，以及统一告警的状态怎么处理。](https://n9e.io/zh/docs/migration/from-grafana-alerting.md)

## [并行运行与回退方案](https://n9e.io/zh/docs/migration/coexistence.md)

[选定一批规则，对比触发和恢复，逐步切换通知。Zabbix 和 Alertmanager 可以继续服务未迁移的设备和团队。](https://n9e.io/zh/docs/migration/coexistence.md)

[上一页](https://n9e.io/zh/docs/troubleshooting/performance.md)

[夜莺为什么变慢或出现积压？](https://n9e.io/zh/docs/troubleshooting/performance.md)

[下一页](https://n9e.io/zh/docs/migration/v8-to-v9.md)

[v8 升级 v9](https://n9e.io/zh/docs/migration/v8-to-v9.md)

© 2026 Nightingale Contributors · Apache-2.0

[English](https://n9e.io/zh/docs/migration)[简体中文](https://n9e.io/zh/docs/migration.md)
