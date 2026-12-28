"""Optional local integration check. Creates a disposable PostgreSQL instance via pgserver."""

from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier

from pgserver import get_server
from sqlalchemy import func, select

from app import db


def verify(url):
    with ThreadPoolExecutor(4) as pool:
        engines = list(pool.map(db.database, [url] * 4))
    try:
        n = 12
        start = Barrier(n)
        day = db.now().date() + timedelta(days=5)
        if day.weekday() == 6:
            day += timedelta(days=1)

        def book(i):
            engine = engines[i % len(engines)]
            delivery = db.Delivery(engine)
            with engine.begin() as conn:
                start.wait(timeout=15)
                return db.book_site_visit(
                    conn,
                    delivery,
                    name=f"Demo {i}",
                    phone=f"90000000{i:02}",
                    project="Lakeview",
                    date=day.isoformat(),
                    time="11:00",
                )[0]

        with ThreadPoolExecutor(n) as pool:
            results = list(pool.map(book, range(n)))
        with engines[0].connect() as conn:
            visits = conn.scalar(select(func.count()).select_from(db.visits))
            events = conn.scalar(select(func.count()).select_from(db.events))
        assert results.count("booked") == visits == events == 1
        assert results.count("occupied") == n - 1
        print(
            f"PostgreSQL: 4 concurrent initializations, {n} buyers, {visits} booking, {events} outbox event."
        )
    finally:
        for engine in engines:
            engine.dispose()


if __name__ == "__main__":
    with TemporaryDirectory(dir="/tmp", prefix="homes-pg-") as temp:
        pg = get_server(Path(temp) / "data")
        try:
            verify(pg.get_uri())
        finally:
            pg.cleanup()
