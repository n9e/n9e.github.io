"""Private test gauge and notification receiver, one per LAN."""

import json
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer

value = 0
received = []


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, body, mime="application/json"):
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.end_headers()
        self.wfile.write(body.encode())

    def do_GET(self):
        if self.path == "/metrics":
            self.reply(
                f"# TYPE lab_pressure gauge\nlab_pressure {value}\n", "text/plain; version=0.0.4"
            )
        else:
            self.reply(json.dumps(received))

    def do_POST(self):
        global value
        data = self.rfile.read(int(self.headers["Content-Length"]))
        if self.path == "/hook":
            row = dict(
                ts=datetime.now(timezone.utc).isoformat(timespec="seconds"),
                peer=self.client_address[0],
                **json.loads(data),
            )
            received.append(row)
            print(json.dumps(row))
        elif self.path == "/value":
            value = int(data)
        self.reply('{"ok":true}')


HTTPServer(("", 8080), Handler).serve_forever()
