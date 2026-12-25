# KubeHpaMaxedOut alert: what it means and how to fix it

What the KubeHpaMaxedOut Prometheus alert means, common causes, PromQL rule, runbook steps to fix it and ready-to-use YAML.

Last reviewed 2026-12-25

[↓ Download kubernetes.yml](https://n9e.io/alert-rules/kubernetes.yml)[Import YAML](https://n9e.io/docs/alerting/import-export.md#import-prometheus-alerting-rules)[Use built-in template](https://n9e.io/docs/data/integrations/import.md)[Try live demo](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=alert-rules\&utm_content=en%2Fkubernetes%2Fkubehpamaxedout)

A HorizontalPodAutoscaler has been running at `maxReplicas` for 15 minutes. It cannot add more replicas, so if load keeps rising, each replica takes more of it and latency or error rates follow.

* **Severity**: Warning (`warning`)
* **Fires after**: 15m
* Part of the [Kubernetes alert rules](https://n9e.io/alert-rules/kubernetes.md)
* The download includes all Kubernetes rules. For just this rule, copy the YAML below.

## The rule[​](#the-rule "Direct link to The rule")

```
kube_horizontalpodautoscaler_status_current_replicas{job="kube-state-metrics"}

  ==

kube_horizontalpodautoscaler_spec_max_replicas{job="kube-state-metrics"}
```

Alert message: `HPA {{ $labels.namespace }}/{{ $labels.horizontalpodautoscaler }} has been running at max replicas for longer than 15 minutes.`

## Common causes[​](#common-causes "Direct link to Common causes")

* Real growth in traffic or work that has outgrown the configured maximum.
* `maxReplicas` was set low on purpose (for cost or a downstream limit) and is now the bottleneck.
* The target is too low for the metric. For CPU, utilization is measured against requests, so a container with small requests looks busy all the time.
* The application slowed down (a slow dependency, a regression), so each replica handles less and the HPA keeps scaling out.

## How to fix it[​](#how-to-fix-it "Direct link to How to fix it")

1. Run kubectl describe hpa \<name> -n \<ns> to see the gap between the current and target metric;
2. Confirm the cluster still has resources for more replicas (node headroom);
3. With headroom, raise maxReplicas; without it, add nodes first;
4. Also assess whether per-replica capacity is too low — optimising the application beats scaling replicas indefinitely.

## Diagnose the maxed-out HPA[​](#diagnose-the-maxed-out-hpa "Direct link to Diagnose the maxed-out HPA")

Set these values from the alert labels. The commands only read the HPA and workload state:

```
ns=default

hpa=checkout-api

kubectl get hpa "$hpa" -n "$ns" -o wide

kubectl describe hpa "$hpa" -n "$ns"

kubectl get pods -n "$ns"
```

In `kubectl describe hpa`, read three sections first:

* **Metrics (current / target)** and **Replicas (`current` / `desired` / `maxReplicas`)**: confirm how far above target the metric sits and whether all desired replicas are actually `Ready`.
* **Conditions**: `ScalingLimited=True` with `Reason: TooManyReplicas` confirms the HPA is capped by `maxReplicas`. If `ScalingActive=False` or `AbleToScale=False`, fix the metrics pipeline (metrics-server / custom metrics adapter) or target reference before touching replica limits.
* **Pod scheduling and requests**: if Pods are `Pending`, check node capacity or the cluster autoscaler before raising `maxReplicas`. If CPU utilization looks pinned near 100% while actual core usage is low (check `kubectl top pods -n "$ns"`), review the container's CPU `requests`, because HPA percentage targets are calculated against `requests`, not `limits`.

Choose the fix that matches what you found:

* **Real load growth with cluster headroom**: raise `spec.maxReplicas` in your workload manifest or HPA spec after confirming downstream databases and APIs can take the extra concurrency.
* **Cluster out of headroom**: add nodes (or raise cluster autoscaler limits) before increasing `maxReplicas`.
* **Per-replica regression**: inspect recent deploys, latency profiles and slow dependencies rather than scaling out indefinitely.

After applying the change, watch the HPA stabilize:

```
kubectl get hpa "$hpa" -n "$ns" -w
```

Expected result: new replicas become `Ready`, the observed metric settles below target (or `currentReplicas < maxReplicas`), and request latency and error rate recover under the same load. The alert clears once the HPA stays below `maxReplicas` on the next evaluation. See [Kubernetes HPA walkthrough](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale-walkthrough/).

## Notes[​](#notes "Direct link to Notes")

* Raising `maxReplicas` only helps if the cluster has room for the extra Pods. Check KubeCPUOvercommit and KubeMemoryOvercommit, or the cluster autoscaler, before you raise it.
* The expression selects `job="kube-state-metrics"`. If your scrape job or namespace is named differently, change these matchers or the rule never matches.

## Metrics it uses[​](#metrics-it-uses "Direct link to Metrics it uses")

* `kube_horizontalpodautoscaler_status_current_replicas` (kube-state-metrics)
* `kube_horizontalpodautoscaler_spec_max_replicas` (kube-state-metrics)

## Related alerts[​](#related-alerts "Direct link to Related alerts")

* [KubeHpaReplicasMismatch](https://n9e.io/alert-rules/kubernetes.md#kubehpareplicasmismatch): HPA …/… has not matched the desired number of replicas for longer than 15 minutes.
* [KubeCPUOvercommit](https://n9e.io/alert-rules/kubernetes/kubecpuovercommit.md): Cluster … has overcommitted CPU resource requests for Pods by … CPU shares and cannot tolerate node failure.
* [KubeMemoryOvercommit](https://n9e.io/alert-rules/kubernetes/kubememoryovercommit.md): Cluster … has overcommitted memory resource requests for Pods by … bytes and cannot tolerate node failure.
* [KubeDeploymentReplicasMismatch](https://n9e.io/alert-rules/kubernetes/kubedeploymentreplicasmismatch.md): Deployment …/… has not matched the expected number of replicas for longer than 15 minutes.

## Prometheus rule YAML[​](#prometheus-rule-yaml "Direct link to Prometheus rule YAML")

Add this to a rules file loaded through `rule_files`, or download every Kubernetes rule at once as [`kubernetes.yml`](https://n9e.io/alert-rules/kubernetes.yml).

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

**In Nightingale**, [import this YAML](https://n9e.io/docs/alerting/import-export.md#import-prometheus-alerting-rules) into a test business group and select your Prometheus data source. You can also [use the built-in Kubernetes template](https://n9e.io/docs/data/integrations/import.md) without a file. Choose one method to avoid duplicate rules. Check the labels and notification settings before enabling the rule.

## Sources and license[​](#sources-and-license "Direct link to Sources and license")

The rule expression is adapted from [kubernetes-mixin](https://github.com/kubernetes-monitoring/kubernetes-mixin) (Apache-2.0). The runbook steps come from [Nightingale's integration templates](https://github.com/ccfos/nightingale/tree/main/integrations) (Apache-2.0); the explanation and causes are written for this page.
