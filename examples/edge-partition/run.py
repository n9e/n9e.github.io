"""Reproduce the two-site Nightingale 9.4.0 experiment. Requires Docker Compose and Python 3.9+."""

import hashlib
import json
import os
import secrets
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PROJECT = "n9e-lab-" + secrets.token_hex(5)
CHECKSUM = {
    "arm64": "d1c60150e9154e311db241f84e084f8dbd05a8daab169d6f677979330cd7737c",
    "amd64": "185053ddc6f9be1ee4ca8afb4b0ad774b87b5c2e64ab4bfba4e2eaacc89816d7",
}


def docker(*args):
    result = subprocess.run(
        ["docker", *args], cwd=ROOT, stdout=subprocess.PIPE, text=True, check=True
    )
    return result.stdout.strip()


def compose(*args):
    return docker("compose", "-p", PROJECT, "-f", "compose.yaml", *args)


def execute(site, *args):
    return compose("exec", "-T", site, *args)


def control(cmd):
    return execute("probe-b", "python", "/configure.py", cmd)


def log(*values):
    print(datetime.now(timezone.utc).strftime("%H:%M:%SZ"), *values, flush=True)


def wait(fn, reason, seconds=90):
    until = time.monotonic() + seconds
    while time.monotonic() < until:
        value = fn()
        if value:
            return value
        time.sleep(1)
    raise TimeoutError(reason)


def sink(site, value=None):
    cmd = (
        "import urllib.request as u;print(u.urlopen('http://127.0.0.1:8080/"
        + ("',timeout=3" if value is None else f"value',b'{value}',timeout=3")
        + ").read().decode())"
    )
    return json.loads(execute("probe-" + site, "python", "-c", cmd))


def sample(site):
    code = f"""import json,urllib.request as u
r=json.load(u.urlopen("http://prom-{site}:9090/api/v1/query?query=lab_pressure",timeout=4))['data']['result']
print(r[0]['value'][1] if r else -1)"""
    return float(execute("probe-" + site, "python", "-c", code))


def query_log(site):
    rows = execute("prom-" + site, "cat", "/prometheus/query.log").splitlines()
    return [d for d in map(json.loads, rows) if d["params"]["query"].startswith("lab_pressure >")]


def network(action):
    center = compose("ps", "-q", "center")
    net = PROJECT + "_a"
    docker("network", action, *(["--alias", "center"] if action == "connect" else []), net, center)
    joined = json.loads(docker("inspect", "--format", "{{json .NetworkSettings.Networks}}", center))
    assert (net in joined) == (action == "connect") and PROJECT + "_b" in joined
    log("center", action, "site A; site B remains connected")


def threshold(site, n, after=0, cycles=1):
    def probe():
        rows = query_log(site)[after:]
        if len(rows) >= cycles and all(
            r["params"]["query"] == f"lab_pressure > {n}" for r in rows[-cycles:]
        ):
            return rows[-1]

    row = wait(probe, f"site {site}: no query above {n}")
    log("query", site, row["ts"], row["params"]["query"], "client", row["httpRequest"]["clientIP"])


def set_value(sites, n):
    for site in sites:
        sink(site, n)
    for site in sites:
        wait(lambda site=site: sample(site) == n, "gauge did not reach Prometheus", 20)
    log("sample", sites, n)


def receipt(site, index, state, connected):
    def read_receipts():
        rows = sink(site)
        return rows if len(rows) >= index else None

    rows = wait(read_receipts, f"{site}: missing webhook {index}")
    row = rows[index - 1]
    log("webhook", site, json.dumps(row, separators=(",", ":")))
    assert row["state"] == state and (int(row["event_id"]) > 0) == connected, row
    assert row["peer"] == query_log(site)[-1]["httpRequest"]["clientIP"]


def history():
    events = json.loads(control("history"))
    log("history", json.dumps(events, separators=(",", ":")))
    return events


