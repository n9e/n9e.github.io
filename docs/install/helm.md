# Deploy Nightingale on Kubernetes with Helm

A community-maintained Helm chart deploys Nightingale on Kubernetes with MySQL, Redis, Prometheus and Categraf; values can point it at databases outside the cluster.

Last reviewed 2026-12-04

A community-maintained Helm chart brings up Nightingale in Kubernetes together with MySQL, Redis, Prometheus and Categraf. Two things are worth settling before you install it.

## Decide whether it belongs in Kubernetes at all[​](#decide-whether-it-belongs-in-kubernetes-at-all "Direct link to Decide whether it belongs in Kubernetes at all")

Monitoring is a P0 system: **when the Kubernetes cluster is in trouble is exactly when you need monitoring alive**. Deploying Nightingale into the cluster it monitors creates a circular dependency — the cluster goes, and the tool you would debug it with goes with it.

Either use a separate infrastructure cluster, or install on machines outside the cluster with [binary packages](https://n9e.io/docs/install/binary.md). This is a topology decision, not a criticism of the chart.

## The state of the chart[​](#the-state-of-the-chart "Direct link to The state of the chart")

The community-maintained chart is published to a public Helm repository. The search command below lists the `CHART VERSION` and `APP VERSION` for each release. The app version identifies the default Nightingale image. To check the bundled components and storage defaults for a specific chart version, run `helm show values flashcatcloud/nightingale --version <chart-version>` after adding the repository below. [Helm index](https://flashcatcloud.github.io/n9e-helm/index.yaml) · [Chart source](https://github.com/flashcatcloud/n9e-helm)

The v9 chart uses Prometheus for time-series storage by default and leaves `[EmbeddedTSDB]` off. It enables `[HTTP.TokenAuth]` for `/mcp` and `/a2a` and disables anonymous access to PromQL queries and alert details.

Use `helm upgrade` for an existing release. Nightingale runs AutoMigrate on startup. See [Upgrade](https://n9e.io/docs/install/upgrade.md) for what to check first.

## Install[​](#install "Direct link to Install")

Requires Kubernetes 1.20+ and Helm v3.2.0+.

```
helm repo add flashcatcloud https://flashcatcloud.github.io/n9e-helm

helm repo update

helm search repo flashcatcloud/nightingale --versions

helm install nightingale flashcatcloud/nightingale -n n9e --create-namespace
```

This installs the latest stable chart. Use `--version <chart-version>` to pin a version from the list.

**Expected result**: `kubectl get pod -n n9e` shows the nginx, database, redis, prometheus, n9e and categraf pods reaching Running, and `root` / `root.2020` signs in through whichever exposure you chose.

To remove it:

```
helm uninstall nightingale -n n9e
```

The bundled database and Redis are StatefulSets whose volumes come from `volumeClaimTemplates`, so **`helm uninstall` leaves them behind**. Deleting the data means deleting those PVCs by hand.

## In-cluster or external dependencies[​](#in-cluster-or-external-dependencies "Direct link to In-cluster or external dependencies")

Database, Redis, Prometheus and Categraf each have a `type: internal | external` switch. `internal` makes the chart run its own (MySQL 5.7 / Redis 6.2 / Prometheus StatefulSets), which is fine for a trial. In production, point them at what you already run:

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

`prometheus.external` is really the **remote-write receiver**: any Prometheus-compatible store fits, VictoriaMetrics included. A separate `n9e.victoriaMetrics.enabled` switch adds a **second** write target, for dual write.

With external databases the matching `persistence` PVCs are no longer needed.

## Exposing it[​](#exposing-it "Direct link to Exposing it")

`expose.type` is one of `ingress` (default), `clusterIP`, `nodePort`, `loadBalancer`. Set `externalURL` to `scheme://domain[:port]` matching that choice — it only appears in the post-install notes and does not affect routing, so a wrong value fails silently and misleads the next person.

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

`certSource` is `auto` (self-signed), `secret` (an existing `tls.crt` / `tls.key`), or `none` (the certificate lives on the ingress controller).

## Next[​](#next "Direct link to Next")

* [Choosing a metadata database](https://n9e.io/docs/install/databases.md)
* [Production readiness checklist](https://n9e.io/docs/get-started/production-checklist.md)
* [Binary packages](https://n9e.io/docs/install/binary.md) — deploying outside the cluster
