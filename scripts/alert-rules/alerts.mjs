/**
 * 单条告警页（/alert-rules/<服务>/<告警名小写>）的手写内容。
 *
 * 只给标准告警名（kubernetes-mixin / kube-prometheus 里的名字）写，因为站外有人按这些名字搜。
 * 页面上的 PromQL、级别、持续时间、处置步骤来自集成模板；这里补的是服务页上没有的部分：
 *   meaning  告警是什么意思、响了有什么影响
 *   causes   常见原因
 *   notes    规则本身容易误解的地方（名字和表达式不一致、依赖 recording rule 等），可省略
 *   related  相关告警名；有单页的链到单页，没有的链到服务页
 * 没写进这里的告警不出单页，仍在服务页上完整显示。写之前对着表达式核对，不确定的说法不要写。
 */

export const ALERTS = {
  // ---------------- Kubernetes ----------------
  KubePodCrashLooping: {
    service: 'kubernetes',
    related: ['KubeContainerWaiting', 'KubePodNotReady', 'KubeDeploymentReplicasMismatch'],
    en: {
      meaning:
        'A container keeps exiting and the kubelet is restarting it with a growing back-off delay (from 10 seconds up to 5 minutes), so its waiting reason reads `CrashLoopBackOff`. The rule fires when kube-state-metrics has reported that reason at any point in the last 5 minutes, for 15 minutes in a row. While the loop lasts the container serves nothing; if every replica is looping, the workload is down.',
      causes: [
        'The application exits on startup: a bad configuration value, a missing environment variable, or a failed migration.',
        'A dependency is unreachable (database, message queue, another service) and the process exits instead of retrying.',
        'The container is killed for exceeding its memory limit. `lastState.terminated.reason` shows `OOMKilled` and the exit code is 137.',
        'A liveness probe that is too strict, or that starts before the application is ready, keeps killing a healthy container.',
        'The image runs the wrong command or entrypoint, or is built for a different CPU architecture.',
      ],
      diagnostics: `## Diagnose the failing container

Set these values from the alert labels. The commands only read the affected Pod:

\`\`\`bash
ns=default
pod=checkout-7b9c4d6f8-example
container=checkout
kubectl get pod "$pod" -n "$ns" -o wide
kubectl logs "$pod" -n "$ns" -c "$container" --previous --tail=100
kubectl describe pod "$pod" -n "$ns"
\`\`\`

Check the previous log for startup errors and the container's last termination reason and Events for OOM or probe failures. Exit code 137 alone does not prove an OOM; check for \`OOMKilled\`. If the previous instance is unavailable, use your centralized logs. With multiple containers, keep \`-c\` set to the container named in the alert.

After fixing the cause in the workload configuration, check the replacement Pod if its name changed:

\`\`\`bash
kubectl get pod "$pod" -n "$ns" -w
\`\`\`

Expected result: the affected container becomes ready and its restart count stops increasing. The alert can remain active while the five-minute lookback still contains \`CrashLoopBackOff\`; confirm that new restarts have stopped before expecting recovery. See [Kubernetes Pod debugging](https://kubernetes.io/docs/tasks/debug/debug-application/debug-running-pod/).`,
      notes: [
        'The quickest way to see why the last run ended is `kubectl get pod <pod> -n <ns> -o jsonpath=\'{.status.containerStatuses[*].lastState.terminated}\'`, which prints the reason, exit code and timestamps.',
      ],
    },
    zh: {
      meaning:
        '容器反复退出，kubelet 以逐渐拉长的退避间隔（从 10 秒到最长 5 分钟）重启它，等待原因显示为 `CrashLoopBackOff`。规则的条件是：最近 5 分钟内 kube-state-metrics 报告过这个原因，并且持续 15 分钟。循环期间这个容器不提供服务；如果所有副本都在循环，这个负载就等于挂了。',
      causes: [
        '应用启动即退出：配置值写错、缺环境变量、数据库迁移失败。',
        '依赖连不上（数据库、消息队列、其它服务），进程直接退出而不是重试。',
        '容器超出内存限制被杀，`lastState.terminated.reason` 显示 `OOMKilled`，退出码 137。',
        '存活探针（liveness probe）太严，或者在应用就绪前就开始检测，把正常的容器反复杀掉。',
        '镜像的启动命令或 entrypoint 写错，或者镜像的 CPU 架构不对。',
      ],
      diagnostics: `## 定位出错的容器

按告警标签填写命名空间、Pod 和容器名。以下命令只读取目标 Pod：

\`\`\`bash
ns=default
pod=checkout-7b9c4d6f8-example
container=checkout
kubectl get pod "$pod" -n "$ns" -o wide
kubectl logs "$pod" -n "$ns" -c "$container" --previous --tail=100
kubectl describe pod "$pod" -n "$ns"
\`\`\`

从上一次日志查启动错误，从容器上次终止原因和 Events 查 OOM 或探针失败。退出码 137 本身不能证明 OOM，还要看是否为 \`OOMKilled\`。上一次实例的日志不可用时，查询集中日志系统。多容器 Pod 应把 \`-c\` 设为告警中指出的容器。

修复工作负载配置中的原因后，若 Pod 已重建，先把变量更新为新 Pod 名再观察：

\`\`\`bash
kubectl get pod "$pod" -n "$ns" -w
\`\`\`

预期结果：目标容器就绪，重启次数不再增加。最近五分钟仍包含 \`CrashLoopBackOff\` 样本时，告警可能暂未恢复；先确认没有新的重启，再观察告警消退。参考 [Kubernetes Pod 排障](https://kubernetes.io/docs/tasks/debug/debug-application/debug-running-pod/)。`,
      notes: [
        '想最快看到上一次为什么退出，执行 `kubectl get pod <pod> -n <ns> -o jsonpath=\'{.status.containerStatuses[*].lastState.terminated}\'`，会打印退出原因、退出码和时间。',
      ],
    },
  },

  KubePodNotReady: {
    service: 'kubernetes',
    related: ['KubeContainerWaiting', 'KubePodCrashLooping', 'KubeNodeNotReady', 'KubeQuotaAlmostFull'],
    en: {
      meaning:
        'A Pod that is not owned by a Job has been in the `Pending`, `Unknown` or `Failed` phase for 15 minutes. A Pending Pod has not started all its containers (often it has not even been scheduled), an Unknown Pod usually sits on a node that has stopped reporting, and a Failed Pod has terminated for good. Either way the Pod is not serving, and the workload is running with fewer replicas than it asked for.',
      causes: [
        'No node can take the Pod: not enough CPU or memory to satisfy its requests, or node selectors, affinity rules and taints rule out every node.',
        'A PersistentVolumeClaim it mounts is not bound, or the volume is in a different zone from every eligible node.',
        'The image cannot be pulled (wrong name or tag, missing `imagePullSecrets`, registry rate limits).',
        'The node it runs on lost contact with the control plane, which puts the Pod into `Unknown`.',
        'The namespace hit its ResourceQuota, so the Pod could not be admitted.',
      ],
      notes: [
        'Despite its name, the rule looks at the Pod phase, not the `Ready` condition. A Pod that is `Running` but failing its readiness probe does not trigger it; KubeDeploymentReplicasMismatch or KubeStatefulSetReplicasMismatch usually catch that case.',
        'Pods owned by Jobs are excluded, so finished or failed batch work does not page anyone through this rule. Use KubeJobFailed for those.',
      ],
    },
    zh: {
      meaning:
        '一个不属于 Job 的 Pod 已经处于 `Pending`、`Unknown` 或 `Failed` 阶段 15 分钟。Pending 表示容器还没全部启动（常常是还没调度上）；Unknown 通常是所在节点失联；Failed 表示 Pod 已经终止、不会再起来。无论哪种，这个 Pod 都没在提供服务，负载的实际副本数低于期望值。',
      causes: [
        '没有节点能接收这个 Pod：CPU 或内存不够满足 requests，或者节点选择器、亲和性规则、污点把所有节点都排除了。',
        '挂载的 PVC 没有绑定，或者卷所在的可用区与所有可调度节点都不一致。',
        '镜像拉不下来（名字或标签写错、缺 `imagePullSecrets`、镜像仓库限流）。',
        'Pod 所在节点与控制面失联，Pod 被标成 `Unknown`。',
        '命名空间的 ResourceQuota 用满，Pod 无法创建。',
      ],
      notes: [
        '名字叫 NotReady，但规则看的是 Pod 阶段，不是 `Ready` 状态。`Running` 但就绪探针失败的 Pod 不会触发它，这种情况通常由 KubeDeploymentReplicasMismatch 或 KubeStatefulSetReplicasMismatch 发现。',
        '属于 Job 的 Pod 被排除在外，批处理任务结束或失败不会通过这条规则告警，那种情况看 KubeJobFailed。',
      ],
    },
  },

  KubeContainerWaiting: {
    service: 'kubernetes',
    related: ['KubePodCrashLooping', 'KubePodNotReady'],
    en: {
      meaning:
        'A container has been in the `Waiting` state for more than an hour: it is neither running nor terminated. The waiting reason tells you which step it is stuck on, from pulling the image to mounting volumes to the back-off between crash restarts.',
      causes: [
        '`ImagePullBackOff` or `ErrImagePull`: wrong image name or tag, missing pull credentials, or the registry is unreachable or rate limiting.',
        '`CreateContainerConfigError`: a ConfigMap, Secret or key that the container references does not exist.',
        '`ContainerCreating` for a long time: a volume cannot be attached or mounted, or the network plugin cannot set up the Pod network.',
        '`CrashLoopBackOff`: the container keeps crashing; KubePodCrashLooping fires as well.',
        '`PodInitializing`: an init container has not finished.',
      ],
      notes: [
        'The rule sums `kube_pod_container_status_waiting_reason` without filtering on the reason, so every waiting reason counts. Group the alert by the `reason` label, or check it with `kubectl get pod <pod> -n <ns> -o jsonpath=\'{.status.containerStatuses[*].state.waiting}\'`.',
      ],
    },
    zh: {
      meaning:
        '一个容器处于 `Waiting` 状态已经超过 1 小时：既没运行，也没终止。等待原因说明它卡在哪一步，可能是拉镜像、挂卷，也可能是崩溃重启之间的退避等待。',
      causes: [
        '`ImagePullBackOff` 或 `ErrImagePull`：镜像名或标签写错、缺拉取凭据、镜像仓库不可达或限流。',
        '`CreateContainerConfigError`：容器引用的 ConfigMap、Secret 或其中的 key 不存在。',
        '长时间 `ContainerCreating`：卷挂载失败，或者网络插件没能给 Pod 配好网络。',
        '`CrashLoopBackOff`：容器反复崩溃，KubePodCrashLooping 也会同时告警。',
        '`PodInitializing`：init 容器还没执行完。',
      ],
      notes: [
        '规则对 `kube_pod_container_status_waiting_reason` 求和时没有按原因过滤，所有等待原因都算。可以按 `reason` 标签给告警分组，或者用 `kubectl get pod <pod> -n <ns> -o jsonpath=\'{.status.containerStatuses[*].state.waiting}\'` 查看。',
      ],
    },
  },

  KubeNodeNotReady: {
    service: 'kubernetes',
    related: ['KubeletDown', 'KubePodNotReady', 'KubeletTooManyPods'],
    en: {
      meaning:
        "A node's `Ready` condition has not been `True` for 15 minutes; it is either `False` (the kubelet reports a problem) or `Unknown` (the kubelet has stopped reporting). New Pods are not scheduled there, and Pods already on it are evicted once the not-ready or unreachable taint outlasts their toleration, which is 300 seconds by default.",
      causes: [
        'The kubelet or the container runtime (containerd, CRI-O) has stopped or keeps restarting.',
        'The node cannot reach the API server: network partition, firewall change, or a broken route.',
        'The node is out of resources: memory, disk, or process IDs, so the kubelet itself cannot work.',
        'The kubelet client certificate expired and the node can no longer authenticate.',
        'The machine was shut down, rebooted or reclaimed (for example a spot instance) without being drained.',
      ],
      notes: [
        'The expression `status="true" == 0` covers both `False` and `Unknown`. `kubectl describe node <node>` shows which one and the last heartbeat time, which separates "the kubelet says something is wrong" from "the kubelet is gone".',
      ],
    },
    zh: {
      meaning:
        '节点的 `Ready` 状态已经 15 分钟不是 `True`：要么是 `False`（kubelet 报告了问题），要么是 `Unknown`（kubelet 不再上报）。新的 Pod 不会再调度上来；节点上已有的 Pod，在 not-ready 或 unreachable 污点持续时间超过它的容忍时间（默认 300 秒）后会被驱逐。',
      causes: [
        'kubelet 或容器运行时（containerd、CRI-O）停止或反复重启。',
        '节点连不上 API Server：网络分区、防火墙变更、路由故障。',
        '节点资源耗尽：内存、磁盘或进程号用光，kubelet 自己都跑不动。',
        'kubelet 客户端证书过期，节点无法再通过认证。',
        '机器被关机、重启或回收（比如竞价实例），事先没有 drain。',
      ],
      notes: [
        '表达式 `status="true" == 0` 同时覆盖 `False` 和 `Unknown` 两种情况。`kubectl describe node <node>` 能看到是哪一种以及最后一次心跳时间，据此区分「kubelet 报告有问题」和「kubelet 已经失联」。',
      ],
    },
  },

  KubeletDown: {
    service: 'kubernetes',
    related: ['KubeNodeNotReady'],
    en: {
      meaning:
        'Prometheus has no kubelet target reporting `up == 1`. Because the rule wraps the whole selector in `absent()`, it only fires when every kubelet is missing or failing to scrape. One broken node does not trigger it. When it fires you lose kubelet and cAdvisor metrics (container CPU and memory, volume usage) for the whole cluster, and any rule built on them goes quiet.',
      causes: [
        'The scrape configuration changed: the ServiceMonitor for the kubelet was deleted, or its selector, port name or path no longer matches.',
        'Prometheus cannot authenticate to the kubelet on port 10250: an expired or missing bearer token, a TLS verification error, or RBAC that no longer grants `nodes/metrics`.',
        'A network policy or firewall now blocks Prometheus from reaching the nodes.',
        'Less often, the kubelets really are down across the cluster, for example after a bad configuration rollout.',
      ],
      notes: [
        'A single dead kubelet shows up as KubeNodeNotReady, not as this alert. Treat KubeletDown first as a monitoring problem: open the Prometheus `/targets` page and read the scrape error for the kubelet job.',
      ],
    },
    zh: {
      meaning:
        'Prometheus 里没有任何一个 kubelet 目标处于 `up == 1`。规则把整个选择器包在 `absent()` 里，所以只有所有 kubelet 都消失或都抓取失败时才会触发，单个节点坏了不会触发。它一响，整个集群的 kubelet 和 cAdvisor 指标（容器 CPU、内存、卷用量）都断了，依赖这些指标的规则也会跟着失声。',
      causes: [
        '采集配置变了：kubelet 的 ServiceMonitor 被删，或者它的选择器、端口名、路径对不上了。',
        'Prometheus 在 10250 端口上认证不了 kubelet：bearer token 过期或缺失、TLS 校验失败，或者 RBAC 不再授予 `nodes/metrics` 权限。',
        '网络策略或防火墙挡住了 Prometheus 到节点的访问。',
        '少见情况：集群里的 kubelet 真的全挂了，比如推了一份错误配置。',
      ],
      notes: [
        '单个 kubelet 挂掉表现为 KubeNodeNotReady，而不是这条告警。KubeletDown 响了，先按监控链路的问题处理：打开 Prometheus 的 `/targets` 页面，看 kubelet 任务的抓取报错。',
      ],
    },
  },

  KubePersistentVolumeFillingUp: {
    service: 'kubernetes',
    related: ['KubePersistentVolumeInodesFillingUp', 'KubePersistentVolumeErrors', 'KubeStatefulSetReplicasMismatch'],
    en: {
      meaning:
        'A PersistentVolume has less than 3% of its space left, as reported by the kubelet on the node that mounts it. Databases, queues and other stateful services usually stop accepting writes or crash once the volume is full, so this one is critical.',
      causes: [
        'Data has simply grown: tables, indexes, topic logs or object counts outpaced the size chosen at creation.',
        'Retention or cleanup stopped working: log rotation, compaction, TTL jobs or backups that delete old copies.',
        'Temporary files, dumps or core files written to the data volume and never removed.',
        'The volume was sized for a test environment and reused in production.',
      ],
      notes: [
        'Volumes mounted read-only by many Pods (`ReadOnlyMany`) are skipped. You can also silence one PVC by labelling it `excluded_from_alerts=true`, but kube-state-metrics only exports PVC labels that are listed in its `--metric-labels-allowlist` flag, so add that label there first.',
        'The metrics come from the kubelet (`kubelet_volume_stats_*`). Volumes whose driver does not report usage statistics never produce them, so the rule stays silent for those volumes.',
      ],
    },
    zh: {
      meaning:
        '一个 PersistentVolume 剩余空间不足 3%，数据来自挂载它的节点上的 kubelet。数据库、队列等有状态服务在卷写满后通常会拒绝写入或直接崩溃，所以这条是紧急级别。',
      causes: [
        '数据正常增长：表、索引、topic 日志或对象数量超过了创建时预估的大小。',
        '保留或清理机制失效：日志轮转、compaction、TTL 任务、清理旧备份的任务没在跑。',
        '临时文件、导出文件或 core 文件写进了数据卷，没人清理。',
        '卷按测试环境的大小创建，后来直接用到了生产。',
      ],
      notes: [
        '被多个 Pod 只读挂载（`ReadOnlyMany`）的卷不告警。也可以给某个 PVC 打上 `excluded_from_alerts=true` 标签来屏蔽，但 kube-state-metrics 只导出 `--metric-labels-allowlist` 参数里列出的 PVC 标签，要先把这个标签加进去。',
        '指标来自 kubelet（`kubelet_volume_stats_*`）。存储驱动不上报用量统计的卷不会有这些指标，规则对它们不起作用。',
      ],
    },
  },

  KubeDeploymentReplicasMismatch: {
    service: 'kubernetes',
    related: ['KubeDeploymentRolloutStuck', 'KubePodNotReady', 'KubePodCrashLooping', 'KubeHpaMaxedOut'],
    en: {
      meaning:
        'A Deployment has had fewer available replicas than it asks for, for 15 minutes, while no rollout is in progress: the number of updated replicas has not changed in the last 10 minutes. Some replicas are missing or unready, so the service runs below its planned capacity.',
      causes: [
        'New Pods cannot be scheduled: not enough CPU or memory, or affinity rules and taints leave no eligible node.',
        'Pods are crash looping or failing their readiness probe, so they never count as available.',
        'Images cannot be pulled on some nodes.',
        'The namespace quota is exhausted, so the ReplicaSet cannot create the missing Pods (look for `exceeded quota` events on the ReplicaSet).',
        'A node failure removed replicas and the replacements are stuck for one of the reasons above.',
      ],
      notes: [
        'The `changes(...[10m]) == 0` clause keeps the rule quiet during a normal rolling update. A rollout that stops making progress is reported by KubeDeploymentRolloutStuck instead.',
      ],
    },
    zh: {
      meaning:
        '一个 Deployment 的可用副本数已经 15 分钟低于期望值，并且当前没有在发布（最近 10 分钟内已更新副本数没有变化）。有副本缺失或未就绪，服务在低于计划容量的状态下运行。',
      causes: [
        '新 Pod 调度不上去：CPU 或内存不够，或者亲和性规则、污点让所有节点都不满足条件。',
        'Pod 在崩溃循环或就绪探针一直失败，始终不计入可用副本。',
        '部分节点上拉不下镜像。',
        '命名空间配额用满，ReplicaSet 创建不了缺的 Pod（看 ReplicaSet 上的 `exceeded quota` 事件）。',
        '节点故障带走了副本，替补的 Pod 又因为上面某个原因卡住。',
      ],
      notes: [
        '`changes(...[10m]) == 0` 这一段让规则在正常滚动发布期间保持安静。发布本身卡住不动时，告警的是 KubeDeploymentRolloutStuck。',
      ],
    },
  },

  KubeDeploymentRolloutStuck: {
    service: 'kubernetes',
    related: ['KubeDeploymentReplicasMismatch', 'KubePodCrashLooping', 'KubeContainerWaiting'],
    en: {
      meaning:
        "A Deployment's `Progressing` condition is `False`. Kubernetes sets this, with reason `ProgressDeadlineExceeded`, when a rollout has not made progress within `progressDeadlineSeconds` (600 seconds by default). Kubernetes does not roll back on its own: old and new ReplicaSets stay as they are, so you may be running a mix of versions until someone acts.",
      causes: [
        'The new version crashes or fails its readiness probe, so new Pods never become available.',
        'The new Pods cannot be scheduled, or their image cannot be pulled.',
        'The new version needs more CPU or memory than the namespace quota or the nodes have left.',
        '`maxUnavailable` is 0 and the cluster has no room for the extra surge Pod.',
      ],
      notes: [
        '`kubectl rollout status deploy/<name> -n <ns>` exits with an error once the deadline is exceeded, so the same signal can fail a CI/CD pipeline before this alert fires.',
      ],
    },
    zh: {
      meaning:
        'Deployment 的 `Progressing` 状态为 `False`。发布在 `progressDeadlineSeconds`（默认 600 秒）内没有进展时，Kubernetes 会把它置为 False，原因是 `ProgressDeadlineExceeded`。Kubernetes 不会自动回滚：新旧 ReplicaSet 保持原样，在有人处理之前，线上可能是新旧版本混跑。',
      causes: [
        '新版本崩溃或就绪探针失败，新 Pod 一直不可用。',
        '新 Pod 调度不上去，或者镜像拉不下来。',
        '新版本需要的 CPU 或内存超过了命名空间配额或节点剩余容量。',
        '`maxUnavailable` 为 0，而集群没有空间放下额外的 surge Pod。',
      ],
      notes: [
        '超过期限后 `kubectl rollout status deploy/<name> -n <ns>` 会报错退出，CI/CD 流水线可以靠它在这条告警之前就失败。',
      ],
    },
  },

  KubeStatefulSetReplicasMismatch: {
    service: 'kubernetes',
    related: ['KubePodNotReady', 'KubePersistentVolumeFillingUp', 'KubePersistentVolumeErrors', 'KubeDeploymentReplicasMismatch'],
    en: {
      meaning:
        'A StatefulSet has had a different number of ready replicas than it runs, for 15 minutes, with no update in progress. Stateful services are often quorum-based (etcd, ZooKeeper, Kafka, databases), so one missing replica can mean reduced redundancy, and two can mean an outage.',
      causes: [
        "A Pod's PersistentVolumeClaim cannot bind or attach, for example because the volume is in a different zone from the node (`volume node affinity conflict`).",
        "A replica is crash looping or failing its readiness probe, often because its data on disk is corrupted or its peers won't let it rejoin.",
        'The Pod cannot be scheduled: no node fits its requests, anti-affinity rules, or zone constraints.',
        'With the default `OrderedReady` pod management policy, one stuck Pod blocks every Pod with a higher ordinal from being created.',
      ],
      notes: [
        'Check Pods by ordinal (`<name>-0`, `<name>-1`, …). The lowest ordinal that is not ready is usually the one to fix; the rest are waiting behind it.',
      ],
    },
    zh: {
      meaning:
        '一个 StatefulSet 的就绪副本数已经 15 分钟与实际副本数不一致，并且当前没有在更新。有状态服务往往依赖多数派（etcd、ZooKeeper、Kafka、数据库），少一个副本可能意味着冗余下降，少两个就可能直接不可用。',
      causes: [
        'Pod 的 PVC 绑定或挂载失败，比如卷和节点不在同一个可用区（`volume node affinity conflict`）。',
        '某个副本在崩溃循环或就绪探针失败，常见原因是磁盘上的数据损坏，或者其它成员不让它重新加入。',
        'Pod 调度不上去：没有节点满足它的 requests、反亲和性规则或可用区约束。',
        '默认的 `OrderedReady` Pod 管理策略下，一个 Pod 卡住，序号比它大的 Pod 都不会被创建。',
      ],
      notes: [
        '按序号检查 Pod（`<name>-0`、`<name>-1`……）。序号最小的那个未就绪 Pod 通常就是要修的，后面的都在排队等它。',
      ],
    },
  },

  KubeJobFailed: {
    service: 'kubernetes',
    related: ['KubeJobNotCompleted', 'KubePodCrashLooping'],
    en: {
      meaning:
        'A Job has been marked `Failed` (`kube_job_failed > 0`): it used up its `backoffLimit` (6 retries by default) or ran past `activeDeadlineSeconds`, and the batch work it was meant to do (a backup, a report, a data sync) did not happen.',
      causes: [
        'The task itself errors out: bad input data, a failed query, a dependency that is down.',
        'Pods are killed for exceeding their memory limit, or evicted from a node under pressure.',
        'The Job ran longer than `activeDeadlineSeconds`.',
        'The container image or command changed and no longer works with the Job arguments.',
      ],
      diagnostics: `## Check which Job failed

Copy the namespace and \`job_name\` from the alert. Replace these example values before running:

\`\`\`bash
ns=default
job=nightly-report-example
kubectl get job "$job" -n "$ns" -o yaml
kubectl describe job "$job" -n "$ns"
kubectl get pods -n "$ns" -l "batch.kubernetes.io/job-name=$job"
\`\`\`

Expected result: the Job's conditions explain the terminal failure, while its Pods identify the failed attempt. Choose a failed Pod from the list and read its logs with \`kubectl logs POD_NAME -n "$ns" --all-containers=true --tail=100\`. A Job can have multiple attempts; logs from one Pod do not cover all attempts. If the selector returns no Pods, inspect the Job's \`.spec.selector\` and check whether its Pods were already cleaned up.

## Verify recovery without hiding a failed run

For a CronJob, a later successful Job does not remove the old failed Job. Check each Job's owner, completion state and output before deciding whether a rerun is needed. A rerun may repeat writes or payments, so confirm the task's retry behavior first.

Expected result: the replacement run has condition \`Complete=True\` and its expected output exists. Preserve failure logs before any approved cleanup; deleting the failed Job also deletes its Pods. After cleanup and the next scrape/evaluation, the old Job's alert should disappear. Do not delete it just to silence an unexplained failure. See [Kubernetes Job termination and cleanup](https://kubernetes.io/docs/concepts/workloads/controllers/job/#job-termination-and-cleanup).`,
      notes: [
        'The alert keeps firing for as long as the failed Job object exists, even after a later run succeeds. Preserve its logs and verify the replacement run before cleanup. For CronJobs, `failedJobsHistoryLimit` (1 by default) controls how many failed Jobs are kept.',
      ],
    },
    zh: {
      meaning:
        '一个 Job 被标记为 `Failed`（`kube_job_failed > 0`）：它用完了 `backoffLimit`（默认重试 6 次），或者超过了 `activeDeadlineSeconds`，原本要做的批处理工作（备份、报表、数据同步）没有完成。',
      causes: [
        '任务本身出错：输入数据有问题、查询失败、依赖服务不可用。',
        'Pod 超出内存限制被杀，或者在资源紧张的节点上被驱逐。',
        'Job 运行时间超过 `activeDeadlineSeconds`。',
        '容器镜像或命令改了，和 Job 的参数对不上了。',
      ],
      diagnostics: `## 确认是哪一个 Job 失败

从告警中复制命名空间和 \`job_name\`，替换以下示例值后执行：

\`\`\`bash
ns=default
job=nightly-report-example
kubectl get job "$job" -n "$ns" -o yaml
kubectl describe job "$job" -n "$ns"
kubectl get pods -n "$ns" -l "batch.kubernetes.io/job-name=$job"
\`\`\`

预期结果：Job 的 conditions 说明最终失败原因，Pod 列表指出失败的执行实例。选取失败 Pod 后，用 \`kubectl logs POD_NAME -n "$ns" --all-containers=true --tail=100\` 查看日志。一个 Job 可能尝试多次，一个 Pod 的日志不代表全部尝试。若选择器没有返回 Pod，检查 Job 的 \`.spec.selector\`，并确认 Pod 是否已清理。

## 验证恢复，不掩盖失败的执行

CronJob 后续生成的 Job 成功，不会移除旧的失败 Job。先核对各 Job 的所属 CronJob、完成状态和产出，再决定是否补跑。补跑可能重复写数据或执行支付，应先确认任务的重试行为。

预期结果：新执行的 Job 为 \`Complete=True\`，业务产出也符合预期。清理前先保留失败日志，并按既有流程确认；删除失败 Job 也会删除其 Pod。清理后等待下一次采集和规则评估，旧 Job 的告警应消失。不要仅为静音而删除尚未查清的失败任务。参考 [Kubernetes Job 终止与清理](https://kubernetes.io/docs/concepts/workloads/controllers/job/#job-termination-and-cleanup)。`,
      notes: [
        '只要失败的 Job 对象还在，这条告警就会一直响，哪怕后来的执行已经成功。清理前先保留日志，并验证新执行的结果。CronJob 保留多少个失败 Job 由 `failedJobsHistoryLimit` 控制（默认 1）。',
      ],
    },
  },

  KubeHpaMaxedOut: {
    service: 'kubernetes',
    related: ['KubeHpaReplicasMismatch', 'KubeCPUOvercommit', 'KubeMemoryOvercommit', 'KubeDeploymentReplicasMismatch'],
    en: {
      meaning:
        'A HorizontalPodAutoscaler has been running at `maxReplicas` for 15 minutes. It cannot add more replicas, so if load keeps rising, each replica takes more of it and latency or error rates follow.',
      causes: [
        'Real growth in traffic or work that has outgrown the configured maximum.',
        '`maxReplicas` was set low on purpose (for cost or a downstream limit) and is now the bottleneck.',
        'The target is too low for the metric. For CPU, utilization is measured against requests, so a container with small requests looks busy all the time.',
        'The application slowed down (a slow dependency, a regression), so each replica handles less and the HPA keeps scaling out.',
      ],
      diagnostics: `## Diagnose the maxed-out HPA

Set these values from the alert labels. The commands only read the HPA and workload state:

\`\`\`bash
ns=default
hpa=checkout-api
kubectl get hpa "$hpa" -n "$ns" -o wide
kubectl describe hpa "$hpa" -n "$ns"
kubectl get pods -n "$ns"
\`\`\`

In \`kubectl describe hpa\`, read three sections first:

- **Metrics (current / target)** and **Replicas (\`current\` / \`desired\` / \`maxReplicas\`)**: confirm how far above target the metric sits and whether all desired replicas are actually \`Ready\`.
- **Conditions**: \`ScalingLimited=True\` with \`Reason: TooManyReplicas\` confirms the HPA is capped by \`maxReplicas\`. If \`ScalingActive=False\` or \`AbleToScale=False\`, fix the metrics pipeline (metrics-server / custom metrics adapter) or target reference before touching replica limits.
- **Pod scheduling and requests**: if Pods are \`Pending\`, check node capacity or the cluster autoscaler before raising \`maxReplicas\`. If CPU utilization looks pinned near 100% while actual core usage is low (check \`kubectl top pods -n "$ns"\`), review the container's CPU \`requests\`, because HPA percentage targets are calculated against \`requests\`, not \`limits\`.

Choose the fix that matches what you found:

- **Real load growth with cluster headroom**: raise \`spec.maxReplicas\` in your workload manifest or HPA spec after confirming downstream databases and APIs can take the extra concurrency.
- **Cluster out of headroom**: add nodes (or raise cluster autoscaler limits) before increasing \`maxReplicas\`.
- **Per-replica regression**: inspect recent deploys, latency profiles and slow dependencies rather than scaling out indefinitely.

After applying the change, watch the HPA stabilize:

\`\`\`bash
kubectl get hpa "$hpa" -n "$ns" -w
\`\`\`

Expected result: new replicas become \`Ready\`, the observed metric settles below target (or \`currentReplicas < maxReplicas\`), and request latency and error rate recover under the same load. The alert clears once the HPA stays below \`maxReplicas\` on the next evaluation. See [Kubernetes HPA walkthrough](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale-walkthrough/).`,
      notes: [
        'Raising `maxReplicas` only helps if the cluster has room for the extra Pods. Check KubeCPUOvercommit and KubeMemoryOvercommit, or the cluster autoscaler, before you raise it.',
      ],
    },
    zh: {
      meaning:
        '一个 HorizontalPodAutoscaler 已经在 `maxReplicas` 上运行了 15 分钟。它不能再加副本，如果负载继续上涨，压力会摊到每个副本身上，延迟和错误率随之上升。',
      causes: [
        '流量或任务量确实增长，超过了配置的上限。',
        '`maxReplicas` 是有意设低的（出于成本或下游承载能力），现在成了瓶颈。',
        '目标值相对指标设得太低。CPU 利用率是按 requests 计算的，requests 设得很小的容器会一直显得很忙。',
        '应用变慢了（依赖变慢、版本回归），每个副本处理得更少，HPA 只能不停扩容。',
      ],
      diagnostics: `## 排查触及上限的 HPA

按告警标签填写命名空间和 HPA 名称。以下命令只读取当前状态：

\`\`\`bash
ns=default
hpa=checkout-api
kubectl get hpa "$hpa" -n "$ns" -o wide
kubectl describe hpa "$hpa" -n "$ns"
kubectl get pods -n "$ns"
\`\`\`

在 \`kubectl describe hpa\` 输出里先看三处：

- **Metrics（当前值 / 目标值）与 Replicas（\`current\` / \`desired\` / \`maxReplicas\`）**：确认指标超出目标多少，以及已有副本是否全部 \`Ready\`。
- **Conditions**：\`ScalingLimited=True\` 且原因为 \`TooManyReplicas\` 说明确实被 \`maxReplicas\` 顶住；如果出现 \`ScalingActive=False\` 或 \`AbleToScale=False\`，先排查 metrics-server / 自定义指标管道或目标负载引用，不要急着改上限。
- **Pod 调度与 requests**：如果存在 \`Pending\` Pod，说明节点资源吃紧或集群自动扩缩容受限，单纯提高 \`maxReplicas\` 无效。如果 \`kubectl top pods -n "$ns"\` 显示实际核数不高但 CPU 利用率居高不下，检查容器的 CPU \`requests\`（HPA 百分比按 \`requests\` 而非 \`limits\` 计算）。

按定位结果选择处置方式：

- **真实业务增长且集群有余量**：确认下游数据库或接口能承受更高并发后，在 GitOps 配置或 HPA 规格里调大 \`spec.maxReplicas\`。
- **集群无余量**：先扩节点或调高集群自动扩缩容上限，再调大 \`maxReplicas\`。
- **单副本性能退化**：排查近期发布、慢查询或下游依赖耗时，不要靠无限扩副本兜底。

调整后持续观察 HPA 状态：

\`\`\`bash
kubectl get hpa "$hpa" -n "$ns" -w
\`\`\`

预期结果：新增副本就绪，当前指标回落到目标值以下（或 \`currentReplicas < maxReplicas\`），同等负载下接口延迟和错误率恢复正常。HPA 脱离 \`maxReplicas\` 后，等待下一次规则评估告警即会恢复。参考 [Kubernetes HPA 演练指南](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale-walkthrough/)。`,
      notes: [
        '只有集群还放得下更多 Pod，调大 `maxReplicas` 才有用。调之前先看 KubeCPUOvercommit、KubeMemoryOvercommit，或者集群自动扩缩容的状态。',
      ],
    },
  },

  KubeCPUOvercommit: {
    service: 'kubernetes',
    related: ['KubeMemoryOvercommit', 'KubeCPUQuotaOvercommit', 'KubeHpaMaxedOut'],
    en: {
      meaning:
        'The CPU requested by all Pods in the cluster is more than the cluster could provide if its largest node went away. In other words, the cluster cannot survive losing one node: the Pods from that node would have nowhere to be rescheduled. It is a capacity warning, not an outage, and it is about requests, not actual CPU usage.',
      causes: [
        'Workloads grew (more replicas, HPAs scaling out) without the node pool growing.',
        'Nodes were removed or scaled down, by hand or by an autoscaler.',
        'Requests are set far above what containers actually use, so the cluster looks fuller than it is.',
        'One node is much larger than the others, so the "lose the largest node" reserve is big.',
      ],
      notes: [
        'The expression uses the `namespace_cpu:kube_pod_container_resource_requests:sum` recording rule from kubernetes-mixin. Without that recording rule loaded, the rule never fires.',
      ],
    },
    zh: {
      meaning:
        '集群里所有 Pod 申请的 CPU，已经超过「去掉最大那台节点后」集群能提供的量。换句话说，集群扛不住任何一台节点宕机：那台节点上的 Pod 将无处可调度。这是容量预警，不是故障；它看的是 requests，不是实际 CPU 用量。',
      causes: [
        '负载增长（副本数增加、HPA 扩容），节点池却没有跟着扩。',
        '节点被手动或被自动扩缩容缩掉了。',
        'requests 设得远高于容器实际用量，集群看起来比实际更满。',
        '有一台节点比其它节点大很多，「去掉最大节点」预留的量就很大。',
      ],
      notes: [
        '表达式用到 kubernetes-mixin 里的 recording rule `namespace_cpu:kube_pod_container_resource_requests:sum`。没加载这条 recording rule，规则永远不会触发。',
      ],
    },
  },

  KubeMemoryOvercommit: {
    service: 'kubernetes',
    related: ['KubeCPUOvercommit', 'KubeMemoryQuotaOvercommit', 'KubeHpaMaxedOut'],
    en: {
      meaning:
        'The memory requested by all Pods in the cluster is more than the cluster could provide if its largest node went away, so a single node failure would leave Pods unschedulable. Like its CPU twin it is about requests, not usage, but memory is less forgiving: Pods that do not fit stay Pending instead of running slower.',
      causes: [
        'Workloads grew without the node pool growing.',
        'Nodes were removed or scaled down.',
        'Memory requests are set well above actual usage.',
        'One node is much larger than the rest, so the reserve for losing it is large.',
      ],
      notes: [
        'The expression uses the `namespace_memory:kube_pod_container_resource_requests:sum` recording rule from kubernetes-mixin. Without it, the rule never fires.',
      ],
    },
    zh: {
      meaning:
        '集群里所有 Pod 申请的内存，已经超过「去掉最大那台节点后」集群能提供的量，任何一台节点宕机都会让一部分 Pod 无处可调度。和 CPU 那条一样，看的是 requests 而不是实际用量；但内存没有弹性，放不下的 Pod 会一直 Pending，而不是跑得慢一点。',
      causes: [
        '负载增长，节点池没有跟着扩。',
        '节点被缩掉了。',
        '内存 requests 设得远高于实际用量。',
        '有一台节点比其它节点大很多，为它预留的量就很大。',
      ],
      notes: [
        '表达式用到 kubernetes-mixin 里的 recording rule `namespace_memory:kube_pod_container_resource_requests:sum`。没加载它，规则永远不会触发。',
      ],
    },
  },

  KubeAPIErrorBudgetBurn: {
    service: 'kubernetes',
    related: ['KubeAPIDown', 'KubeClientErrors', 'KubeAggregatedAPIDown'],
    en: {
      meaning:
        'The Kubernetes API server is failing or slowing down requests fast enough to use up its error budget early. The rules use the multi-window burn-rate method from the Google SRE workbook against a 99% availability target. Each pairs a long and a short window, and both must exceed the threshold: 14.4 over 1h and 5m, and 6 over 6h and 30m, are critical; 3 over 1d and 2h, and 1 over 3d and 6h, are warnings. At a burn rate of 14.4 a 30-day error budget is gone in about two days. Controllers, kubectl and CI pipelines all go through the API server, so its errors spread everywhere.',
      causes: [
        'etcd is slow, most often because of disk latency, which drags down writes in particular.',
        'Clients issue expensive requests, such as LIST calls across all namespaces without a `resourceVersion`, which push latency past the SLO.',
        'An aggregated API (metrics-server, an admission webhook backend) is failing, and requests that depend on it fail with it.',
        'An admission webhook is slow or down, and every write it intercepts waits for it.',
        'The API server is short of CPU or memory, or one replica of several is unhealthy.',
      ],
      notes: [
        'The expressions read the `apiserver_request:burnrate*` recording rules from kubernetes-mixin. Load those recording rules too, or the rules never fire.',
      ],
    },
    zh: {
      meaning:
        'Kubernetes API Server 失败或变慢的请求太多，正在提前耗尽错误预算。规则采用 Google SRE Workbook 的多窗口燃烧率方法，可用性目标为 99%。每条规则搭配一长一短两个窗口，两个都超过阈值才触发：1h 与 5m 超过 14.4、6h 与 30m 超过 6 为紧急；1d 与 2h 超过 3、3d 与 6h 超过 1 为警告。燃烧率 14.4 时，30 天的错误预算大约两天就会用完。控制器、kubectl、CI 流水线都要经过 API Server，它出错会波及所有地方。',
      causes: [
        'etcd 变慢，最常见的是磁盘延迟高，写请求受影响最明显。',
        '客户端发起昂贵请求，比如不带 `resourceVersion` 的全命名空间 LIST，把延迟推过了 SLO。',
        '某个聚合 API（metrics-server、准入 webhook 的后端）出故障，依赖它的请求跟着失败。',
        '准入 webhook 变慢或宕机，被它拦截的每个写请求都要等它。',
        'API Server 自身 CPU 或内存不够，或者多个副本中有一个不健康。',
      ],
      notes: [
        '表达式读的是 kubernetes-mixin 里的 recording rule `apiserver_request:burnrate*`。要一并加载这些 recording rule，否则规则永远不会触发。',
      ],
    },
  },

  KubeQuotaAlmostFull: {
    service: 'kubernetes',
    related: ['KubeQuotaFullyUsed', 'KubeQuotaExceeded', 'KubePodNotReady'],
    en: {
      meaning:
        'A namespace is using between 90% and 100% of one of its ResourceQuota limits (CPU, memory, Pod count, storage and so on). Nothing is broken yet. Once the quota is full, the API server rejects new Pods and objects in that namespace, which typically shows up as a failed rollout or a scale-out that never happens.',
      causes: [
        'The team has grown its workloads and the quota was never revisited.',
        'An HPA scaled out and is now near the ceiling the quota allows.',
        'Finished Pods, old ReplicaSets or unused PVCs still count against the quota.',
        'A rollout needs room for surge Pods on top of the current replicas.',
      ],
      notes: [
        'This is an info-level rule meant for the namespace owner. KubeQuotaFullyUsed and KubeQuotaExceeded are the louder follow-ups.',
      ],
    },
    zh: {
      meaning:
        '一个命名空间的某项 ResourceQuota（CPU、内存、Pod 数、存储等）已用到 90% 到 100% 之间。现在还没出问题；配额一旦用满，API Server 会拒绝在这个命名空间创建新的 Pod 和对象，通常表现为发布失败，或者该扩容时扩不出来。',
      causes: [
        '团队的负载增长了，配额一直没调整。',
        'HPA 扩容后接近了配额允许的上限。',
        '已结束的 Pod、旧的 ReplicaSet、不再使用的 PVC 仍然占着配额。',
        '发布时需要在现有副本之外再放下 surge Pod。',
      ],
      notes: [
        '这是提醒级别的规则，应该发给命名空间的负责人。更紧急的后续告警是 KubeQuotaFullyUsed 和 KubeQuotaExceeded。',
      ],
    },
  },

  KubeletTooManyPods: {
    service: 'kubernetes',
    related: ['KubeNodeNotReady', 'KubePodNotReady'],
    en: {
      meaning:
        "A node is running more than 95% of the Pods it can hold, as set by the kubelet's `maxPods` (110 by default). When it reaches the limit, new Pods that would land there stay Pending, and a crowded node is more likely to show kubelet slowness.",
      causes: [
        'Many small Pods packed onto large nodes, which hit the Pod limit before CPU or memory run out.',
        'DaemonSets and sidecar-heavy workloads using up slots on every node.',
        'Completed or failed Pods that have not been garbage-collected yet.',
        'On some managed clusters the Pod limit is tied to the number of IP addresses a node can get, so it is lower than 110. On Amazon EKS with the VPC CNI, for example, it depends on the instance type.',
      ],
      notes: [
        'The ratio counts Pods in the `Running` phase against the node capacity reported by kube-state-metrics.',
      ],
    },
    zh: {
      meaning:
        '一个节点上运行的 Pod 数超过了它能容纳数量的 95%，上限由 kubelet 的 `maxPods` 决定（默认 110）。到上限后，本该落到这台节点的新 Pod 会一直 Pending；Pod 太密的节点也更容易出现 kubelet 变慢的问题。',
      causes: [
        '大节点上塞了很多小 Pod，CPU 和内存还没用完，Pod 数先到顶了。',
        'DaemonSet 和带大量 sidecar 的负载在每个节点上都占了名额。',
        '已完成或失败的 Pod 还没被回收。',
        '有些托管集群的 Pod 上限和节点能分到的 IP 数挂钩，比 110 低。比如 Amazon EKS 使用 VPC CNI 时，上限取决于实例类型。',
      ],
      notes: [
        '比值是 `Running` 阶段的 Pod 数除以 kube-state-metrics 报告的节点容量。',
      ],
    },
  },

  KubeDaemonSetMisScheduled: {
    service: 'kubernetes',
    related: ['KubeDaemonSetNotScheduled', 'KubeDaemonSetRolloutStuck'],
    en: {
      meaning:
        "Some of a DaemonSet's Pods are running on nodes where, according to the DaemonSet's current node selector, affinity and the node's taints, they should not run. It rarely breaks anything by itself, but it means the DaemonSet's placement and the cluster's node layout disagree.",
      causes: [
        'Node labels changed and no longer match the DaemonSet node selector or affinity.',
        "A `NoSchedule` taint was added to nodes. Pods already there keep running, but they no longer count as correctly placed.",
        'The DaemonSet spec was updated to target fewer nodes.',
      ],
      notes: [
        'Decide which side is right. If the DaemonSet should still run there, fix its selector or add a toleration. If it should not, remove the leftover Pods.',
      ],
    },
    zh: {
      meaning:
        'DaemonSet 有一部分 Pod 运行在按它当前的节点选择器、亲和性和节点污点来看「不该运行」的节点上。这本身很少直接造成故障，但说明 DaemonSet 的部署范围和集群的节点布局对不上了。',
      causes: [
        '节点标签变了，不再匹配 DaemonSet 的节点选择器或亲和性。',
        '节点被加了 `NoSchedule` 污点。已经在上面的 Pod 会继续运行，但不再算作放对了位置。',
        'DaemonSet 的定义改了，覆盖的节点变少了。',
      ],
      notes: [
        '先判断哪一边是对的。如果 DaemonSet 仍然应该在那些节点上运行，就修它的选择器或加容忍；如果不应该，就清掉残留的 Pod。',
      ],
    },
  },

  KubeAggregatedAPIDown: {
    service: 'kubernetes',
    related: ['KubeAggregatedAPIErrors', 'KubeAPIErrorBudgetBurn', 'KubeHpaReplicasMismatch'],
    en: {
      meaning:
        'An aggregated API, an APIService that the Kubernetes API server proxies to another service, has been available less than 85% of the time over the last 10 minutes. The most common one is `v1beta1.metrics.k8s.io` from metrics-server; others come from prometheus-adapter, custom metrics adapters and various operators.',
      causes: [
        'The backing Pods (metrics-server, prometheus-adapter) are crashing, not ready, or scaled to zero.',
        'The API server cannot reach the backing service: a network policy, a firewall, or a broken Service or endpoints.',
        'TLS problems between the API server and the backend, such as an expired serving certificate or a wrong `caBundle` on the APIService.',
        'The APIService still exists but points to a service that was uninstalled.',
      ],
      notes: [
        'Effects depend on the API. When the metrics API is down, `kubectl top` fails and HPAs that scale on CPU or memory stop scaling. A broken APIService can also stall namespace deletion, because the namespace controller cannot list resources from that group.',
      ],
    },
    zh: {
      meaning:
        '某个聚合 API（由 Kubernetes API Server 代理转发到其它服务的 APIService）在过去 10 分钟里可用时间低于 85%。最常见的是 metrics-server 提供的 `v1beta1.metrics.k8s.io`，其它的来自 prometheus-adapter、自定义指标适配器和各类 Operator。',
      causes: [
        '后端 Pod（metrics-server、prometheus-adapter）在崩溃、未就绪，或者副本数被缩到 0。',
        'API Server 访问不到后端服务：网络策略、防火墙，或者 Service、Endpoints 有问题。',
        'API Server 与后端之间的 TLS 有问题，比如服务端证书过期，或者 APIService 上的 `caBundle` 不对。',
        'APIService 还在，但它指向的服务已经卸载了。',
      ],
      notes: [
        '影响取决于是哪个 API。metrics API 不可用时，`kubectl top` 会失败，按 CPU 或内存扩缩的 HPA 也不再扩缩。坏掉的 APIService 还可能让命名空间删除卡住，因为命名空间控制器列不出那个 API 组下的资源。',
      ],
    },
  },

  KubeClientCertificateExpiration: {
    service: 'kubernetes',
    related: ['KubeletClientCertificateExpiration', 'KubeletServerCertificateExpiration', 'KubeNodeNotReady'],
    en: {
      meaning:
        'Of the client certificates presented to the API server over the last 5 minutes, at least 1% expire within 7 days (warning) or within 24 hours (critical). The rules take the 1st percentile of their remaining lifetime. When they expire, those clients get `401 Unauthorized`. If they belong to a kubelet, a controller or the scheduler, nodes go NotReady or the control plane stops reconciling.',
      causes: [
        'kubeadm issues control-plane certificates for one year and renews them during `kubeadm upgrade`. A cluster that has not been upgraded for a year runs into this.',
        'Kubelet client certificate rotation is off, or the CSRs it creates are not being approved.',
        'Long-lived kubeconfig files issued to people or CI systems with client certificates.',
        'Certificates generated by hand or by an external tool that has no renewal job.',
      ],
      notes: [
        "The metric is built from the certificates clients actually present, so it only reflects clients that have connected recently. It does not tell you which client is affected. On kubeadm clusters `kubeadm certs check-expiration` lists the control plane's own certificates.",
      ],
    },
    zh: {
      meaning:
        '过去 5 分钟里客户端向 API Server 出示的证书中，至少有 1% 会在 7 天内（警告）或 24 小时内（紧急）过期。规则取的是剩余有效期的第 1 百分位。过期后这些客户端会收到 `401 Unauthorized`。如果它们属于 kubelet、控制器或调度器，节点会变成 NotReady，或者控制面停止调和。',
      causes: [
        'kubeadm 签发的控制面证书有效期一年，在 `kubeadm upgrade` 时续期。一年没升级过的集群会遇到这个问题。',
        'kubelet 客户端证书轮换没有开启，或者它发起的 CSR 没有被批准。',
        '发给人员或 CI 系统、使用客户端证书认证的长期 kubeconfig 文件。',
        '手工或外部工具生成的证书，没有配续期任务。',
      ],
      notes: [
        '指标来自客户端实际出示的证书，所以只反映最近连接过的客户端，也看不出是哪个客户端。kubeadm 集群可以用 `kubeadm certs check-expiration` 列出控制面自己的证书。',
      ],
    },
  },

  // ---------------- Prometheus ----------------
  PrometheusRuleFailures: {
    service: 'prometheus',
    related: ['PrometheusMissingRuleEvaluations', 'PrometheusBadConfig', 'PrometheusOperatorRejectedResources'],
    en: {
      meaning:
        'Prometheus failed to evaluate one or more alerting or recording rules in the last 5 minutes. A rule that fails to evaluate produces no result, so an alert that should be firing stays silent, and recording rules leave gaps that other rules and dashboards then read.',
      causes: [
        'Vector matching errors that appear only with certain data: `many-to-many matching not allowed` or `found duplicate series for the match group` after a new label or a duplicate target shows up.',
        'A query that exceeds the query timeout or the maximum number of samples it may load.',
        'A rule that reads a recording rule or metric that has been renamed, so it now returns errors in a combined expression.',
        'Remote read or storage errors while the rule is being evaluated.',
      ],
      notes: [
        'The `/rules` page in the Prometheus UI shows the last error for each rule; this is quicker than searching the logs. Some of these errors depend on the data, so `promtool check rules` can pass while evaluation still fails.',
      ],
    },
    zh: {
      meaning:
        'Prometheus 在过去 5 分钟里有告警规则或 recording rule 求值失败。求值失败的规则不产生结果：本该触发的告警不会响，recording rule 会出现数据断档，依赖它的其它规则和仪表盘也跟着读到空值。',
      causes: [
        '只在特定数据下出现的向量匹配错误：新增了一个标签或出现重复目标后，报 `many-to-many matching not allowed` 或 `found duplicate series for the match group`。',
        '查询超过了查询超时时间，或超过了允许加载的最大样本数。',
        '规则引用的 recording rule 或指标改了名，组合表达式开始报错。',
        '求值时远程读或存储出错。',
      ],
      notes: [
        'Prometheus 界面的 `/rules` 页面会显示每条规则最近一次的错误，比翻日志快。这类错误有些和数据有关，所以 `promtool check rules` 能通过，求值时仍然会失败。',
      ],
    },
  },

  PrometheusBadConfig: {
    service: 'prometheus',
    related: ['PrometheusRuleFailures', 'PrometheusOperatorRejectedResources', 'PrometheusOperatorReconcileErrors'],
    en: {
      meaning:
        'The last attempt to reload the Prometheus configuration failed. Prometheus keeps running with the previous configuration, so nothing breaks at once. But every change made since then (new scrape targets, new rule files, new Alertmanager settings) is not in effect, and the next restart may not come back up if the file stays broken.',
      causes: [
        'A YAML syntax error or an unknown field in `prometheus.yml`.',
        'A rule file listed in `rule_files` that fails to parse.',
        'A referenced file (TLS certificate, password file, file_sd target list) that is missing or unreadable.',
        'On Kubernetes, a ServiceMonitor, PodMonitor or PrometheusRule that the Operator turned into an invalid configuration.',
      ],
      notes: [
        'Run `promtool check config prometheus.yml` before each reload. With the Operator the generated configuration lives in a Secret; the config-reloader sidecar logs show the reload error.',
      ],
    },
    zh: {
      meaning:
        '最近一次重载 Prometheus 配置失败。Prometheus 会继续用旧配置运行，所以不会立刻出问题；但此后的所有改动（新的采集目标、新的规则文件、新的 Alertmanager 配置）都没有生效。如果配置文件一直是坏的，下次重启时 Prometheus 可能起不来。',
      causes: [
        '`prometheus.yml` 有 YAML 语法错误或未知字段。',
        '`rule_files` 里列出的某个规则文件解析失败。',
        '引用的文件（TLS 证书、密码文件、file_sd 目标列表）不存在或不可读。',
        '在 Kubernetes 上，某个 ServiceMonitor、PodMonitor 或 PrometheusRule 被 Operator 生成成了无效配置。',
      ],
      notes: [
        '每次重载前先跑 `promtool check config prometheus.yml`。用 Operator 时，生成的配置放在一个 Secret 里，重载错误可以在 config-reloader sidecar 的日志里看到。',
      ],
    },
  },

  PrometheusNotConnectedToAlertmanagers: {
    service: 'prometheus',
    related: ['PrometheusErrorSendingAlertsToAnyAlertmanager', 'PrometheusErrorSendingAlertsToSomeAlertmanagers', 'PrometheusNotificationQueueRunningFull'],
    en: {
      meaning:
        'Prometheus has discovered no Alertmanager to send alerts to. Rules are still evaluated and alerts still show as firing on the Prometheus `/alerts` page, but no notifications go out. Everything is silent and nothing looks wrong, which is why this alert should be routed through a channel that does not depend on the same Alertmanager.',
      causes: [
        'The `alerting` section of the configuration is missing or was removed.',
        "Alertmanager discovery returns nothing: wrong service name, namespace or port name. With the Operator, check `spec.alerting.alertmanagers` in the Prometheus resource.",
        'Prometheus lacks RBAC permissions to list the endpoints of the Alertmanager service.',
        'All Alertmanager Pods are down, so the service has no endpoints.',
      ],
      notes: [
        'The Prometheus `/status` page (Runtime & Build Information) lists the Alertmanagers it has discovered.',
      ],
    },
    zh: {
      meaning:
        'Prometheus 没有发现任何可以发送告警的 Alertmanager。规则照常求值，告警在 Prometheus 的 `/alerts` 页面上照样显示为触发，但没有任何通知发出去。一切都静悄悄的、看不出异常，所以这条告警应该走一条不依赖同一个 Alertmanager 的通道发出。',
      causes: [
        '配置里的 `alerting` 段缺失或被删了。',
        'Alertmanager 服务发现没有结果：服务名、命名空间或端口名写错。用 Operator 的话，检查 Prometheus 资源里的 `spec.alerting.alertmanagers`。',
        'Prometheus 没有 RBAC 权限列出 Alertmanager 服务的 endpoints。',
        'Alertmanager 的 Pod 全挂了，服务下没有任何 endpoint。',
      ],
      notes: [
        'Prometheus 的 `/status` 页面（Runtime & Build Information）会列出已发现的 Alertmanager。',
      ],
    },
  },

  PrometheusRemoteWriteBehind: {
    service: 'prometheus',
    related: ['PrometheusRemoteWriteDesiredShards', 'PrometheusRemoteStorageFailures'],
    en: {
      meaning:
        'Remote write is more than 2 minutes behind: the newest sample Prometheus has ingested is more than 120 seconds newer than the newest sample it has sent to a remote endpoint. Dashboards and alerts that read from the remote store (VictoriaMetrics, Thanos Receive, Mimir, a managed service) see stale data. If the lag keeps growing, samples can be dropped before they are sent.',
      causes: [
        'The remote endpoint is slow or rejecting writes: overloaded, rate limiting with HTTP 429, or returning errors.',
        'Network latency or bandwidth between Prometheus and the endpoint is not enough for the write volume.',
        'Remote write is capped at too few shards for the series count (see PrometheusRemoteWriteDesiredShards).',
        'A spike in series count, for example from a new high-cardinality label, multiplied the write volume.',
        'After a restart, Prometheus is replaying a large WAL and catching up.',
      ],
      notes: [
      ],
    },
    zh: {
      meaning:
        'Remote Write 落后超过 2 分钟：Prometheus 已接收的最新样本，比已发往远端的最新样本新了 120 秒以上。读远端存储（VictoriaMetrics、Thanos Receive、Mimir、托管服务）的仪表盘和告警看到的都是旧数据。落后量如果持续扩大，可能有样本在发出去之前就被丢掉。',
      causes: [
        '远端写入慢或拒绝写入：过载、用 HTTP 429 限流，或者返回错误。',
        'Prometheus 到远端的网络延迟或带宽撑不住写入量。',
        'Remote Write 的分片（shard）上限相对序列数太低（见 PrometheusRemoteWriteDesiredShards）。',
        '序列数突增（比如新增了一个高基数标签），写入量成倍增加。',
        'Prometheus 重启后在回放大量 WAL，正在追赶。',
      ],
      notes: [
      ],
    },
  },

  PrometheusRemoteWriteDesiredShards: {
    service: 'prometheus',
    related: ['PrometheusRemoteWriteBehind', 'PrometheusRemoteStorageFailures'],
    en: {
      meaning:
        'Remote write calculates how many parallel shards it needs to keep up with the incoming samples. This alert fires when that number has been above the configured `max_shards` for 15 minutes. Remote write cannot add the shards it needs, so it will fall behind (PrometheusRemoteWriteBehind) unless something changes.',
      causes: [
        'The number of series or the scrape frequency grew, so there are more samples per second to send.',
        'Each send became slower because the remote endpoint or the network is slower, so more shards are needed for the same throughput.',
        '`max_shards` in `queue_config` is set lower than the workload needs.',
      ],
      notes: [
        'Fix the cause before raising the limit. If the endpoint is slow, more shards only add pressure on it. If the volume really grew, raise `max_shards`, or `max_samples_per_send` to send larger batches, and make sure Prometheus has the memory for the larger queues.',
      ],
    },
    zh: {
      meaning:
        'Remote Write 会根据进来的样本速度，计算需要多少个并行分片（shard）才能跟上。这条告警在这个计算值连续 15 分钟高于配置的 `max_shards` 时触发：Remote Write 加不了它需要的分片，如果情况不变，就会开始落后（PrometheusRemoteWriteBehind）。',
      causes: [
        '序列数或采集频率增加了，每秒要发的样本更多。',
        '远端或网络变慢，每次发送耗时变长，同样的吞吐需要更多分片。',
        '`queue_config` 里的 `max_shards` 设得比实际需要低。',
      ],
      notes: [
        '先解决原因，再调上限。远端慢的话，加分片只会给它更大压力；写入量确实涨了，再调大 `max_shards`，或调大 `max_samples_per_send` 让每批发得更多，同时确认 Prometheus 有足够的内存承载更大的队列。',
      ],
    },
  },

  PrometheusTargetLimitHit: {
    service: 'prometheus',
    related: ['PrometheusScrapeSampleLimitHit', 'PrometheusLabelLimitHit', 'PrometheusTargetSyncFailure'],
    en: {
      meaning:
        'A scrape job discovered more targets than its `target_limit` allows. Prometheus does not scrape just the first N in that case: it marks every target of that scrape pool as failed and scrapes none of them. A whole job goes dark at once, and its `up` series turn to 0.',
      causes: [
        'A ServiceMonitor or PodMonitor selector is too broad and now matches Services or Pods it was not meant to.',
        'The monitored workload scaled out past the limit, for example a large DaemonSet or an HPA scaling out.',
        'Relabeling that used to drop unwanted targets was changed or removed.',
        'The limit was set for a smaller cluster and never revisited.',
      ],
      notes: [
        'The `/targets` page shows the affected job with an error that mentions the target limit. With the Operator, the limit can come from `targetLimit` on a ServiceMonitor or PodMonitor, or `enforcedTargetLimit` on the Prometheus resource.',
      ],
    },
    zh: {
      meaning:
        '某个采集任务发现的目标数超过了它的 `target_limit`。这时 Prometheus 不会只抓前 N 个，而是把这个采集池里的所有目标都标成失败，一个都不抓。整个任务一下子全部断掉，对应的 `up` 序列全部变成 0。',
      causes: [
        'ServiceMonitor 或 PodMonitor 的选择器太宽，匹配到了本不该采集的 Service 或 Pod。',
        '被监控的负载扩容超过了上限，比如大规模的 DaemonSet，或者 HPA 扩容。',
        '原本用来过滤多余目标的 relabel 规则被改掉或删掉了。',
        '上限是按更小的集群设的，后来没有调整。',
      ],
      notes: [
        '`/targets` 页面上，受影响的任务会显示一条提到 target limit 的错误。用 Operator 时，上限可能来自 ServiceMonitor 或 PodMonitor 的 `targetLimit`，也可能来自 Prometheus 资源的 `enforcedTargetLimit`。',
      ],
    },
  },

  PrometheusOperatorRejectedResources: {
    service: 'prometheus',
    related: ['PrometheusOperatorReconcileErrors', 'PrometheusOperatorSyncFailed', 'PrometheusBadConfig'],
    en: {
      meaning:
        'The Prometheus Operator rejected one or more monitoring resources (ServiceMonitor, PodMonitor, Probe, PrometheusRule, AlertmanagerConfig) and left them out of the generated configuration. The resources still exist in the cluster and `kubectl apply` succeeded, but the targets they describe are not scraped and the rules they contain are not loaded. Nothing else tells you this has happened.',
      causes: [
        'A PrometheusRule contains a rule that does not parse, such as invalid PromQL or a bad duration.',
        'A ServiceMonitor or PodMonitor reads a file from the Prometheus filesystem (`bearerTokenFile`, TLS file paths) while the Operator is configured to forbid it.',
        'A resource references a Secret or ConfigMap that does not exist or is in a namespace the Operator cannot read.',
        'An AlertmanagerConfig uses a receiver or field that does not pass the Operator\'s validation.',
      ],
      notes: [
        'The `controller` and `resource` labels on the alert tell you which kind of object was rejected. The Operator logs name the object and the reason.',
      ],
    },
    zh: {
      meaning:
        'Prometheus Operator 拒绝了一个或多个监控资源（ServiceMonitor、PodMonitor、Probe、PrometheusRule、AlertmanagerConfig），没有把它们放进生成的配置。这些资源在集群里照样存在，`kubectl apply` 也成功了，但它们描述的目标没有被采集，里面的规则也没有加载。除了这条告警，没有别的地方会提醒你。',
      causes: [
        'PrometheusRule 里有解析不了的规则，比如 PromQL 写错或时长格式不对。',
        'ServiceMonitor 或 PodMonitor 要读取 Prometheus 所在文件系统里的文件（`bearerTokenFile`、TLS 文件路径），而 Operator 配置为禁止这种用法。',
        '资源引用的 Secret 或 ConfigMap 不存在，或者在 Operator 无权读取的命名空间里。',
        'AlertmanagerConfig 使用的接收器或字段没有通过 Operator 的校验。',
      ],
      notes: [
        '告警上的 `controller` 和 `resource` 标签说明了被拒的是哪类对象，Operator 日志里有具体对象名和原因。',
      ],
    },
  },

  // ---------------- Linux (node_exporter) ----------------
  HostOutOfMemory: {
    service: 'linux',
    match: ['Host out of memory'],
    related: ['HostOomKillDetected', 'HostHighCpuLoad', 'NodeFilesystemAlmostOutOfSpace'],
    en: {
      meaning:
        'Available host memory (`MemAvailable` from `/proc/meminfo`, exported by node_exporter) has stayed below 10% of total physical RAM for 2 minutes. Unlike `MemFree`, `MemAvailable` already counts reclaimable page cache and slab caches that the kernel can free without swapping. Crossing below 10% means genuine memory exhaustion is close: the kernel is forced into direct reclaim, I/O stalls climb, and the Linux OOM killer may terminate processes next.',
      causes: [
        'A resident application (JVM, Go service, Python worker, database buffer pool) has a memory leak or a heap/cache limit sized larger than physical RAM.',
        'On a Kubernetes node, Pods without memory limits or an overcommitted node schedule more working-set memory than the host can hold.',
        'Large `tmpfs` mounts (`/dev/shm`, `/run`, in-memory build directories) are holding unswappable pages that count against `MemAvailable`.',
        'Kernel slab caches (`dentry`, `inode_cache`) or hugepages (`HugePages_Total`) reserve physical memory that user processes cannot reclaim.',
        'A sudden burst of concurrent worker processes (PHP-FPM, Celery, cron batch jobs) multiplied per-process RSS simultaneously.',
      ],
      diagnostics: `## Inspect memory consumers on the host

Read \`/proc/meminfo\` and rank resident processes before restarting anything:

\`\`\`bash
free -h
awk '/MemTotal|MemFree|MemAvailable|Buffers|^Cached|Slab|Shmem|HugePages_Total/ {print}' /proc/meminfo
ps -eo pid,ppid,user,%mem,rss,comm --sort=-rss | head -n 15
\`\`\`

Compare \`Shmem\` and \`Slab\` against process \`RSS\`: if process RSS does not add up to used memory, check \`df -h -t tmpfs\` for full \`tmpfs\` mounts or \`slabtop -o\` for kernel slab growth.`,
      notes: [
        'Never rewrite this rule against `node_memory_MemFree_bytes`: Linux deliberately uses free RAM for page cache, so `MemFree < 10%` fires constantly on healthy servers while `MemAvailable` remains high.',
      ],
    },
    zh: {
      meaning:
        '主机可用内存（`/proc/meminfo` 中的 `MemAvailable`，由 node_exporter 暴露）连续 2 分钟低于物理总内存的 10%。与 `MemFree` 不同，`MemAvailable` 已经把内核无需换页即可回收的 Page Cache 和可回收 Slab 算了进去。跌破 10% 代表可用内存真正见底：内核会进入直接内存回收（direct reclaim）导致业务延迟陡增，下一步往往触发内核 OOM Killer 强杀进程。',
      causes: [
        '常驻业务进程（JVM 堆/堆外内存、Go 服务、Python Worker、数据库缓冲池）存在内存泄漏，或配置上限超过物理内存。',
        'Kubernetes 节点上存在未设 `resources.limits.memory` 的 Pod，或节点整体内存超卖后多个负载同时吃满工作集。',
        '`tmpfs` 内存盘（`/dev/shm`、`/run` 或内存临时目录）写入了大量文件，占用了无法释放的匿名页。',
        '内核 Slab 缓存（`dentry`、`inode_cache`）或预留大页内存（`HugePages_Total`）锁死了物理内存。',
        '批处理定时任务或突发流量在短时间内拉起大量子进程，单进程 RSS 叠加打满机器内存。',
      ],
      diagnostics: `## 定位内存占用大户

重启服务前先保留现场，核对 \`/proc/meminfo\` 分项与进程 RSS 排行：

\`\`\`bash
free -h
awk '/MemTotal|MemFree|MemAvailable|Buffers|^Cached|Slab|Shmem|HugePages_Total/ {print}' /proc/meminfo
ps -eo pid,ppid,user,%mem,rss,comm --sort=-rss | head -n 15
\`\`\`

如果排名前列进程的 \`RSS\` 之和远小于已用内存，重点检查 \`Shmem\`（用 \`df -h -t tmpfs\` 查内存盘文件）与 \`Slab\`（用 \`slabtop -o\` 查看内核对象占用）。`,
      notes: [
        '不要把表达式改成 `node_memory_MemFree_bytes`：Linux 会主动用空闲内存做磁盘缓存，健康机器的 `MemFree` 常年低于 10%，只有 `MemAvailable` 才能反映真实可用水位。',
      ],
    },
  },

  HostOomKillDetected: {
    service: 'linux',
    match: ['HostOomKill detected'],
    related: ['HostOutOfMemory', 'HostHighCpuLoad'],
    en: {
      meaning:
        'The Linux kernel `oom_kill` counter in `/proc/vmstat` incremented over the last minute (`increase(node_vmstat_oom_kill[1m]) > 0`). At least one process or container on this host was forcefully killed with `SIGKILL` because either host physical RAM + swap ran out, or a cgroup memory limit was exceeded.',
      causes: [
        'A container on a Kubernetes or Docker host exceeded its cgroup `memory.max` / `resources.limits.memory`, triggering a cgroup-scoped OOM kill even while host RAM still had headroom.',
        'Host-wide memory and swap were completely exhausted, forcing the global kernel OOM killer to sacrifice the process with the highest `oom_score`.',
        'JVM `-Xmx` (plus metaspace, thread stacks and direct buffers) was set equal to or above the container memory limit instead of leaving 20–25% headroom.',
        'An unbounded query, export job or log batch loaded an entire result set into memory at once.',
      ],
      diagnostics: `## Identify the killed process and cgroup scope

Kernel ring buffer logs record the exact victim PID, process name, RSS and whether the kill was global or cgroup-constrained:

\`\`\`bash
dmesg -T | grep -iE 'out of memory|oom-kill|killed process|memory cgroup' | tail -n 30
journalctl -k --since "30 minutes ago" | grep -iE 'oom|killed process'
\`\`\`

Look for \`Memory cgroup out of memory\` (a container hit its own limit — tune the container limit or heap size) versus \`Out of memory: Killed process\` without a cgroup line (the entire host ran out of RAM).`,
      notes: [
        '`node_vmstat_oom_kill` counts both host-level and container cgroup OOM kills on most Linux kernels. Pair this rule with `KubePodCrashLooping` or container `OOMKilled` termination alerts so application owners and node owners each get the right signal.',
      ],
    },
    zh: {
      meaning:
        '过去 1 分钟内内核 `/proc/vmstat` 中的 `oom_kill` 计数发生增长（`increase(node_vmstat_oom_kill[1m]) > 0`），说明这台机器上至少有一个宿主机进程或容器因整机物理内存耗尽，或触及 cgroup 内存上限，被 Linux 内核直接发送 `SIGKILL` 强行终止。',
      causes: [
        'Kubernetes 或 Docker 容器突破了自身的 cgroup `memory.max` / `resources.limits.memory`（此时宿主机整体空闲内存可能仍然充裕，但单容器已触发 cgroup OOM）。',
        '整机物理内存与 Swap 彻底耗尽，触发全局 OOM Killer 按 `oom_score` 挑选占用最大的进程强杀。',
        'JVM 的 `-Xmx` 设得与容器内存上限几乎相等，没给堆外内存（Metaspace、线程栈、Direct Buffer）预留 20%–25% 余量。',
        '慢查询、大报表导出或批处理任务一次性把海量结果集拉进内存。',
      ],
      diagnostics: `## 确认被杀进程与触发层级（整机还是单容器）

从内核日志读取精确的被杀 PID、进程名、物理页占用以及是否属于 cgroup 限制：

\`\`\`bash
dmesg -T | grep -iE 'out of memory|oom-kill|killed process|memory cgroup' | tail -n 30
journalctl -k --since "30 minutes ago" | grep -iE 'oom|killed process'
\`\`\`

若日志包含 \`Memory cgroup out of memory\`，说明是单个容器突破自身限额（应调优该负载内存配置）；若无 cgroup 字样而直接打印 \`Out of memory: Killed process\`，说明宿主机全局内存被打穿。`,
      notes: [
        '在主流内核版本中，容器级 cgroup OOM 同样会累加宿主机的 `node_vmstat_oom_kill`。建议在 K8s 场景下配合 Pod `OOMKilled` / `KubePodCrashLooping` 一起定位到具体业务命名空间。',
      ],
    },
  },

  NodeFilesystemAlmostOutOfSpace: {
    service: 'linux',
    match: ['Node disk almost full - S2 - space - 5', 'Node disk almost full - S1 - space - 3'],
    related: ['HostOutOfMemory', 'HostHighCpuLoad'],
    en: {
      meaning:
        'A mounted writable filesystem (`node_filesystem_readonly == 0`) has less than 5% (Warning) or 3% (Critical) free space remaining for 1 hour. When a root, database or container runtime partition hits 0 bytes available, writes fail with `ENOSPC`, write-ahead logs stall or corrupt, systemd journals stop recording, and kubelet begins evicting Pods under `DiskPressure`.',
      causes: [
        'Unrotated application logs, `/var/log/journal` growth, or verbose debug logging left enabled in production.',
        'Unused container images, stopped containers, build caches or orphaned overlay2 directories under `/var/lib/docker` or `/var/lib/containerd`.',
        'Database write-ahead logs, MySQL binary logs (`binlog`), PostgreSQL WAL segments waiting on an inactive replication slot, or local backup dumps.',
        'A deleted large file is still held open by a running process: `df` shows the disk full while `du` shows plenty of room.',
        'Core dumps (`/var/lib/systemd/coredump`) or temporary upload/sort files in `/tmp` or `/var/tmp` were never cleaned up.',
      ],
      diagnostics: `## Locate the largest directories and unlinked open files

Check both directory usage on the affected mount point and deleted files still held open by file descriptors:

\`\`\`bash
df -hT
du -xh --max-depth=2 /var | sort -hr | head -n 20
lsof +L1 2>/dev/null | head -n 20
\`\`\`

If \`lsof +L1\` lists a huge deleted log file, truncate its descriptor cleanly or restart/reload the process holding it (never \`rm\` active database data or WAL files manually).`,
      notes: [
        'The rule ignores read-only mounts (`node_filesystem_readonly == 0`), which automatically filters out immutable squashfs/snap mounts and ISO images that always report 0% free.',
        '`node_filesystem_avail_bytes` measures blocks available to non-root users (excluding ext4\'s default 5% reserved blocks), so non-root services hit `ENOSPC` right when this metric reaches 0.',
      ],
    },
    zh: {
      meaning:
        '某个可写挂载点（`node_filesystem_readonly == 0`）的可用空间比例连续 1 小时低于 5%（警告）或 3%（紧急）。一旦根分区、数据库目录或容器运行时分区真正写满到 0，业务写入会直接报 `ENOSPC`，数据库事务日志可能卡死甚至损坏，Kubernetes 节点也会触发 `DiskPressure` 驱逐 Pod。',
      causes: [
        '应用日志未配置 `logrotate` 轮转、线上误开 Debug 日志，或 `/var/log/journal` 持续膨胀。',
        '`/var/lib/docker` 或 `/var/lib/containerd` 下堆积了大量旧镜像层、退出的容器日志或残留 overlay2 目录。',
        'MySQL `binlog`、PostgreSQL 因失效复制槽阻塞而无法回收的 WAL 日志，或留在本地磁盘的备份文件占满分区。',
        '大文件被 `rm` 删除后仍被运行中的进程句柄占用，导致 `df` 显示磁盘已满但 `du` 统计不到对应大小。',
        '进程崩溃产生的 core dump 文件或 `/tmp`、`/var/tmp` 下的临时排序/上传文件未清理。',
      ],
      diagnostics: `## 快速定位占用目录与未释放句柄的已删大文件

在目标挂载点上加 \`-x\`（不跨文件系统）逐层统计目录大小，并同时排查被进程占住的已删除文件：

\`\`\`bash
df -hT
du -xh --max-depth=2 /var | sort -hr | head -n 20
lsof +L1 2>/dev/null | head -n 20
\`\`\`

若 \`lsof +L1\` 查出已删除的大日志文件，通知该进程 reload（如 \`kill -USR1\`）或重启释放句柄即可立即回收空间；切勿手动删除数据库的 WAL / binlog 数据文件。`,
      notes: [
        '表达式限定了 `node_filesystem_readonly == 0`，会自动排除只读的 squashfs / snap 软件包挂载点和光盘镜像，避免它们因恒为 100% 占用而误报。',
        '`node_filesystem_avail_bytes` 统计的是非 root 用户可用空间（扣除了 ext4 默认给 root 预留的 5% 块），因此普通账号运行的业务进程会在该指标归零时立即遇到 `ENOSPC`。',
      ],
    },
  },

  HostHighCpuLoad: {
    service: 'linux',
    match: ['Node CPU load high'],
    related: ['HostOutOfMemory', 'NodeFilesystemAlmostOutOfSpace'],
    en: {
      meaning:
        'Average non-idle CPU utilization across all cores on the host has exceeded 80% over the last 2 minutes (`100 - avg(rate(node_cpu_seconds_total{mode="idle"}[2m])) * 100 > 80`). Notice that non-idle time includes `user`, `system`, `iowait`, `softirq` and `steal` — so a firing alert can mean hot application threads, kernel lock/syscall contention, disks stalling threads in I/O wait, or hypervisor CPU throttling.',
      causes: [
        'User-space compute saturation (`mode="user"`): traffic spike, expensive regex/serialization loops, GC thrashing (often right before an OOM), or unindexed local database scans.',
        'High I/O wait (`mode="iowait"`): threads are blocked waiting on slow disks or network filesystems while CPU cores appear non-idle.',
        'Kernel / interrupt overhead (`mode="system"` or `mode="softirq"`): massive context switching, high packet-per-second network floods, or short-lived process fork storms.',
        'Hypervisor steal (`mode="steal"`): noisy neighbors on shared cloud VMs or host-level CPU quota throttling.',
      ],
      diagnostics: `## Break down CPU mode and hot threads

First check which CPU mode dominates (\`%us\`, \`%sy\`, \`%wa\`, \`%st\`), then list the top threads:

\`\`\`bash
mpstat -P ALL 1 3
vmstat 1 5
pidstat -u -t 1 3 | head -n 25
\`\`\`

If \`%wa\` is high, switch to \`iostat -xz 1 3\` rather than profiling CPU code; if \`%us\` is high on a single process, capture a 30-second CPU profile (pprof, async-profiler or \`perf top\`) before restarting it.`,
      notes: [
        'In the template this rule ships with `for: 0` as a sensitive starting point. In production, set `for: 5m` (or `10m` on batch worker nodes) so brief compilation, GC or cron bursts do not page on-call engineers. See [High CPU Load Alerting Design](/docs/faq/cpu-alerting) for threshold guidance.',
      ],
    },
    zh: {
      meaning:
        '主机最近 2 分钟全核平均非空闲 CPU 占比超过 80%（`100 - avg(rate(node_cpu_seconds_total{mode="idle"}[2m])) * 100 > 80`）。注意“非空闲”不仅包含用户态计算（`user`），还包含内核态（`system`）、磁盘等待（`iowait`）、软中断（`softirq`）以及云主机虚拟化抢占（`steal`），排障时第一步要先看是哪一种模式冲高。',
      causes: [
        '用户态算力打满（`mode="user"`）：流量洪峰、死循环/复杂正则回溯、JVM 内存不足引发频繁 Full GC，或本地数据库全表扫描。',
        'I/O 等待冲高（`mode="iowait"`）：磁盘吞吐见顶或网络存储卡顿，大量线程挂在磁盘 I/O 等待上把非空闲比例拉高。',
        '内核态或软中断异常（`mode="system"` / `mode="softirq"`）：海量连接短连接建连、高频上下文切换或高 PPS 小包冲击。',
        '云宿主机争抢（`mode="steal"`）：共享型云主机上邻居超卖抢占物理核，或触发积分型实例限频。',
      ],
      diagnostics: `## 区分 CPU 消耗模式并抓出热点线程

先用 \`mpstat\` / \`vmstat\` 看是 \`%us\`、\`%sy\`、\`%wa\` 还是 \`%st\` 高，再定位到具体进程与线程：

\`\`\`bash
mpstat -P ALL 1 3
vmstat 1 5
pidstat -u -t 1 3 | head -n 25
\`\`\`

若 \`%wa\` 占大头，应转查 \`iostat -xz 1 3\` 看磁盘延迟；若 \`%us\` 集中在某个业务进程，重启止血前先抓一份 30 秒火焰图（Go pprof、Java async-profiler 或 \`perf\`）留存根因证据。`,
      notes: [
        '模板默认 `for: 0` 以便开箱验证；生产环境强烈建议设为持续 5–10 分钟（`for: 5m`），过滤短时毛刺和定时任务，并优先配合业务延迟/错误率判断是否需要夜间叫醒。详见[高 CPU 告警设计指南](/docs/faq/cpu-alerting)。',
      ],
    },
  },

  NodeClockSkewDetected: {
    service: 'linux',
    match: ['Host clock skew'],
    related: ['HostHighCpuLoad'],
    en: {
      meaning:
        'The host system clock has drifted more than 50 milliseconds (`0.05s`) away from its NTP reference AND the offset is not converging (`deriv(node_timex_offset_seconds[5m])` has the same sign as the offset) for 2 minutes. Even sub-second clock skew breaks distributed databases (CockroachDB, TiDB, Cassandra last-write-wins), Kerberos/OAuth/AWS SigV4 request signatures, TLS short-lived certificates, and cross-node log/trace ordering.',
      causes: [
        '`chronyd` or `systemd-timesyncd` / `ntpd` stopped, crashed, or was never enabled on the host.',
        'Outbound UDP port `123` to upstream NTP servers is blocked by a firewall, security group or air-gapped VPC route.',
        'A virtual machine resumed from pause/live-migration or suffered severe hypervisor CPU steal, causing the guest clock to jump faster than NTP slewing can correct.',
        'All configured NTP peers became unreachable or lost quorum (`stratum 16` / unsynchronized upstream).',
      ],
      diagnostics: `## Check NTP daemon status and upstream reachability

Inspect current offset, stratum and peer reachability (\`Reach\` should be non-zero, ideally \`377\` octal):

\`\`\`bash
timedatectl status
chronyc tracking
chronyc sources -v
\`\`\`

If \`chronyd\` is stopped or \`Reach\` is \`0\`, restore network access to UDP/123 on your internal NTP servers and restart \`chronyd\` (avoid forcing a backward \`makestep\` jump while transactional databases are actively writing on the host).`,
      notes: [
        'Including `deriv(node_timex_offset_seconds[5m])` prevents false alarms right after NTP reconnects: if the offset is 80ms but actively shrinking back toward zero, the rule stays quiet and only fires when drift is holding steady or worsening.',
      ],
    },
    zh: {
      meaning:
        '主机系统时钟与 NTP 参考源的偏差超过 50 毫秒（`0.05s`），且最近 5 分钟偏差没有向 0 收敛（`deriv(node_timex_offset_seconds[5m])` 与偏移同号），持续 2 分钟。分布式数据库事务一致性（TiDB、CockroachDB、Cassandra）、AWS SigV4 / OAuth / Kerberos 签名校验、短期证书生效判定以及跨机日志/链路时间对齐都会被时钟漂移直接打坏。',
      causes: [
        '主机上的时间同步服务（`chronyd`、`ntpd` 或 `systemd-timesyncd`）未启动、异常退出或开机自启未打开。',
        '防火墙、安全组或内网路由拦截了访问上游 NTP 服务器的出向 `UDP 123` 端口。',
        '虚拟机刚经历热迁移、挂起恢复或宿主机严重 CPU 超卖，导致客机时钟跳变幅度超过渐进调频（slew）速度。',
        '上游内网 NTP 源自身失步（变为 `stratum 16`）或全部不可达。',
      ],
      diagnostics: `## 核查时间同步状态与 NTP 上游连通性

检查当前时钟偏移量、Stratum 层级以及上游源可达掩码（正常稳定时 \`Reach\` 为八进制 \`377\`）：

\`\`\`bash
timedatectl status
chronyc tracking
chronyc sources -v
\`\`\`

若 \`Reach\` 为 \`0\`，优先打通内网 NTP 源的 \`UDP 123\` 网络策略并恢复 \`chronyd\`；如果该节点正在运行对时间回拨敏感的数据库，应让 \`chronyd\` 平滑渐进追平，避免直接强制向后跳变系统时间。`,
      notes: [
        '表达式同时判断了 `deriv(node_timex_offset_seconds[5m])` 的方向：如果偏差虽大于 50ms 但正在由 `chronyd` 正常往 0 收敛，规则不会误报；只有在偏差停滞或继续扩大时才触发。',
      ],
    },
  },

  // ---------------- MySQL (mysqld_exporter) ----------------
  MysqlDown: {
    service: 'mysql',
    match: ['The MySQL instance is down'],
    related: ['MysqlSlaveReplicationLag', 'MysqlSlowQueries'],
    en: {
      meaning:
        '`mysqld_exporter` is reachable by Prometheus, but its own ping/query to the target MySQL instance failed (`mysql_up == 0`). That means either the `mysqld` server process has crashed or stopped, the MySQL port/socket is unreachable from the exporter, or the database cannot accept new connections (for example `Too many connections` or expired exporter credentials).',
      causes: [
        '`mysqld` crashed (assertion failure, corrupted page) or was killed by the Linux OOM killer because `innodb_buffer_pool_size` + connection buffers exceeded host/container RAM.',
        'All client slots are exhausted (`max_connections` reached), preventing even `mysqld_exporter` from opening a session unless it connects via MySQL 8.0+ `admin_port`.',
        'Disk space on `datadir`, `tmpdir` or the binlog partition hit 100% (`ENOSPC`), freezing or aborting `mysqld`.',
        'The monitoring user credentials expired, lost privileges, or hit `max_user_connections` / host-block limits (`Host is blocked because of many connection errors`).',
        'Network ACLs, security groups or TLS certificate changes broke connectivity between `mysqld_exporter` and a remote RDS / MySQL endpoint.',
      ],
      diagnostics: `## Distinguish a dead mysqld from exporter connection failure

First confirm whether \`mysqld_exporter\` itself is logging a connection error (such as \`Too many connections\` vs \`connection refused\`):

\`\`\`bash
journalctl -u mysqld_exporter -n 30 --no-pager
systemctl status mysqld || systemctl status mysql
dmesg -T | grep -iE 'oom|killed process.*mysqld' | tail -n 10
df -h
\`\`\`

If \`mysqld\` is down, read the last 100 lines of the MySQL \`log_error\` file before restarting so you know whether crash recovery or full disk must be cleared first.`,
      notes: [
        'If `mysqld_exporter` itself crashes or becomes unreachable from Prometheus, `mysql_up` disappears rather than turning `0` — pair `MysqlDown` (`mysql_up == 0`) with a scrape-target `up{job=~".*mysql.*"} == 0` rule so neither failure mode goes unnoticed.',
      ],
    },
    zh: {
      meaning:
        'Prometheus 能正常抓取 `mysqld_exporter`，但 exporter 连接目标 MySQL 实例失败（`mysql_up == 0`）。这意味着要么 `mysqld` 数据库进程已停机/崩溃，要么网络与 Socket 不通，要么实例连接池彻底耗尽连监控探活账号都无法建连。',
      causes: [
        '`mysqld` 因 `innodb_buffer_pool_size` + 连接线程内存超出宿主机/容器上限被内核 OOM Killer 强杀，或触发内部断言崩溃。',
        '业务连接打满 `max_connections`（报 `Too many connections`），未走独立 `admin_port` 的 exporter 同样进不去，导致 `mysql_up` 跌为 0。',
        '`datadir`、`tmpdir` 或 `binlog` 所在磁盘写满（`ENOSPC`），导致实例挂起或异常退出。',
        'exporter 使用的监控账号密码过期、权限被回收，或触发 `Host is blocked because of many connection errors`。',
        '监控远端 RDS / 云数据库时，白名单、安全组或 TLS 证书变更阻断了 exporter 访问。',
      ],
      diagnostics: `## 区分数据库真宕机与连接满/鉴权报错

先看 \`mysqld_exporter\` 自身日志里的具体报错（一眼就能区分 \`connection refused\`、\`Too many connections\` 与密码错误），再查数据库进程和宿主机资源：

\`\`\`bash
journalctl -u mysqld_exporter -n 30 --no-pager
systemctl status mysqld || systemctl status mysql
dmesg -T | grep -iE 'oom|killed process.*mysqld' | tail -n 10
df -h
\`\`\`

若确认 \`mysqld\` 进程已退出，拉起前务必先看 MySQL 错误日志（\`log_error\`）末尾 100 行和磁盘空间，避免在磁盘 100% 满的情况下反复重启失败。`,
      notes: [
        '注意：如果 `mysqld_exporter` 进程本身挂掉，`mysql_up` 指标会直接断流（没有样本）而不是等于 `0`。生产中应同时保留采集目标存活告警 `up{job=~".*mysql.*"} == 0` 与本规则互补。',
      ],
    },
  },

  MysqlSlaveReplicationLag: {
    service: 'mysql',
    match: ['MysqlSlaveReplicationLag - exporter'],
    related: ['MysqlDown', 'MysqlSlowQueries'],
    en: {
      meaning:
        'A MySQL replica (`mysql_slave_status_master_server_id > 0`) is more than 30 seconds behind its primary after subtracting any intentional delayed-replication window (`mysql_slave_status_seconds_behind_master - mysql_slave_status_sql_delay > 30`) for at least 1 minute. Read traffic routed to this replica sees stale data, and failover readiness is degraded until the replica catches up.',
      causes: [
        'A single large transaction on the primary (`ALTER TABLE`, bulk `DELETE`/`UPDATE` without batching) took minutes and is replaying serially on the replica.',
        'Single-threaded SQL replay (`replica_parallel_workers = 0` or `1`) cannot keep up with highly concurrent primary writes.',
        'A table on the primary lacks a primary key or unique index under `ROW`-format binlog, forcing the replica SQL thread to do a full table scan for every updated/deleted row.',
        'Replica disk I/O saturation, heavy analytical reporting queries holding locks on the replica, or insufficient `innodb_buffer_pool_size` on a smaller replica host.',
        'Network bandwidth throttling between primary and replica slowed the IO thread fetching bulky row binlogs.',
      ],
      diagnostics: `## Inspect replica thread state and current binlog event

Log in to the lagging replica and check whether the IO thread is behind in fetching binlogs or the SQL workers are slow applying them:

\`\`\`sql
SHOW REPLICA STATUS\\G
-- (On MySQL 5.7 / older 8.0: SHOW SLAVE STATUS\\G)
SHOW FULL PROCESSLIST;
\`\`\`

Compare \`Master_Log_File\` / \`Read_Master_Log_Pos\` against \`Relay_Master_Log_File\` / \`Exec_Master_Log_Pos\`, and inspect \`State\` on the SQL worker threads in \`SHOW FULL PROCESSLIST\` (for example \`System lock\` or \`Executing event\` on a table missing an index).`,
      notes: [
        'Subtracting `mysql_slave_status_sql_delay` ensures an intentionally delayed disaster-recovery replica (configured via `MASTER_DELAY = 3600`) only alerts when it falls >30s behind its scheduled delay.',
        'If the IO or SQL thread stops completely (`Slave_IO_Running: No` or `Slave_SQL_Running: No`), MySQL reports `Seconds_Behind_Master` as `NULL`, so pair this rule with `MysqlSlaveIoThreadNotRunning` and `MysqlSlaveSqlThreadNotRunning`.',
      ],
    },
    zh: {
      meaning:
        'MySQL 从库（`mysql_slave_status_master_server_id > 0`）在扣除人为设置的延迟复制时间后，主从复制延迟连续 1 分钟超过 30 秒（`mysql_slave_status_seconds_behind_master - mysql_slave_status_sql_delay > 30`）。期间路由到该从库的读请求会读到旧数据，且主库故障时的主从切换 RTO 与数据一致性风险显著上升。',
      causes: [
        '主库执行了大事务（未分批的大表 `DELETE` / `UPDATE` 或非 Online DDL），binlog 在从库回放耗时数分钟。',
        '从库未开启多线程并行复制（`replica_parallel_workers` / `slave_parallel_workers` 仍为 0 或过小），单线程追不上主库高并发写入。',
        '`ROW` 格式 binlog 下某张被频繁更新/删除的表缺少主键或唯一索引，导致从库每回放一行都要做一次全表扫描。',
        '从库机器规格偏小、磁盘 IOPS 打满，或从库上正在跑慢报表查询阻塞了回放线程。',
        '跨机房主从链路带宽受限，IO 线程拉取大体积 binlog 滞后。',
      ],
      diagnostics: `## 判断是 IO 拉取慢还是 SQL 回放慢

登录告警从库，检查复制状态与当前回放线程卡在哪条事件或表上：

\`\`\`sql
SHOW REPLICA STATUS\\G
-- （MySQL 5.7 或旧版使用 SHOW SLAVE STATUS\\G）
SHOW FULL PROCESSLIST;
\`\`\`

对比 \`Read_Master_Log_Pos\` 与 \`Exec_Master_Log_Pos\` 是否拉开差距，并在 \`SHOW FULL PROCESSLIST\` 中查看 SQL Worker 线程的 \`State\` 与耗时（无主键表回放常见长时间停在 \`Executing event\` / \`System lock\`）。`,
      notes: [
        '表达式减去了 `mysql_slave_status_sql_delay`，因此故意设置了 `MASTER_DELAY`（如防误删延迟 1 小时）的灾备从库不会误报，只有超出约定延迟 30 秒以上才会告警。',
        '一旦 IO 线程或 SQL 线程彻底报错停止（`No`），MySQL 的 `Seconds_Behind_Master` 会变成 `NULL`，因此务必同时启用 `MysqlSlaveIoThreadNotRunning` 与 `MysqlSlaveSqlThreadNotRunning` 两条规则。',
      ],
    },
  },

  MysqlSlowQueries: {
    service: 'mysql',
    match: ['MySQL slow queries are piling up'],
    related: ['MysqlDown', 'MysqlSlaveReplicationLag'],
    en: {
      meaning:
        'MySQL recorded more than 10 slow queries over a 5-minute window (`increase(mysql_global_status_slow_queries[5m]) > 10`) for 2 minutes in a row. A query increments `Slow_queries` whenever its execution time exceeds `long_query_time` (or when `log_queries_not_using_indexes` is enabled). Sustained growth usually precedes thread-pool saturation, lock contention and connection exhaustion.',
      causes: [
        'A recent deployment introduced a query missing a composite index, or data growth pushed an existing query over a plan flip into a full table/index scan.',
        'Row-lock or metadata-lock contention (`Waiting for table metadata lock` during DDL or long uncommitted transactions) made normally fast queries wait past `long_query_time`.',
        'Buffer pool thrashing or disk I/O latency spikes slowed down physical page reads across many queries at once.',
        '`log_queries_not_using_indexes = ON` is enabled in MySQL, causing fast small-table scans to count toward `Slow_queries`.',
      ],
      diagnostics: `## Group active and recent slow SQL fingerprints

Check currently blocked or long-running sessions first, then aggregate top slow query fingerprints from \`performance_schema\`:

\`\`\`sql
SHOW FULL PROCESSLIST;

SELECT DIGEST_TEXT, COUNT_STAR,
       ROUND(SUM_TIMER_WAIT / 1e12, 2) AS total_sec,
       ROUND(AVG_TIMER_WAIT / 1e12, 3) AS avg_sec,
       SUM_ROWS_EXAMINED
FROM performance_schema.events_statements_summary_by_digest
ORDER BY SUM_TIMER_WAIT DESC
LIMIT 10;
\`\`\`

Look for high \`SUM_ROWS_EXAMINED\` relative to rows returned (missing index) versus many sessions stuck in \`Waiting for ... lock\` in \`SHOW FULL PROCESSLIST\` (lock blocker).`,
      notes: [
        'Verify `SHOW GLOBAL VARIABLES LIKE \'long_query_time\'`: the MySQL default is `10` seconds, whereas many production teams tune it to `0.5` or `1` second — adjust the `> 10` threshold in the rule to match your `long_query_time` setting.',
      ],
    },
    zh: {
      meaning:
        'MySQL 实例最近 5 分钟新增慢查询超过 10 条（`increase(mysql_global_status_slow_queries[5m]) > 10`），且持续 2 分钟。每当 SQL 执行耗时超过 `long_query_time`（或开启了记录未走索引查询）时该计数器就会累加；慢查询持续堆积往往是活跃线程暴涨、行锁阻塞乃至连接池打满的前兆。',
      causes: [
        '新上线功能漏建联合索引，或表数据量跨过临界点后优化器执行计划突变，退化为全表扫描。',
        '长事务未提交或 DDL 引发元数据锁（`Waiting for table metadata lock`）/ 行锁等待，把原本几毫秒的正常 SQL 拖成慢查询。',
        '底层磁盘 I/O 抖动或缓冲池命中率骤降，物理读延迟把整批查询耗时拉高。',
        '实例开启了 `log_queries_not_using_indexes = ON`，导致极快的小表全扫也被计入 `Slow_queries`。',
      ],
      diagnostics: `## 查看现场活跃会话与 Top 慢 SQL 指纹

先看当前是否有长耗时 SQL 或锁等待阻塞现场，再按 SQL 指纹汇总总耗时与扫描行数最高的语句：

\`\`\`sql
SHOW FULL PROCESSLIST;

SELECT DIGEST_TEXT, COUNT_STAR,
       ROUND(SUM_TIMER_WAIT / 1e12, 2) AS total_sec,
       ROUND(AVG_TIMER_WAIT / 1e12, 3) AS avg_sec,
       SUM_ROWS_EXAMINED
FROM performance_schema.events_statements_summary_by_digest
ORDER BY SUM_TIMER_WAIT DESC
LIMIT 10;
\`\`\`

若 \`SUM_ROWS_EXAMINED\`（扫描行数）远大于返回行数，优先用 \`EXPLAIN\` 补索引；若 \`SHOW FULL PROCESSLIST\` 中大量会话卡在锁等待，优先查出阻塞源事务处理。`,
      notes: [
        '启用前建议核对实例的 `long_query_time`（MySQL 默认 10 秒，生产常调为 0.5s 或 1s），按你的慢日志口径相应微调规则中的 `> 10` 阈值。',
      ],
    },
  },

  // ---------------- Redis (redis_exporter) ----------------
  RedisOutOfMemory: {
    service: 'redis',
    match: ['High Redis memory usage rate - exporter'],
    related: ['RedisRejectedConnections'],
    en: {
      meaning:
        'A Redis instance with a configured memory cap (`redis_memory_max_bytes > 0`) has used more than 85% of `maxmemory` for 1 minute (`redis_memory_used_bytes / redis_memory_max_bytes > 0.85`). Once usage hits 100%, Redis either rejects all write commands with `OOM command not allowed when used memory > \'maxmemory\'` (under `noeviction`) or aggressively evicts keys on every write, hurting latency and cache hit ratio.',
      causes: [
        'Keys are written without a TTL (`EXPIRE`), turning a cache cluster into unbounded permanent storage.',
        'One or more hot "big keys" (multi-megabyte hashes, lists, sets or sorted sets) grew unexpectedly.',
        'Client output buffers (`client-output-buffer-limit`) or replication backlog buffers swelled because a slow replica, `MONITOR` session or Pub/Sub consumer fell behind.',
        'A traffic surge or cache-key prefix migration doubled active keys before old keys expired.',
      ],
      diagnostics: `## Check memory breakdown, eviction policy and big keys

Inspect \`INFO memory\` to separate dataset memory from replication/client buffers and fragmentation, then sample key sizes safely (never run \`KEYS *\` in production):

\`\`\`bash
redis-cli INFO memory | grep -E 'used_memory_human|used_memory_rss_human|used_memory_dataset_perc|maxmemory_human|maxmemory_policy|mem_fragmentation_ratio'
redis-cli INFO stats | grep -E 'evicted_keys'
redis-cli --memkeys
\`\`\`

Note that \`--memkeys\` uses non-blocking \`SCAN\` sampling; run it against a read replica during peak hours if the primary is latency-sensitive.`,
      notes: [
        'The `redis_memory_max_bytes > 0` guard is deliberate: when `maxmemory` is unset (`0`, the default on 64-bit Redis without an explicit cap), `redis_memory_max_bytes` reports `0`. Set `maxmemory` explicitly on every production Redis instance and monitor host `HostOutOfMemory` alongside this rule.',
        'Also watch `used_memory_rss` vs `used_memory`: during `BGSAVE` or `BGREWRITEAOF`, copy-on-write fork pages can push OS RSS well past `maxmemory` even when `used_memory` sits at 80%.',
      ],
    },
    zh: {
      meaning:
        '配置了内存上限（`redis_memory_max_bytes > 0`）的 Redis 实例，已用内存占 `maxmemory` 的比例连续 1 分钟超过 85%（`redis_memory_used_bytes / redis_memory_max_bytes > 0.85`）。一旦触顶到 100%，在 `noeviction` 策略下所有写命令会直接报错 `OOM command not allowed`；在 LRU/LFU 淘汰策略下则会在每次写入时高频驱逐数据，导致缓存命中率跳水、尾延迟升高。',
      causes: [
        '新业务写入大量未设置过期时间（TTL）的 Key，把缓存实例当成了无上限持久化库。',
        '存在体积失控的 BigKey（百万级元素的 Hash / Set / ZSet / List 或大体积 Value）。',
        '主从全量同步重连、慢 Pub/Sub 订阅端或误开 `MONITOR`，导致复制输出缓冲区（Client Output Buffer）暴涨占满 `used_memory`。',
        '缓存版本切换（更换 Key 前缀）或大促预热使新旧两份数据在过期窗口内同时驻留。',
      ],
      diagnostics: `## 核查内存分项构成、淘汰策略与大 Key 分布

先通过 \`INFO memory\` 区分是业务数据集膨胀还是客户端/复制缓冲区占用（严禁在线上执行 \`KEYS *\`）：

\`\`\`bash
redis-cli INFO memory | grep -E 'used_memory_human|used_memory_rss_human|used_memory_dataset_perc|maxmemory_human|maxmemory_policy|mem_fragmentation_ratio'
redis-cli INFO stats | grep -E 'evicted_keys'
redis-cli --memkeys
\`\`\`

\`--memkeys\` 基于渐进式 \`SCAN\` 采样分析内存分布；在延迟极敏感的核心主库上，建议优先在从库执行大 Key 扫描。`,
      notes: [
        '表达式开头的 `redis_memory_max_bytes > 0` 用于过滤未配置 `maxmemory`（值为 0）的实例。生产环境务必显式配置 `maxmemory`（通常预留机器/容器内存的 25%–30% 给主从复制缓冲与持久化 fork 写时复制），并同时开启主机级 `HostOutOfMemory` 告警。',
      ],
    },
  },

  RedisRejectedConnections: {
    service: 'redis',
    match: ['Redis connection refused - exporter'],
    related: ['RedisOutOfMemory'],
    en: {
      meaning:
        'Redis rejected one or more incoming client connections over the last 5 minutes (`rate(redis_rejected_connections_total[5m]) > 0`) because `connected_clients` hit the configured `maxclients` ceiling. Unlike a network timeout, Redis accepted the TCP handshake and immediately closed the connection with `-ERR max number of clients reached`, causing immediate application errors.',
      causes: [
        'An application or serverless function opens a fresh Redis connection per request instead of reusing a bounded connection pool, or leaks connections on error paths.',
        'Horizontal autoscaling (for example Kubernetes HPA multiplying Pod replicas) scaled total `pool_size × pod_count` past `maxclients`.',
        'Idle client connections never close because Redis `timeout` is `0` (disabled) and application pools do not evict idle sockets.',
        'The OS open-file limit (`ulimit -n` / systemd `LimitNOFILE`) on the `redis-server` process silently capped `maxclients` far below the value written in `redis.conf` (for example down to `1024 - 32 = 992`).',
      ],
      diagnostics: `## Check effective maxclients, LimitNOFILE and top client IPs

Verify both the effective \`maxclients\` inside Redis (which Redis lowers automatically if OS \`LimitNOFILE\` is too small) and which client IPs hold the connections:

\`\`\`bash
redis-cli INFO clients
redis-cli CONFIG GET maxclients timeout
redis-cli CLIENT LIST | awk '{for(i=1;i<=NF;i++) if($i~/^addr=/) {sub(/addr=/,"",$i); sub(/:[0-9]+$/,"",$i); print $i}}' | sort | uniq -c | sort -rn | head -n 15
\`\`\`

If \`maxclients\` is unexpectedly low (like \`992\` or \`4064\`), check \`cat /proc/$(pidof redis-server)/limits | grep "Max open files"\` and raise \`LimitNOFILE\` in the systemd unit before raising \`maxclients\`.`,
      notes: [
        'To recover an instance immediately without restarting Redis, you can raise `CONFIG SET timeout 300` to drop long-idle leaked connections or `CONFIG SET maxclients <n>` (up to `LimitNOFILE - 32`) while rolling back the leaking client service.',
      ],
    },
    zh: {
      meaning:
        '最近 5 分钟内 Redis 出现了拒绝客户端新建连接的情况（`rate(redis_rejected_connections_total[5m]) > 0`），原因是当前连接数触达了 `maxclients` 上限。此时客户端已建立连接却立即收到 `-ERR max number of clients reached` 并被断开，业务侧会直接报错。',
      causes: [
        '业务代码或 Serverless 函数每次请求新建连接而未复用连接池，或在异常分支发生连接泄漏。',
        '业务容器在流量高峰横向扩容（HPA 副本数翻倍），`单实例连接池大小 × Pod 副本数` 超过了 Redis 的 `maxclients`。',
        'Redis `timeout` 设为 `0`（不主动断开空闲连接），客户端退场或网络闪断留下的大量死连接长期占满槽位。',
        '操作系统或 systemd 给 `redis-server` 进程配置的 `LimitNOFILE`（`ulimit -n`）过小，导致 Redis 启动时自动把实际生效的 `maxclients` 压低（例如被压到 `1024 - 32 = 992`）。',
      ],
      diagnostics: `## 核查实际生效的 maxclients 与来源客户端分布

先对比 \`connected_clients\` 与实际生效的 \`maxclients\`（看是否被系统文件句柄数截断），再按来源 IP 统计是谁占满了连接：

\`\`\`bash
redis-cli INFO clients
redis-cli CONFIG GET maxclients timeout
redis-cli CLIENT LIST | awk '{for(i=1;i<=NF;i++) if($i~/^addr=/) {sub(/addr=/,"",$i); sub(/:[0-9]+$/,"",$i); print $i}}' | sort | uniq -c | sort -rn | head -n 15
\`\`\`

若 \`CONFIG GET maxclients\` 返回 \`992\` 或 \`4064\` 等异常偏小的值，执行 \`cat /proc/$(pidof redis-server)/limits | grep "Max open files"\` 检查进程句柄上限，调高 systemd 的 \`LimitNOFILE\`。`,
      notes: [
        '应急止血时无需重启 Redis：若存在大量空闲死连接（`CLIENT LIST` 中 `idle=` 很大），可动态执行 `CONFIG SET timeout 300` 让服务端自动回收空闲连接，并在句柄允许范围内用 `CONFIG SET maxclients` 临时扩容。',
      ],
    },
  },
};
