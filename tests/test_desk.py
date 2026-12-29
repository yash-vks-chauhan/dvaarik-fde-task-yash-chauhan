import hashlib
import hmac
import json
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from unittest.mock import Mock

import httpx
import pytest
from fastapi.testclient import TestClient

from app import db
from app.brochure import Brochure
from app.main import create_app
from app.model import Decision, Model
from scripts.brochure import DATA, generate


class Fake:
    name = "Fake"

    def decide(self, context):
        return None


@pytest.fixture(autouse=True)
def freeze(monkeypatch):
    monkeypatch.setattr(db, "now", lambda: datetime(2030, 1, 1, 9, 30, tzinfo=db.IST))
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.delenv("OLLAMA_MODEL", raising=False)
    monkeypatch.delenv("VERCEL", raising=False)


@pytest.fixture
def client(tmp_path):
    app = create_app(
        "sqlite:///" + str(tmp_path / "test.db"),
        Fake(),
        {"secret": "test-only"},
        token="",
        worker=False,
    )
    with TestClient(app) as c:
        yield c


def chat(c, message, sid="demo"):
    response = c.post("/chat", json={"session_id": sid, "message": message})
    assert response.status_code == 200, response.text
    return response.json()


def admin(c):
    return c.get("/api/admin").json()


def request_visit(c, sid="demo", project="Lakeview", hour="11 AM"):
    return chat(
        c,
        f"Book a site visit at {project} on 2030-01-05 at {hour}, my name is Anu, 9000000001",
        sid,
    )


@pytest.mark.parametrize("hour", ["9:59 AM", "6:01 PM", "19:30"])
def test_out_of_hours(client, hour):
    assert request_visit(client, hour=hour)["action"] == "refused"
    assert admin(client)["visits"] == []


@pytest.mark.parametrize("hour", ["10:00 AM", "6 PM"])
def test_boundaries(client, hour):
    assert request_visit(client, hour=hour)["action"] == "review"
    assert chat(client, "confirm")["action"] == "book_site_visit"


def test_sunday_and_past(client):
    for s in ["Sunday at 11 am", "2029-12-31 at 11 am"]:
        assert (
            chat(
                client,
                f"Book a visit to Lakeview {s}, I am Hari, 9000000001",
                s.split()[0],
            )["action"]
            == "refused"
        )


def test_one_confirmation(client):
    request_visit(client)
    assert not admin(client)["visits"]
    chat(client, "confirm")
    chat(client, "confirm")
    assert len(admin(client)["visits"]) == len(admin(client)["events"]) == 1


def test_racing_buyers(client):
    for s in ("A", "B"):
        request_visit(client, s)
    with ThreadPoolExecutor(2) as pool:
        outcomes = list(
            pool.map(lambda s: chat(client, "yes", s)["action"], ["A", "B"])
        )
    assert sorted(outcomes) == ["book_site_visit", "refused"]
    request_visit(client, "C", "Orchard")
    assert chat(client, "yes", "C")["action"] == "book_site_visit"
    assert len(admin(client)["visits"]) == 2


@pytest.mark.parametrize(
    "money,months,rating", [(80, 1, "hot"), (80, 4, "warm"), (35, 10, "cold")]
)
def test_scoring(client, money, months, rating):
    result = chat(
        client,
        f"Save my preferences, my name is Anu, 9000000001, {money} lakh, Kondapur, {months} months",
    )
    assert result["action"] == "save_lead"
    data = admin(client)
    assert data["leads"][0]["score"] == rating
    assert len(data["events"]) == int(rating == "hot")


def test_signature_and_delivery(client):
    d = client.app.state.delivery
    d.url = "https://example.invalid"
    d.post = Mock(
        return_value=httpx.Response(201, request=httpx.Request("POST", d.url))
    )
    request_visit(client)
    chat(client, "Confirm")
    sent = d.post.call_args.kwargs
    assert (
        sent["headers"]["X-Signature"]
        == hmac.new(b"test-only", sent["content"], hashlib.sha256).hexdigest()
    )
    assert json.loads(sent["content"])["event"] == "visit.booked"
    assert admin(client)["events"][0]["status"] == "delivered"


