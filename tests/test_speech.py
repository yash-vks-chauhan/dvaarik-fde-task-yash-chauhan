"""Browser transcript contract. No microphone or speech weights required."""

from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.speech import LIMIT

BINARY = {"Content-Type": "application/octet-stream"}


@pytest.fixture
def audio(tmp_path, monkeypatch):
    monkeypatch.delenv("VERCEL", raising=False)
    recognize = Mock(return_value="लेक व्यू का प्राइस क्या है?")
    model = Mock()
    model.name = "Guide"
    model.decide.return_value = None
    app = create_app(
        url=f"sqlite:///{tmp_path / 'voice.db'}",
        recognizer=recognize,
        worker=False,
        token="",
        delivery_options={},
        model=model,
    )
    with TestClient(app, client=("127.0.0.1", 40200)) as client:
        yield client, recognize


@pytest.mark.parametrize("lang", ["en", "hi", "mix", "te"])
def test_transcript_is_reviewed_before_send(audio, lang):
    client, recognize = audio
    assert client.get("/api/info").json()["local_voice"]
    samples = b"\0" * 64000
    result = client.post(
        f"/api/speech?language={lang}", content=samples, headers=BINARY
    )
    recognize.assert_called_once_with(samples, lang)
    assert (
        result.status_code == 200
        and result.json()["transcript"] == recognize.return_value
    )
    assert not any(client.get("/api/admin").json().values())
    reply = client.post(
        "/chat",
        json={
            "session_id": "dictated",
            "message": result.json()["transcript"],
            "language": lang,
            "spoken": True,
        },
    ).json()
    assert reply["language"] == lang and reply["sources"][0]["project"] == "Lakeview"
    assert "68-75" in reply["reply"]


def test_empty_or_unusable_input(audio):
    client, recognize = audio
    path = "/api/speech?language=hi"
    assert client.post(path, content=b"abcd").status_code == 415
    for size, status in [(0, 422), (3, 422), (LIMIT + 1, 413)]:
        assert (
            client.post(path, content=b"\0" * size, headers=BINARY).status_code
            == status
        )
    recognize.assert_not_called()
    recognize.return_value = ""
    assert client.post(path, content=b"\0" * 40, headers=BINARY).status_code == 422
    assert not any(client.get("/api/admin").json().values())


def test_optional_local_only(audio):
    client, recognize = audio
    with TestClient(client.app, client=("192.0.2.1", 40000)) as remote:
        assert not remote.get("/api/info").json()["local_voice"]
        assert (
            remote.post(
                "/api/speech?language=en", content=b"1234", headers=BINARY
            ).status_code
            == 403
        )
    recognize.assert_not_called()
