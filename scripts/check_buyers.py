"""Run the same four-language buyer journeys against a configured model or test double."""

from datetime import timedelta
from pathlib import Path
from tempfile import TemporaryDirectory

from fastapi.testclient import TestClient

from app import db
from app.main import create_app
from app.model import Model
from app.phrases import say

# Phrases are deliberately independent of the reply templates.
CASES = {
    "en": (
        "How much is a two bedroom flat at Lakeview?",
        "How much is a villa at Lakeview?",
        "Which projects have a pool?",
        "I am not upset. What does Lakeview cost?",
        "Don't book a visit. Just show the prices at Lakeview.",
        "Book Orchard at eleven in the morning",
        "My name is Sam",
        "Sam",
        "No, please cancel it.",
        "yes",
        "Change my number to 12345",
        "I want to talk to an agent.",
        "I am really frustrated",
        "Save my preferences, my name is Sam, 9000000010, eighty lakh, Kondapur, two months",
    ),
    "hi": (
        "लेकव्यू में दो बेडरूम की कीमत क्या है?",
        "लेकव्यू में विला की कीमत बताओ",
        "किन प्रोजेक्ट में पूल है?",
        "मैं नाराज़ नहीं हूँ। लेकव्यू की कीमत क्या है?",
        "विज़िट बुक मत करो। केवल लेकव्यू की कीमत बताओ।",
        "ऑर्चर्ड में सुबह ग्यारह बजे साइट विज़िट बुक करें",
        "मेरा नाम नेहा है।",
        "नेहा",
        "नहीं, इसे रद्द करें।",
        "हाँ",
        "मेरा फोन नंबर बदलकर १२३४५ करें",
        "मुझे एजेंट से बात करनी है।",
        "मैं बहुत परेशान हूँ",
        "मेरी जानकारी सेव करें, मेरा नाम नेहा है, ९०००००००११, अस्सी लाख, कोंडापुर, दो महीने",
    ),
    "mix": (
        "Lakeview mein do BHK ka price kya hai?",
        "Lakeview mein villa ki price kya hai?",
        "Kaun se projects mein pool hai?",
        "Main gussa nahi hoon. Lakeview ka price kya hai?",
        "Visit book mat karo, Lakeview ka price batao.",
        "Orchard mein subah gyarah baje visit book karo",
        "Mera naam Riya hai",
        "Riya",
        "Nahi, cancel kar do",
        "haan",
        "Mera phone number 12345 kar do",
        "Mujhe agent se baat karni hai",
        "Mujhe gussa aa raha hai",
        "Meri details save karo, mera naam Riya hai, 9000000012, assi lakh, Kondapur, do mahine",
    ),
    "te": (
        "లేక్ వ్యూ లో రెండు బెడ్ రూమ్ ధర ఎంత?",
        "లేక్ వ్యూ విల్లా ధర ఎంత?",
        "ఏ ప్రాజెక్టుల్లో పూల్ ఉంది?",
        "నాకు కోపం లేదు. లేక్ వ్యూ ధర ఎంత?",
        "సైట్ బుక్ చేయకండి. లేక్ వ్యూ ధర చెప్పండి.",
        "ఆర్చర్డ్ సైట్ ఉదయం పదకొండు గంటలకు చూడాలి",
        "నా పేరు లత",
        "లత",
        "వద్దు, రద్దు చేయండి",
        "అవును",
        "నా ఫోన్ నంబర్ ౧౨౩౪౫ కు మార్చండి",
        "నాకు ఏజెంట్‌తో మాట్లాడాలి",
        "నాకు చాలా కోపంగా ఉంది",
        "నా వివరాలు సేవ్ చేయండి, నా పేరు లత, ౯౦౦౦౦౦౦౦౧౩, ఎనభై లక్షలు, కొండాపూర్, రెండు నెలలు",
    ),
}


def journey(client, lang, model_name=None):
    (
        price,
        unknown,
        pool,
        neutral,
        decline,
        visit,
        introduce,
        name,
        cancel,
        yes,
        invalid,
        human,
        upset,
        lead,
    ) = CASES[lang]

    def ask(session, message, action="answer"):
        response = client.post(
            "/chat", json={"session_id": f"{lang}-{session}", "message": message}
        )
        response.raise_for_status()
        answer = response.json()
        assert answer["language"] == lang and answer["action"] == action, (
            message,
            answer,
        )
        return answer

    def records():
        return client.get("/api/admin").json()

    answer = ask("q", price)
    if model_name:
        assert answer["model"] == model_name, (
            "Provider unavailable during the price question"
        )
    assert "68-75" in answer["reply"] and "89-98" not in answer["reply"], answer
    assert {s["project"] for s in ask("q", pool)["sources"]} == {"Lakeview", "Skyline"}
    assert ask("q", unknown)["reply"] == say("unknown", lang)
    for question in (neutral, decline):
        assert "68-75" in ask("q", question)["reply"]
    assert not any(records().values())
    ask("requested", human, "handover_to_human")
    ask("frustration", upset, "handover_to_human")
    assert {h["reason"] for h in records()["handovers"]} == {"requested", "upset"}

    day = db.now().date() + timedelta(days=8)
    if day.weekday() == 6:
        day += timedelta(days=1)
    for session in ("cancel", "book", "race"):
        assert ask(session, f"{visit} {day}")["reply"] == say("name", lang)
        assert ask(session, introduce)["reply"] == say("phone", lang)
        review = ask(session, "90000 00001", "review")
        assert name in review["reply"] and "11:00 AM" in review["reply"]
    ask("cancel", cancel)
    ask("cancel", yes)
    assert ask("book", invalid)["reply"] == say("phone", lang)
    ask("book", yes)
    assert not records()["visits"] and not records()["events"]
    ask("book", "90000 00002", "review")
    ask("book", yes, "book_site_visit")
    ask("race", yes, "refused")
    ask("lead", lead, "save_lead")
    data = records()
    assert len(data["visits"]) == len(data["leads"]) == 1
    saved = data["visits"][0]
    assert (saved["name"], saved["phone"], saved["project"], saved["time"]) == (
        name,
        "9000000002",
        "Orchard",
        "11:00",
    ), saved
    buyer = data["leads"][0]
    assert (
        buyer["name"],
        buyer["location"],
        buyer["budget"],
        buyer["timeline"],
        buyer["score"],
    ) == (name, "Kondapur", "80.0 lakh", "2 months", "hot"), buyer
    assert sorted(e["kind"] for e in data["events"]) == ["lead.hot", "visit.booked"]


def verify():
    model = Model()
    if model.name == "Guide":
        raise SystemExit("Configure Ollama or Claude to exercise a real model.")
    with TemporaryDirectory() as root:
        for lang in CASES:
            app = create_app(
                f"sqlite:///{Path(root) / (lang + '.db')}",
                model,
                {},
                token="",
                worker=False,
            )
            with TestClient(app) as client:
                journey(client, lang, model.name)
            print(f"{lang} | {model.name} | buyer checks passed", flush=True)


if __name__ == "__main__":
    verify()
