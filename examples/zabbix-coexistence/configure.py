"""Provision a disposable Nightingale v9.4.1. No production endpoints."""

import json
import secrets
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ALERT = "KubeDeploymentReplicasMismatch"
TEAMS = ("team-a", "team-b")
PROM = "http://prom:9090"
AM = "http://am:9093/api/v2"
LOCAL = "http://lab:8080"


def log(*values):
    print(datetime.now(timezone.utc).strftime("%H:%M:%SZ"), *values, flush=True)


def wait(check, reason, timeout=90):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        result = check()
        if result:
            return result
        time.sleep(1)
    raise TimeoutError(reason)


def request(url, body=None, method=None, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data, headers, method=method)
    with urllib.request.urlopen(req, timeout=5) as response:
        raw = response.read()
        return json.loads(raw) if raw else None


class Center:
    def __init__(self, user, password):
        self.token = None
        self.token = self.api("auth/login", {"username": user, "password": password})[
            "access_token"
        ]

    def api(self, path, body=None, method=None):
        obj = request("http://n9e:17000/api/n9e/" + path, body, method, self.token)
        error = obj.get("err") or obj.get("error")
        if error:
            raise RuntimeError(path, error)
        return obj.get("dat", obj.get("data"))

    def rows(self, path):
        data = self.api(path)
        return data["list"] if isinstance(data, dict) else data

    def add(self, path, **fields):
        self.api(path, [fields])
        return next(r["id"] for r in self.rows(path) if r["name"] == fields["name"])

    def notify(self, channel):
        ident = "lab-" + channel
        content = {
            "state": "{{if $event.IsRecovered}}resolved{{else}}firing{{end}}",
            "team": "{{$event.TagsMap.namespace}}",
            "alert": "{{$event.RuleName}}",
        }
        payload = {key: "{{$tpl." + key + "}}" for key in content}
        cid = self.add(
            "notify-channel-configs",
            name=ident,
            ident=ident,
            enable=True,
            request_type="http",
            param_config={"user_info": None, "custom": {"params": []}},
            request_config={
                "http_request_config": {
                    "url": LOCAL + "/" + channel,
                    "method": "POST",
                    "headers": {"Content-Type": "application/json"},
                    "timeout": 3000,
                    "concurrency": 2,
                    "retry_times": 1,
                    "retry_interval": 100,
                    "request": {"parameters": {}, "form": "", "body": json.dumps(payload)},
                }
            },
        )
        tid = self.add(
            "message-templates",
            name=ident,
            ident=ident,
            notify_channel_ident=ident,
            private=0,
            content=content,
        )
        return self.add(
            "notify-rules",
            name=ident,
            enable=True,
            user_group_ids=[],
            pipeline_configs=[],
            notify_configs=[
                {
                    "channel_id": cid,
                    "template_id": tid,
                    "params": {},
                    "severities": [1, 2, 3],
                    "time_ranges": [],
                    "label_keys": [],
                    "attributes": [],
                }
            ],
        )

    def create_owner(self, team):
        username = "tester-" + team
        password = secrets.token_hex(12) + "Ab9!"
        self.api(
            "users",
            {
                "username": username,
                "password": password,
                "nickname": username,
                "roles": ["Standard"],
            },
        )
        uid = next(r["id"] for r in self.rows("users") if r["username"] == username)
        tid = self.api("user-groups", {"name": team})
        self.api(f"user-group/{tid}/members", {"ids": [uid]})
        bg = self.api(
            "busi-groups", {"name": team, "members": [{"user_group_id": tid, "perm_flag": "rw"}]}
        )
        owner = Center(username, password)
        owner.path = f"busi-group/{bg}/alert-rule"
        return owner

    def rule(self):
        matches = [r for r in self.rows(self.path + "s") if r["name"] == ALERT]
        assert len(matches) == 1, len(matches)
        return matches[0]

    def update(self, **fields):
        data = self.rule()
        data.update(fields)
        self.api(self.path + "/" + str(data["id"]), data, "PUT")
        saved = self.rule()
        for k, v in fields.items():
            assert saved[k] == v, (k, v, saved[k])
        return saved


def setup(hold):
    def ready():
        try:
            request(PROM + "/api/v1/status/buildinfo")
            request(AM + "/status")
            # The initial administrator belongs to the fresh, internal-only SQLite container.
            return Center("root", "root.2020")
        except OSError:
            return None

    root = wait(ready, "containers did not become ready")
    root.api(
        "datasource/upsert",
        {
            "name": "kube-lab",
            "plugin_type": "prometheus",
            "cluster_name": "default",
            "settings": {},
            "auth": {"basic_auth": False},
            "status": "enabled",
            "http": {
                "timeout": 3000,
                "dial_timeout": 2000,
                "url": PROM,
                "max_idle_conns_per_host": 10,
            },
        },
    )
    ds = next(r["id"] for r in root.api("datasource/list", {}) if r["name"] == "kube-lab")
    channels = {ch: root.notify(ch) for ch in ("shadow", "production")}
    owners = {team: root.create_owner(team) for team in TEAMS}
    for team, owner in owners.items():
        yaml = Path(f"/rules/{team}.yml").read_text()
        result = owner.api(
            owner.path + "s/import-prom-rule",
            {
                "payload": yaml,
                "datasource_queries": [{"match_type": 0, "op": "in", "values": [ds]}],
                "disabled": 1,
            },
        )
        assert result == {ALERT: ""}, result
        rule = owner.rule()
        assert rule["disabled"] == 1 and not rule["notify_rule_ids"]
        assert rule["prom_for_duration"] == hold and rule["severity"] == 2
        expression = rule["rule_config"]["queries"][0]["prom_ql"]
        assert expression.count(f'namespace="{team}"') == 3
        assert rule["cron_pattern"] == "@every 5s" and rule["notify_recovered"] == 1
        log("import", team, rule["id"], ALERT, rule["cron_pattern"], "hold", hold, "disabled")
        saved = owner.update(notify_rule_ids=[channels["shadow"]], disabled=0)
        assert saved["id"] == rule["id"] and saved["update_by"] == "tester-" + team
    for team, other in (TEAMS, TEAMS[::-1]):
        owner, target = owners[team], owners[other]
        rule = target.rule()
        try:
            owner.api(target.path + "/" + str(rule["id"]), dict(rule, disabled=1), "PUT")
        except urllib.error.HTTPError as exc:
            if exc.code != 403:
                raise
        else:
            raise AssertionError("cross-team update unexpectedly succeeded")
        assert target.rule()["disabled"] == 0
        log("permissions", team, "own import + update OK, cannot disable", other, "HTTP 403")
    return root, owners, channels
