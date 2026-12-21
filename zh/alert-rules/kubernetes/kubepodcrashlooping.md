# KubePodCrashLooping 告警：含义、常见原因与处置

Prometheus 告警 KubePodCrashLooping 是什么意思、常见原因有哪些、PromQL 规则怎么写、响了怎么处置，附可直接使用的规则 YAML。

最后校对于 2026-12-21

[↓ 下载 kubernetes.yml](https://n9e.io/zh/alert-rules/kubernetes.yml)[导入 YAML](https://n9e.io/zh/docs/alerting/import-export.md#导入-prometheus-原生告警规则)[使用内置模板](https://n9e.io/zh/docs/data/integrations/import.md)[在线体验](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=alert-rules\&utm_content=zh%2Fkubernetes%2Fkubepodcrashlooping)

容器反复退出，kubelet 以逐渐拉长的退避间隔（从 10 秒到最长 5 分钟）重启它，等待原因显示为 `CrashLoopBackOff`。规则的条件是：最近 5 分钟内 kube-state-metrics 报告过这个原因，并且持续 15 分钟。循环期间这个容器不提供服务；如果所有副本都在循环，这个负载就等于挂了。

* **级别**：警告（`warning`）
* **持续**：15 分钟
* 属于 [Kubernetes 告警规则](https://n9e.io/zh/alert-rules/kubernetes.md)
* 下载包包含全部 Kubernetes 规则。只需要这一条时，复制下方的 YAML 即可。

## 规则[​](#规则 "规则的直接链接")

```
max_over_time(kube_pod_container_status_waiting_reason{reason="CrashLoopBackOff", job="kube-state-metrics"}[5m]) >= 1
```

告警信息：`Pod {{ $labels.namespace }}/{{ $labels.pod }} ({{ $labels.container }}) is in waiting state (reason: "CrashLoopBackOff").`

## 常见原因[​](#常见原因 "常见原因的直接链接")

* 应用启动即退出：配置值写错、缺环境变量、数据库迁移失败。
* 依赖连不上（数据库、消息队列、其它服务），进程直接退出而不是重试。
* 容器超出内存限制被杀，`lastState.terminated.reason` 显示 `OOMKilled`，退出码 137。
* 存活探针（liveness probe）太严，或者在应用就绪前就开始检测，把正常的容器反复杀掉。
* 镜像的启动命令或 entrypoint 写错，或者镜像的 CPU 架构不对。

## 处置步骤[​](#处置步骤 "处置步骤的直接链接")

1. kubectl logs \<pod> -n \<ns> --previous 看上一次退出前的日志，这是最关键的一步；
2. kubectl describe pod 看退出码与 Events：137 通常是 OOM 或被 kill，1/2 多为应用自身启动失败；
3. 配置或依赖问题（连不上数据库、ConfigMap/Secret 缺失）先修依赖再拉起；
4. OOM 的对照 resources.limits.memory 与实际用量调整，或修复应用内存泄漏。

## 定位出错的容器[​](#定位出��错的容器 "定位出错的容器的直接链接")

按告警标签填写命名空间、Pod 和容器名。以下命令只读取目标 Pod：

```
ns=default

pod=checkout-7b9c4d6f8-example

container=checkout

kubectl get pod "$pod" -n "$ns" -o wide

kubectl logs "$pod" -n "$ns" -c "$container" --previous --tail=100

kubectl describe pod "$pod" -n "$ns"
```

从上一次日志查启动错误，从容器上次终止原因和 Events 查 OOM 或探针失败。退出码 137 本身不能证明 OOM，还要看是否为 `OOMKilled`。上一次实例的日志不可用时，查询集中日志系统。多容器 Pod 应把 `-c` 设为告警中指出的容器。

修复工作负载配置中的原因后，若 Pod 已重建，先把变量更新为新 Pod 名再观察：

```
kubectl get pod "$pod" -n "$ns" -w
```

预期结果：目标容器就绪，重启次数不再增加。最近五分钟仍包含 `CrashLoopBackOff` 样本时，告警可能暂未恢复；先确认没有新的重启，再观察告警消退。参考 [Kubernetes Pod 排障](https://kubernetes.io/docs/tasks/debug/debug-application/debug-running-pod/)。

## 补充说明[​](#补充说明 "补充说明的直接链接")

* 想最快看到上一次为什么退出，执行 `kubectl get pod <pod> -n <ns> -o jsonpath='{.status.containerStatuses[*].lastState.terminated}'`，会打印退出原因、退出码和时间。
* 表达式里限定了 `job="kube-state-metrics"`。如果你的采集任务或命名空间叫别的名字，要改掉这些匹配条件，否则规则永远匹配不到数据。

## 用到的指标[​](#用到的指标 "用到的指标的直接链接")

* `kube_pod_container_status_waiting_reason`（kube-state-metrics）

## 相关告警[​](#相关告警 "相关告警的直接链接")

* [KubeContainerWaiting](https://n9e.io/zh/alert-rules/kubernetes/kubecontainerwaiting.md)：pod/… in namespace … on container … has been in waiting state for longer than 1 hour.
* [KubePodNotReady](https://n9e.io/zh/alert-rules/kubernetes/kubepodnotready.md)：Pod …/… has been in a non-ready state for longer than 15 minutes.
* [KubeDeploymentReplicasMismatch](https://n9e.io/zh/alert-rules/kubernetes/kubedeploymentreplicasmismatch.md)：Deployment …/… has not matched the expected number of replicas for longer than 15 minutes.

## Prometheus 规则 YAML[​](#prometheus-规则-yaml "Prometheus 规则 YAML的直接链接")

加到通过 `rule_files` 加载的规则文件里即可；也可以一次下载全部 Kubernetes 规则：[`kubernetes.yml`](https://n9e.io/zh/alert-rules/kubernetes.yml)。

```
- alert: KubePodCrashLooping

  expr: |-

    max_over_time(kube_pod_container_status_waiting_reason{reason="CrashLoopBackOff", job="kube-state-metrics"}[5m]) >= 1

  for: 15m

  labels:

    severity: warning

  annotations:

    summary: "Pod {{ $labels.namespace }}/{{ $labels.pod }} ({{ $labels.container }}) is in waiting state (reason: \"CrashLoopBackOff\")."

    runbook_url: "https://n9e.io/alert-rules/kubernetes/kubepodcrashlooping"
```

在夜莺中，选好测试业务组后，可以[导入这份 YAML](https://n9e.io/zh/docs/alerting/import-export.md#%E5%AF%BC%E5%85%A5-prometheus-%E5%8E%9F%E7%94%9F%E5%91%8A%E8%AD%A6%E8%A7%84%E5%88%99) 并指定 Prometheus 数据源，也可以直接[使用内置 Kubernetes 模板](https://n9e.io/zh/docs/data/integrations/import.md)。两种方式选一种即可，避免重复建规则。启用前请核对标签和通知配置。

## 来源与许可[​](#来源与许可 "来源与许可的直接链接")

规则表达式改编自 [kubernetes-mixin](https://github.com/kubernetes-monitoring/kubernetes-mixin)（Apache-2.0）。处置步骤来自[夜莺的集成模板](https://github.com/ccfos/nightingale/tree/main/integrations)（Apache-2.0），含义和常见原因为本页撰写。