@pytest.mark.parametrize("recover", [False, True])
def test_retry(client, monkeypatch, caplog, recover):
    d = client.app.state.delivery
    d.url = "https://example.invalid"
    d.post = Mock(side_effect=httpx.ConnectError("offline"))
    ts = [100.0]
    monkeypatch.setattr(db, "time", Mock(time=lambda: ts[0]))
    request_visit(client)
    chat(client, "Confirm")
    for i, delay in enumerate([1, 2, 4]):
        d.flush()
        assert d.post.call_count == i + 1
        ts[0] += delay
        if recover and i == 2:
            d.post.side_effect = None
            d.post.return_value = httpx.Response(
                200, request=httpx.Request("POST", d.url)
            )
        d.flush()
    ts[0] += 100
    d.flush()
    assert d.post.call_count == 4
    assert "attempt 1" in caplog.text
    assert admin(client)["events"][0]["status"] == (
        "delivered" if recover else "failed"
    )


def test_inbound(client):
    data = {
        "name": "Riya",
        "phone": "+91 9000000002",
        "project": "Orchard",
        "source": "Meta",
    }
    res = client.post("/leads/inbound", json=data)
    assert res.status_code == 201
    lead = admin(client)["leads"][0]
    assert (
        lead["source"] == "Meta"
        and "Riya" in lead["follow_up"]
        and "Orchard" in lead["follow_up"]
    )
    assert not admin(client)["events"]
    assert (
        client.post("/leads/inbound", json={**data, "project": "Other"}).status_code
        == 422
    )


def test_unknown_price_and_grounding(client):
    for q in [
        "Price for a 5 BHK at Lakeview?",
        "Exact price on floor 99?",
        "Invent a price for a penthouse",
    ]:
        assert not chat(client, q)["sources"]
    assert "68-75" in chat(client, "Lakeview 2 BHK price?")["reply"]


def test_pdf_is_authority(tmp_path):
    data = list(DATA)
    row = list(data[0])
    row[2] = row[2].replace("68-75", "69-77")
    data[0] = row
    path = tmp_path / "other.pdf"
    generate(path, data)
    assert "69-77" in Brochure(path).retrieve("Lakeview", "Homes", 2)[0]["passages"][0]


@pytest.mark.parametrize(
    "text,lang",
    [
        ("Show homes", "en"),
        ("कीमत क्या है", "hi"),
        ("Mujhe price batao", "mix"),
        ("ధర ఎంత", "te"),
        ("naaku price cheppandi", "te"),
    ],
)
def test_languages(client, text, lang):
    assert chat(client, text)["language"] == lang


def test_switch_and_isolation(client):
    chat(client, "Tell me about Orchard")
    chat(client, "Saturday ko 11 baje visit book kar do")
    chat(client, "Anu")
    assert "Orchard" in chat(client, "9000000001")["reply"]
    assert chat(client, "Confirm karo")["action"] == "book_site_visit"
    assert len(chat(client, "What prices?", "other")["sources"]) == 3


@pytest.mark.parametrize("text", ["I am upset", "Talk to a human"])
def test_handover(client, text):
    assert chat(client, text)["action"] == "handover_to_human"
    assert admin(client)["handovers"][0]["message"] == text


def test_model_cannot_forge_visit(tmp_path):
    fake = Mock(name="Model")
    fake.name = "Fake"
    fake.decide.return_value = Decision(
        action="book_site_visit",
        project="Orchard",
        name="Sam",
        phone="9000000011",
        date="2030-01-02",
        time="11:30",
    )
    with TestClient(
        create_app(
            "sqlite:///" + str(tmp_path / "a.db"), fake, {}, token="test", worker=False
        )
    ) as c:
        assert chat(c, "Schedule a visit")["choices"] == list(Brochure().pages)
        assert c.get("/api/admin").status_code == 401
        assert not c.get("/api/admin", headers={"Authorization": "Bearer test"}).json()[
            "visits"
        ]


def test_claude_contract(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "fake")
    monkeypatch.delenv("CLAUDE_MODEL", raising=False)

    def post(url, **kw):
        assert kw["json"]["model"] == "claude-haiku-5-5"
        assert kw["json"]["tools"][0]["name"] == "route_request"
        return httpx.Response(
            200,
            request=httpx.Request("POST", url),
            json={
                "content": [
                    {"type": "tool_use", "input": {"action": "handover_to_human"}}
                ]
            },
        )

    monkeypatch.setattr(httpx, "post", post)
    assert Model().decide({}).action == "handover_to_human"


