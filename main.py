import os

from app.main import create_app
from app.speech import load_recognizer

# Opt in explicitly on a native, loopback-only development server.
model = os.environ.get("LOCAL_SPEECH_MODEL")
recognizer = load_recognizer(model) if model and not os.environ.get("VERCEL") else None
app = create_app(recognizer=recognizer)
