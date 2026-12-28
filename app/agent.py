import re
from datetime import datetime

from . import db
from .localize import passage
from .parse import TOPICS, details, language, timing
from .phrases import say

YES = r"^(yes|yes please|confirm( visit| karo| it)?|book it|ok|sure|haan|ha|hanji|हाँ|हां|पुष्टि करें|నిర్ధారించండి|అవును|avunu)[. !]*$"
NO = r"^(no|no thanks|cancel( karo)?|stop|नहीं|रद्द करें|రద్దు చేయండి|కాదు)[. !]*$"


def display(fields):
    dt = datetime.fromisoformat(fields["date"] + "T" + fields["time"])
    return f"{fields['project']} · {dt:%a, %d %b %Y} · {dt:%I:%M %p} IST\n{fields['name']} · {fields['phone']}"


def respond(conn, delivery, book, state, raw, guess):
    t = raw.casefold().strip()
    lang = language(t, state.get("lang"), guess.language if guess else None)
    state["lang"] = lang
    fields = state.setdefault("fields", {})
    waiting = state.get("waiting", "")
    flow = state.get("flow")
    context = state.pop("offer", None)
    confirmed = bool(re.fullmatch(YES, t))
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
        state["waiting"] = key
        return result(msg(key), choices=list(book.pages) if key == "project" else [])

    def reset():
        for k in ("waiting", "flow", "review", "offer"):
            state.pop(k, None)
        for k in ("date", "time"):
            fields.pop(k, None)

    if re.fullmatch(NO, t) or (guess and guess.action == "cancel" and "cancel" in t):
        reset()
        return result(msg("cancel"))
    upset = bool(
        re.search(
            r"upset|angry|fed up|frustrat|terrible|useless|annoy|नाराज़|गुस्सा|परेशान|కోపం|విసుగు|gussa|bekaar",
            t,
        )
    )
    human = re.search(
        r"human|real person|sales (?:agent|team)|someone|speak to|talk to (?:a )?person|insaan|aadmi|team se|इंसान|प्रतिनिधि|टीम से|మనిషి|ప్రతినిధి|వ్యక్తి",
        t,
    )
    if (
        upset
        or human
        or (confirmed and context == "human")
        or (guess and guess.action == "handover_to_human")
    ):
        upset = upset or bool(guess and guess.upset)
        contact = {**fields, **details(raw, "")}
        if single:
            contact["project"] = single
        db.handover_to_human(conn, contact, "upset" if upset else "requested", raw)
        reset()
        return result(
            (msg("sorry") + " " if upset else "") + msg("human"), "handover_to_human"
        )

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
    topic = next(
        (key for key, pattern in TOPICS.items() if re.search(pattern, t)), None
    )
    ask_visit = re.search(
        r"\b(visit|tour|schedule|appointment|site dekh|book (a |my |the )?(slot|site|lakeview|skyline|orchard))\b|विजि|विज़ि|साइट|देखना|సైట్|సందర్శ|చూడా|chudali",
        t,
    )
    wants_lead = re.search(
        r"save (my |a )?(lead|details|preferences)|my requirements|contact me|call me|callback|interested in buying|खरीदना|సంప్రదించ",
        t,
    )
    if "budget" in values and "timeline" in values:
        wants_lead = True
    if not flow and not ask_visit and not wants_lead and values.get("budget"):
        state["interest"] = {"budget": values["budget"]}
    if topic == "Visits" or re.search(
        r"visit.*(?:hour|timing)|(?:when|what time).*visit", t
    ):
        ask_visit = False
        topic = "Visits"
    if confirmed and context == "visit":
        ask_visit = True
    if not flow and not ask_visit and not wants_lead and guess and not topic:
        ask_visit = guess.action == "book_site_visit" and (
            date or clock or guess.topic == "Unknown"
        )
        wants_lead = guess.action == "save_lead"
    if (
        not flow
        and not ask_visit
        and not wants_lead
        and context == "visit"
        and (date or clock)
    ):
        ask_visit = True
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
    if not is_question:
        if single:
            fields["project"] = single
        elif len(matches) > 1 or "compare" in t or "all projects" in t:
            fields.pop("project", None)
    if flow and not is_question:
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
        if guess and guess.action == "answer" and guess.topic != "Unknown":
            topic = guess.topic
        elif matches and (len(t.split()) <= 3 or t.startswith("what about")):
            topic = state.get("topic", "Overview")
        elif guess:
            topic = guess.topic
    if topic == "Greeting":
        return result(msg("hello"), choices=list(book.pages))
    size = re.search(r"(\d+)\s*(?:bhk|bed|बीएचके|బీహెచ్)", t)
    bhk = int(size[1]) if size else None
    if (
        not bhk
        and guess
        and guess.bhk
        and re.search(r"bedroom|bed room|bhk|बीएचके|బీహెచ్", t)
    ):
        bhk = guess.bhk
    # A question about another property must not redirect an in-progress booking.
    target = single or (None if len(matches) > 1 else fields.get("project"))
    if (
        not matches
        and topic in ("Homes", "Overview", "Location", "Amenities")
        and re.search(
            r"\b(?:at|in|for|of|about) (?!a |the |all |your |these |our |hyderabad|a$|this |each |my |[0-9]|sale|detail|these|rupees|lakhs|crores|inr|available |flats?|homes?|prices?|two |three |four |them|those |any |both |every |buying|rent)[a-z]{3,}",
            t,
        )
    ):
        topic = "Unknown"
    if topic == "Homes" and bhk:
        state["bhk"] = bhk
    if (
        not bhk
        and topic == "Homes"
        and re.search(r"what about|how about|same|and |price there|वहाँ|అక్కడ", t)
    ):
        bhk = state.get("bhk")
    hits = book.retrieve(
        target,
        topic,
        bhk,
        values.get("budget") if topic == "Homes" else None,
    )
    if len(matches) > 1:
        hits = [h for h in hits if h["project"] in matches]
    if topic == "Amenities":
        # Restrict "Which project has X?" to explicit brochure matches.
        for pattern, term in [
            (r"pool", "pool"),
            (r"\bgym\b", "gym"),
            (r"coworking|working remotely|workspace", "coworking"),
            (r"play area", "play area"),
            (r"jogging", "jogging"),
        ]:
            if re.search(pattern, t):
                hits = [
                    h for h in hits if any(term in x.casefold() for x in h["passages"])
                ]
    if not hits:
        state["offer"] = "human"
        return result(msg("unknown"))
    if not flow:
        state["topic"] = topic
    if not flow and len(hits) == 1:
        fields["project"] = hits[0]["project"]
    paragraphs = []
    for hit in hits:
        desc = hit["project"] + " · " + hit["location"]
        if topic != "Location":
            desc += "\n" + "\n".join(passage(x, lang) for x in hit["passages"])
        paragraphs.append(desc)
    if not flow:
        state["offer"] = "visit"
    elif waiting == "confirm":
        return result(
            msg("matches")
            + "\n\n"
            + "\n\n".join(paragraphs)
            + "\n\n"
            + msg("review")
            + "\n"
            + display(state["review"]),
            "review",
            sources=hits,
            choices=[msg("confirm"), msg("stop")],
        )
    end = (
        msg(state["waiting"])
        if flow
        and state.get("waiting")
        in (
            "name",
            "phone",
            "date",
            "time",
            "project",
            "budget",
            "location",
            "timeline",
        )
        else msg("ask")
    )
    return result(
        msg("matches") + "\n\n" + "\n\n".join(paragraphs) + "\n\n" + end, sources=hits
    )
