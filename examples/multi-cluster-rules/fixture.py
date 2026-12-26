"""Serve synthetic Deployment gauges and capture every local POST without deduplication."""

import json
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer

available = {"east": 3, "west": 3}
events = []


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, body, mime="application/json"):
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.end_headers()
        self.wfile.write(body.encode())

    def do_GET(self):
        if self.path == "/receipts":
            return self.reply(json.dumps(events))
        site = self.path[1:]
        if site not in available:
            return self.send_error(404)
        labels = '{namespace="payments",deployment="checkout"}'
        # A second namespace is always short by three, testing selector scope.
        control = '{namespace="inventory",deployment="checkout"}'
        self.reply(
            f"kube_deployment_spec_replicas{labels} 3\n"
            f"kube_deployment_status_replicas_available{labels} {available[site]}\n"
            f"kube_deployment_spec_replicas{control} 3\n"
            f"kube_deployment_status_replicas_available{control} 0\n",
            "text/plain; version=0.0.4",
        )

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if self.path == "/available" and body in ({"east": 1, "west": 2}, {"east": 3, "west": 3}):
            available.update(body)
        elif self.path == "/alerts":
            events.append(
                dict(at=datetime.now(timezone.utc).isoformat(timespec="milliseconds"), **body)
            )
        else:
            return self.send_error(400)
        self.reply('{"ok":true}')


HTTPServer(("", 8080), Handler).serve_forever()
