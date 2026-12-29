"""Buyer phrasing that once saved wrong details or produced a misleading reply."""

from datetime import datetime

import pytest
from fastapi.testclient import TestClient

from app import db
from app.main import create_app
from app.model import Decision
from app.phrases import say


class Router:
    name = "Test"
    decision = None

    def decide(self, _):
        return self.decision


@pytest.fixture
def desk(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "now", lambda: datetime(2030, 1, 1, 9, tzinfo=db.IST))
    monkeypatch.delenv("VERCEL", raising=False)
    model = Router()
    app = create_app(
        f"sqlite:///{tmp_path / 'talk.db'}",
        model,
        {"secret": "unit-test-only"},
        token="",
        worker=False,
    )
    with TestClient(app) as client:

        def ask(message, sid="buyer"):
            r = client.post("/chat", json={"session_id": sid, "message": message})
            assert r.status_code == 200, r.text
            return r.json()

        yield ask, lambda: client.get("/api/admin").json(), model


def review(ask, project="Orchard", time="3 pm", sid="buyer"):
    ask(f"Book {project} on 2030-01-05 at {time}", sid)
    ask("Meera", sid)
    answer = ask("9822222222", sid)
    assert answer["action"] == "review", answer
    return answer


# 1. A side question must never move the visit to another project.
@pytest.mark.parametrize(
    "question",
    [
        "How much is Lakeview?",
        "how much is lakeview",
        "what is the price at Lakeview",
        "tell me the price of Lakeview",
        "Lakeview price",
        "Who built Lakeview?",
        "Is there parking when I visit Lakeview?",
        "Lakeview ka price kya hai",
        "लेकव्यू की कीमत क्या है",
        "లేక్ వ్యూ ధర ఎంత",
    ],
)
@pytest.mark.parametrize("step", ["name", "phone", "confirm"])
def test_side_question_keeps_project(desk, question, step):
    ask, admin, _ = desk
    ask("Book Orchard on 2030-01-05 at 3 pm")
    if step != "name":
        ask("Meera")
    if step == "confirm":
        ask("9822222222")
    ask(question)
    if step == "name":
        ask("Meera")
    if step != "confirm":
        ask("9822222222")
    if ask("confirm visit")["action"] != "book_site_visit":
        # An unlisted fact offers a person first. The booking itself must survive.
        pytest.fail("The booking was lost")
    visit = admin()["visits"][0]
    assert (visit["project"], visit["name"]) == ("Orchard", "Meera")


def test_side_question_is_answered(desk):
    ask, _, _ = desk
    ask("Book Orchard on 2030-01-05 at 3 pm")
    reply = ask("How much is Lakeview?")
    assert "68-75" in reply["reply"] and reply["reply"].endswith(say("name", "en"))


@pytest.mark.parametrize(
    "change",
    [
        "Actually make it Lakeview",
        "Can you change the project to Lakeview?",
        "Can we do Lakeview instead?",
        "I want to visit Lakeview",
        "Lakeview",
    ],
)
def test_real_project_change_still_works(desk, change):
    ask, _, _ = desk
    review(ask)
    assert ask(change)["visit"]["project"] == "Lakeview"


def test_choose_project_with_a_question(desk):
    ask, _, _ = desk
    ask("Book a site visit")
    assert ask("What about Lakeview?")["reply"] == say("date", "en")


# 2. Corrections keep only the name.
@pytest.mark.parametrize(
    "message,name",
    [
        ("change my name to Sita", "Sita"),
        ("my name should be Sita", "Sita"),
        ("Name is Sita", "Sita"),
        ("name: Sita", "Sita"),
        ("please update the name to Sita Rao", "Sita Rao"),
        ("Can you change my name to Sita?", "Sita"),
        ("change my name to Sita please", "Sita"),
        ("change the name to Dr. Sita Rao", "Dr. Sita Rao"),
        ("mera naam Sita hai", "Sita"),
        ("naam badal kar Sita karo", "Sita"),
        ("मेरा नाम सीता है", "सीता"),
        ("नाम बदलकर सीता करें", "सीता"),
        ("నా పేరు సీత", "సీత"),
        ("నా పేరును సీతగా మార్చండి", "సీత"),
    ],
)
def test_name_correction(desk, message, name):
    ask, admin, _ = desk
    review(ask)
    assert ask(message)["visit"]["name"] == name
    ask("yes")
    assert admin()["visits"][0]["name"] == name


@pytest.mark.parametrize(
    "message", ["change my name", "my name is wrong", "naam badal do", "नाम गलत है"]
)
def test_name_correction_without_a_name(desk, message):
    ask, admin, _ = desk
    review(ask)
    reply = ask(message)
    assert reply["reply"] == say("name", reply["language"])
    ask("yes")
    assert not admin()["visits"]