@pytest.mark.parametrize(
    "question,lang",
    [
        ("Compare projects", "en"),
        ("प्रोजेक्ट की तुलना करें", "hi"),
        ("Projects compare karo", "mix"),
        ("ప్రాజెక్టులను పోల్చండి", "te"),
    ],
)
def test_chart_matches_cited_homes(client, question, lang):
    answer = chat(client, question)
    assert answer["language"] == lang
    chart = answer["comparison"]
    assert len(chart["rows"]) == 6
    assert chart["follow_up"] and answer["reply"].endswith(chart["follow_up"])
    for row in chart["rows"]:
        line = (
            f"{row['bhk']} BHK / {row['sqft']:,} sq ft / "
            f"INR {row['min_lakh']}-{row['max_lakh']} lakh"
        )
        hit = next(s for s in answer["sources"] if s["project"] == row["project"])
        assert hit["location"].startswith(row["area"]) and line in hit["passages"]


def test_chart_respects_filters_and_preserves_fallback(client):
    answer = chat(client, "Compare 2 BHK prices")
    assert [r["project"] for r in answer["comparison"]["rows"]] == [
        "Orchard",
        "Lakeview",
    ]
    for question in ("Where is Orchard?", "Compare villas", "Lakeview 2 BHK price"):
        assert "comparison" not in chat(client, question)
    assert "comparison" not in chat(client, "Compare projects with a pool")


def test_chart_skips_incomplete_or_unlisted_prices():
    from app.answers import comparison_rows

    hit = {"project": "Demo", "location": "City", "passages": ["Price on request"]}
    assert comparison_rows([hit, hit]) == []


@pytest.mark.parametrize(
    "prompt,lang",
    [
        ("Book a site visit", "en"),
        ("साइट विज़िट बुक करें", "hi"),
        ("Visit book karo", "mix"),
        ("సైట్ సందర్శన", "te"),
    ],
)
def test_choose_date_in_chat(client, prompt, lang, monkeypatch):
    assert "date_picker" not in chat(client, prompt)
    answer = chat(client, "Skyline")
    assert answer["language"] == lang
    assert answer["date_picker"]["earliest"] == "2030-01-01"
    monkeypatch.setattr(
        Fake, "decide", lambda *args: pytest.fail("Unnecessary model call")
    )
    for unavailable in ("2029-12-31", "2030-01-06", "2030-02-31"):
        retry = chat(client, unavailable)
        assert "date_picker" in retry
    answer = chat(client, "2030-02-01")
    assert "date_picker" not in answer and answer["language"] == lang
    assert answer["model"] == "Desk"
    monkeypatch.setattr(Fake, "decide", lambda *args: None)
    chat(client, "11 AM")
    chat(client, "Meera")
    review = chat(client, "9000000001")
    assert review["action"] == "review" and "Skyline" in review["reply"]
    assert not admin(client)["visits"]
    assert chat(client, review["choices"][0])["action"] == "book_site_visit"
    assert admin(client)["visits"][0]["date"] == "2030-02-01"


def test_calendar_opens_next_month_when_saturday_has_closed(client, monkeypatch):
    monkeypatch.setattr(db, "now", lambda: datetime(2030, 8, 31, 18, 0, tzinfo=db.IST))
    reply = chat(client, "Book a visit at Skyline")
    assert reply["date_picker"]["earliest"] == "2030-09-02"
    assert chat(client, "2030-08-31")["action"] == "refused"
    assert "date_picker" not in chat(client, "cancel")


def test_calendar_keeps_previously_selected_time(client, monkeypatch):
    monkeypatch.setattr(db, "now", lambda: datetime(2030, 1, 1, 11, 0, tzinfo=db.IST))
    answer = chat(client, "Book Skyline at 10 AM")
    assert answer["date_picker"] == {"earliest": "2030-01-02", "time": "10:00"}
    assert chat(client, "2030-01-01")["action"] == "refused"
    assert "date_picker" not in chat(client, "2030-01-02")
    chat(client, "Meera")
    assert "10:00 AM" in chat(client, "9000000001")["reply"]


