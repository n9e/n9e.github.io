# 夜莺监控 Kubernetes Helm Chart 安装部署

社区维护的 Helm chart 在 Kubernetes 里拉起夜莺连同 MySQL、Redis、Prometheus 和 Categraf；values 可改为指向集群外数据库。

最后校对于 2026-12-04

社区维护着一个 Helm chart，能在 Kubernetes 里把夜莺连同 MySQL、Redis、Prometheus、 Categraf 一起拉起来。装之前有两件事要先想清楚。

## 先想清楚要不要装进 K8s[​](#先想清楚要不要装进-k8s "先想清楚要不要装进 K8s的直接链接")

监控系统是 P0：**Kubernetes 集群出问题的时候，你恰恰需要监控还活着**。 把夜莺部署在它要监控的那个集群里，就形成了循环依赖——集群一挂，用来排查集群的工具跟着挂。

要么装在独立的、专门跑基础设施的集群里，要么就用[二进制包](https://n9e.io/zh/docs/install/binary.md)装在集群外的机器上。 这不是 chart 有问题，是拓扑选择问题。

## chart 的版本状况[​](#chart-的版本状况 "chart 的版本状况的直接链接")

社区维护的 Chart 发布在公开 Helm 仓库。下方的搜索命令会列出 Chart 版本（`CHART VERSION`）和对应的默认夜莺镜像版本（`APP VERSION`）。 添加仓库后，用 `helm show values flashcatcloud/nightingale --version <chart-version>` 查看指定 Chart 版本的内置组件和存储默认值。 [Helm 索引](https://flashcatcloud.github.io/n9e-helm/index.yaml) · [Chart 源码](https://github.com/flashcatcloud/n9e-helm)

v9 Chart 默认用 Prometheus 存储时序数据，关闭 `[EmbeddedTSDB]`。Chart 为 `/mcp` 和 `/a2a` 启用 `[HTTP.TokenAuth]`，并关闭 PromQL 查询和告警详情的匿名访问。

已有安装可用 `helm upgrade` 升级，夜莺启动时会执行 AutoMigrate。操作前请查阅[升级说明](https://n9e.io/zh/docs/install/upgrade.md)。

## 装[​](#装 "装的直接链接")

需要 Kubernetes 1.20+ 和 Helm v3.2.0+。

```
helm repo add flashcatcloud https://flashcatcloud.github.io/n9e-helm

helm repo update

helm search repo flashcatcloud/nightingale --versions

helm install nightingale flashcatcloud/nightingale -n n9e --create-namespace
```

上述命令安装最新稳定版。要固定版本，可以从列表中选一个 Chart 版本，用 `--version <chart-version>` 指定。

**预期结果**：`kubectl get pod -n n9e` 里 nginx、database、redis、prometheus、n9e、 categraf 的 Pod 陆续 Running；按你选的暴露方式访问，`root` / `root.2020` 能登录。

卸载：

```
helm uninstall nightingale -n n9e
```

内置的数据库和 Redis 是 StatefulSet，数据卷由 `volumeClaimTemplates` 生成， **`helm uninstall` 不会删它们**。要连数据一起清掉，得手工删对应的 PVC。

## 内置组件还是外部组件[​](#内置组件还是外部组件 "内置组件还是外部组件的直接链接")

数据库、Redis、Prometheus、Categraf 四个都有 `type: internal | external` 开关。 `internal` 是 chart 自己起一份（MySQL 5.7 / Redis 6.2 / Prometheus 的 StatefulSet）， 适合试用；生产上把它们指到集群外已有的实例：

```
database:

  type: external

  external:

    host: "mysql.example.internal"

    port: "3306"

    name: "n9e_v6"

    username: "n9e"

    password: "<password>"



redis:

  type: external

  external:

    addr: "redis.example.internal:6379"

    mode: "standalone"     # standalone | cluster | sentinel



prometheus:

  type: external

  external:

    host: "victoriametrics.example.internal"

    port: "8428"
```

`prometheus.external` 填的是**远程写入的接收端**，任何兼容 Prometheus remote write 的时序库都行——VictoriaMetrics 也从这里配。另有一个 `n9e.victoriaMetrics.enabled` 开关，作用是**再加一个**写入目标，用于双写。

用外部数据库时，`persistence` 里对应的 PVC 就不需要了。

## 怎么暴露出去[​](#怎么暴露出去 "怎么暴露出去的直接链接")

`expose.type` 四选一：`ingress`（默认）、`clusterIP`、`nodePort`、`loadBalancer`。 `externalURL` 写成 `协议://域名[:端口]`，和你选的暴露方式对上—— 它只用在安装完成的提示里，不参与路由，写错了不会报错但会误导下一个人。

```
expose:

  type: ingress

  ingress:

    hosts:

      web: n9e.example.com

  tls:

    enabled: true

    certSource: secret

    secret:

      secretName: n9e-tls



externalURL: https://n9e.example.com
```

`certSource` 可选 `auto`（自签）、`secret`（用现成的 `tls.crt` / `tls.key`）、 `none`（证书在 ingress controller 上）。

## 下一步[​](#下一步 "下一步的直接链接")

* [数据库选型](https://n9e.io/zh/docs/install/databases.md)
* [上生产前的检查清单](https://n9e.io/zh/docs/get-started/production-checklist.md)
* [二进制包](https://n9e.io/zh/docs/install/binary.md)——集群外部署的做法
