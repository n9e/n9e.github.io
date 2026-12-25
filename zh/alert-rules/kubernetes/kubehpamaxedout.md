# KubeHpaMaxedOut 告警：含义、常见原因与处置

Prometheus 告警 KubeHpaMaxedOut 是什么意思、常见原因有哪些、PromQL 规则怎么写、响了怎么处置，附可直接使用的规则 YAML。

最后校对于 2026-12-25

[↓ 下载 kubernetes.yml](https://n9e.io/zh/alert-rules/kubernetes.yml)[导入 YAML](https://n9e.io/zh/docs/alerting/import-export.md#导入-prometheus-原生告警规则)[使用内置模板](https://n9e.io/zh/docs/data/integrations/import.md)[在线体验](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=alert-rules\&utm_content=zh%2Fkubernetes%2Fkubehpamaxedout)

一个 HorizontalPodAutoscaler 已经在 `maxReplicas` 上运行了 15 分钟。它不能再加副本，如果负载继续上涨，压力会摊到每个副本身上，延迟和错误率随之上升。

* **级别**：警告（`warning`）
* **持续**：15 分钟
* 属于 [Kubernetes 告警规则](https://n9e.io/zh/alert-rules/kubernetes.md)
* 下载包包含全部 Kubernetes 规则。只需要这一条时，复制下方的 YAML 即可。

## 规则[​](#规则 "规则的直接链接")

```
kube_horizontalpodautoscaler_status_current_replicas{job="kube-state-metrics"}

  ==

kube_horizontalpodautoscaler_spec_max_replicas{job="kube-state-metrics"}
```

告警信息：`HPA {{ $labels.namespace }}/{{ $labels.horizontalpodautoscaler }} has been running at max replicas for longer than 15 minutes.`

## 常见原因[​](#常见原因 "常见原因的直接链接")

* 流量或任务量确实增长，超过了配置的上限。
* `maxReplicas` 是有意设低的（出于成本或下游承载能力），现在成了瓶颈。
* 目标值相对指标设得太低。CPU 利用率是按 requests 计算的，requests 设得很小的容器会一直显得很忙。
* 应用变慢了（依赖变慢、版本回归），每个副本处理得更少，HPA 只能不停扩容。

## 处置步骤[​](#处置步骤 "处置步骤的直接链接")

1. kubectl describe hpa \<name> -n \<ns> 看当前指标值与目标值的差距；
2. 确认集群是否还有资源支撑更多副本（节点余量）；
3. 有余量的调大 maxReplicas；没余量的先扩容节点；
4. 同时评估单副本的处理能力是否偏低，优化应用比无限扩副本更有效。

## 排查触及上限的 HPA[​](#排查触及上限的-hpa "排查触及上限的 HPA的直接链接")

按告警标签填写命名空间和 HPA 名称。以下命令只读取当前状态：

```
ns=default

hpa=checkout-api

kubectl get hpa "$hpa" -n "$ns" -o wide

kubectl describe hpa "$hpa" -n "$ns"

kubectl get pods -n "$ns"
```

在 `kubectl describe hpa` 输出里先看三处：

* **Metrics（当前值 / 目标值）与 Replicas（`current` / `desired` / `maxReplicas`）**：确认指标超出目标多少，以及已有副本是否全部 `Ready`。
* **Conditions**：`ScalingLimited=True` 且原因为 `TooManyReplicas` 说明确实被 `maxReplicas` 顶住；如果出现 `ScalingActive=False` 或 `AbleToScale=False`，先排查 metrics-server / 自定义指标管道或目标负载引用，不要急着改上限。
* **Pod 调度与 requests**：如果存在 `Pending` Pod，说明节点资源吃紧或集群自动扩缩容受限，单纯提高 `maxReplicas` 无效。如果 `kubectl top pods -n "$ns"` 显示实际核数不高但 CPU 利用率居高不下，检查容器的 CPU `requests`（HPA 百分比按 `requests` 而非 `limits` 计算）。

按定位结果选择处置方式：

* **真实业务增长且集群有余量**：确认下游数据库或接口能承受更高并发后，在 GitOps 配置或 HPA 规格里调大 `spec.maxReplicas`。
* **集群无余量**：先扩节点或调高集群自动扩缩容上限，再调大 `maxReplicas`。
* **单副本性能退化**：排查近期发布、慢查询或下游依赖耗时，不要靠无限扩副本兜底。

调整后持续观察 HPA 状态：

```
kubectl get hpa "$hpa" -n "$ns" -w
```

预期结果：新增副本就绪，当前指标回落到目标值以下（或 `currentReplicas < maxReplicas`），同等负载下接口延迟和错误率恢复正常。HPA 脱离 `maxReplicas` 后，等待下一次规则评估告警即会恢复。参考 [Kubernetes HPA 演练指南](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale-walkthrough/)。

## 补充说明[​](#补充说明 "补充说明的直接链接")

* 只有集群还放得下更多 Pod，调大 `maxReplicas` 才有用。调之前先看 KubeCPUOvercommit、KubeMemoryOvercommit，或者集群自动扩缩容的状态。
* 表达式里限定了 `job="kube-state-metrics"`。如果你的采集任务或命名空间叫别的名字，要改掉这些匹配条件，否则规则永远匹配不到数据。

## 用到的指标[​](#用到的指标 "用到的指标的直接链接")

* `kube_horizontalpodautoscaler_status_current_replicas`（kube-state-metrics）
* `kube_horizontalpodautoscaler_spec_max_replicas`（kube-state-metrics）

## 相关告警[​](#相关告警 "相关告警的直接链接")

* [KubeHpaReplicasMismatch](https://n9e.io/zh/alert-rules/kubernetes.md)：HPA …/… has not matched the desired number of replicas for longer than 15 minutes.
* [KubeCPUOvercommit](https://n9e.io/zh/alert-rules/kubernetes/kubecpuovercommit.md)：Cluster … has overcommitted CPU resource requests for Pods by … CPU shares and cannot tolerate node failure.
* [KubeMemoryOvercommit](https://n9e.io/zh/alert-rules/kubernetes/kubememoryovercommit.md)：Cluster … has overcommitted memory resource requests for Pods by … bytes and cannot tolerate node failure.
* [KubeDeploymentReplicasMismatch](https://n9e.io/zh/alert-rules/kubernetes/kubedeploymentreplicasmismatch.md)：Deployment …/… has not matched the expected number of replicas for longer than 15 minutes.

## Prometheus 规则 YAML[​](#prometheus-规则-yaml "Prometheus 规则 YAML的直接链接")

加到通过 `rule_files` 加载的规则文件里即可；也可以一次下载全部 Kubernetes 规则：[`kubernetes.yml`](https://n9e.io/zh/alert-rules/kubernetes.yml)。

```
- alert: KubeHpaMaxedOut

  expr: |-

    kube_horizontalpodautoscaler_status_current_replicas{job="kube-state-metrics"}

      ==

    kube_horizontalpodautoscaler_spec_max_replicas{job="kube-state-metrics"}

  for: 15m

  labels:

    severity: warning

  annotations:

    summary: "HPA {{ $labels.namespace }}/{{ $labels.horizontalpodautoscaler  }} has been running at max replicas for longer than 15 minutes."

    runbook_url: "https://n9e.io/alert-rules/kubernetes/kubehpamaxedout"
```

在夜莺中，选好测试业务组后，可以[导入这份 YAML](https://n9e.io/zh/docs/alerting/import-export.md#%E5%AF%BC%E5%85%A5-prometheus-%E5%8E%9F%E7%94%9F%E5%91%8A%E8%AD%A6%E8%A7%84%E5%88%99) 并指定 Prometheus 数据源，也可以直接[使用内置 Kubernetes 模板](https://n9e.io/zh/docs/data/integrations/import.md)。两种方式选一种即可，避免重复建规则。启用前请核对标签和通知配置。

## 来源与许可[​](#来源与许可 "来源与许可的直接链接")

规则表达式改编自 [kubernetes-mixin](https://github.com/kubernetes-monitoring/kubernetes-mixin)（Apache-2.0）。处置步骤来自[夜莺的集成模板](https://github.com/ccfos/nightingale/tree/main/integrations)（Apache-2.0），含义和常见原因为本页撰写。
