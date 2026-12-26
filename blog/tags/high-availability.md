# 2 posts tagged with "High availability"

Keeping monitoring and alerting up when parts of it fail.

[View all tags](https://n9e.io/blog/tags.md)

## [Prometheus alerts during a network partition with Nightingale Edge](https://n9e.io/blog/prometheus-edge-network-partition.md)

December 18, 2026 ·

<!-- -->

7 min read

Eric Qin

Both Prometheus servers had a reading of **75**. Site A sent an alert. Site B stayed quiet. They were running the same rule ID, edited once at the center. Only B had received the edit.

![Nightingale updates the threshold to 90. The isolated site still evaluates 75 against 50, while the connected site evaluates it against 90.](https://n9e.io/assets/images/prometheus-edge-network-partition-0a3f96e7327e7f1d2f675c0bf912e6e4.webp)

**Tags:**

* [Prometheus](https://n9e.io/blog/tags/prometheus.md "Prometheus metrics, rules and operations.")
* [Alerting](https://n9e.io/blog/tags/alerting.md "Designing alert rules that page for the right reasons.")
* [High availability](https://n9e.io/blog/tags/high-availability.md "Keeping monitoring and alerting up when parts of it fail.")

[**Read more**](https://n9e.io/blog/prometheus-edge-network-partition.md)

## [Prometheus high availability: storage vs alerting](https://n9e.io/blog/prometheus-high-availability.md)

November 1, 2026 ·

<!-- -->

7 min read

Eric Qin

![Two Prometheus replicas writing to deduplicated storage and sending alerts to a clustered Alertmanager](https://n9e.io/assets/images/prometheus-high-availability-116818454807068016c0d755e596c981.webp)

Ask how to make Prometheus highly available and the usual answer is "run two of them". That is correct, and it is only half the job. Two replicas give you two copies of every alert and two slightly different copies of every time series. Each needs its own fix, and the fixes don't share a configuration.

This post separates the two problems: keeping alerts flowing exactly once, and keeping the data queryable without gaps. It ends with a checklist.

**Tags:**

* [Prometheus](https://n9e.io/blog/tags/prometheus.md "Prometheus metrics, rules and operations.")
* [High availability](https://n9e.io/blog/tags/high-availability.md "Keeping monitoring and alerting up when parts of it fail.")
* [Alerting](https://n9e.io/blog/tags/alerting.md "Designing alert rules that page for the right reasons.")

[**Read more**](https://n9e.io/blog/prometheus-high-availability.md)
