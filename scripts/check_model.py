"""Exercise a configured model with invented data in a temporary local database."""

from datetime import timedelta
from pathlib import Path
from tempfile import TemporaryDirectory

from fastapi.testclient import TestClient

from app import db
from app.main import create_app
from app.model import Model

SCENARIOS = [
    ("en", "Show prices at Lakeview", "Book a site visit", "Confirm visit"),
    ("hi", "Orchard की कीमत क्या है?", "साइट विज़िट बुक करें", "हाँ"),
    ("mix", "Skyline ka price kya hai?", "Mujhe visit book karna hai", "haan"),
    ("te", "Lakeview ధర ఎంత?", "సైట్ సందర్శన కావాలి", "అవును"),
]


def verify():
    model = Model()
    if model.name == "Guide":
        raise SystemExit("Configure one model before running this optional check.")
    day = db.now().date() + timedelta(days=2)
    if day.weekday() == 6:
        day += timedelta(days=1)
    with (
        TemporaryDirectory() as root,
        TestClient(
            create_app(
                f"sqlite:///{Path(root) / 'qa.db'}", model, {}, token="", worker=False
            )
        ) as client,
    ):

        def ask(sid, message):
            response = client.post(
                "/chat", json={"session_id": sid, "message": message}
            )
            response.raise_for_status()
            return response.json()

        for i, (language, price, visit, confirm) in enumerate(SCENARIOS):
            answer = ask(language, price)
            assert answer["language"] == language and answer["sources"], answer
            assert answer["model"] == model.name, "The provider fell back to the guide"
            answer = ask(language, f"{visit} {day} {11 + i}:00")
            assert answer["language"] == language and answer["action"] == "answer", (
                answer
            )
            ask(language, "Ravi")
            assert ask(language, f"900000000{i}")["action"] == "review"
            result = ask(language, confirm)
            assert (
                result["action"] == "book_site_visit" and result["language"] == language
            ), result
            print(
                f"{language} | {model.name} | brochure reply and confirmed visit",
                flush=True,
            )
        assert (
            ask(
                "lead",
                "Save my preferences, my name is Maya, 9000000009, Kondapur, 85 lakh, 1 month",
            )["action"]
            == "save_lead"
        )
        assert (
            ask("escalation", "I am upset. Please get me a person.")["action"]
            == "handover_to_human"
        )
        report = client.get("/api/admin").json()
        assert len(report["visits"]) == 4 and len(report["events"]) == 5
        assert report["leads"][0]["score"] == "hot" and len(report["handovers"]) == 1
        print("4 visits, 1 hot lead, 5 captured events, 1 handover")


if __name__ == "__main__":
    verify()