# 3. Minutes and quarter hours are part of the time.
@pytest.mark.parametrize(
    "spoken,saved",
    [
        ("3.05 pm", "15:05"),
        ("4.12 pm", "16:12"),
        ("3.30 pm", "15:30"),
        ("10.30 am", "10:30"),
        ("3.30 p.m.", "15:30"),
        ("3.30", "15:30"),
        ("3:30", "15:30"),
        ("3", "15:00"),
        ("11", "11:00"),
        ("5 o'clock", "17:00"),
        ("half past 3", "15:30"),
        ("half past three", "15:30"),
        ("quarter past 4 pm", "16:15"),
        ("quarter to 5", "16:45"),
        ("sadhe teen baje", "15:30"),
        ("साढ़े तीन बजे", "15:30"),
        ("सवा चार बजे", "16:15"),
        ("पौने पाँच बजे", "16:45"),
        ("17:30", "17:30"),
    ],
)
def test_time_minutes(desk, spoken, saved):
    ask, _, _ = desk
    ask("Book Skyline on 2030-01-05")
    ask(spoken)
    ask("Meera")
    assert ask("9822222222")["visit"]["time"] == saved


def test_date_and_dotted_time_together(desk):
    ask, _, _ = desk
    assert review(ask, time="3.05 pm")["visit"]["time"] == "15:05"
    assert review(ask, time="11 am", sid="b")["visit"]["time"] == "11:00"


# 4. Introductions keep the name and stay in the booking.
@pytest.mark.parametrize(
    "message,name",
    [
        ("I am Meera", "Meera"),
        ("This is Meera", "Meera"),
        ("It's Meera", "Meera"),
        ("it’s Meera", "Meera"),
        ("Meera here", "Meera"),
        ("call me Meera", "Meera"),
        ("You can call me Meera", "Meera"),
        ("Dr. Meera Rao", "Dr. Meera Rao"),
        ("My name is Dr. Meera Rao", "Dr. Meera Rao"),
        ("My name is K. Ravi", "K. Ravi"),
        ("Mary-Jane O'Neil", "Mary-Jane O'Neil"),
        ("Will Smith", "Will Smith"),
        ("Dogra", "Dogra"),
        ("Anjali Kar", "Anjali Kar"),
        ("main Meera hoon", "Meera"),
        ("मैं मीरा हूँ", "मीरा"),
        ("कबीर", "कबीर"),
        ("నేను మీరా", "మీరా"),
    ],
)
def test_introduction(desk, message, name):
    ask, admin, _ = desk
    ask("Book Skyline on 2030-01-05 at 3 pm")
    ask(message)
    assert ask("9822222222")["visit"]["name"] == name
    ask("yes")
    assert admin()["visits"][0]["name"] == name and not admin()["leads"]


# 5. A remembered budget informs a project answer without hiding it.
def test_budget_does_not_hide_named_project(desk):
    ask, _, model = desk
    ask("My budget is 60 lakhs")
    reply = ask("What about Lakeview?")
    assert "68-75" in reply["reply"] and "above" in reply["properties"][0]["fit"]
    assert "118-135" in ask("Skyline")["reply"]
    model.decision = Decision(action="answer", topic="Possession")
    assert "March 2029" in ask("when can I move in to Skyline?")["reply"]
    model.decision = Decision(action="answer", topic="Unknown")
    assert ask("Who built Skyline?")["reply"] == say("unknown", "en")
    model.decision = None
    assert [s["project"] for s in ask("Suggest a home")["sources"]] == ["Orchard"]


def test_price_floor_is_not_a_budget(desk):
    ask, _, _ = desk
    ask("how much is lakeview")
    reply = ask("is it above 1 crore?")["reply"]
    assert "89-98" in reply and "budget" not in reply
    assert "budget" not in ask("flats above 1 crore")["reply"]


# 6. Complaints reach a person in every language.
@pytest.mark.parametrize(
    "message",
    [
        "you people are wasting my time",
        "Don't waste my time",
        "This is the worst service ever",
        "I hate this bot",
        "I'm so mad right now",
        "what a joke, this is pathetic",
        "Stop giving me stupid answers",
        "Nobody is replying to me",
        "bakwas service hai",
        "mera time waste mat karo",
        "बकवास सर्विस है",
        "मेरा समय बर्बाद मत करो",
        "చెత్త సర్వీస్",
    ],
)
def test_complaint(desk, message):
    ask, admin, _ = desk
    assert ask(message)["action"] == "handover_to_human"
    assert admin()["handovers"][0]["reason"] == "upset"


