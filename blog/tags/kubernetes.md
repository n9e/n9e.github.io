# 2 posts tagged with "Kubernetes"

Monitoring and alerting on Kubernetes clusters.

[View all tags](https://n9e.io/blog/tags.md)

## [How to manage Prometheus alert rules across multiple Kubernetes clusters](https://n9e.io/blog/prometheus-alert-rules-multiple-clusters.md)

December 26, 2026 ·

<!-- -->

7 min read

Eric Qin

We wanted the payments team to change a threshold once, without editing a YAML file in every cluster. We registered two Prometheus servers in Nightingale and selected both as data sources for **one rule**. Each server answered its own PromQL query.

East was missing two replicas and West was missing one. We changed the threshold from **more than one missing replica** to **any missing replica**. West started alerting. We reverted the edit and replayed the same fault. West stayed quiet again.

![One Nightingale rule checks a replica deficit above one. East has two missing replicas and fires. West has one and stays quiet.](https://n9e.io/assets/images/prometheus-alert-rules-multiple-clusters-d60ff4ea105111e662e2943a1d93bbaf.webp)

**Tags:**

* [Prometheus](https://n9e.io/blog/tags/prometheus.md "Prometheus metrics, rules and operations.")
* [Kubernetes](https://n9e.io/blog/tags/kubernetes.md "Monitoring and alerting on Kubernetes clusters.")
* [Alerting](https://n9e.io/blog/tags/alerting.md "Designing alert rules that page for the right reasons.")

[**Read more**](https://n9e.io/blog/prometheus-alert-rules-multiple-clusters.md)

## [kube-state-metrics vs metrics-server: which should you use?](https://n9e.io/blog/kube-state-metrics-vs-metrics-server-vs-cadvisor-vs-node-exporter.md)

November 1, 2026 ·

<!-- -->

9 min read

Eric Qin

![Four Kubernetes metric sources: kube-state-metrics, cAdvisor, node\_exporter and metrics-server](https://n9e.io/assets/images/kubernetes-metrics-sources-29962af59a23c3f84206f81323ffa542.webp)

**kube-state-metrics exposes Kubernetes object state for monitoring; metrics-server supplies recent CPU and memory usage through the Metrics API for autoscaling and `kubectl top`.** A Deployment's missing replicas and a Pod's current CPU usage are different questions. A cluster that needs both autoscaling and object-state alerts will commonly use both components.

For a full monitoring setup, add the other two sources: cAdvisor for container resource usage and node\_exporter for the host underneath. This post explains which component answers each question, where to scrape it, and the metric renames that can break an otherwise valid alert query.

**Tags:**

* [Kubernetes](https://n9e.io/blog/tags/kubernetes.md "Monitoring and alerting on Kubernetes clusters.")
* [Prometheus](https://n9e.io/blog/tags/prometheus.md "Prometheus metrics, rules and operations.")
* [Alerting](https://n9e.io/blog/tags/alerting.md "Designing alert rules that page for the right reasons.")

[**Read more**](https://n9e.io/blog/kube-state-metrics-vs-metrics-server-vs-cadvisor-vs-node-exporter.md)
