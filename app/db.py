"""Database constraints and outbox. One transaction owns the action and its event."""

import hashlib
import hmac
import json
import logging
import secrets
import time
from datetime import datetime, timedelta
from uuid import uuid4
from zoneinfo import ZoneInfo

import httpx
from sqlalchemy import (
    JSON,
    Column,
    Float,
    Integer,
    MetaData,
    String,
    Table,
    UniqueConstraint,
    create_engine,
    insert,
    select,
    update,
)
from sqlalchemy.exc import IntegrityError
from sqlalchemy.pool import NullPool

IST = ZoneInfo("Asia/Kolkata")
meta = MetaData()
sessions = Table(
    "sessions",
    meta,
    Column("id", String, primary_key=True),
    Column("state", JSON),
    Column("updated", Float),
)


def records(name, *columns):
    return Table(
        name,
        meta,
        Column("id", String, primary_key=True),
        Column("created", Float),
        *(Column(x, String) if isinstance(x, str) else x for x in columns),
    )


visits = records(
    "visits",
    "name",
    "phone",
    "project",
    "date",
    "time",
    UniqueConstraint("project", "date", "time"),
)
leads = records(
    "leads",
    "name",
    "phone",
    "project",
    "budget",
    "location",
    "timeline",
    "source",
    "score",
    "follow_up",
)
handovers = records("handovers", "reason", "name", "phone", "project", "message")
events = records(
    "events",
    "kind",
    "body",
    "signature",
    "status",
    Column("attempts", Integer),
    Column("due", Float),
)
log = logging.getLogger("sunrise")


def database(url):
    if url.startswith(("postgres://", "postgresql://")):
        url = "postgresql+psycopg://" + url.split("://", 1)[1]
    args = (
        {"poolclass": NullPool}
        if url.startswith("postgres")
        else {"connect_args": {"timeout": 12}}
    )
    engine = create_engine(url, **args)
    if engine.dialect.name == "sqlite":
        # Keep savepoints inside the actual transaction, even before the first write.
        from sqlalchemy import event

        @event.listens_for(engine, "connect")
        def configure_sqlite(conn, _record):
            conn.isolation_level = None

        @event.listens_for(engine, "begin")
        def start_sqlite(conn):
            conn.exec_driver_sql("BEGIN IMMEDIATE")

    with engine.begin() as conn:
        if engine.dialect.name == "postgresql":
            # Concurrent cold starts can race on first CREATE TABLE.
            conn.exec_driver_sql("SELECT pg_advisory_xact_lock(9236402)")
        meta.create_all(conn)
    return engine


def now():
    return datetime.now(IST)


def first_visit_date(clock=None):
    """Earliest open day with a future visit time, in Hyderabad."""
    current = now()
    day = current.date()
    latest = clock if clock and "10:00" <= clock <= "18:00" else "18:00"
    if current.strftime("%H:%M") >= latest:
        day += timedelta(days=1)
    if day.weekday() == 6:
        day += timedelta(days=1)
    return day


def save(conn, table, **values):
    data = dict(id=uuid4().hex, created=time.time(), **values)
    conn.execute(insert(table).values(**data))
    return data


def signature(body, secret):
    return hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()


class Delivery:
    def __init__(self, engine, url="", secret="", post=None):
        if url and not secret:
            raise ValueError("Set WEBHOOK_SECRET for external CRM delivery")
        self.engine = engine
        self.url = url
        self.secret = secret or secrets.token_hex(32)
        self.post = post or httpx.post

    def queue(self, conn, kind, data):
        payload = json.dumps(
            {"event": kind, "data": data}, ensure_ascii=False, separators=(",", ":")
        )
        save(
            conn,
            events,
            kind=kind,
            body=payload,
            signature=signature(payload.encode(), self.secret),
            status="pending",
            attempts=0,
            due=time.time(),
        )

    def flush(self):
        # Claim before I/O. An interrupted worker's lease expires after 30 s.
        def ready():
            return (events.c.status.in_(["pending", "sending"])) & (
                events.c.due <= time.time()
            )

        with self.engine.begin() as conn:
            conn.execute(
                update(events)
                .where(ready(), events.c.attempts >= 4)
                .values(status="failed")
            )
            batch = (
                conn.execute(
                    select(events).where(ready()).order_by(events.c.due).limit(12)
                )
                .mappings()
                .all()
            )
        for row in batch:
            with self.engine.begin() as conn:
                claim = conn.execute(
                    update(events)
                    .where(
                        events.c.id == row.id,
                        ready(),
                        events.c.attempts == row.attempts,
                    )
                    .values(
                        status="sending",
                        due=time.time() + 30,
                        attempts=row.attempts + 1,
                    )
                )
                if not claim.rowcount:
                    continue
            status = "captured"
            if self.url:
                try:
                    response = self.post(
                        self.url,
                        content=row.body.encode(),
                        timeout=4,
                        headers={
                            "Content-Type": "application/json",
                            "X-Signature": row.signature,
                            "Idempotency-Key": row.id,
                        },
                    )
                    response.raise_for_status()
                    status = "delivered"
                except httpx.HTTPError as e:
                    status = "failed" if row.attempts >= 3 else "pending"
                    log.warning(
                        "CRM event %s attempt %d: %s",
                        row.id,
                        row.attempts + 1,
                        type(e).__name__,
                    )
            with self.engine.begin() as conn:
                conn.execute(
                    update(events)
                    .where(events.c.id == row.id, events.c.attempts == row.attempts + 1)
                    .values(status=status, due=time.time() + 2**row.attempts)
                )


def book_site_visit(conn, delivery, *, name, phone, project, date, time):
    try:
        slot = datetime.strptime(date + " " + time, "%Y-%m-%d %H:%M").replace(
            tzinfo=IST
        )
    except ValueError:
        return "invalid", None
    if slot.weekday() == 6 or not 600 <= slot.hour * 60 + slot.minute <= 1080:
        return "closed", None
    if slot <= now():
        return "past", None
    try:
        with conn.begin_nested():
            visit = save(
                conn,
                visits,
                name=name,
                phone=phone,
                project=project,
                date=slot.date().isoformat(),
                time=slot.strftime("%H:%M"),
            )
    except IntegrityError:
        collision = conn.scalar(
            select(visits.c.id).where(
                visits.c.project == project,
                visits.c.date == slot.date().isoformat(),
                visits.c.time == slot.strftime("%H:%M"),
            )
        )
        if not collision:
            raise
        return "occupied", None
    delivery.queue(conn, "visit.booked", visit)
    return "booked", visit


def score(budget, timeline, location, minimum, areas):
    points = 2 if timeline <= 3 else 1 if timeline <= 6 else 0
    points += int(budget >= minimum) + int(location.casefold() in areas)
    return "hot" if points == 4 else "warm" if points >= 2 else "cold"


def save_lead(conn, delivery, **data):
    lead = save(conn, leads, **data)
    if data["score"] == "hot":
        delivery.queue(conn, "lead.hot", lead)
    return lead


def add_contact(conn, handover_id, name, phone):
    """Complete the request staff already have instead of creating a second one."""
    conn.execute(
        update(handovers)
        .where(handovers.c.id == handover_id)
        .values(name=name, phone=phone)
    )


def handover_to_human(conn, fields, reason, text):
    return save(
        conn,
        handovers,
        reason=reason,
        message=text,
        **{k: fields.get(k) for k in ("name", "phone", "project")},
    )
