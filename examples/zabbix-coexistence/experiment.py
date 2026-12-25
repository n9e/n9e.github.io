"""Measure both rule engines, then independently assert the raw webhook deliveries."""

import sys
import time
from collections import Counter
from datetime import datetime, timedelta, timezone

from configure import ALERT, AM, LOCAL, PROM, TEAMS, log, request, setup, wait


def fmt(timestamp):
    return datetime.fromtimestamp(timestamp, timezone.utc).strftime("%H:%M:%SZ")


def prom_rules():
    groups = request(PROM + "/api/v1/rules?type=alert")["data"]["groups"]
    result = {}
    for group in groups:
        (rule,) = group["rules"]
        assert rule["name"] == ALERT
        assert not rule.get("lastError"), rule.get("lastError")
        result[group["name"].removeprefix("lab-")] = rule
    assert set(result) == set(TEAMS)
    return result


def silence_a():
    # An exact, temporary handoff. Keep Prometheus evaluating both teams.
    now = datetime.now(timezone.utc)
    labels = {"alertname": ALERT, "cluster": "lab", "namespace": "team-a", "deployment": "web"}
    data = {
        "matchers": [
            {"name": k, "value": v, "isRegex": False, "isEqual": True} for k, v in labels.items()
        ],
        "startsAt": now.isoformat(),
        "endsAt": (now + timedelta(hours=1)).isoformat(),
        "createdBy": "lab",
        "comment": "Single rule cutover",
    }
    sid = request(AM + "/silences", data)["silenceID"]
    wait(
        lambda: request(AM + "/silence/" + sid)["status"]["state"] == "active", "silence not active"
    )
    log("Alertmanager silence active", labels)
    return sid


def no_fault(root, ids):
    # Allow for N9E's rule refresh and require two clean evaluations after each change.
    since = time.time()

    def healthy():
        for rid in ids.values():
            records = root.api(f"alert-rule/{rid}/eval-records?limit=5")["list"]
            if sum(r["ts"] > since * 1000 and not r["anomaly_total"] for r in records) < 2:
                return False
        return all(r["health"] == "ok" and r["state"] == "inactive" for r in prom_rules().values())

    wait(healthy, "both engines must evaluate both rules while healthy", 120)
    assert not request(AM + "/alerts")
    log("both engines ready, 3/3 replicas")


def expected_routes(sid):
    routes = {("team-b", "am", "production"), ("team-b", "n9e", "shadow")}
    routes.add(("team-a", "n9e", "production" if sid else "shadow"))
    if not sid:
        routes.add(("team-a", "am", "production"))
    return routes


def deliveries(offset):
    return request(LOCAL + "/receipts")[offset:]


def verify(rows, routes):
    counts = Counter()
    for r in rows:
        assert r["alert"] == ALERT
        counts[r["team"], r["source"], r["channel"], r["state"]] += 1
    expected = Counter((*route, state) for route in routes for state in ("firing", "resolved"))
    assert counts == expected, (counts - expected, expected - counts)
    for team in TEAMS:
        actual = [r["state"] for r in rows if r["team"] == team and r["channel"] == "production"]
        assert actual == ["firing", "resolved"], (team, actual)


def exercise(phase, root, ids, hold, offset, sid=None):
    log("phase", phase)
    no_fault(root, ids)
    assert len(deliveries(0)) == offset, "unexpected late webhook"
    routes = expected_routes(sid)
    start = int(time.time())
    times = {team: {} for team in TEAMS}

    def observe(state):
        # Capture the first evaluation in this state, not the notification time.
        for team, rule in prom_rules().items():
            assert rule["duration"] == hold
            if rule["state"] == state:
                times[team].setdefault(state, rule["lastEvaluation"])
        return all(state in v for v in times.values())

    def received(state):
        actual = {
            (r["team"], r["source"], r["channel"])
            for r in deliveries(offset)
            if r["state"] == state
        }
        return routes <= actual

    request(LOCAL + "/available", 1)
    log("both teams: available 3 -> 1")
    wait(lambda: observe("firing"), "Prometheus did not fire", hold + 60)

    def both_alerts():
        rows = request(AM + "/alerts")
        if len(rows) == 2 and {a["labels"]["namespace"] for a in rows} == set(TEAMS):
            return rows

    for alert in wait(both_alerts, "missing Alertmanager alerts"):
        team = alert["labels"]["namespace"]
        silences = alert["status"]["silencedBy"]
        assert silences == ([sid] if sid and team == "team-a" else []), (team, silences)
        log("Alertmanager", team, "silenced" if silences else "active")
    wait(lambda: received("firing"), "missing firing notification")
    request(LOCAL + "/available", 3)
    log("both teams: available 1 -> 3")
    wait(lambda: observe("inactive"), "Prometheus did not recover")
    wait(lambda: received("resolved"), "missing recovery notification")
    time.sleep(10)  # Keep recording through two additional evaluation periods.
    rows = deliveries(offset)
    for r in rows:
        log("receipt", r["at"], r["team"], r["source"], r["channel"], r["state"])
    verify(rows, routes)
    for team, rid in ids.items():
        events = root.rows(
            f"alert-his-events/list?rid={rid}&stime={start}&etime={int(time.time()) + 1}&limit=20"
        )
        assert len(events) == 2 and {e["is_recovered"] for e in events} == {0, 1}, (
            team,
            len(events),
        )
        recovery = next(e for e in events if e["is_recovered"])
        fired = next(e for e in events if not e["is_recovered"])
        assert fired["trigger_time"] == recovery["trigger_time"] >= start
        assert recovery["recover_time"] > fired["trigger_time"]
        log(
            "evaluation",
            team,
            "prom",
            times[team]["firing"],
            times[team]["inactive"],
            "n9e",
            fmt(fired["trigger_time"]),
            fmt(recovery["recover_time"]),
        )
    log(
        "verified",
        phase,
        len(rows),
        "receipts, exactly one firing + one recovery per production team",
    )
    return offset + len(rows)


def run(hold):
    root, owners, channels = setup(hold)
    ids = {team: owner.rule()["id"] for team, owner in owners.items()}
    offset = exercise("parallel", root, ids, hold, 0)
    sid = silence_a()
    owners["team-a"].update(notify_rule_ids=[channels["production"]])
    log("team-a Nightingale -> production, team-b unchanged")
    offset = exercise("cutover", root, ids, hold, offset, sid)

    request(AM + "/silence/" + sid, method="DELETE")
    wait(
        lambda: request(AM + "/silence/" + sid)["status"]["state"] == "expired",
        "silence still active",
    )
    log("Alertmanager team-a silence expired")
    owners["team-a"].update(notify_rule_ids=[channels["shadow"]])
    log("team-a Nightingale -> shadow, team-b unchanged")
    total = exercise("rollback", root, ids, hold, offset)
    assert len(deliveries(0)) == total == 22
    log("PASS: 12 production and 10 shadow receipts, zero missing or duplicate notifications")


if __name__ == "__main__":
    run({"15s": 15, "15m": 900}[sys.argv[1]])
