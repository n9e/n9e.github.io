---
title: "mtail 日志提取指标：Categraf 采集配置指南"
sidebar_label: "Mtail"
description: "Categraf 内置了 mtail：用正则和表达式从日志里提取 counter、gauge、histogram，不用把日志先送进日志系统。"
last_reviewed: 2026-10-13
custom_edit_url: https://github.com/ccfos/nightingale/tree/main/integrations/Mtail
toc_max_heading_level: 2
mdx:
  format: md
---

mtail 插件把日志变成指标：输入是日志文件，输出是按 mtail 语法定义的 counter、gauge 和 histogram，本质是 Go 正则提取加表达式计算。适合从 Nginx 访问日志统计状态码分布、从应用日志数错误次数这类场景，不需要先把日志送进 Elasticsearch 或 Loki。

每个 `[[instances]]` 指向一组 `progs`（mtail 程序文件或目录）和要跟踪的日志路径；不同实例要用不同的 progs，或者用 `labels` 区分，否则指标会互相干扰。

## 模板里有什么

- **Categraf 采集配置**：`input.mtail`

## 怎么接入

1. [安装 Categraf](/docs/data/categraf/install)，把下面的配置放到 `conf/input.mtail/mtail.toml`，按实际地址和凭据改好后重启 Categraf。启动日志里出现 `input: local.mtail started` 就说明插件已加载。

   ```toml
   [[instances]]
   # progs = "/path/to/prog1" # prog dir1
   # logs = ["/path/to/a.log", "path/to/b.log"]
   # override_timezone = "Asia/Shanghai"
   # emit_metric_timestamp = "true" #string type

   # [[instances]]
   # progs = "/path/to/prog2" # prog dir2
   # logs = ["/path/to/logdir/"]
   # override_timezone = "Asia/Shanghai"
   # emit_metric_timestamp = "true" # string type
   ```

## 相关链接

- [Mtail 模板源文件](https://github.com/ccfos/nightingale/tree/main/integrations/Mtail）：仪表盘、规则和采集配置的 JSON 原文，欢迎提 PR。
- 同类集成（Web 与中间件）：[Nginx](/integrations/nginx)、[Apache](/integrations/apache)、[HAProxy](/integrations/haproxy)、[Tomcat](/integrations/tomcat)、[Java](/integrations/java)、[SpringBoot](/integrations/springboot)、[PHP](/integrations/php)、[Consul](/integrations/consul)、[Ldap](/integrations/ldap)、[Bind](/integrations/bind)、[Logstash](/integrations/logstash)
- [导入仪表盘和告警规则](/docs/data/integrations/import)
- [核对指标是否入库](/docs/data/integrations/verify)
- [全部集成目录](/integrations)
