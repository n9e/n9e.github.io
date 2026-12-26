"""One Nightingale rule, two independent Prometheus evaluations and one rollback."""

import time
import urllib.error
from collections import Counter
from pathlib import Path
from urllib.parse import urlencode

from configure import ALERT, LOCAL, Center, log, request, wait

SITES = ("east", "west")
HEALTHY = {"east": 3, "west": 3}
FAULT = {"east": 1, "west": 2}


def ready():
    try:
        for site in SITES:
            request(f"http://{site}:9090/api/v1/status/buildinfo")
        return Center("root", "root.2020")
    except OSError:
        return None


def sources(root):
    for site in SITES:
        root.api(
            "datasource/upsert",
            {
                "name": site,
                "plugin_type": "prometheus",
                "cluster_name": "default",
                "settings": {},
                "auth": {"basic_auth": False},
                "status": "enabled",
                "http": {
                    "timeout": 3000,
                    "dial_timeout": 2000,
                    "url": f"http://{site}:9090",
                    "max_idle_conns_per_host": 10,
                },
            },
        )
    ids = {s["name"]: s["id"] for s in root.api("datasource/list", {}) if s["name"] in SITES}
    assert set(ids) == set(SITES) and len(set(ids.values())) == 2
    log("Prometheus data sources", ids)
    return ids


def read_rule(user):
    (rule,) = [r for r in user.rows(user.path + "s") if r["name"] == ALERT]
    return rule


def expression(rule):
    return rule["rule_config"]["queries"][0]["prom_ql"]


def write_rule(owner, rule):
    owner.api(owner.path + "/" + str(rule["id"]), rule, "PUT")
    saved = read_rule(owner)
    assert saved["id"] == rule["id"] and saved["notify_rule_ids"] == rule["notify_rule_ids"]
    assert expression(saved) == expression(rule)
    return saved


def configure(root, ids):
    notify = root.notify("alerts")
    owner = root.create_owner("payments")
    outsider = root.create_owner("inventory")
    result = owner.api(
        owner.path + "s/import-prom-rule",
        {
            "payload": Path("rule.yml").read_text(),
            "disabled": 1,
            "datasource_queries": [{"match_type": 0, "op": "in", "values": sorted(ids.values())}],
        },
    )
    assert result == {ALERT: ""}, result
    rule = read_rule(owner)
    assert rule["disabled"] == 1 and rule["prom_for_duration"] == 10
    assert rule["cron_pattern"] == "@every 5s"
    assert expression(rule).endswith("> 1")
    assert set(rule["datasource_queries"][0]["values"]) == set(ids.values())
    rule.update(disabled=0, notify_rule_ids=[notify])
    saved = write_rule(owner, rule)
    try:
        outsider.api(owner.path + "/" + str(saved["id"]), dict(saved, disabled=1), "PUT")
    except urllib.error.HTTPError as exc:
        if exc.code != 403:
            raise
    else:
        raise AssertionError("inventory modified payments rule")
    assert read_rule(owner)["disabled"] == 0
    log("one rule", saved["id"], "both sources, owner=payments, inventory edit HTTP 403")
    return owner, saved["id"]


def check_scrapes(values):
    for site in SITES:
        data = request(
            f"http://{site}:9090/api/v1/query?"
            + urlencode({"query": "kube_deployment_status_replicas_available"})
        )["data"]["result"]
        got = {
            r["metric"]["namespace"]: int(r["value"][1])
            for r in data
            if r["metric"]["cluster"] == site
        }
        if got != {"payments": values[site], "inventory": 0}:
            return False
    return True


def phase(root, owner, rid, ids, threshold, label):
    rule = read_rule(owner)
    assert rule["id"] == rid
    desired = expression(rule).rsplit("> ", 1)[0] + f"> {threshold}"
    if expression(rule) != desired:
        rule["rule_config"]["queries"][0]["prom_ql"] = desired
        write_rule(owner, rule)
    log(label, "rule", rid, "threshold >", threshold)
    start = time.time()

    def evaluated(anomalies, since):
        found = []
        for name, ds in ids.items():
            records = root.api(f"alert-rule/{rid}/eval-records?datasource_id={ds}&limit=12")["list"]
            good = [
                r
                for r in records
                if r["datasource_id"] == ds
                and r["ts"] >= since * 1000
                and r["anomaly_total"] == int(name in anomalies)
                and r["queries"]
                and r["queries"][0]["query"] == desired
            ]
            if len(good) < 2:
                return False
            found.append((name, ds, good[0]["ts"], good[0]["anomaly_total"]))
        return found

    wait(lambda: evaluated(set(), start), "new expression not running on both sources", 125)
    count = len(request(LOCAL + "/receipts"))
    expected = {"east"} if threshold == 1 else set(SITES)
    request(LOCAL + "/available", FAULT)
    wait(lambda: check_scrapes(FAULT), "metrics missing")
    stamp = time.time()
    log("same inputs every phase: payments east=1/3, west=2/3; inventory=0/3")
    samples = wait(lambda: evaluated(expected, stamp), "unexpected evaluations", 40)
    for name, ds, ts, n in samples:
        log("evaluation", name, "datasource", ds, "ts_ms", ts, "matches", n)

    def receipts(state):
        rows = request(LOCAL + "/receipts")[count:]
        return expected <= {r["cluster"] for r in rows if r["state"] == state}

    wait(lambda: receipts("firing"), "missing firing", 40)
    request(LOCAL + "/available", HEALTHY)
    wait(lambda: check_scrapes(HEALTHY), "recovery samples missing")
    wait(lambda: receipts("resolved"), "missing recovery", 45)
    since = time.time()
    wait(lambda: evaluated(set(), since), "two healthy evaluations expected", 35)
    rows = request(LOCAL + "/receipts")[count:]
    for name in expected:
        assert [r["state"] for r in rows if r["cluster"] == name] == ["firing", "resolved"]
    for r in rows:
        log("delivery", r)
        assert r["namespace"] == "payments" and r["alert"] == ALERT and int(r["rule_id"]) == rid
        assert int(r["source_id"]) == ids[r["cluster"]]
    assert Counter((r["cluster"], r["state"]) for r in rows) == Counter(
        (site, state) for site in expected for state in ("firing", "resolved")
    )
    history = root.rows(
        f"alert-his-events/list?rid={rid}&stime={int(start)}&etime={int(time.time()) + 1}&limit=30"
    )
    assert Counter((r["datasource_id"], r["is_recovered"]) for r in history) == Counter(
        (ids[site], flag) for site in expected for flag in (0, 1)
    )
    log(label, "verified", len(rows), "receipts, matching event history")


def main():
    root = wait(ready, "Nightingale or Prometheus not ready")
    for site in SITES:
        assert not request(f"http://{site}:9090/api/v1/rules")["data"]["groups"]
    ids = sources(root)
    owner, rid = configure(root, ids)
    wait(lambda: check_scrapes(HEALTHY), "initial samples missing")
    for threshold, label in ((1, "initial"), (0, "edit"), (1, "rollback")):
        phase(root, owner, rid, ids, threshold, label)
    assert len(request(LOCAL + "/receipts")) == 8
    for site in SITES:
        assert not request(f"http://{site}:9090/api/v1/rules")["data"]["groups"]
    log("PASS: one rule ID, two sources, 2 + 4 + 2 deliveries, no Prometheus rule groups")


if __name__ == "__main__":
    main()
