"""Regression cases from four-language buyer sessions. No provider or network required."""

from datetime import datetime

import pytest
from fastapi.testclient import TestClient

from app import db
from app.main import create_app
from app.model import Decision


class Local:
    name = "Test"
    decision = None

    def decide(self, _):
        return self.decision


@pytest.fixture
def buyer_client(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "now", lambda: datetime(2030, 1, 1, 9, tzinfo=db.IST))
    monkeypatch.delenv("VERCEL", raising=False)
    model = Local()
    app = create_app(
        url=f"sqlite:///{tmp_path / 'check.db'}",
        model=model,
        delivery_options={"secret": "unit-test-only"},
        token="",
        worker=False,
    )
    with TestClient(app) as client:
        yield client, model


@pytest.fixture
def desk(buyer_client):
    client, model = buyer_client

    def ask(message):
        result = client.post("/chat", json={"message": message, "session_id": "buyer"})
        assert result.status_code == 200
        return result.json()

    return ask, lambda: client.get("/api/admin").json(), model


def start(ask):
    first = ask(
        "Book a visit to Lakeview on 2030-01-05 at 12 pm, my name is Sam, 9000000188"
    )
    assert first["action"] == "review", first


@pytest.mark.parametrize(
    "cancel",
    ["Cancel", "No, cancel it", "नहीं, रद्द करें", "Nahi, cancel karo", "వద్దు, రద్దు చేయండి"],
)
def test_cancel_then_yes(desk, cancel):
    ask, admin, _ = desk
    start(ask)
    ask(cancel)
    ask("yes")
    assert not admin()["visits"] and not admin()["events"]


def test_invalid_phone_change(desk):
    ask, admin, _ = desk
    start(ask)
    ask("Actually, change the phone number to 12345")
    ask("yes")
    assert not admin()["visits"] and not admin()["events"]


@pytest.mark.parametrize(
    "question",
    [
        "What is the price of a villa at Lakeview?",
        "How much is a 1 BHK at Orchard?",
        "What does a one bedroom flat at Orchard cost?",
        "Lakeview में विला की कीमत क्या है?",
        "Lakeview mein villa ki price kya hai?",
        "Lakeview విల్లా ధర ఎంత?",
    ],
)
def test_price_must_match_property(desk, question):
    ask, _, _ = desk
    reply = ask(question)
    assert "INR " not in reply["reply"] and "₹" not in reply["reply"], reply
    assert not reply["sources"], reply


@pytest.mark.parametrize(
    "text",
    [
        "Could I speak to a person?",
        "I want to talk to an agent.",
        "Connect me to your manager",
        "मुझे किसी इंसान से बात करनी है।",
        "Mujhe agent se baat karni hai",
        "నాకు ఒక వ్యక్తితో మాట్లాడాలి",
    ],
)
def test_handover(desk, text):
    ask, admin, _ = desk
    assert ask(text)["action"] == "handover_to_human"
    assert len(admin()["handovers"]) == 1


def test_not_upset(desk):
    ask, admin, _ = desk
    answer = ask("I am not upset. What is the price at Lakeview?")
    assert not admin()["handovers"]
    assert answer["sources"][0]["project"] == "Lakeview"


def test_no_booking_request(desk):
    ask, _, _ = desk
    answer = ask(
        "Please do not book a visit. I only want to know the price at Lakeview."
    )
    assert answer["sources"] and answer["sources"][0]["project"] == "Lakeview"


def test_pool_after_skyline(desk):
    ask, _, _ = desk
    ask("What are prices at Skyline?")
    reply = ask("Which projects have a pool?")
    assert {s["project"] for s in reply["sources"]} == {"Lakeview", "Skyline"}


def test_hindi_name(desk):
    ask, admin, _ = desk
    ask("मुझे शनिवार को दोपहर 2 बजे Orchard में साइट विज़िट करनी है।")
    ask("मेरा नाम नेहा है")
    ask("9000000012")
    ask("हाँ")
    assert [v["name"] for v in admin()["visits"]] == ["नेहा"]


def test_wrong_model_booking_suggestion(desk):
    ask, _, model = desk
    model.decision = Decision(action="book_site_visit", topic="Unknown")
    reply = ask("How far is Lakeview from the airport?")
    assert "brochure" in reply["reply"].casefold() and not reply["sources"], reply


@pytest.mark.parametrize("lang", ["en", "hi", "mix", "te"])
def test_complete_journey(buyer_client, lang):
    from scripts.check_buyers import journey

    # The same journey is also run against real model adapters.
    journey(buyer_client[0], lang)


@pytest.mark.parametrize(
    "question",
    [
        "How far is Lakeview from the airport?",
        "What does a single-bedroom flat cost?",
        "How much is a studio at Orchard?",
        "Tell me the price of a plot at Lakeview.",
        "What does a zero BHK cost?",
        "What is the price at a non-existent project?",
        "What is the price of an extra parking spot at Lakeview?",
        "Orchard में एक बेडरूम की कीमत?",
        "Orchard mein ek BHK ka price kya hai?",
        "Orchard లో ఒక బెడ్ రూమ్ ధర ఎంత?",
    ],
)
def test_unsupported_even_if_model_offers_homes(desk, question):
    ask, admin, model = desk
    model.decision = Decision(action="answer", topic="Homes", bhk=2)
    answer = ask(question)
    assert not answer["sources"] and "lakh" not in answer["reply"]
    assert not any(admin().values())


