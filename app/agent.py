import re
from datetime import datetime

from . import db
from .answers import RECOMMEND, cards, comparison_rows, select_facts
from .brochure import across_projects
from .intent import (
    BOOK,
    CANCEL,
    CHANGE,
    DECLINE_VISIT,
    KEEP_VISIT,
    LEAD,
    MY_VISIT,
    NO,
    VISIT,
    YES,
    change_name,
    change_phone,
    handover,
    side_question,
    visit_change,
)
from .localize import passage
from .numbers import normalize
from .parse import TOPICS, details, language, timing
from .phrases import say
from .visits import calendar_file, slots, visit_card


def display(fields):
    dt = datetime.fromisoformat(fields["date"] + "T" + fields["time"])
    return f"{fields['project']} · {dt:%a, %d %b %Y} · {dt:%I:%M %p} IST\n{fields['name']} · {fields['phone']}"


def today():
    return db.now().date().isoformat()


def respond(
    conn, delivery, book, state, raw, guess, *, spoken_language=None, edit=None
):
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
    if context == "compare" and confirmed:
        raw = t = say("compare", lang).casefold()
        confirmed = False
    matches = book.match(t)
    # A model may paraphrase requests but cannot silently change a buyer's project.
    single = matches[0] if len(matches) == 1 else None

    def msg(key):
        return say(key, lang)

    def result(reply, action="answer", sources=None, choices=None, conflict=None):
        answer = {
            "reply": reply,
            "language": lang,
            "action": action,
            "sources": sources or [],
            "choices": choices or [],
        }
        if action == "review":
            answer["visit"] = visit_card(state["review"], book)
        if (
            state.get("flow") == "visit"
            and state.get("waiting") == "time"
            and fields.get("project")
            and fields.get("date")
        ):
            picker = slots(conn, fields["project"], fields["date"], conflict)
            answer["time_picker"] = picker
            if picker["alternatives"]:
                answer["reply"] += " " + msg("alternatives").format(
                    times=", ".join(
                        datetime.strptime(c, "%H:%M").strftime("%I:%M %p")
                        for c in picker["alternatives"]
                    )
                )
            elif not any(s["status"] == "available" for s in picker["slots"]):
                answer["reply"] = msg("no_slots")
        return answer

    def prompt(key):
        state.pop("review", None)
        state["waiting"] = key
        return result(msg(key), choices=list(book.pages) if key == "project" else [])

    def reset():
        for k in ("waiting", "flow", "review", "offer"):
            state.pop(k, None)
        for k in ("date", "time"):
            fields.pop(k, None)

    if edit:
        fields.pop(edit, None)
        return prompt(edit)

    topic = next(
        (key for key, pattern in TOPICS.items() if re.search(pattern, t)), None
    )
    if not topic and matches and re.search(r"\bhow much\b", t):
        topic = "Homes"
    change = None if flow else visit_change(t)
    if change and not handover(t, None, False):
        booked = [v for v in state.get("booked", []) if v["date"] >= today()]
        named = [v for v in booked if v["project"] in matches]
        if booked:
            visits = named or booked
            summary = "\n".join(display(v) for v in visits)
            if change == "keep":
                return result(msg("booked") + "\n" + summary)
            for visit in visits:
                # Repeating the request should not create more work for staff.
                if visit.get("request") != change:
                    visit["request"] = change
                    db.handover_to_human(
                        conn, visit, change, f"{original} [{display(visit)}]"
                    )
            key = "cancel_booked" if change == "cancel visit" else "move_booked"
            return result(msg(key) + "\n" + summary, "handover_to_human")
        if change != "keep" and MY_VISIT.search(t):
            state["offer"] = "human"
            return result(msg("no_booking"))
    keep = bool(KEEP_VISIT.search(t))
    declined = bool(DECLINE_VISIT.search(t)) and not keep
    cancel = bool(NO.fullmatch(t) or (CANCEL.search(t) and not keep) or declined)
    skipped = cancel and flow == "callback"
    if cancel:
        reset()
        fields.clear()
        for key in ("interest", "topic", "bhk", "options"):
            state.pop(key, None)
        flow, waiting, context = None, "", None

    reason = handover(
        t,
        guess,
        confirmed and context == "human",
        factual=bool(topic or matches or flow),
    )
    if reason:
        contact = {**fields, **details(raw, "")}
        if single:
            contact["project"] = single
        saved = db.handover_to_human(conn, contact, reason, original)
        reset()
        reply = (msg("sorry") + " " if reason == "upset" else "") + msg("human")
        if not contact.get("phone"):
            # Staff already have the request. Contact details only complete it.
            state["handover"] = saved["id"]
            state["flow"] = "callback"
            state["waiting"] = "phone" if contact.get("name") else "name"
            if contact.get("name"):
                fields["name"] = contact["name"]
            reply += " " + msg("phone" if contact.get("name") else "callback")
        return result(reply, "handover_to_human")
    if skipped:
        return result(msg("callback_skip"))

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
                state["booked"] = [*state.get("booked", []), dict(visit)][-5:]
                response = result(
                    msg("booked") + "\n" + display(visit), "book_site_visit"
                )
                response["visit"] = visit_card(visit, book)
                response["calendar"] = calendar_file(
                    visit, response["visit"]["location"]
                )
                return response
            state.pop("review", None)
            fields.pop("time", None)
            state["waiting"] = "time"
            if status == "past" and fields["date"] < db.first_visit_date().isoformat():
                fields.pop("date")
                state["waiting"] = "date"
            return result(msg(status), "refused", conflict=snapshot["time"])

    values = details(raw, waiting)
    date, clock = timing(t, waiting)
    # Require evidence in the message before starting to collect any details.
    ask_visit = bool(VISIT.search(t))
    wants_lead = bool(LEAD.search(t) or ("budget" in values and "timeline" in values))
    if waiting == "name" and values.get("name"):
        wants_lead = False  # "Call me Meera" answers the pending question.
    if (
        not flow
        and not wants_lead
        and values.get("budget")
        and "budget" not in t
        and re.search(
            r"\b(?:above|over|more than|costs?|zyada)\b|से ऊपर|ज़्यादा|కంటే ఎక్కువ", t
        )
    ):
        # A price floor or claim is not a budget, but it is a question about prices.
        topic = topic or "Homes"
        values.pop("budget")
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
    if (
        flow == "visit"
        and waiting == "confirm"
        and change_name(t)
        and not values.get("name")
    ):
        fields.pop("name", None)
        return prompt("name")
    if confirmed and waiting and waiting != "confirm":
        return prompt(waiting)
    # A question during a form must not be saved as an answer or change the project.
    aside = bool(
        flow
        and waiting
        and side_question(t, waiting)
        and not (date or clock or values.get("phone") or values.get("name"))
    )
    if flow == "visit" and waiting != "project" and not aside and single:
        # "Lakeview price" is a question even without a question mark.
        aside = topic == "Homes" and not CHANGE.search(t) and not (date or clock)
    if aside and ask_visit and topic and not BOOK.search(t):
        ask_visit = False
    if aside and not topic and not (ask_visit or wants_lead):
        topic = (
            guess.topic
            if guess and guess.action == "answer" and guess.topic != "Greeting"
            else "Overview"
            if matches and re.search(r"\babout\b", t)
            else "Unknown"
        )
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
        and (
            aside
            or ("?" in raw and not CHANGE.search(t))
            or topic in ("Visits", "Unknown")
        )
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
        if state.get("handover") and fields.get("phone"):
            db.add_contact(conn, state["handover"], fields.get("name"), fields["phone"])
            if fields.get("name"):
                state.pop("handover")
        if flow == "callback":
            for key in ("name", "phone"):
                if not fields.get(key):
                    return prompt(key)
            reset()
            return result(msg("callback_saved"))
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
        if (
            fields.get("date")
            and fields["date"] < db.first_visit_date(fields.get("time")).isoformat()
        ):
            fields.pop("date")
            state["waiting"] = "date"
            return result(msg("past"), "refused")
        if fields.get("time") and not "10:00" <= fields["time"] <= "18:00":
            fields.pop("time", None)
            state["waiting"] = "time"
            return result(msg("closed"), "refused")
        keys = ("project", "date", "time", "name", "phone")
        for key in keys:
            if not fields.get(key):
                return prompt(key)
        state["review"] = {k: fields[k] for k in keys}
        state["waiting"] = "confirm"
        return result(
            msg("review") + "\n" + display(fields),
            "review",
            choices=[msg("confirm"), msg("stop")],
        )

    budget = values.get("budget")
    prior = None if flow else state.get("interest", {}).get("budget")
    if not flow and topic in (None, "Overview", "Homes", "Location"):
        advice = RECOMMEND.search(t)
        if not budget and advice and not single:
            budget = prior
        # A fresh suggestion should not stay inside the last project discussed.
        broad = broad or bool(
            not matches and re.search(r"recommend|suggest|सुझा|sujha|సూచించ", t)
        )
        if budget or advice:
            topic = "Homes"
    if not topic:
        who = re.search(r"\b(?:who|why)\b|किसने|ఎవరు", t)
        if matches and not who and (len(t.split()) <= 3 or t.startswith("what about")):
            topic = state.get("topic", "Overview")
        elif guess and guess.action == "answer":
            topic = guess.topic
    if topic == "Greeting":
        return result(msg("hello"), choices=list(book.pages))
    bhk, hits = select_facts(book, state, t, topic, matches, broad, budget)
    if not hits and flow:
        # Keep the pending step in view instead of asking a second question.
        if waiting == "confirm" and state.get("review"):
            return result(
                msg("not_listed")
                + "\n\n"
                + msg("review")
                + "\n"
                + display(state["review"]),
                "review",
                choices=[msg("confirm"), msg("stop")],
            )
        return result(msg("not_listed") + (" " + msg(waiting) if waiting else ""))
    if not hits:
        if not flow and topic == "Homes" and budget:
            state["offer"] = "compare"
            return result(msg("no_match"), choices=[msg("compare")])
        state["offer"] = "human"
        return result(msg("unknown"))
    if not flow:
        state["topic"] = topic
        state["bhk"] = bhk
        state["options"] = [h["project"] for h in hits]
    if not flow and len(hits) == 1:
        fields["project"] = hits[0]["project"]
    paragraphs = []
    properties = []
    if not flow and topic in (
        "Homes",
        "Overview",
        "Amenities",
        "Possession",
        "Location",
    ):
        # Compare a named project with an earlier budget without hiding its homes.
        limit = budget or (prior if single else None)
        properties = cards(
            book, hits, lang, limit if topic in ("Homes", "Overview") else None
        )
    reasons = {p["project"]: p["fit"] for p in properties}
    for hit in hits:
        desc = hit["project"] + " · " + hit["location"]
        if topic != "Location":
            desc += "\n" + "\n".join(passage(x, lang) for x in hit["passages"])
        if reasons.get(hit["project"]):
            desc += "\n" + reasons[hit["project"]]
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
    if properties:
        response["properties"] = properties
    if not flow and not declined:
        response["suggestions"] = [
            msg(k)
            for k in ("payment", "parking", "amenities", "possession")
            if k.casefold() != topic.casefold()
        ][:2]
        if not properties:
            response["suggestions"].append(msg("book"))
    if not flow and topic in ("Homes", "Overview"):
        rows = comparison_rows(hits)
        if rows:
            response["comparison"] = {"rows": rows, "follow_up": end}
    return response