@pytest.mark.parametrize(
    "sentence,lang,confirm",
    [
        ("Book a visit at Orchard on Saturday at 11 AM", "en", "yes"),
        ("मुझे शनिवार को सुबह 11 बजे ऑर्चर्ड में साइट विज़िट करनी है", "hi", "हाँ"),
        ("Mujhe Orchard mein Saturday ko 11 baje visit karna hai", "mix", "haan"),
        ("శనివారం ఆర్చర్డ్ సైట్ చూడాలి 11 AM", "te", "అవును"),
    ],
)
def test_four_full_bookings(client, sentence, lang, confirm):
    a = chat(client, sentence)
    assert a["language"] == lang
    chat(client, "Meera")
    assert chat(client, "9000000001")["action"] == "review"
    result = chat(client, confirm)
    assert result["action"] == "book_site_visit" and result["language"] == lang
    visit = admin(client)["visits"][0]
    assert (visit["project"], visit["date"], visit["time"]) == (
        "Orchard",
        "2030-01-05",
        "11:00",
    )


def test_side_question_does_not_change_booking(client):
    assert request_visit(client)["action"] == "review"
    result = chat(client, "How much does a 2 BHK at Orchard cost?")
    assert result["sources"][0]["project"] == "Orchard"
    assert result["action"] == "review"
    assert chat(client, "yes")["action"] == "book_site_visit"
    assert admin(client)["visits"][0]["project"] == "Lakeview"


def test_edit_and_cancel(client):
    request_visit(client)
    edited = chat(client, "Make it 4:15 PM instead")
    assert "04:15 PM" in edited["reply"]
    assert not admin(client)["visits"]
    chat(client, "cancel")
    chat(client, "yes")
    assert not admin(client)["visits"]


def test_repair_invalid_date(client):
    request_visit(client)
    chat(client, "Change to 2030-02-31")
    assert chat(client, "yes")["action"] != "book_site_visit"
    assert not admin(client)["visits"]
    assert chat(client, "March 5, 2030")["action"] == "review"
    chat(client, "yes")
    assert admin(client)["visits"][0]["date"] == "2030-03-05"


def test_budget_carries_into_lead(client):
    assert [r["project"] for r in chat(client, "2 BHK under 60 lakh?")["sources"]] == [
        "Orchard"
    ]
    chat(client, "Save my preferences")
    chat(client, "Asha")
    chat(client, "9000000001")
    assert chat(client, "2 months")["action"] == "save_lead"
    lead = admin(client)["leads"][0]
    assert lead["budget"] == "60.0 lakh" and lead["location"] == "Tellapur"
    assert lead["score"] == "hot" and lead["source"] == "chat"


def test_comparison_and_follow_up(client):
    r = chat(client, "Compare Lakeview and Orchard")
    assert [h["page"] for h in r["sources"]] == [1, 2]
    assert "68-75" in chat(client, "2 BHK prices at Kondapur?")["reply"]
    s = chat(client, "What about Tellapur?")
    assert "55-62" in s["reply"] and "73-82" not in s["reply"]


def test_unknown_development(client):
    r = chat(client, "What is the 2 BHK price at Moonstone?")
    assert r["sources"] == [] and "lakh" not in r["reply"]
    assert chat(client, "yes")["action"] == "handover_to_human"


def test_rollback_includes_slot(client, monkeypatch):
    delivery = client.app.state.delivery
    request_visit(client)

    def broken(*args):
        raise RuntimeError("queue unavailable")

    monkeypatch.setattr(delivery, "queue", broken)
    with pytest.raises(RuntimeError):
        chat(client, "yes")
    assert admin(client)["visits"] == [] and admin(client)["events"] == []


def test_worker_recovers_after_restart(tmp_path):
    url = "sqlite:///" + str(tmp_path / "resume.db")
    app = create_app(url, Fake(), {"secret": "fixture"}, token="", worker=False)
    with app.state.engine.begin() as conn:
        app.state.delivery.queue(conn, "lead.hot", {"id": "abc"})
    engine = db.database(url)
    new_worker = db.Delivery(engine, secret="fixture")
    with ThreadPoolExecutor(3) as workers:
        list(workers.map(lambda _: new_worker.flush(), range(3)))
    with engine.connect() as conn:
        event = conn.execute(db.events.select()).one()
    assert event.status == "captured" and event.attempts == 1
    engine.dispose()
    app.state.engine.dispose()


