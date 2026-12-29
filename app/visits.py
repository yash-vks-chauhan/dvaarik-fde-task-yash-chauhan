"""Availability hints and a portable calendar event. The database owns confirmation."""

from datetime import UTC, datetime

from sqlalchemy import select

from . import db


def slots(conn, project, day, conflict=None):
    taken = set(
        conn.scalars(
            select(db.visits.c.time).where(
                db.visits.c.project == project, db.visits.c.date == day
            )
        )
    )
    current = db.now()
    options = []
    times = {f"{m // 60:02d}:{m % 60:02d}" for m in range(600, 1081, 30)} | taken
    for clock in sorted(times):
        instant = datetime.fromisoformat(day + "T" + clock).replace(tzinfo=db.IST)
        status = (
            "booked"
            if clock in taken
            else "past"
            if instant <= current
            else "available"
        )
        options.append({"time": clock, "status": status})
    free = [opt["time"] for opt in options if opt["status"] == "available"]

    def minutes(t):
        return int(t[:2]) * 60 + int(t[3:])

    suggestions = []
    if conflict:
        suggestions = sorted(
            free, key=lambda t: (abs(minutes(t) - minutes(conflict)), t < conflict)
        )[:3]
    return {
        "project": project,
        "date": day,
        "slots": options,
        "alternatives": suggestions,
    }


def visit_card(visit, book):
    card = {key: visit[key] for key in ("project", "date", "time", "phone", "name")}
    card["location"] = book.pages[visit["project"]]["Location"]
    return card


def calendar_file(visit, location):
    """Only confirmed visits receive a UID. Never export the buyer's contact details."""
    start = datetime.fromisoformat(visit["date"] + "T" + visit["time"]).replace(
        tzinfo=db.IST
    )

    def stamp(dt):
        return dt.astimezone(UTC).strftime("%Y%m%dT%H%M%SZ")

    def escape(text):
        return (
            text.replace("\\", "\\\\")
            .replace("\r", "")
            .replace("\n", "\\n")
            .replace(",", "\\,")
            .replace(";", "\\;")
        )

    def fold(line):
        row = ""
        for char in line:
            if len((row + char).encode()) > 75:
                yield row
                row = " "
            row += char
        yield row

    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Sunrise Homes//Site Visits//EN",
        "BEGIN:VEVENT",
        "UID:" + visit["id"] + "@sunrise.example",
        "DTSTAMP:" + stamp(db.now()),
        "DTSTART:" + stamp(start),
        "SUMMARY:Sunrise Homes site visit - " + escape(visit["project"]),
        "LOCATION:" + escape(location),
        "STATUS:CONFIRMED",
        "END:VEVENT",
        "END:VCALENDAR",
    ]
    return "".join(row + "\r\n" for line in lines for row in fold(line))
