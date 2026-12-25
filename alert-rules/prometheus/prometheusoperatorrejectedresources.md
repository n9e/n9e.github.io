# PrometheusOperatorRejectedResources alert: what it means and how to fix it

What the PrometheusOperatorRejectedResources Prometheus alert means, common causes, PromQL rule, runbook steps to fix it and ready-to-use YAML.

Last reviewed 2026-12-25

[↓ Download prometheus.yml](https://n9e.io/alert-rules/prometheus.yml)[Import in Nightingale](https://n9e.io/docs/data/integrations/import.md)[Try live demo](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=alert-rules\&utm_content=en%2Fprometheus%2Fprometheusoperatorrejectedresources)

The Prometheus Operator rejected one or more monitoring resources (ServiceMonitor, PodMonitor, Probe, PrometheusRule, AlertmanagerConfig) and left them out of the generated configuration. The resources still exist in the cluster and `kubectl apply` succeeded, but the targets they describe are not scraped and the rules they contain are not loaded. Nothing else tells you this has happened.

* **Severity**: Warning (`warning`)
* **Fires after**: 5m
* Part of the [Prometheus alert rules](https://n9e.io/alert-rules/prometheus.md)
* **Download & import**: [`prometheus.yml`](https://n9e.io/alert-rules/prometheus.yml) (all Prometheus rules in Prometheus YAML) · [Import in Nightingale](https://n9e.io/docs/data/integrations/import.md) · [Nightingale on GitHub](https://github.com/ccfos/nightingale)

## The rule[​](#the-rule "Direct link to The rule")

```
min_over_time(prometheus_operator_managed_resources{state="rejected",job="prometheus-operator",namespace="monitoring"}[5m]) > 0
```

Alert message: `Prometheus operator in {{ $labels.namespace }} namespace rejected {{ printf "%0.0f" $value }} {{ $labels.controller }}/{{ $labels.resource }} resources.`

## Common causes[​](#common-causes "Direct link to Common causes")

* A PrometheusRule contains a rule that does not parse, such as invalid PromQL or a bad duration.
* A ServiceMonitor or PodMonitor reads a file from the Prometheus filesystem (`bearerTokenFile`, TLS file paths) while the Operator is configured to forbid it.
* A resource references a Secret or ConfigMap that does not exist or is in a namespace the Operator cannot read.
* An AlertmanagerConfig uses a receiver or field that does not pass the Operator's validation.

## How to fix it[​](#how-to-fix-it "Direct link to How to fix it")

1. Run kubectl logs -n \<ns> deploy/prometheus-operator for the specific error;
2. For permission errors, verify the Operator's ClusterRole covers the required resources;
3. For Reconcile/Sync failures, check the corresponding CRD objects (kubectl describe servicemonitor/prometheusrule);
4. For rejected resources, kubectl describe shows the rejection reason, usually failed field validation.

## Notes[​](#notes "Direct link to Notes")

* The `controller` and `resource` labels on the alert tell you which kind of object was rejected. The Operator logs name the object and the reason.
* The expression selects `job="prometheus-operator"`, `namespace="monitoring"`. If your scrape job or namespace is named differently, change these matchers or the rule never matches.

## Metrics it uses[​](#metrics-it-uses "Direct link to Metrics it uses")

* `prometheus_operator_managed_resources` (Prometheus Operator)

## Related alerts[​](#related-alerts "Direct link to Related alerts")

* [PrometheusOperatorReconcileErrors](https://n9e.io/alert-rules/prometheus.md#prometheusoperatorreconcileerrors): … of reconciling operations failed for … controller in … namespace.
* [PrometheusOperatorSyncFailed](https://n9e.io/alert-rules/prometheus.md#prometheusoperatorsyncfailed): Controller … in … namespace fails to reconcile … objects.
* [PrometheusBadConfig](https://n9e.io/alert-rules/prometheus/prometheusbadconfig.md): Prometheus …/… has failed to reload its configuration.

## Prometheus rule YAML[​](#prometheus-rule-yaml "Direct link to Prometheus rule YAML")

Add this to a rules file loaded through `rule_files`, or download every Prometheus rule at once as [`prometheus.yml`](https://n9e.io/alert-rules/prometheus.yml).

```
- alert: PrometheusOperatorRejectedResources

  expr: |-

    min_over_time(prometheus_operator_managed_resources{state="rejected",job="prometheus-operator",namespace="monitoring"}[5m]) > 0

  for: 5m

  labels:

    severity: warning

  annotations:

    summary: "Prometheus operator in {{ $labels.namespace }} namespace rejected {{ printf \"%0.0f\" $value }} {{ $labels.controller }}/{{ $labels.resource }} resources."

    runbook_url: "https://n9e.io/alert-rules/prometheus/prometheusoperatorrejectedresources"
```

**With Nightingale**: this rule ships in the [Kubernetes integration](https://n9e.io/integrations/kubernetes.md) template; [import it into a business group](https://n9e.io/docs/data/integrations/import.md) and Nightingale attaches the runbook to every alert it sends.

## Sources and license[​](#sources-and-license "Direct link to Sources and license")

The rule expression is adapted from [kube-prometheus](https://github.com/prometheus-operator/kube-prometheus) (Apache-2.0). The runbook steps come from [Nightingale's integration templates](https://github.com/ccfos/nightingale/tree/main/integrations) (Apache-2.0); the explanation and causes are written for this page.
