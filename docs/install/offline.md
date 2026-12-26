# Nightingale Air-Gapped & Offline Deployment

Install on hosts without internet access: packages, images and integration templates to fetch in advance.

Last reviewed 2026-12-26

Once installed, Nightingale needs no internet of its own — the release package is self-contained, carrying the integration templates, the built-in dashboards, even the collector installer. The only thing to plan is how to get the package inside.

## What to fetch in advance[​](#what-to-fetch-in-advance "Direct link to What to fetch in advance")

Download these on a machine with internet access, then copy them across:

| Item                                 | Where from       | Notes                                                                  |
| ------------------------------------ | ---------------- | ---------------------------------------------------------------------- |
| `n9e-v<version>-linux-<arch>.tar.gz` | GitHub releases  | \~280 MB, already contains `etc/`, `integrations/`, `agents/categraf/` |
| `checksums.txt`                      | Same             | Verify it on the inside; do not install a truncated package            |
| MySQL / Redis media                  | Your own channel | Not needed if you use instances you already run                        |
| External TSDB                        | Your own channel | Not needed if you use the embedded store                               |

For Docker, use a connected machine with the same CPU architecture as the target. In your chosen Compose directory, replace any `latest` tags with verified, pinned image versions. Export the full image list from that Compose file.

```
docker compose config --images

docker compose pull

docker compose config --images | sort -u | xargs docker image save -o n9e-images.tar
```

Check that `n9e-images.tar` exists. Transfer it with the same Compose file and all configuration and initialization files mounted by the stack.

## From the binary package[​](#from-the-binary-package "Direct link to From the binary package")

Once the file is inside, the steps are **exactly the same** as online — see [Binary packages](https://n9e.io/docs/install/binary.md): extract, edit `etc/config.toml`, add the systemd unit, start.

Three things are worth confirming, because they are the parts you never notice when online:

* **the schema needs no network.** `n9e` runs AutoMigrate at startup and downloads nothing;
* **the integration templates are already in the package.** `integrations/` holds the dashboards, alert rules and collector configs shipped with the version, and that is what the templates page reads;
* **so is the collector installer.** `agents/categraf/` carries the categraf packages for the version, and the install command shown in the UI downloads from Nightingale's own port 17000, not from GitHub.

**Expected result**: on a fully disconnected machine, `./n9e` starts, the login works, the templates page lists the built-in templates, and the collector can be downloaded.

## From Docker[​](#from-docker "Direct link to From Docker")

In the transferred Compose directory, load the images and start the stack with pulls disabled.

```
docker load -i n9e-images.tar

docker compose up -d --pull never

docker compose ps
```

Check the running services against the [selected stack](https://n9e.io/docs/install/docker-compose.md). If an image is missing, check its name, tag and target architecture.

## Building from source[​](#building-from-source "Direct link to Building from source")

Building on the inside works too, with one thing to watch in `fe.sh`: **when `./pub` does not exist, it downloads the frontend bundle from GitHub**. Extract the frontend package into `pub/` at the repository root beforehand and `make` stays offline:

```
tar zxf n9e-fe-<version>.tar.gz    # produces pub/

make
```

Go modules are the same story — `go mod download` in advance, or point at an internal module proxy.

## What still needs the internet afterwards[​](#what-still-needs-the-internet-afterwards "Direct link to What still needs the internet afterwards")

None of this blocks the install, but it decides what you can use:

| Feature                       | Needs to reach                                                            |
| ----------------------------- | ------------------------------------------------------------------------- |
| Notification channels         | DingTalk, Feishu, WeCom, mail and SMS gateway endpoints                   |
| Nightingale AI                | The LLM API endpoint; a self-hosted model on the internal network is fine |
| Alert callbacks and workflows | The callback targets                                                      |
| Upgrading                     | Repeating the download-and-carry step each time                           |

At startup the process also detects its outbound IP to build its instance identity. That is only a routing-table lookup — no packets are sent and no connectivity is required; when it fails, the hostname is used instead. To remove the uncertainty entirely, set `[Alert.Heartbeat] IP` explicitly.

## Next[​](#next "Direct link to Next")

* [Binary packages](https://n9e.io/docs/install/binary.md)
* [Upgrade](https://n9e.io/docs/install/upgrade.md) — offline upgrades start with the same carry step
* [Production readiness checklist](https://n9e.io/docs/get-started/production-checklist.md)
