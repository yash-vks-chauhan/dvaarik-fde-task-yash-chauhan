"""Claim, send and settle a committed event without repeating HTTP on a storage race."""

import gzip
import os
import random
import sqlite3
import time

import httpx


def dispatchable(conn, started):
    """Let the creating request dispatch first, with a grace period for cold starts."""
    now = time.time()
    return conn.execute(
        """SELECT id FROM events
           WHERE status IN ('pending','sending') AND due<=?
           AND (created>=? OR due<=?)
           ORDER BY created DESC LIMIT 4""",
        (now, started, now - 20),
    ).fetchall()


def update_snapshot(store, key, change):
    from botocore.exceptions import ClientError

    for attempt in range(10):
        obj = store.get_object(**key)
        conn = sqlite3.connect(":memory:")
        try:
            with obj["Body"] as body:
                conn.deserialize(gzip.decompress(body.read()))
            conn.row_factory = sqlite3.Row
            with conn:
                result = change(conn)
            if not conn.total_changes:
                return result
            try:
                store.put_object(
                    **key,
                    Body=gzip.compress(conn.serialize(), compresslevel=1),
                    ServerSideEncryption="AES256",
                    IfMatch=obj["ETag"],
                )
                return result
            except ClientError as exc:
                if exc.response["ResponseMetadata"]["HTTPStatusCode"] not in (409, 412):
                    raise
                time.sleep(random.uniform(0.02, 0.06) * (attempt + 1))
        finally:
            conn.close()
    raise RuntimeError("Outbox busy")


def claim(conn, event_id):
    row = conn.execute("SELECT * FROM events WHERE id=?", (event_id,)).fetchone()
    if not row or row["status"] not in ("pending", "sending"):
        return None
    now = time.time()
    if row["due"] > now:
        return {"wait": row["due"] - now} if row["status"] == "pending" else None
    if row["attempts"] >= 4:
        conn.execute("UPDATE events SET status='failed' WHERE id=?", (event_id,))
        return None
    conn.execute(
        "UPDATE events SET status='sending', attempts=attempts+1, due=? WHERE id=?",
        (now + 30, event_id),
    )
    return dict(row)


def deliver(event_id, mutate, url, post=httpx.post):
    while True:
        row = mutate(lambda conn: claim(conn, event_id))
        if row is None:
            return
        if "wait" in row:
            time.sleep(row["wait"])
            continue
        attempt = row["attempts"] + 1
        try:
            response = post(
                url,
                content=row["body"].encode(),
                timeout=4,
                headers={
                    "Content-Type": "application/json",
                    "X-Signature": row["signature"],
                    "Idempotency-Key": event_id,
                },
            )
            response.raise_for_status()
            status = "delivered"
        except httpx.HTTPError as exc:
            status = "failed" if attempt == 4 else "pending"
            print("CRM event", event_id, "attempt", attempt, type(exc).__name__)
        due = time.time() + 2 ** (attempt - 1)

        def settle(conn, status=status, due=due, attempt=attempt):
            conn.execute(
                "UPDATE events SET status=?,due=? WHERE id=? AND status='sending' AND attempts=?",
                (status, due, event_id, attempt),
            )

        mutate(settle)
        if status != "pending":
            return


def handler(event, context):
    import boto3

    store = boto3.client("s3")
    key = {"Bucket": os.environ["DATA_BUCKET"], "Key": "state/sunrise.db.gz"}
    deliver(
        event["id"],
        lambda change: update_snapshot(store, key, change),
        os.environ["CRM_WEBHOOK_URL"],
    )
