"""Provision a disposable Nightingale v9.4.1. No production endpoints."""

import json
import secrets
import time
import urllib.request
from datetime import datetime, timezone

ALERT = "CheckoutReplicaDeficit"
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
            "namespace": "{{$event.TagsMap.namespace}}",
            "cluster": "{{$event.TagsMap.cluster}}",
            "rule_id": "{{$event.RuleId}}",
            "source_id": "{{$event.DatasourceId}}",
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
