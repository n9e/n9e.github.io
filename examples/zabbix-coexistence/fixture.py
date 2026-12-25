"""Two synthetic kube-state-metrics targets and an append-only webhook recorder."""

import json
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer

available = 3
receipts = []


def metrics():
    for namespace in ("team-a", "team-b"):
        labels = f'cluster="lab",namespace="{namespace}",deployment="web"'
        for field, value in (
            ("spec_replicas", 3),
            ("status_replicas_available", available),
            ("status_replicas_updated", 3),
        ):
            yield f"kube_deployment_{field}{{{labels}}} {value}\n"


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, data, mime="application/json"):
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.end_headers()
        self.wfile.write(data.encode())

    def do_GET(self):
        if self.path == "/metrics":
            self.reply("".join(metrics()), "text/plain; version=0.0.4")
        elif self.path == "/receipts":
            self.reply(json.dumps(receipts))
        else:
            self.send_error(404)

    def do_POST(self):
        global available
        stamp = datetime.now(timezone.utc).isoformat(timespec="milliseconds")
        data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if self.path == "/available" and data in (1, 3):
            available = data
        elif self.path in ("/production", "/shadow"):
            # Store every alert, including retries and repeats. Never deduplicate here.
            if "alerts" in data:
                for alert in data["alerts"]:
                    labels = alert["labels"]
                    receipts.append(
                        {
                            "at": stamp,
                            "source": "am",
                            "channel": self.path[1:],
                            "team": labels["namespace"],
                            "alert": labels["alertname"],
                            "state": alert["status"],
                        }
                    )
            else:
                receipts.append(
                    {
                        "at": stamp,
                        "source": "n9e",
                        "channel": self.path[1:],
                        "team": data["team"],
                        "alert": data["alert"],
                        "state": data["state"],
                    }
                )
        else:
            return self.send_error(400)
        self.reply('{"ok":true}')


HTTPServer(("", 8080), Handler).serve_forever()
