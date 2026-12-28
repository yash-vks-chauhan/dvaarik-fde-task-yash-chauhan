"""Local alternative to webhook.site. Runs separately from the desk on port 8091."""

import hashlib
import hmac
import json
import os
from collections import deque
from http.server import BaseHTTPRequestHandler, HTTPServer

from dotenv import load_dotenv

load_dotenv()
SECRET = os.environ.get("WEBHOOK_SECRET", "")
recent = deque(maxlen=12)


class Receiver(BaseHTTPRequestHandler):
    def do_POST(self):
        body = self.rfile.read(int(self.headers["Content-Length"]))
        expected = hmac.new(SECRET.encode(), body, hashlib.sha256).hexdigest()
        supplied = self.headers.get("X-Signature", "")
        if not hmac.compare_digest(supplied, expected):
            self.send_error(403)
            return
        recent.appendleft(
            {"verified": True, "X-Signature": supplied, "payload": json.loads(body)}
        )
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(
            json.dumps(list(recent), ensure_ascii=False, indent=2).encode()
        )


if __name__ == "__main__":
    if not SECRET:
        raise SystemExit("Set WEBHOOK_SECRET in .env for both services.")
    HTTPServer(
        (os.getenv("RECEIVER_HOST", "127.0.0.1"), 8091), Receiver
    ).serve_forever()
