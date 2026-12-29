"""A no-key walkthrough of the interactive tools and independent webhook relay."""

import hashlib
import hmac
import sqlite3
from datetime import datetime
from unittest.mock import Mock

import httpx
import pytest
from fastapi.testclient import TestClient

from app import db
from app.main import create_app
from app.phrases import say
from deploy.aws import receiver, relay

CASES = {
    "en": (
        "Recommend a 2 BHK in Kondapur under 70 lakh",
        "Book a visit",
        "Compare projects",
    ),
    "hi": ("कोंडापुर में 70 लाख में 2 BHK सुझाइए", "साइट विज़िट बुक करें", "प्रोजेक्ट की तुलना करें"),
    "mix": (
        "Kondapur mein 70 lakh mein 2 BHK suggest karo",
        "Visit book karo",
        "Projects compare karo",
    ),
    "te": ("కొండాపూర్ లో 70 లక్షల్లో 2 BHK సూచించండి", "సైట్ సందర్శన", "ప్రాజెక్టులను పోల్చండి"),
}


@pytest.fixture(params=list(CASES))
def desk(request, tmp_path, monkeypatch):
    lang = request.param
    monkeypatch.setattr(db, "now", lambda: datetime(2030, 1, 1, 10, 8, tzinfo=db.IST))
    monkeypatch.delenv("VERCEL", raising=False)
    model = Mock()
    model.decide.return_value = None
    with TestClient(
        create_app(
            "sqlite:///" + str(tmp_path / "test.db"), model, {}, token="", worker=False
        )
    ) as c:

        def chat(message, edit=None, sid="s"):
            r = c.post(
                "/chat",
                json={
                    "message": message,
                    "language": lang,
                    "session_id": sid,
                    "edit": edit,
                },
            )
            assert r.status_code == 200, r.text
            a = r.json()
            assert a["language"] == lang
            return a

        yield lang, chat, c


def test_recommend_and_follow_up(desk):
    lang, chat, _ = desk
    answer = chat(CASES[lang][0])
    assert len(answer["properties"]) == 1
    card = answer["properties"][0]
    assert card["project"] == "Lakeview" and card["page"] == 1
    assert card["fit"] == say("partial", lang).format(amount="70")
    assert len(card["homes"]) == 1 and card["homes"][0]["bhk"] == 2
    assert "2028" in card["possession"] and card["amenities"]
    assert "89-98" not in answer["reply"]
    for s in answer["suggestions"]:
        assert chat(s)["sources"][0]["project"] == "Lakeview"
    full = chat(CASES[lang][0].replace("70", "80"))
    assert full["properties"][0]["fit"] == say("within", lang).format(amount="80")
    no = chat(CASES[lang][0].replace("70", "40"))
    assert not no["sources"] and "properties" not in no
    compare = chat(no["choices"][0])
    assert len(compare["properties"]) == 3
    assert len(compare["comparison"]["rows"]) == 6
    anywhere = chat(
        {
            "en": "Recommend homes under 40 lakh",
            "hi": "40 लाख में घर सुझाइए",
            "mix": "40 lakh mein ghar suggest karo",
            "te": "40 లక్షల్లో ఇల్లు సూచించండి",
        }[lang],
        sid="new",
    )
    assert anywhere["reply"] == say("no_match", lang)
    assert anywhere["choices"] == [say("compare", lang)]


def test_review_edit_and_invite(desk):
    lang, chat, c = desk
    chat(CASES[lang][1])
    chat("Lakeview")
    picker = chat("2030-01-01")["time_picker"]
    assert picker["slots"][0] == {"time": "10:00", "status": "past"}
    assert picker["slots"][-1] == {"time": "18:00", "status": "available"}
    assert len(picker["slots"]) == 17
    assert "date_picker" in chat("edit", "date")
    chat("2030-01-02")
    chat("11:00 AM")
    chat("Demo Buyer")
    review = chat("9000000001")
    assert review["visit"]["name"] == "Demo Buyer" and "calendar" not in review
    for key, value in (
        ("project", "Orchard"),
        ("date", "2030-01-04"),
        ("time", "11:15 AM"),
        ("name", "Anu"),
        ("phone", "9000000002"),
    ):
        prompt = chat("edit", key)
        assert prompt["action"] == "answer"
        if key == "time":
            assert prompt["time_picker"]["project"] == "Orchard"
        if key == "date":
            assert "date_picker" in prompt
        if key == "phone":
            assert chat("123")["action"] != "review"
        assert chat(say("confirm", lang))["action"] != "book_site_visit"
        review = chat(value)
        assert review["action"] == "review", review
    assert not c.get("/api/admin").json()["visits"]
    done = chat(review["choices"][0])
    assert done["visit"] == review["visit"]
    assert done["visit"]["phone"] == "9000000002"
    assert done["visit"]["name"] == "Anu"
    ics = done["calendar"]
    assert "DTSTART:20300104T054500Z\r\n" in ics and "Orchard" in ics
    assert "9000000002" not in ics and "Anu" not in ics
    assert ics.endswith("END:VCALENDAR\r\n")
    assert all(len(s.encode()) <= 75 for s in ics.splitlines())
    assert (
        c.post(
            "/chat", json={"message": "Edit", "session_id": "s", "edit": "time"}
        ).status_code
        == 409
    )
    assert len(c.get("/api/admin").json()["visits"]) == 1


