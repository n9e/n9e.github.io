# KubeJobFailed alert: what it means and how to fix it

What the KubeJobFailed Prometheus alert means, common causes, PromQL rule, runbook steps to fix it and ready-to-use YAML.

Last reviewed 2026-12-26

[↓ Download kubernetes.yml](https://n9e.io/alert-rules/kubernetes.yml)[Import YAML](https://n9e.io/docs/alerting/import-export.md#import-prometheus-alerting-rules)[Use built-in template](https://n9e.io/docs/data/integrations/import.md)[Try live demo](https://play.n9e.io/api/n9e/auth/demo-login?utm_source=n9e.io\&utm_medium=alert-rules\&utm_content=en%2Fkubernetes%2Fkubejobfailed)

A Job has been marked `Failed` (`kube_job_failed > 0`): it used up its `backoffLimit` (6 retries by default) or ran past `activeDeadlineSeconds`, and the batch work it was meant to do (a backup, a report, a data sync) did not happen.

* **Severity**: Warning (`warning`)
* **Fires after**: 15m
* Part of the [Kubernetes alert rules](https://n9e.io/alert-rules/kubernetes.md)
* The download includes all Kubernetes rules. For just this rule, copy the YAML below.

## The rule[​](#the-rule "Direct link to The rule")

```
kube_job_failed{job="kube-state-metrics"}  > 0
```

Alert message: `Job {{ $labels.namespace }}/{{ $labels.job_name }} failed to complete. Removing failed job after investigation should clear this alert.`

## Common causes[​](#common-causes "Direct link to Common causes")

* The task itself errors out: bad input data, a failed query, a dependency that is down.
* Pods are killed for exceeding their memory limit, or evicted from a node under pressure.
* The Job ran longer than `activeDeadlineSeconds`.
* The container image or command changed and no longer works with the Job arguments.

## How to fix it[​](#how-to-fix-it "Direct link to How to fix it")

1. Run kubectl get job \<job> -n \<ns> for the failure count, then kubectl logs job/\<job> for the reason;
2. Run kubectl describe job for Events and whether it gave up after exhausting backoffLimit;
3. After fixing the root cause, kubectl delete job and resubmit, or let the CronJob run again on schedule;
4. Confirm whether the failure has downstream impact (missing output, skipped cleanup) and redo it manually if needed.

## Check which Job failed[​](#check-which-job-failed "Direct link to Check which Job failed")

Copy the namespace and `job_name` from the alert. Replace these example values before running:

```
ns=default

job=nightly-report-example

kubectl get job "$job" -n "$ns" -o yaml

kubectl describe job "$job" -n "$ns"

kubectl get pods -n "$ns" -l "batch.kubernetes.io/job-name=$job"
```

Expected result: the Job's conditions explain the terminal failure, while its Pods identify the failed attempt. Choose a failed Pod from the list and read its logs with `kubectl logs POD_NAME -n "$ns" --all-containers=true --tail=100`. A Job can have multiple attempts; logs from one Pod do not cover all attempts. If the selector returns no Pods, inspect the Job's `.spec.selector` and check whether its Pods were already cleaned up.

## Verify recovery without hiding a failed run[​](#verify-recovery-without-hiding-a-failed-run "Direct link to Verify recovery without hiding a failed run")

For a CronJob, a later successful Job does not remove the old failed Job. Check each Job's owner, completion state and output before deciding whether a rerun is needed. A rerun may repeat writes or payments, so confirm the task's retry behavior first.

Expected result: the replacement run has condition `Complete=True` and its expected output exists. Preserve failure logs before any approved cleanup; deleting the failed Job also deletes its Pods. After cleanup and the next scrape/evaluation, the old Job's alert should disappear. Do not delete it just to silence an unexplained failure. See [Kubernetes Job termination and cleanup](https://kubernetes.io/docs/concepts/workloads/controllers/job/#job-termination-and-cleanup).

## Notes[​](#notes "Direct link to Notes")

* The alert keeps firing for as long as the failed Job object exists, even after a later run succeeds. Preserve its logs and verify the replacement run before cleanup. For CronJobs, `failedJobsHistoryLimit` (1 by default) controls how many failed Jobs are kept.
* The expression selects `job="kube-state-metrics"`. If your scrape job or namespace is named differently, change these matchers or the rule never matches.

## Metrics it uses[​](#metrics-it-uses "Direct link to Metrics it uses")

* `kube_job_failed` (kube-state-metrics)

## Related alerts[​](#related-alerts "Direct link to Related alerts")

* [KubeJobNotCompleted](https://n9e.io/alert-rules/kubernetes.md#kubejobnotcompleted): Job …/… is taking more than … to complete.
* [KubePodCrashLooping](https://n9e.io/alert-rules/kubernetes/kubepodcrashlooping.md): Pod …/… (…) is in waiting state (reason: "CrashLoopBackOff").

## Prometheus rule YAML[​](#prometheus-rule-yaml "Direct link to Prometheus rule YAML")

Add this to a rules file loaded through `rule_files`, or download every Kubernetes rule at once as [`kubernetes.yml`](https://n9e.io/alert-rules/kubernetes.yml).

```
- alert: KubeJobFailed

  expr: |-

    kube_job_failed{job="kube-state-metrics"}  > 0

  for: 15m

  labels:

    severity: warning

  annotations:

    summary: "Job {{ $labels.namespace }}/{{ $labels.job_name }} failed to complete. Removing failed job after investigation should clear this alert."

    runbook_url: "https://n9e.io/alert-rules/kubernetes/kubejobfailed"
```

**In Nightingale**, [import this YAML](https://n9e.io/docs/alerting/import-export.md#import-prometheus-alerting-rules) into a test business group and select your Prometheus data source. You can also [use the built-in Kubernetes template](https://n9e.io/docs/data/integrations/import.md) without a file. Choose one method to avoid duplicate rules. Check the labels and notification settings before enabling the rule.

## Sources and license[​](#sources-and-license "Direct link to Sources and license")

The rule expression is adapted from [kubernetes-mixin](https://github.com/kubernetes-monitoring/kubernetes-mixin) (Apache-2.0). The runbook steps come from [Nightingale's integration templates](https://github.com/ccfos/nightingale/tree/main/integrations) (Apache-2.0); the explanation and causes are written for this page.
