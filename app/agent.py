import re
from datetime import datetime

from . import db
from .answers import comparison_rows, select_facts
from .brochure import across_projects
from .intent import CANCEL, DECLINE_VISIT, LEAD, NO, VISIT, YES, change_phone, handover
from .localize import passage
from .numbers import normalize
from .parse import TOPICS, details, language, timing
from .phrases import say


def display(fields):
    dt = datetime.fromisoformat(fields["date"] + "T" + fields["time"])
    return f"{fields['project']} · {dt:%a, %d %b %Y} · {dt:%I:%M %p} IST\n{fields['name']} · {fields['phone']}"


def respond(conn, delivery, book, state, raw, guess, *, spoken_language=None):
    t = raw.casefold().strip()
    lang = spoken_language or language(
        t, state.get("lang"), guess.language if guess else None
    )
    state["lang"] = lang
    fields = state.setdefault("fields", {})
    waiting = state.get("waiting", "")
    original = raw
    raw = normalize(raw, waiting)
    t = raw.casefold().strip()
    flow = state.get("flow")
    context = state.pop("offer", None)
    confirmed = bool(YES.fullmatch(t))
    matches = book.match(t)
    # A model may paraphrase requests but cannot silently change a buyer's project.
    single = matches[0] if len(matches) == 1 else None

    def msg(key):
        return say(key, lang)

    def result(reply, action="answer", sources=None, choices=None):
        return {
            "reply": reply,
            "language": lang,
            "action": action,
            "sources": sources or [],
            "choices": choices or [],
        }

    def prompt(key):
        state.pop("review", None)
        state["waiting"] = key
        return result(msg(key), choices=list(book.pages) if key == "project" else [])

    def reset():
        for k in ("waiting", "flow", "review", "offer"):
            state.pop(k, None)
        for k in ("date", "time"):
            fields.pop(k, None)

    topic = next(
        (key for key, pattern in TOPICS.items() if re.search(pattern, t)), None
    )
    declined = bool(DECLINE_VISIT.search(t))
    cancel = bool(NO.fullmatch(t) or CANCEL.search(t) or declined)
    if cancel:
        reset()
        fields.clear()
        for key in ("interest", "topic", "bhk", "options"):
            state.pop(key, None)
        flow, waiting, context = None, "", None

    reason = handover(t, guess, confirmed and context == "human")
    if reason:
        contact = {**fields, **details(raw, "")}
        if single:
            contact["project"] = single
        db.handover_to_human(conn, contact, reason, original)
        reset()
        return result(
            (msg("sorry") + " " if reason == "upset" else "") + msg("human"),
            "handover_to_human",
        )

    if cancel and (not declined or topic in (None, "Visits")):
        return result(msg("cancel"))
    if confirmed and not flow and not context:
        return result(msg("hello"), choices=list(book.pages))

    if waiting == "confirm" and confirmed and not context:
        snapshot = state.get("review")
        if snapshot and all(fields.get(k) == v for k, v in snapshot.items()):
            status, visit = db.book_site_visit(conn, delivery, **snapshot)
            if visit:
                reset()
                return result(msg("booked") + "\n" + display(visit), "book_site_visit")
            state.pop("review", None)
            fields.pop("time", None)
            state["waiting"] = "time"
            return result(msg(status), "refused")

    values = details(raw, waiting)
    date, clock = timing(t, waiting)
    # Require evidence in the message before starting to collect any details.
    ask_visit = bool(VISIT.search(t))
    wants_lead = bool(LEAD.search(t) or ("budget" in values and "timeline" in values))
    if not flow and not ask_visit and not wants_lead and values.get("budget"):
        state["interest"] = {"budget": values["budget"]}
    if topic == "Visits" or re.search(
        r"visit.*(?:hour|timing)|(?:when|what time).*visit", t
    ):
        ask_visit = False
        topic = "Visits"
    if not flow and not topic and not ask_visit and not wants_lead and guess:
        ask_visit = guess.action == "book_site_visit" and bool(
            date
            or clock
            or re.search(
                r"drop by|come (?:in|over|by)|viewing|look around|walk.?through", t
            )
        )
        wants_lead = guess.action == "save_lead" and bool(
            re.search(
                r"reach (?:out|me)|get in touch|follow up|ring me|looking to buy", t
            )
        )
    if context == "visit" and (
        confirmed or (not flow and not topic and (date or clock))
    ):
        ask_visit = True
    if declined or topic == "Unknown":
        ask_visit = wants_lead = False
    if (
        flow == "visit"
        and waiting == "confirm"
        and change_phone(t)
        and not values.get("phone")
    ):
        fields.pop("phone", None)
        return prompt("phone")
    if confirmed and waiting and waiting != "confirm":
        return prompt(waiting)
    if not flow and wants_lead and not ask_visit:
        fields.update(state.pop("interest", {}))
        if fields.get("project") and not single:
            fields["location"] = book.pages[fields["project"]]["Location"].split(",")[0]
    if wants_lead and not ask_visit:
        flow = "lead"
    if ask_visit:
        flow = "visit"
    # A question mid-booking should not overwrite the pending fields.
    is_question = (
        topic
        and ("?" in raw or topic in ("Visits", "Unknown"))
        and not (wants_lead or ask_visit)
    )
    broad = across_projects(t)
    if (
        ask_visit
        and not matches
        and re.search(
            r"\b(?:visit|tour|appointment|slot|viewing) (?:at|for|to) (?!a |an |the |my |this |noon|tomorrow|today|next |on |me\b|[0-9]|monday|tuesday|wednesday|thursday|friday|saturday|sunday)[a-z]{3,}",
            t,
        )
    ):
        fields.pop("project", None)
    if not (flow and is_question):
        if single:
            fields["project"] = single
        elif len(matches) > 1 or broad:
            fields.pop("project", None)
    if flow and not is_question:
        state.pop("review", None)
        state["flow"] = flow
        if waiting == "name" and (single or date or clock) and "phone" not in values:
            values.pop("name", None)
        if flow == "lead" and not single and "location" in values:
            fields.pop("project", None)
        fields.update(values)
        if date:
            fields["date"] = date
        elif re.search(r"\b\d{4}-\d{1,2}-\d{1,2}\b", t):
            fields.pop("date", None)
            state.pop("review", None)
            return prompt("date")
        if clock:
            fields["time"] = clock
        elif re.search(r"\d+:\d+|\b\d+\s*(am|pm)\b", t):
            fields.pop("time", None)
            state.pop("review", None)
            return prompt("time")
        if flow == "lead":
            if len(matches) == 1:
                fields["location"] = book.pages[matches[0]]["Location"].split(",")[0]
            for k in ("name", "phone", "budget", "location", "timeline"):
                if fields.get(k) is None or (k == "budget" and not fields[k]):
                    return prompt(k)
            rating = db.score(
                fields["budget"],
                fields["timeline"],
                fields["location"],
                book.minimum,
                book.areas,
            )
            db.save_lead(
                conn,
                delivery,
                name=fields["name"],
                phone=fields["phone"],
                project=fields.get("project"),
                budget=f"{fields['budget']} lakh",
                location=fields["location"],
                timeline=f"{fields['timeline']} months",
                score=rating,
                source="chat",
                follow_up=None,
            )
            reset()
            for k in ("budget", "location", "timeline"):
                fields.pop(k, None)
            return result(msg("saved"), "save_lead")
        if fields.get("date") and datetime.fromisoformat(fields["date"]).weekday() == 6:
            fields.pop("date", None)
            state["waiting"] = "date"
            return result(msg("closed"), "refused")
        if fields.get("time") and not "10:00" <= fields["time"] <= "18:00":
            fields.pop("time", None)
            state["waiting"] = "time"
            return result(msg("closed"), "refused")
        keys = ("project", "date", "time", "name", "phone")
        for key in keys:
            if not fields.get(key):
                return prompt(key)
        if (
            datetime.fromisoformat(fields["date"] + "T" + fields["time"]).replace(
                tzinfo=db.IST
            )
            <= db.now()
        ):
            fields.pop("date", None)
            state["waiting"] = "date"
            return result(msg("past"), "refused")
        state["review"] = {k: fields[k] for k in keys}
        state["waiting"] = "confirm"
        return result(
            msg("review") + "\n" + display(fields),
            "review",
            choices=[msg("confirm"), msg("stop")],
        )

    if not topic:
        if matches and (len(t.split()) <= 3 or t.startswith("what about")):
            topic = state.get("topic", "Overview")
        elif guess and guess.action == "answer":
            topic = guess.topic
    if topic == "Greeting":
        return result(msg("hello"), choices=list(book.pages))
    bhk, hits = select_facts(
        book, state, t, topic, matches, broad, values.get("budget")
    )
    if not hits:
        state["offer"] = "human"
        return result(msg("unknown"))
    if not flow:
        state["topic"] = topic
        state["bhk"] = bhk
        state["options"] = [h["project"] for h in hits]
    if not flow and len(hits) == 1:
        fields["project"] = hits[0]["project"]
    paragraphs = []
    for hit in hits:
        desc = hit["project"] + " · " + hit["location"]
        if topic != "Location":
            desc += "\n" + "\n".join(passage(x, lang) for x in hit["passages"])
        paragraphs.append(desc)
    answer = msg("matches") + "\n\n" + "\n\n".join(paragraphs)
    if not flow and not declined:
        state["offer"] = "visit"
    elif not declined and waiting == "confirm":
        return result(
            answer + "\n\n" + msg("review") + "\n" + display(state["review"]),
            "review",
            sources=hits,
            choices=[msg("confirm"), msg("stop")],
        )
    end = "" if declined else msg(waiting) if flow and waiting else msg("ask")
    response = result(answer + ("\n\n" + end if end else ""), sources=hits)
    if not flow and topic in ("Homes", "Overview"):
        rows = comparison_rows(hits)
        if rows:
            response["comparison"] = {"rows": rows, "follow_up": end}
    return response