def test_slot_taken_after_review(desk):
    lang, chat, c = desk
    for s in ["a", "b"]:
        chat(CASES[lang][1], sid=s)
        for text in ("Skyline", "2030-01-03", "11:00 AM", "Anu", "9000000001"):
            review = chat(text, sid=s)
        assert review["action"] == "review"
    yes = say("confirm", lang)
    assert chat(yes, sid="a")["action"] == "book_site_visit"
    refused = chat(yes, sid="b")
    assert refused["action"] == "refused" and "calendar" not in refused
    picker = refused["time_picker"]
    assert picker["alternatives"] == ["11:30", "10:30", "12:00"]
    assert picker["slots"][2] == {"time": "11:00", "status": "booked"}
    assert chat("11:30 AM", sid="b")["action"] == "review"
    assert chat(yes, sid="b")["visit"]["time"] == "11:30"
    assert len(c.get("/api/admin").json()["events"]) == 2


def test_dispatch_only_new_and_overdue_events(monkeypatch):
    con = sqlite3.connect(":memory:")
    con.execute("CREATE TABLE events(id,status,created,due)")
    con.executemany(
        "INSERT INTO events VALUES(?,?,?,?)",
        [
            ("fresh", "pending", 99, 99),
            ("other", "pending", 96, 96),
            ("retrying", "pending", 40, 99),
            ("stale", "sending", 39, 78),
            ("future", "pending", 39, 103),
            ("done", "delivered", 30, 35),
        ],
    )
    monkeypatch.setattr(relay, "time", Mock(time=lambda: 100))
    assert relay.dispatchable(con, 98) == [("fresh",), ("stale",)]
    assert relay.dispatchable(con, 100) == [("stale",)]
    monkeypatch.setattr(relay, "time", Mock(time=lambda: 120))
    assert relay.dispatchable(con, 120) == [
        ("fresh",),
        ("other",),
        ("retrying",),
        ("stale",),
    ]
    con.close()


@pytest.mark.parametrize("success", [True, False])
def test_relay_retries_raw_signature_and_deduplication(monkeypatch, success):
    con = sqlite3.connect(":memory:")
    con.row_factory = sqlite3.Row
    con.execute("CREATE TABLE events(id,status,attempts,due,body,signature)")
    body = '{"event":"visit.booked","name":"కిరణ్"}'
    signature = hmac.new(b"test", body.encode(), hashlib.sha256).hexdigest()
    con.execute(
        "INSERT INTO events VALUES('sample','pending',0,0,?,?)", (body, signature)
    )
    times = [100.0]
    monkeypatch.setattr(
        relay,
        "time",
        Mock(time=lambda: times[0], sleep=lambda n: times.__setitem__(0, times[0] + n)),
    )
    calls = []

    def post(url, content, headers, timeout):
        calls.append(times[0])
        assert receiver.verify(content, headers["X-Signature"], "test")
        assert not receiver.verify(content + b" ", headers["X-Signature"], "test")
        assert headers["Idempotency-Key"] == "sample"
        return httpx.Response(
            204 if success and len(calls) == 4 else 503,
            request=httpx.Request("POST", url),
        )

    for _ in range(2):
        relay.deliver(
            "sample",
            lambda change: change(con),
            "https://example.invalid/receive",
            post,
        )
    assert calls == [100, 101, 103, 107]
    assert con.execute("SELECT status FROM events").fetchone()[0] == (
        "delivered" if success else "failed"
    )