def experiment():
    threshold("a", 50)
    threshold("b", 50)
    assert not history()
    network("disconnect")
    delay = int(os.environ.get("SETTLE_SECONDS", "0"))
    log("delay before first test", delay)
    time.sleep(delay)
    set_value("a", 75)
    receipt("a", 1, "firing", False)
    set_value("a", 0)
    receipt("a", 2, "recovered", False)
    log("center", control("update"))
    threshold("b", 90)
    set_value("ab", 75)
    a, b = len(query_log("a")), len(query_log("b"))
    threshold("a", 50, a, 2)
    threshold("b", 90, b, 2)
    receipt("a", 3, "firing", False)
    assert not sink("b")
    log("B quiet at 75; raising B only")
    set_value("b", 100)
    receipt("b", 1, "firing", True)
    set_value("ab", 0)
    receipt("b", 2, "recovered", True)
    receipt("a", 4, "recovered", False)
    failures = [
        line.split(" persist err:")[-1].split(",")[0]
        for line in compose("logs", "edge-a").splitlines()
        if " persist err:" in line
    ]
    log("edge-a persistence failures", len(failures), failures[:1])
    before = history()
    assert len(before) == 2
    network("connect")
    threshold("a", 90)
    set_value("a", 75)
    threshold("a", 90, len(query_log("a")), 2)
    disconnected = sink("a")[:4]
    baseline = sink("a")
    for row in baseline[4:]:
        log("additional webhook after reconnect", row)
    assert all(r["state"] == "recovered" for r in baseline[4:]), baseline
    history()
    log("A quiet at 75; raising A only")
    set_value("a", 100)
    receipt("a", len(baseline) + 1, "firing", True)
    set_value("a", 0)
    receipt("a", len(baseline) + 2, "recovered", True)
    final = history()
    expected = {int(r["event_id"]) for site in "ab" for r in sink(site) if int(r["event_id"])}
    assert {r["id"] for r in final} >= expected
    for trigger in sorted({int(row["trigger"]) for row in disconnected}):
        matched = [
            r["id"]
            for r in final
            if r["trigger_time"] == trigger and r["prom_ql"] == "lab_pressure > 50"
        ]
        log("offline trigger", trigger, "center IDs at final check", matched)
    for line in compose("logs", "--no-color", "center").splitlines():
        if "/v1/n9e/event-persist" in line:
            log("center access", line[:200])
    for site in "ab":
        events = sink(site)
        if site == "a":
            assert len(events) == len(baseline) + 2
        else:
            assert len(events) == 2
        for r in query_log(site):
            log("evidence", site, r["ts"], r["httpRequest"]["clientIP"], r["params"]["query"])
    log("PASS: four A deliveries during partition; both sites now use threshold 90")


def get_edge(archive, target):
    arch = docker("version", "--format", "{{.Server.Arch}}")
    h = hashlib.sha256()
    with archive.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(chunk)
        if h.hexdigest() != CHECKSUM[arch]:
            raise ValueError("Expected official n9e-v9.4.0-linux-" + arch + ".tar.gz")
        stream.seek(0)
        with tarfile.open(fileobj=stream, mode="r:gz") as tf, target.open("wb") as out:
            shutil.copyfileobj(tf.extractfile("n9e-edge"), out)
    target.chmod(0o755)
    log("verified v9.4.0", arch, h.hexdigest())


def main():
    if len(sys.argv) != 2 or not __debug__:
        raise SystemExit("Run python3 run.py <release tarball> with assertions enabled")
    with tempfile.TemporaryDirectory() as tmp:
        edge = Path(tmp) / "n9e-edge"
        get_edge(Path(sys.argv[1]), edge)
        os.environ.update(EDGE_BIN=str(edge), LAB_KEY=secrets.token_hex(24))
        try:
            compose(
                "up", "-d", "center", "prom-a", "prom-b", "probe-a", "probe-b", "cache-a", "cache-b"
            )
            wait(
                lambda: "http server listening on:" in compose("logs", "center"),
                "center not ready",
                120,
            )
            log("center", control("setup"))
            log("redis", execute("cache-a", "redis-server", "--version"))
            log("prometheus", execute("prom-a", "prometheus", "--version").splitlines()[0])
            compose("up", "-d", "edge-a", "edge-b")
            experiment()
        finally:
            compose("down", "--volumes", "--timeout", "3")


if __name__ == "__main__":
    main()
