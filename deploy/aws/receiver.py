"""Independent HTTP receiver. Verify exact bytes before writing a private receipt."""

import base64
import hashlib
import hmac
import json
import os
import re
from datetime import UTC, datetime


def respond(code, data=None):
    return {
        "statusCode": code,
        "headers": {"content-type": "application/json", "cache-control": "no-store"},
        "body": json.dumps(data) if data else "",
    }


def verify(raw, signature, secret):
    expected = hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    return bool(secret) and hmac.compare_digest(expected.encode(), signature.encode())


def handler(event, context):
    import boto3
    from botocore.exceptions import ClientError

    method = event["requestContext"]["http"]["method"]
    headers = {k.lower(): v for k, v in event.get("headers", {}).items()}
    bucket = os.environ["DATA_BUCKET"]
    if method == "GET":
        token = os.environ["ADMIN_TOKEN"]
        if not token or not hmac.compare_digest(
            headers.get("authorization", "").encode(), ("Bearer " + token).encode()
        ):
            return respond(401)
        record_id = event["pathParameters"]["id"]
        if not re.fullmatch("[0-9a-f]{32}", record_id):
            return respond(404)
        try:
            item = boto3.client("s3").get_object(
                Bucket=bucket, Key="receipts/" + record_id + ".json"
            )
        except ClientError as exc:
            if exc.response["ResponseMetadata"]["HTTPStatusCode"] in (403, 404):
                return respond(404)
            raise
        with item["Body"] as contents:
            return respond(200, json.loads(contents.read()))
    if method != "POST":
        return respond(405)
    raw = event.get("body") or ""
    if len(raw) > 16384:
        return respond(413)
    raw = base64.b64decode(raw) if event.get("isBase64Encoded") else raw.encode()
    signature = headers.get("x-signature", "")
    if not verify(raw, signature, os.environ["WEBHOOK_SECRET"]):
        return respond(403)
    payload = json.loads(raw)
    record_id = payload["data"]["id"]
    if payload["event"] not in ("visit.booked", "lead.hot") or not re.fullmatch(
        "[0-9a-f]{32}", record_id
    ):
        return respond(422)
    receipt = {
        "received": datetime.now(UTC).isoformat(),
        "verified": True,
        "signature": signature,
        "body": raw.decode(),
    }
    try:
        boto3.client("s3").put_object(
            Bucket=bucket,
            Key="receipts/" + record_id + ".json",
            Body=json.dumps(receipt).encode(),
            ServerSideEncryption="AES256",
            IfNoneMatch="*",
        )
    except ClientError as exc:
        # A retry of the same signed record reuses the first receipt.
        if exc.response["ResponseMetadata"]["HTTPStatusCode"] != 412:
            raise
    return respond(204)