@pytest.mark.parametrize(
    "message",
    [
        "Show homes near Madhapur",
        "Worst case, when is possession at Skyline?",
        "I don't want to waste your time, what is the price at Lakeview?",
        "I am not angry. What is the price at Lakeview?",
    ],
)
def test_calm_question(desk, message):
    ask, admin, _ = desk
    ask(message)
    assert not admin()["handovers"]


def test_model_recognizes_other_complaints(desk):
    ask, admin, model = desk
    model.decision = Decision(action="handover_to_human", upset=True)
    assert ask("What is the price at Lakeview?")["action"] == "answer"
    assert ask("I have asked the same thing six times")["action"] == (
        "handover_to_human"
    )
    assert len(admin()["handovers"]) == 1


# 7. A confirmed visit changes only through staff. The reply must say so.
@pytest.mark.parametrize(
    "message,reason,key",
    [
        ("cancel my visit", "cancel visit", "cancel_booked"),
        ("Please cancel", "cancel visit", "cancel_booked"),
        ("मेरी विज़िट रद्द करें", "cancel visit", "cancel_booked"),
        ("Meri visit cancel karo", "cancel visit", "cancel_booked"),
        ("నా సందర్శన రద్దు చేయండి", "cancel visit", "cancel_booked"),
        ("can I reschedule my visit?", "reschedule visit", "move_booked"),
        ("change my visit to Friday 4 pm", "reschedule visit", "move_booked"),
    ],
)
def test_change_confirmed_visit(desk, message, reason, key):
    ask, admin, _ = desk
    review(ask)
    ask("yes")
    reply = ask(message)
    assert reply["action"] == "handover_to_human"
    assert reply["reply"].startswith(say(key, reply["language"]))
    assert "05 Jan 2030" in reply["reply"]
    ask(message)
    data = admin()
    assert len(data["visits"]) == len(data["events"]) == len(data["handovers"]) == 1
    row = data["handovers"][0]
    assert (row["reason"], row["phone"]) == (reason, "9822222222")
    assert message in row["message"] and "05 Jan 2030" in row["message"]


def test_no_confirmed_visit_to_cancel(desk):
    ask, admin, _ = desk
    assert ask("cancel my visit")["reply"] == say("no_booking", "en")
    assert ask("yes")["action"] == "handover_to_human"
    assert not admin()["visits"]


def test_keep_confirmed_visit(desk):
    ask, admin, _ = desk
    review(ask)
    ask("yes")
    ask("Don't cancel my visit")
    assert not admin()["handovers"]
    assert ask("book another visit at Lakeview on 2030-01-05 at 4 pm")["action"] == (
        "review"
    )
    ask("cancel")
    assert not admin()["handovers"] and len(admin()["visits"]) == 1


# 8. Staff need a way to call back.
@pytest.mark.parametrize(
    "message,name,phone,done",
    [
        ("I want to talk to a person", "Meera", "98111 11111", "en"),
        ("मुझे एजेंट से बात करनी है।", "मीरा", "9811111111", "hi"),
        ("Mujhe agent se baat karni hai", "Meera", "9811111111", "mix"),
        ("నాకు ఏజెంట్‌తో మాట్లాడాలి", "మీరా", "9811111111", "te"),
    ],
)
def test_callback_details(desk, message, name, phone, done):
    ask, admin, _ = desk
    first = ask(message)
    assert first["reply"].endswith(say("callback", done))
    assert len(admin()["handovers"]) == 1
    assert ask(name)["reply"] == say("phone", done)
    assert ask(phone)["reply"] == say("callback_saved", done)
    rows = admin()["handovers"]
    assert [(r["name"], r["phone"]) for r in rows] == [(name, "9811111111")]


def test_callback_is_optional(desk):
    ask, admin, _ = desk
    ask("I want to talk to a person")
    assert ask("no thanks")["reply"] == say("callback_skip", "en")
    assert len(admin()["handovers"]) == 1
    assert ask("What is the price at Lakeview?")["sources"]


def test_booking_after_handover_fills_contact(desk):
    ask, admin, _ = desk
    ask("I want to talk to a person")
    review(ask)
    ask("yes")
    data = admin()
    assert data["visits"][0]["project"] == "Orchard"
    assert data["handovers"][0]["phone"] == "9822222222"


def test_handover_reuses_known_contact(desk):
    ask, admin, _ = desk
    review(ask)
    assert ask("I want to talk to a person")["reply"] == say("human", "en")
    assert admin()["handovers"][0]["phone"] == "9822222222"
