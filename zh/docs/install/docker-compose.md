# 夜莺监控 Docker Compose 一键安装部署

一条命令把夜莺连同数据库、时序库一起拉起；编排里有什么、怎么改。

最后校对于 2026-12-26

想在本机修改规则、触发告警并查看恢复通知，可以先跑 Playground。 准备采集自己的主机指标时，直接从下面的常规编排开始。两种方式都需要 Git 和 Docker Compose v2。

## 在本机体验 Playground[​](#playground "在本机体验 Playground的直接链接")

从一个空目录开始。已有包含 `docker/compose-playground` 的源码时，直接进入该目录执行最后两条命令。

```
git clone --depth 1 https://github.com/ccfos/nightingale.git

cd nightingale/docker/compose-playground

docker compose up -d

docker compose logs -f init
```

**预期结果** 是日志出现 `Playground ready`。初始化容器正常退出，另外三个服务继续运行。 等待约一分钟，让告警规则完成首次计算。

1. 打开 `http://localhost:17000`，用本地示例账号 `root` / `root.2020` 登录，在活跃告警里查看 `Playground - HTTP checkout`。
2. 打开 `http://localhost:17001`，点击 **Recover · HTTP checkout**。等下一轮计算后刷新本地收件箱，应能看到恢复通知。点击 **Trigger · HTTP checkout** 可再次触发。

[Playground](https://github.com/ccfos/nightingale/tree/main/docker/compose-playground) 使用模拟数据和本地 Slack 兼容收件箱。 两个端口只绑定本机，无需连接真实 Slack 或 Prometheus。请将示例账号和数据留在本地。

在 Playground 目录执行 `docker compose down` 停止服务，已保存的规则修改留在数据卷里。 下方常规编排也使用 17000 端口，切换前请先停止 Playground。

## 选择常规编排[​](#四套编排先选一套 "选择常规编排的直接链接")

以下四套编排包含独立的数据库、时序库和采集器。首次使用时运行以下命令。 如果已按上一步克隆仓库，在 `compose-playground` 目录执行 `cd ..` 即可。

```
git clone https://github.com/ccfos/nightingale.git

cd nightingale/docker
```

| 目录                              | 元数据库      | 时序库                                        | 网络                     |
| --------------------------------- | ------------- | --------------------------------------------- | ------------------------ |
| `compose-bridge`                  | MySQL 8       | VictoriaMetrics                               | bridge，端口映射到宿主机 |
| `compose-postgres`                | PostgreSQL 12 | VictoriaMetrics                               | bridge                   |
| `compose-host-network`            | MySQL 8       | Prometheus                                    | `network_mode: host`     |
| `compose-host-network-metric-log` | MySQL 8       | Prometheus + Kafka / Elasticsearch / Logstash | `network_mode: host`     |

两套 host-network 的只能在 Linux 上跑

`network_mode: host` 是 Linux 独有的能力，Docker Desktop（macOS / Windows）上容器不会真的共享宿主机网络栈，这两套起不来。在 mac 上评估请用 `compose-bridge`。

不确定就用 `compose-bridge`。

## 拉起来[​](#拉起来 "拉起来的直接链接")

```
cd compose-bridge

docker compose up -d
```

**预期结果**：`docker compose ps` 里 5 个容器都是 running， 浏览器打开 `http://localhost:17000` 能用 `root` / `root.2020` 登进去。

`nightingale` 容器的环境变量里有 `WAIT_HOSTS: mysql:3306, redis:6379`， 进程会先等这两个端口通了再启动，所以不用关心容器的启动顺序。

## 编排里有什么[​](#编排里有什么 "编排里有什么的直接链接")

`compose-bridge` 起 5 个容器，映射出 4 个端口：

| 容器              | 端口          | 作用                                                   |
| ----------------- | ------------- | ------------------------------------------------------ |
| `mysql`           | 3306          | 元数据库，首次启动时用 `docker/initsql/` 建好 `n9e_v6` |
| `redis`           | 6379          | 会话、心跳缓存                                         |
| `victoriametrics` | 8428          | 时序库                                                 |
| `nightingale`     | 17000 / 20090 | Web、API、写入端点 / 自愈的 ibex RPC                   |
| `categraf`        | —             | 采集宿主机指标，写回 `nightingale:17000`               |

3306 和 6379 是直接映射到宿主机的，**本机已经跑着 MySQL 或 Redis 时会撞端口**， 改 `ports` 或者停掉本机的服务。

## 改配置[​](#改配置 "改配置的直接链接")

夜莺的配置目录是挂进去的，不在镜像里：

```
volumes:

  - ./etc-nightingale:/app/etc
```

改 `compose-bridge/etc-nightingale/config.toml` 后 `docker compose restart nightingale` 即可。 这份配置和二进制包里的默认配置有几处不同，都是为了适配容器网络：

```
[DB]

DBType = "mysql"

DSN="root:1234@tcp(mysql:3306)/n9e_v6?charset=utf8mb4&collation=utf8mb4_general_ci&parseTime=True&loc=Local&allowNativePasswords=true"



[Redis]

RedisType = "standalone"

Address = "redis:6379"



[[Pushgw.Writers]]

Url = "http://victoriametrics:8428/api/v1/write"
```

注意它**没有 `[EmbeddedTSDB]` 段**——编排里已经有一个真的时序库，指标直接写 VictoriaMetrics，不走内置库。地址用的是 compose 的服务名，改成集群外的地址时把服务名换成 真实主机名即可。

`root:1234` 这组数据库口令写在编排文件和配置文件里，上生产前必须改掉。

## 换成 PostgreSQL[​](#换成-postgresql "换成 PostgreSQL的直接链接")

`compose-postgres` 除了元数据库，其余部分和 `compose-bridge` 一样：

```
[DB]

DBType = "postgres"

DSN="host=postgres port=5432 user=root dbname=n9e_v6 password=1234 sslmode=disable"
```

它把 5432 映射到宿主机，不映射 3306。两种数据库的取舍见[数据库选型](https://n9e.io/zh/docs/install/databases.md)。

## 接自己已有的数据库和时序库[​](#接自己已有的数据库和时序库 "接自己已有的数据库和时序库的直接链接")

编排里的 MySQL / Redis / VictoriaMetrics 是为了「一条命令能跑」凑齐的， 已经有这些组件时把对应的 service 从 `docker-compose.yaml` 里删掉， 再把 `etc-nightingale/config.toml` 里的地址改成真实地址即可—— `nightingale` 容器本身不区分依赖是不是自己人。

改完记得同步 `WAIT_HOSTS`，否则进程会一直等一个已经不存在的服务名。

## 下一步[​](#下一步 "下一步的直接链接")

* [数据库选型](https://n9e.io/zh/docs/install/databases.md)
* [外置时序库与双写迁移](https://n9e.io/zh/docs/install/external-tsdb.md)
* [上生产前的检查清单](https://n9e.io/zh/docs/get-started/production-checklist.md)
