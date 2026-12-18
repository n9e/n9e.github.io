"""Provision the disposable 9.4.0 center over its normal HTTP API."""

import json
import sys
import time
import urllib.request

token = ""


def api(path, body=None, method=None):
    data = None if body is None else json.dumps(body).encode()
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(
        "http://center:17000/api/n9e/" + path, data, headers, method=method
    )
    with urllib.request.urlopen(req, timeout=10) as response:
        obj = json.load(response)
    error = obj.get("err") or obj.get("error")
    if error:
        raise RuntimeError((path, error))
    return obj.get("dat", obj.get("data"))


def rows(path):
    data = api(path)
    return data.get("list", []) if isinstance(data, dict) else data


def add(path, body):
    api(path, [body])
    return next(o["id"] for o in rows(path) if o.get("name") == body["name"])


def setup(path):
    for site in ("a", "b"):
        api(
            "datasource/upsert",
            dict(
                name="prom-" + site,
                plugin_type="prometheus",
                cluster_name="edge-" + site,
                settings={},
                auth={"basic_auth": False},
                status="enabled",
                http=dict(
                    timeout=3000,
                    dial_timeout=2000,
                    url=f"http://prom-{site}:9090",
                    max_idle_conns_per_host=10,
                ),
            ),
        )
    ds = {
        x["name"]: x["id"] for x in api("datasource/list", {}) if x["name"] in ("prom-a", "prom-b")
    }
    assert len(ds) == 2, ds
    channel = add(
        "notify-channel-configs",
        dict(
            name="Lab HTTP",
            ident="lab-hook",
            enable=True,
            request_type="http",
            param_config={"user_info": None, "custom": {"params": []}},
            request_config={
                "http_request_config": dict(
                    url="http://fixture:8080/hook",
                    method="POST",
                    headers={"Content-Type": "application/json"},
                    timeout=3000,
                    concurrency=2,
                    retry_times=1,
                    retry_interval=100,
                    request={
                        "parameters": {},
                        "form": "",
                        "body": '{"state":"{{$tpl.title}}","event_id":"{{$tpl.content}}","trigger":"{{$tpl.trigger}}"}',
                    },
                )
            },
        ),
    )
    tpl = add(
        "message-templates",
        dict(
            name="Lab message",
            ident="lab-hook",
            notify_channel_ident="lab-hook",
            private=0,
            content={
                "title": "{{if $event.IsRecovered}}recovered{{else}}firing{{end}}",
                "content": "{{$event.Id}}",
                "trigger": "{{$event.TriggerTime}}",
            },
        ),
    )
    notify = add(
        "notify-rules",
        dict(
            name="Local test only",
            enable=True,
            user_group_ids=[],
            pipeline_configs=[],
            notify_configs=[
                dict(
                    channel_id=channel,
                    template_id=tpl,
                    params={},
                    severities=[1, 2, 3],
                    time_ranges=[],
                    label_keys=[],
                    attributes=[],
                )
            ],
        ),
    )
    rule = dict(
        name="PartitionLab",
        cate="prometheus",
        prod="metric",
        disabled=0,
        datasource_queries=[dict(match_type=0, op="in", values=sorted(ds.values()))],
        enable_days_of_week=list("0123456"),
        enable_stime="00:00",
        enable_etime="23:59",
        enable_in_bg=0,
        notify_rule_ids=[notify],
        notify_recovered=1,
        notify_repeat_step=60,
        recover_duration=0,
        severity=2,
        prom_eval_interval=5,
        prom_for_duration=0,
        prom_ql="",
        rule_config=dict(inhibit=False, queries=[dict(prom_ql="lab_pressure > 50", severity=2)]),
    )
    api(path + "s/import", [rule])
    print("datasources", ds, "notify", notify)


if __name__ == "__main__":
    cmd = sys.argv[1]
    token = api("auth/login", dict(username="root", password="root.2020"))["access_token"]
    group = rows("busi-groups")[0]["id"]
    path = f"busi-group/{group}/alert-rule"
    if cmd == "setup":
        setup(path)

    def get_rule():
        return next(x for x in rows(path + "s") if x["name"] == "PartitionLab")

    rule = get_rule()
    if cmd == "update":
        rule["rule_config"]["queries"][0]["prom_ql"] = "lab_pressure > 90"
        api(path + "/" + str(rule["id"]), rule, "PUT")
        rule = get_rule()
    if cmd == "history":
        data = api(
            f"alert-his-events/list?rid={rule['id']}&stime={int(time.time()) - 3600}&etime={int(time.time()) + 1}&limit=100"
        )
        print(
            json.dumps(
                [
                    {
                        key: e.get(key)
                        for key in (
                            "id",
                            "datasource_id",
                            "is_recovered",
                            "rule_name",
                            "trigger_time",
                            "recover_time",
                            "prom_ql",
                            "trigger_value",
                        )
                    }
                    for e in data["list"]
                ]
            )
        )
    else:
        print(
            "rule",
            rule["id"],
            rule["rule_config"]["queries"][0]["prom_ql"],
            "notify",
            rule["notify_rule_ids"],
        )