def test_wrong_model_action_cannot_override_comparison(desk):
    ask, admin, model = desk
    model.decision = Decision(action="handover_to_human", upset=True)
    ask("What is the 2 BHK price in Kondapur?")
    assert "55-62" in ask("What about Tellapur?")["reply"]
    assert "73-82" in ask("What about a 3 BHK?")["reply"]
    assert not admin()["handovers"]


def test_compare_cost_after_filter(desk):
    ask, _, model = desk
    model.decision = Decision(action="save_lead")
    assert len(ask("Which 2 BHKs start under 75 lakh?")["sources"]) == 2
    reply = ask("Which one is cheapest?")
    assert [s["project"] for s in reply["sources"]] == ["Orchard"]
    assert "55-62" in reply["reply"] and "73-82" not in reply["reply"]


def test_changes_before_confirmation(desk):
    ask, admin, _ = desk
    start(ask)
    assert ask("My new phone number is 90000 00007")["action"] == "review"
    assert "Tara" in ask("My name is Tara")["reply"]
    ask("yes")
    saved = admin()["visits"][0]
    assert (saved["name"], saved["phone"]) == ("Tara", "9000000007")


def test_spoken_phone_and_timeline(desk):
    ask, admin, _ = desk
    ask("Please save my details")
    ask("Anu")
    ask("nine zero zero zero zero zero zero zero zero one")
    ask("eighty five lakh")
    ask("Kondapur")
    assert ask("two months")["action"] == "save_lead"
    lead = admin()["leads"][0]
    assert (lead["phone"], lead["budget"], lead["score"]) == (
        "9000000001",
        "85.0 lakh",
        "hot",
    )


def test_unknown_area_preserved_for_lead(desk):
    ask, admin, _ = desk
    ask(
        "My name is Nia, 9000000022, preferred location Madhapur, budget 72 lakh, timeline 2 months"
    )
    saved = admin()["leads"][0]
    assert (saved["location"], saved["project"], saved["score"]) == (
        "Madhapur",
        None,
        "warm",
    )


@pytest.mark.parametrize(
    "msg",
    [
        "Book a visit on Sunday at 11 AM",
        "रविवार को सुबह ग्यारह बजे साइट विज़िट बुक करें",
        "Mujhe shaam saat baje visit karni hai",
        "నాకు శనివారం ఉదయం తొమ్మిది గంటలకు సైట్ చూడాలి",
    ],
)
def test_closed_in_all_languages(desk, msg):
    ask, admin, _ = desk
    assert ask(msg)["action"] == "refused"
    assert not any(admin().values())


def test_question_while_reviewing_keeps_slot(desk):
    ask, admin, _ = desk
    start(ask)
    pools = ask("Which projects have a pool?")
    assert len(pools["sources"]) == 2 and pools["action"] == "review"
    ask("yes")
    assert admin()["visits"][0]["project"] == "Lakeview"


@pytest.mark.parametrize(
    "question",
    [
        "What are the site visit hours at Lakeview?",
        "लेकव्यू में साइट विज़िट का समय क्या है?",
        "Lakeview ka visit time kya hai?",
        "లేక్ వ్యూ సైట్ ఎప్పుడు తెరిచి ఉంటుంది?",
    ],
)
def test_hours_are_information(desk, question):
    ask, admin, _ = desk
    result = ask(question)
    assert result["sources"][0]["passages"] == ["Monday to Saturday, 10 AM to 6 PM IST"]
    assert not any(admin().values())


def test_booking_uses_prior_project_without_guessing_new_one(desk):
    ask, _, _ = desk
    ask("What is the price at Lakeview?")
    assert "name" in ask("I want to visit on Saturday at 11 AM")["reply"]
    ask("Maya")
    assert "Lakeview" in ask("9000000012")["reply"]
    assert "project" in ask("Book a visit at Rose Towers instead")["reply"]


def test_invalid_phone_and_time_change_requires_new_review(desk):
    ask, admin, _ = desk
    start(ask)
    ask("Change my phone to 12345 and visit at 2 PM")
    ask("yes")
    assert not admin()["visits"] and not admin()["events"]


def test_cancel_and_request_a_person(desk):
    ask, admin, _ = desk
    start(ask)
    assert ask("Cancel it and connect me to an agent.")["action"] == "handover_to_human"
    ask("yes")
    assert len(admin()["handovers"]) == 1 and not admin()["visits"]


def test_language_switch_while_booking(desk):
    ask, admin, _ = desk
    first = ask("What is the price of a two bedroom at Lakeview?")
    assert first["language"] == "en"
    assert ask("शनिवार को ग्यारह बजे साइट विज़िट बुक करें")["language"] == "hi"
    assert ask("Mera naam Amit hai")["language"] == "mix"
    review = ask("నా ఫోన్ నంబర్ ౯౦౦౦౦౦౦౦౦౭")
    assert review["action"] == "review" and review["language"] == "te"
    assert ask("అవును")["action"] == "book_site_visit"
    saved = admin()["visits"][0]
    assert (saved["name"], saved["phone"], saved["project"]) == (
        "Amit",
        "9000000007",
        "Lakeview",
    )
