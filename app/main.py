import logging
import os
import re
import secrets
import threading
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from fastapi import BackgroundTasks, FastAPI, Header, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from . import db, speech
from .agent import respond
from .brochure import PDF, Brochure
from .model import Model
from .numbers import normalize
from .parse import PHONE

BASE = Path(__file__).resolve().parents[1]
load_dotenv(BASE / ".env")
WEB = BASE / "web/dist"


class Message(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    language: str | None = Field(None, pattern=r"^(en|hi|mix|te)$")
    spoken: bool = False
    edit: Literal["project", "date", "time", "name", "phone"] | None = None
    session_id: str = Field(min_length=1, max_length=100, pattern=r"^[a-zA-Z0-9_.:-]+$")
    message: str = Field(min_length=1, max_length=900)


class AdLead(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=70)
    phone: str = Field(min_length=10, max_length=18)
    project: str = Field(min_length=1, max_length=60)
    source: str = Field(min_length=1, max_length=50)


def create_app(
    url=None,
    model=None,
    delivery_options=None,
    token=None,
    worker=True,
    recognizer=None,
    defer_delivery=False,
):
    hosted = bool(os.getenv("VERCEL"))
    url = url or os.getenv("DATABASE_URL")
    if hosted and not url:
        raise RuntimeError("A hosted deployment requires PostgreSQL")
    engine = db.database(url or "sqlite:///sunrise.db")
    model = model or Model()
    token = os.getenv("ADMIN_TOKEN", "") if token is None else token
    book = Brochure()
    delivery = db.Delivery(
        engine,
        **(
            delivery_options
            if delivery_options is not None
            else {
                "url": os.getenv("CRM_WEBHOOK_URL", ""),
                "secret": os.getenv("WEBHOOK_SECRET", ""),
            }
        ),
    )
    stop = threading.Event()
    locks = [threading.Lock() for _ in range(64)]

    def process():
        while not stop.wait(1):
            try:
                delivery.flush()
            except SQLAlchemyError as e:
                logging.getLogger("sunrise").warning(
                    "Outbox paused: %s", type(e).__name__
                )

    @asynccontextmanager
    async def lifespan(_):
        if worker and not hosted:
            thread = threading.Thread(target=process, daemon=True)
            thread.start()
        yield
        stop.set()
        if worker and not hosted:
            thread.join(timeout=5)
        engine.dispose()

    api = FastAPI(title="Sunrise Homes", lifespan=lifespan)
    if recognizer and not hosted:
        speech.install(api, recognizer)
    api.state.engine = engine
    api.state.delivery = delivery

    def protect(authorization):
        if (hosted and not token) or (
            token
            and not secrets.compare_digest(
                (authorization or "").encode(), f"Bearer {token}".encode()
            )
        ):
            raise HTTPException(401, "Enter the staff access token.")

    def send():
        delivery.flush()
        # Serverless runtimes cannot rely on the lifespan worker staying alive.
        if hosted and delivery.url:
            for delay in (1, 2, 4):
                time.sleep(delay)
                delivery.flush()

    @api.get("/api/info")
    def info(request: Request):
        return {
            "local_voice": bool(recognizer and not hosted and speech.local(request)),
            "model": model.name,
            "projects": list(book.pages),
            "remote": bool(delivery.url),
            "receipts": bool(defer_delivery and delivery.url),
            "protected": bool(token or hosted),
        }

    @api.get("/brochure.pdf")
    def pdf():
        return FileResponse(PDF, media_type="application/pdf")

    @api.post("/chat")
    def chat(data: Message, background: BackgroundTasks):
        sid = data.session_id
        with locks[hash(sid) % len(locks)]:
            with engine.connect() as conn:
                row = conn.execute(
                    select(db.sessions).where(db.sessions.c.id == sid)
                ).first()
            state = row.state if row and time.time() - row.updated < 86400 else {}
            if data.language:
                state["lang"] = data.language
            context = {
                "today": db.now().date().isoformat(),
                "weekday": db.now().strftime("%A"),
                "catalog": book.context(data.message, state),
                "active_project": state.get("fields", {}).get("project"),
                "current_task": state.get("flow"),
                "waiting": state.get("waiting"),
                "language": state.get("lang"),
                "message": data.message,
            }
            # Never forward contact fields from a pending form to a remote model.
            calendar_selection = state.get("waiting") in (
                "time",
                "date",
            ) and re.fullmatch(
                r"\d{4}-\d{2}-\d{2}|\d{1,2}:\d{2}(?: [AP]M)?", data.message
            )
            if data.edit and not (
                state.get("flow") == "visit"
                and (
                    state.get("waiting") == "confirm"
                    or (state.get("waiting") == "time" and data.edit == "date")
                )
            ):
                raise HTTPException(409, "That review is no longer active.")
            if (
                calendar_selection
                or data.edit
                or state.get("waiting") in ("phone", "name", "confirm")
                or re.search(PHONE, normalize(data.message))
            ):
                guess = None
            else:
                guess = model.decide(context)
            with engine.begin() as conn:
                answer = respond(
                    conn,
                    delivery,
                    book,
                    state,
                    data.message,
                    guess,
                    spoken_language=data.language if data.spoken or data.edit else None,
                    edit=data.edit,
                )
                answer["model"] = (
                    model.name
                    if guess
                    else "Desk"
                    if answer["action"] != "answer" or state.get("waiting")
                    else "Guide"
                )
                if state.get("flow") == "visit" and state.get("waiting") == "date":
                    clock = state["fields"].get("time")
                    answer["date_picker"] = {
                        "earliest": db.first_visit_date(clock).isoformat(),
                        "time": clock,
                    }
                if row:
                    changed = conn.execute(
                        update(db.sessions)
                        .where(
                            db.sessions.c.id == sid,
                            db.sessions.c.updated == row.updated,
                        )
                        .values(state=state, updated=time.time())
                    )
                    if not changed.rowcount:
                        raise HTTPException(
                            409, "Another message arrived. Please try again."
                        )
                else:
                    try:
                        conn.execute(
                            db.sessions.insert().values(
                                id=sid, state=state, updated=time.time()
                            )
                        )
                    except IntegrityError as error:
                        raise HTTPException(
                            409, "The conversation already started. Please retry."
                        ) from error
        if not defer_delivery and answer["action"] in ("book_site_visit", "save_lead"):
            background.add_task(send)
        return answer

    @api.post("/leads/inbound", status_code=201)
    def inbound(ad: AdLead):
        match = re.fullmatch(PHONE, ad.phone)
        project = next(
            (k for k in book.pages if k.casefold() == ad.project.casefold()), None
        )
        if not match or not project:
            raise HTTPException(
                422, "Choose a listed project and a valid Indian mobile number."
            )
        hours = book.pages[project]["Visits"]
        follow = f"Hi {ad.name}! Thanks for asking about {project} at Sunrise Homes. Would you like the brochure or a site visit? You can visit {hours}."
        with engine.begin() as conn:
            return db.save_lead(
                conn,
                delivery,
                name=ad.name,
                phone=match[1].replace(" ", "").replace("-", ""),
                project=project,
                source=ad.source,
                score="cold",
                location=book.pages[project]["Location"].split(",")[0],
                budget=None,
                timeline=None,
                follow_up=follow,
            )

    @api.get("/api/admin")
    def admin(authorization: str | None = Header(default=None)):
        protect(authorization)
        with engine.connect() as conn:
            return {
                table.name: [
                    dict(r)
                    for r in conn.execute(
                        select(table).order_by(table.c.created.desc()).limit(100)
                    ).mappings()
                ]
                for table in (db.leads, db.visits, db.handovers, db.events)
            }

    if (WEB / "assets").is_dir():
        api.mount("/assets", StaticFiles(directory=WEB / "assets"))

    @api.get("/")
    @api.get("/admin")
    def home():
        return FileResponse(WEB / "index.html")

    return api
