"""Optional loopback-only transcription. Keep speech outside chat until reviewed."""

import threading
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from starlette.concurrency import run_in_threadpool

RATE = 16000
LIMIT = 20 * RATE * 4


def load_recognizer(model):
    import numpy as np
    from faster_whisper import WhisperModel

    engine = WhisperModel(model, device="cpu", compute_type="int8", cpu_threads=3)

    def recognize(samples, language):
        audio = np.frombuffer(samples, dtype="<f4")
        if not np.isfinite(audio).all() or np.max(np.abs(audio)) > 2:
            raise HTTPException(422, "Invalid samples")
        if np.max(np.abs(audio)) < 0.01:
            return ""
        segments, _ = engine.transcribe(
            audio,
            language="hi" if language == "mix" else language,
            beam_size=3,
            temperature=0,
            condition_on_previous_text=False,
            no_repeat_ngram_size=4,
        )
        return " ".join(
            s.text.strip() for s in segments if s.no_speech_prob < 0.6
        ).strip()

    return recognize


def local(request):
    return request.client is not None and request.client.host in {"127.0.0.1", "::1"}


def install(api: FastAPI, recognize):
    busy = threading.Lock()

    @api.post("/api/speech")
    async def transcribe(request: Request, language: Literal["en", "hi", "mix", "te"]):
        if not local(request):
            raise HTTPException(403, "Local speech is only available on this computer")
        if request.headers.get("content-type") != "application/octet-stream":
            raise HTTPException(415, "Expected 16 kHz mono float32 audio")
        samples = bytearray()
        async for chunk in request.stream():
            if len(samples) + len(chunk) > LIMIT:
                raise HTTPException(413, "Keep the recording under 20 seconds")
            samples.extend(chunk)
        if not samples or len(samples) % 4:
            raise HTTPException(422, "Incomplete audio")
        if not busy.acquire(blocking=False):
            raise HTTPException(429, "Try again after the previous recording")
        try:
            text = await run_in_threadpool(recognize, samples, language)
        finally:
            busy.release()
        if not text:
            raise HTTPException(422, "No speech detected")
        return {"transcript": text}
