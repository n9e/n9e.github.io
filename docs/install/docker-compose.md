---
title: "Run Nightingale with Docker Compose (One-Command Stack)"
sidebar_label: "Docker Compose"
description: "Bring up Nightingale with its database and time-series store in one command; what the bundle contains and how to change it."
last_reviewed: 2026-12-26
---

Use the local Playground to edit rules, trigger alerts and see recovery notifications.
For metrics from your own host, skip to the standard stacks below. Both paths require Git
and Docker with Compose v2.

## Try the local Playground {#playground}

Start in an empty directory. If your checkout already contains `docker/compose-playground`,
enter that directory and run only the last two commands.

```bash
git clone --depth 1 https://github.com/ccfos/nightingale.git
cd nightingale/docker/compose-playground
docker compose up -d
docker compose logs -f init
```

**Expected result** is `Playground ready` in the logs. The init container exits successfully
and three services keep running. Allow about a minute for the first rule evaluations.

1. Open `http://localhost:17000` and sign in with the local example account `root` / `root.2020`.
   Find `Playground - HTTP checkout` under **Active alerts**.
2. Open `http://localhost:17001` and select **Recover · HTTP checkout**. After the next evaluation,
   refresh the local inbox to see the recovery notification. Select **Trigger · HTTP checkout** to repeat.

The [Playground](https://github.com/ccfos/nightingale/tree/main/docker/compose-playground)
uses synthetic data and a local Slack-compatible inbox. Both ports bind to loopback.
You can run it without a Slack workspace or Prometheus server. Keep the example credentials local.

Run `docker compose down` from the Playground directory to stop it. Saved rule edits persist in the
data volume. Stop the Playground before switching to a standard stack, which also uses port 17000.

## Choose a standard stack {#four-bundles-pick-one}

These four stacks include a separate database, a time-series store and a collector.
For a fresh checkout, run the commands below. If you cloned the repository above,
run `cd ..` from `compose-playground` instead.

```bash
git clone https://github.com/ccfos/nightingale.git
cd nightingale/docker
```

| Directory | Metadata database | Time-series store | Networking |
|---|---|---|---|
| `compose-bridge` | MySQL 8 | VictoriaMetrics | bridge, ports published to the host |
| `compose-postgres` | PostgreSQL 12 | VictoriaMetrics | bridge |
| `compose-host-network` | MySQL 8 | Prometheus | `network_mode: host` |
| `compose-host-network-metric-log` | MySQL 8 | Prometheus + Kafka / Elasticsearch / Logstash | `network_mode: host` |

:::warning The two host-network bundles are Linux only
`network_mode: host` is a Linux capability. On Docker Desktop (macOS / Windows) containers do not
really share the host network stack, and these two will not come up. Use `compose-bridge` to
evaluate on a Mac.
:::

When in doubt, use `compose-bridge`.

## Bring it up

```bash
cd compose-bridge
docker compose up -d
```

**Expected result**: `docker compose ps` shows five containers running, and
`http://localhost:17000` accepts `root` / `root.2020`.

The `nightingale` container carries `WAIT_HOSTS: mysql:3306, redis:6379`, so the process waits for
those ports before starting and you do not have to care about container ordering.

## What the bundle contains

`compose-bridge` runs five containers and publishes four ports:

| Container | Ports | What it does |
|---|---|---|
| `mysql` | 3306 | Metadata database; `docker/initsql/` creates `n9e_v6` on first start |
| `redis` | 6379 | Sessions and heartbeat caches |
| `victoriametrics` | 8428 | Time-series store |
| `nightingale` | 17000 / 20090 | Web, API and write endpoints / ibex RPC for self-healing |
| `categraf` | — | Collects host metrics and writes back to `nightingale:17000` |

3306 and 6379 are published straight to the host, so they **collide with a MySQL or Redis you
already run there**. Change `ports`, or stop the local service.

## Changing the configuration

Nightingale's config directory is mounted in, not baked into the image:

```yaml
volumes:
  - ./etc-nightingale:/app/etc
```

Edit `compose-bridge/etc-nightingale/config.toml`, then
`docker compose restart nightingale`. This file differs from the binary package's default in a few
places, all of them to fit container networking:

```toml
[DB]
DBType = "mysql"
DSN="root:1234@tcp(mysql:3306)/n9e_v6?charset=utf8mb4&collation=utf8mb4_general_ci&parseTime=True&loc=Local&allowNativePasswords=true"

[Redis]
RedisType = "standalone"
Address = "redis:6379"

[[Pushgw.Writers]]
Url = "http://victoriametrics:8428/api/v1/write"
```

Note there is **no `[EmbeddedTSDB]` section**: the bundle already has a real time-series store, so
metrics go straight to VictoriaMetrics. The addresses are compose service names — replace them with
real hostnames when you point outside the bundle.

The `root:1234` database credentials sit in both the compose file and the config file. Change them
before this becomes production.

## Switching to PostgreSQL

`compose-postgres` is the same bundle with a different metadata database:

```toml
[DB]
DBType = "postgres"
DSN="host=postgres port=5432 user=root dbname=n9e_v6 password=1234 sslmode=disable"
```

It publishes 5432 instead of 3306. For the trade-off between the two, see
[Choosing a metadata database](./databases.md).

## Using your own database and TSDB

The MySQL, Redis and VictoriaMetrics services exist so that one command produces a working system.
If you already run them, delete those services from `docker-compose.yaml` and put the real
addresses into `etc-nightingale/config.toml` — the `nightingale` container does not care whether its
dependencies are part of the bundle.

Update `WAIT_HOSTS` at the same time, or the process waits forever on a service name that no longer
resolves.

## Next

- [Choosing a metadata database](./databases.md)
- [External TSDB and dual-write migration](./external-tsdb.md)
- [Production readiness checklist](../get-started/production-checklist.md)
