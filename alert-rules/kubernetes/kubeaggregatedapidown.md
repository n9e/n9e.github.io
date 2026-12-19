# KubeAggregatedAPIDown alert: what it means and how to fix it

What the KubeAggregatedAPIDown Prometheus alert means, common causes, PromQL rule, runbook steps to fix it and ready-to-use YAML.

Last reviewed 2026-12-19

[↓ Download kubernetes.yml](https://n9e.io/alert-rules/kubernetes.yml)[Import in Nightingale](https://n9e.io/docs/data/integrations/import.md)[Try live demo](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=alert-rules\&utm_content=en%2Fkubernetes%2Fkubeaggregatedapidown)

An aggregated API, an APIService that the Kubernetes API server proxies to another service, has been available less than 85% of the time over the last 10 minutes. The most common one is `v1beta1.metrics.k8s.io` from metrics-server; others come from prometheus-adapter, custom metrics adapters and various operators.

* **Severity**: Warning (`warning`)
* **Fires after**: 5m
* Part of the [Kubernetes alert rules](https://n9e.io/alert-rules/kubernetes.md)
* **Download & import**: [`kubernetes.yml`](https://n9e.io/alert-rules/kubernetes.yml) (all Kubernetes rules in Prometheus YAML) · [Import in Nightingale](https://n9e.io/docs/data/integrations/import.md) · [Nightingale on GitHub](https://github.com/ccfos/nightingale)

## The rule[​](#the-rule "Direct link to The rule")

```
(1 - max by(name, namespace, cluster)(avg_over_time(aggregator_unavailable_apiservice{job="apiserver"}[10m]))) * 100 < 85
```

Alert message: `Kubernetes aggregated API {{ $labels.name }}/{{ $labels.namespace }} has been only {{ $value | humanize }}% available over the last 10m.`

## Common causes[​](#common-causes "Direct link to Common causes")

* The backing Pods (metrics-server, prometheus-adapter) are crashing, not ready, or scaled to zero.
* The API server cannot reach the backing service: a network policy, a firewall, or a broken Service or endpoints.
* TLS problems between the API server and the backend, such as an expired serving certificate or a wrong `caBundle` on the APIService.
* The APIService still exists but points to a service that was uninstalled.

## How to fix it[​](#how-to-fix-it "Direct link to How to fix it")

1. Run kubectl get apiservice to identify the APIService;
2. Run kubectl -n \<ns> get pod to check its backing Pods;
3. Read that Pod's logs for startup or runtime errors;
4. After recovery, verify with something like kubectl top node that the functionality is back.

## Notes[​](#notes "Direct link to Notes")

* Effects depend on the API. When the metrics API is down, `kubectl top` fails and HPAs that scale on CPU or memory stop scaling. A broken APIService can also stall namespace deletion, because the namespace controller cannot list resources from that group.
* The expression selects `job="apiserver"`. If your scrape job or namespace is named differently, change these matchers or the rule never matches.

## Metrics it uses[​](#metrics-it-uses "Direct link to Metrics it uses")

* `aggregator_unavailable_apiservice` (kube-apiserver)

## Related alerts[​](#related-alerts "Direct link to Related alerts")

* [KubeAggregatedAPIErrors](https://n9e.io/alert-rules/kubernetes.md#kubeaggregatedapierrors): Kubernetes aggregated API …/… has reported errors. It has appeared unavailable … times averaged over the past 10m.
* [KubeAPIErrorBudgetBurn](https://n9e.io/alert-rules/kubernetes/kubeapierrorbudgetburn.md): The API server is burning too much error budget.
* [KubeHpaReplicasMismatch](https://n9e.io/alert-rules/kubernetes.md#kubehpareplicasmismatch): HPA …/… has not matched the desired number of replicas for longer than 15 minutes.

## Prometheus rule YAML[​](#prometheus-rule-yaml "Direct link to Prometheus rule YAML")

Add this to a rules file loaded through `rule_files`, or download every Kubernetes rule at once as [`kubernetes.yml`](https://n9e.io/alert-rules/kubernetes.yml).

```
- alert: KubeAggregatedAPIDown

  expr: |-

    (1 - max by(name, namespace, cluster)(avg_over_time(aggregator_unavailable_apiservice{job="apiserver"}[10m]))) * 100 < 85

  for: 5m

  labels:

    severity: warning

  annotations:

    summary: "Kubernetes aggregated API {{ $labels.name }}/{{ $labels.namespace }} has been only {{ $value | humanize }}% available over the last 10m."

    runbook_url: "https://n9e.io/alert-rules/kubernetes/kubeaggregatedapidown"
```

**With Nightingale**: this rule ships in the [Kubernetes integration](https://n9e.io/integrations/kubernetes.md) template; [import it into a business group](https://n9e.io/docs/data/integrations/import.md) and Nightingale attaches the runbook to every alert it sends.

## Sources and license[​](#sources-and-license "Direct link to Sources and license")

The rule expression is adapted from [kubernetes-mixin](https://github.com/kubernetes-monitoring/kubernetes-mixin) (Apache-2.0). The runbook steps come from [Nightingale's integration templates](https://github.com/ccfos/nightingale/tree/main/integrations) (Apache-2.0); the explanation and causes are written for this page.
