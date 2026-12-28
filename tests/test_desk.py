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

    def post(url, **kw):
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