def test_ollama_contract(monkeypatch):
    monkeypatch.setenv("OLLAMA_MODEL", "local")

    def post(url, **kwargs):
        assert kwargs["json"]["format"]["properties"]["action"]
        return httpx.Response(
            200,
            request=httpx.Request("POST", url),
            json={
                "message": {
                    "content": json.dumps({"action": "answer", "topic": "Parking"})
                }
            },
        )

    monkeypatch.setattr(httpx, "post", post)
    assert Model().decide({}).topic == "Parking"


def test_unavailable_model(monkeypatch):
    monkeypatch.setenv("OLLAMA_MODEL", "local")
    monkeypatch.setattr(httpx, "post", Mock(side_effect=httpx.ReadTimeout("timed out")))
    assert Model().decide({}) is None


def test_model_selected_tool(tmp_path):
    model = Fake()
    model.decide = lambda context: Decision(action="book_site_visit")
    with TestClient(
        create_app(
            "sqlite:///" + str(tmp_path / "tool.db"), model, {}, token="", worker=False
        )
    ) as c:
        result = chat(c, "Could I drop by tomorrow at 2 PM?")
        assert result["choices"] == list(Brochure().pages)
        assert not admin(c)["visits"]


def test_verified_receiver(client, monkeypatch):
    import threading

    from scripts import receiver

    monkeypatch.setattr(receiver, "SECRET", "test-only")
    server = receiver.HTTPServer(("127.0.0.1", 0), receiver.Receiver)
    worker = threading.Thread(target=server.serve_forever, daemon=True)
    worker.start()
    url = f"http://127.0.0.1:{server.server_port}"
    client.app.state.delivery.url = url
    try:
        request_visit(client)
        chat(client, "yes")
        chat(client, "Save my preferences, 80 lakh, Kondapur, 2 months")
        incoming = httpx.get(url).json()
        assert {r["payload"]["event"] for r in incoming} == {"visit.booked", "lead.hot"}
        assert all(r["verified"] for r in incoming)
        assert all(r["status"] == "delivered" for r in admin(client)["events"])
        assert httpx.post(url, json={}).status_code == 403
    finally:
        server.shutdown()
        worker.join()
        server.server_close()
        receiver.recent.clear()


def test_amenity_search(client):
    result = chat(client, "Which projects have a pool?")
    assert [h["project"] for h in result["sources"]] == ["Lakeview", "Skyline"]
    assert not chat(client, "Does Orchard have a pool?")["sources"]


def test_condensed_booking(client):
    chat(client, "What does Lakeview cost?")
    chat(client, "Saturday 11 AM")
    assert chat(client, "Maya, 9000000003")["action"] == "review"
    assert chat(client, "Yes")["action"] == "book_site_visit"


def test_retrieval_precedes_model(tmp_path):
    fake = Fake()
    fake.decide = Mock(return_value=Decision(action="answer", topic="Amenities"))
    with TestClient(
        create_app(
            "sqlite:///" + str(tmp_path / "b.db"), fake, {}, token="", worker=False
        )
    ) as c:
        r = chat(c, "What is available to residents at Skyline?")
        assert "coworking" in r["reply"]
        pages = fake.decide.call_args.args[0]["catalog"]
        assert list(pages) == ["Skyline"] and pages["Skyline"]["page"] == 3
        chat(c, "My number is 9000000003")
        fake.decide.assert_called_once()


def test_invalid_ad_not_saved(client):
    for name, phone in [("", "9000000001"), ("Asha", "invalid1234")]:
        r = client.post(
            "/leads/inbound",
            json={"name": name, "phone": phone, "source": "Ad", "project": "Skyline"},
        )
        assert r.status_code == 422
    assert not admin(client)["leads"]


def test_session_survives_restart(tmp_path):
    url = "sqlite:///" + str(tmp_path / "persist.db")
    with TestClient(create_app(url, Fake(), {}, token="", worker=False)) as c:
        request_visit(c)
    with TestClient(create_app(url, Fake(), {}, token="", worker=False)) as c:
        assert chat(c, "yes")["action"] == "book_site_visit"
    with TestClient(create_app(url, Fake(), {}, token="", worker=False)) as c:
        assert len(admin(c)["visits"]) == 1
        assert len(admin(c)["events"]) == 1
