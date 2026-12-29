"""Small, low-traffic AWS demo. Commit one complete request with an S3 precondition."""

import gzip
import json
import os
import random
import sqlite3
import tempfile
import time
from pathlib import Path

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError
from mangum import Mangum

from app import db
from app.main import create_app
from app.model import Model

s3 = boto3.client("s3")
key = {"Bucket": os.environ["DATA_BUCKET"], "Key": "state/sunrise.db.gz"}
token = os.environ["ADMIN_TOKEN"]
secret = os.environ["WEBHOOK_SECRET"]
relay = os.getenv("RELAY_FUNCTION")
url = os.getenv("CRM_WEBHOOK_URL", "")
if not token or not secret or bool(relay) != bool(url):
    raise RuntimeError(
        "Require protected staff access and consistent delivery settings"
    )
invoker = (
    boto3.client(
        "lambda",
        config=Config(
            connect_timeout=2, read_timeout=2, retries={"total_max_attempts": 1}
        ),
    )
    if relay
    else None
)


ssm = boto3.client(
    "ssm",
    config=Config(connect_timeout=2, read_timeout=2, retries={"total_max_attempts": 1}),
)
counter = {"Bucket": key["Bucket"], "Key": "state/claude-calls.json"}
cached_key = ""
expires = 0.0


def load_key():
    global cached_key, expires
    if not cached_key or time.monotonic() >= expires:
        cached_key = ssm.get_parameter(
            Name=os.environ["CLAUDE_PARAMETER"], WithDecryption=True
        )["Parameter"]["Value"].strip()
        expires = time.monotonic() + 300
    return cached_key


def reserve():
    # Count before contacting Anthropic. Across Lambda workers, only one conditional
    # write can win a given slot. Leave the counter alone when cleaning up test data.
    limit = int(os.getenv("CLAUDE_DAILY_LIMIT", "0"))
    for attempt in range(5):
        if attempt:
            time.sleep(random.uniform(0.025, 0.08) * attempt)
        current = s3.get_object(**counter)
        with current["Body"] as body:
            item = json.loads(body.read())
        today = db.now().date().isoformat()
        if item["date"] > today:
            return False
        used = int(item["used"]) if item["date"] == today else 0
        if not 0 <= used < limit:
            return False
        try:
            s3.put_object(
                **counter,
                IfMatch=current["ETag"],
                ServerSideEncryption="AES256",
                Body=json.dumps({"date": today, "used": used + 1}).encode(),
            )
            return True
        except ClientError as exc:
            if exc.response["ResponseMetadata"]["HTTPStatusCode"] not in (409, 412):
                raise
    return False


class HostedModel(Model):
    """At most one paid attempt per incoming request including DB retries."""

    def __init__(self):
        super().__init__()
        self.name = "Claude" if os.getenv("CLAUDE_PARAMETER") else "Guide"
        self.request = None
        self.guess = None

    def decide(self, context):
        if self.name != "Claude":
            return None
        if self.request is not None:
            return self.guess if self.request == context else None
        self.request = context
        try:
            self.key = load_key()
            if self.key and reserve():
                self.guess = super().decide(context)
        except (BotoCoreError, ClientError, KeyError, ValueError, TypeError) as exc:
            print("Claude unavailable", type(exc).__name__)
        finally:
            self.key = ""
        return self.guess


def desk(url, model=None):
    return create_app(
        url=url,
        token=token,
        worker=False,
        delivery_options={"secret": secret, "url": os.getenv("CRM_WEBHOOK_URL", "")},
        defer_delivery=bool(relay),
        model=model or HostedModel(),
    )


# Routes that do not access buyer records can stay warm across requests.
static = Mangum(desk("sqlite://"), lifespan="off")


def dispatch_due(file):
    """Only dispatch durable events. Later requests recover unclaimed jobs."""
    if not invoker:
        return
    with sqlite3.connect(file) as conn:
        items = conn.execute(
            "SELECT id FROM events WHERE status IN ('pending','sending') AND due<=? ORDER BY due LIMIT 4",
            (time.time(),),
        ).fetchall()
    conn.close()
    for (event_id,) in items:
        try:
            invoker.invoke(
                FunctionName=relay,
                InvocationType="Event",
                Payload=json.dumps({"id": event_id}).encode(),
            )
        except (BotoCoreError, ClientError) as exc:
            print("Outbox dispatch delayed", type(exc).__name__)
            break


def error(status, detail):
    return {
        "statusCode": status,
        "headers": {"content-type": "application/json"},
        "body": '{"detail":"' + detail + '"}',
    }


def dispatch(event, context):
    req = event["requestContext"]["http"]
    method = req["method"]
    path = event["rawPath"].rstrip("/") or "/"
    if method == "GET" and (
        path in ("/", "/admin", "/api/info", "/brochure.pdf")
        or path.startswith("/assets/")
    ):
        return static(event, context)
    write = method == "POST" and path in ("/chat", "/leads/inbound")
    if not write and not (method == "GET" and path == "/api/admin"):
        return error(404, "Unknown route")
    if write and len(event.get("body") or "") > 16384:
        return error(413, "Message too large")
    model = HostedModel()
    for attempt in range(6):
        if attempt:
            time.sleep(random.uniform(0.02, 0.08) * attempt)
        snapshot = s3.get_object(**key)
        with tempfile.TemporaryDirectory() as folder:
            file = Path(folder) / "desk.db"
            with snapshot["Body"] as body:
                file.write_bytes(gzip.decompress(body.read()))
            app = desk("sqlite:///" + str(file), model)
            try:
                if write:
                    with app.state.engine.begin() as conn:
                        conn.execute(
                            db.sessions.delete().where(
                                db.sessions.c.updated < time.time() - 86400
                            )
                        )
                response = Mangum(app, lifespan="off")(event, context)
            finally:
                app.state.engine.dispose()
            if not write and response["statusCode"] == 200:
                dispatch_due(file)
            if not write or not 200 <= response["statusCode"] < 300:
                return response
            try:
                # The local outbox has no external side effects. If another invocation
                # won the write, re-run the entire action against the newer slot list.
                s3.put_object(
                    **key,
                    Body=gzip.compress(file.read_bytes(), compresslevel=1),
                    IfMatch=snapshot["ETag"],
                    ServerSideEncryption="AES256",
                )
            except ClientError as exc:
                if exc.response["ResponseMetadata"]["HTTPStatusCode"] not in (409, 412):
                    raise
                continue
            dispatch_due(file)
            return response
    return error(409, "Another request just arrived. Please try again.")


def handler(event, context):
    response = dispatch(event, context)
    headers = response.setdefault("headers", {})
    headers.update(
        {
            "cache-control": "public, max-age=86400"
            if event.get("rawPath", "").startswith("/assets/")
            else "no-store",
            "x-content-type-options": "nosniff",
            "referrer-policy": "no-referrer",
            "permissions-policy": "microphone=(self), camera=(), geolocation=()",
            "content-security-policy": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
            "x-sunrise-revision": os.environ["REVISION"],
        }
    )
    return response
