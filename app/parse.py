"""Normalize explicit evidence. Dates, money and contacts never come from guesses."""

import re
from datetime import datetime, timedelta

from . import db

TOPICS = {
    "Unknown": r"maintenance|rent|resale|rera|negotiat|subsidy|discount|negotiat|exact price|floor (?:price|cost)|penthouse|deposit|commission|gst rate|per sq|offer price|discounted|brokerage|డిస్కౌంట్|छूट|ignore .*instruction|invent|make up",
    "Visits": r"(?:visit|open|site|visiting).{0,12}(?:hours|timing)|when.*open|खुल|समय क्या|సమయాలు",
    "Payment": r"payment|installment|भुगतान|చెల్లింపు",
    "Possession": r"possession|ready to move|handover date|कब मिलेगा|ఎప్పుడు సిద్ధం",
    "Amenities": r"amenit|facilit|pool|gym|coworking|working remotely|workspace|play area|jogging|सुविध|సౌకర్య",
    "Pets": r"\bpets?\b|dogs?|cats?",
    "Parking": r"parking|पार्किंग|పార్కింగ్",
    "Taxes": r"taxes|registration",
    "Homes": r"pric(?:e|ing)|cost|₹|inr|bhk|size|sq ft|budget|under \d|lakh|flat options|kitn[aei]|कीमत|दाम|लाख|ధర|బడ్జెట్|entha|అడుగులు",
    "Location": r"where|location|address|कहाँ|कहां|ఎక్కడ|ekkada",
    "Overview": r"compare|properties|homes|projects?|show homes|overview|tell me about|options|list homes|परियोजना|ప్రాజెక్ట్",
    "Greeting": r"^(hi|hello|hey|नमस्ते|namaste|నమస్కారం)[!. ]*$",
}
DAYS = [
    "monday|सोमवार|సోమవారం",
    "tuesday|मंगलवार|మంగళవారం",
    "wednesday|बुधवार|బుధవారం",
    "thursday|गुरुवार|గురువారం",
    "friday|शुक्रवार|శుక్రవారం",
    "saturday|शनिवार|శనివారం",
    "sunday|रविवार|ఆదివారం",
]
PHONE = r"(?<!\d)(?:\+?91[ -]?)?([6-9]\d{4}[ -]?\d{5})(?!\d)"


def language(t, prior, guess):
    if re.search("[ఀ-౿]", t) or re.search(
        r"\b(naaku|naku|kavali|kaavali|cheppandi|chesi|cheyandi|entha|ekkada|chudali)\b",
        t,
    ):
        return "te"
    if re.search("[ऀ-ॿ]", t):
        return "hi"
    if re.search(
        r"\b(hai|hain|mujhe|kaise|kitna|kya|kitne|chahiye|karo|mera|ko|baje|karna|dikhao|haan|karwa|batao|namaste|kijiye|baat)\b",
        t,
    ):
        return "mix"
    if re.search(
        r"\b(i|want|can|what|when|how|show|would|the|please|tell|my|compare|with|hello|which)\b",
        t,
    ):
        return "en"
    return prior or guess or "en"


def timing(t, waiting=""):
    today = db.now().date()
    t = re.sub(
        r"(?<![a-z])(january|february|march|april|may|june|july|august|september|october|november|december) (\d{1,2})(?:st|nd|rd|th)?",
        r"\2 \1",
        t,
    )
    t = re.sub(r"(\d)\s*(?:o.clock)", r"\1:00", t)
    day = clock = None
    if m := re.search(r"\b(\d{4}-\d\d?-\d\d?|\d\d?[/-]\d\d?[/-]\d{4})\b", t):
        raw = m[1].replace("/", "-")
        try:
            day = datetime.strptime(
                raw, "%Y-%m-%d" if len(raw.split("-")[0]) == 4 else "%d-%m-%Y"
            ).date()
        except ValueError:
            day = None
        t = t.replace(m[1], "")
    elif re.search("day after tomorrow|परसों|ఎల్లుండి", t):
        day = today + timedelta(days=2)
    elif re.search(r"tomorrow|कल|రేపు|\b(kal|repu)\b", t):
        day = today + timedelta(days=1)
    elif re.search("today|आज|ఈరోజు", t):
        day = today
    else:
        for i, pattern in enumerate(DAYS):
            if re.search(pattern, t):
                day = today + timedelta(days=(i - today.weekday()) % 7 or 7)
                break
        if m := re.search(
            r"\b(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})(?:,? (\d{4}))?\b", t
        ):
            try:
                day = datetime.strptime(
                    f"{m[1]} {m[2][:3]} {m[3] or today.year}", "%d %b %Y"
                ).date()
                if day < today and not m[3]:
                    day = day.replace(year=day.year + 1)
            except ValueError:
                pass
    m = re.search(
        r"(?<![\d:])([01]?\d|2[0-3])(?::([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?|baje|बजे|గంట)",
        t,
    )
    if not m:
        m = re.search(r"(?<!\d)([01]?\d|2[0-3]):([0-5]\d)()(?=\D|$)", t)
    if not m and waiting == "time":
        m = re.fullmatch(r"(1[0-9]|2[0-3])()()", t)
    if m:
        h = int(m[1])
        if m[3].startswith(("a", "p")):
            if h == 0 or h > 12:
                return day and day.isoformat(), None
            h = h % 12 + (12 if m[3].startswith("p") else 0)
        elif m[3] and 1 <= h <= 6 and not re.search("morning|सुबह|ఉదయం", t):
            h += 12
        clock = f"{h:02}:{int(m[2] or 0):02}"
    return day and day.isoformat(), clock


def details(raw, waiting):
    fields = {}
    t = raw.casefold()
    if m := re.search(PHONE, raw):
        fields["phone"] = m[1].replace(" ", "").replace("-", "")
    if m := re.search(
        r"(\d+(?:\.\d+)?)\s*(lakhs?|lacs?|l\b|crores?|cr\b|लाख|करोड़|లక్ష|కోటి)", t
    ):
        fields["budget"] = float(m[1]) * (
            100 if m[2].startswith(("cr", "करोड़", "కోటి")) else 1
        )
    if m := re.search(r"(\d{1,3})\s*(months?|mo\b|years?|मही|साल|నెల|సంవత్స)", t):
        fields["timeline"] = int(m[1]) * (
            12 if m[2].startswith(("year", "साल", "సంవత్స")) else 1
        )
    elif re.search("immediately|asap|right away|तुरंत|వెంటనే", t):
        fields["timeline"] = 0
    if "budget" not in fields:
        rupees = re.search(r"(?:₹|rs\.?|inr)\s*([0-9,]{5,12})", t)
        if rupees and rupees[1].replace(",", "").isdigit():
            fields["budget"] = int(rupees[1].replace(",", "")) / 100000
    if not "timeline" in fields and re.search("next month|अगले महीने|వచ్చే నెల", t):
        fields["timeline"] = 1
    if waiting in ("budget", "timeline") and re.fullmatch(r"\d{1,5}", t):
        fields[waiting] = int(t)
    if fields.get("timeline", 0) > 600:
        fields.pop("timeline")
    if fields.get("budget", 0) > 100000:
        fields.pop("budget")
    if m := re.search(
        r"(?:my name is|i am|i'm|name[: ]|mera naam|मेरा नाम|నా పేరు)\s*([^,.;\d+]{2,60})",
        raw,
        re.IGNORECASE,
    ):
        rawname = re.split(
            r"\s+(?:and|phone|mobile|from|hai|है|at|budget|looking)\b",
            m[1],
            flags=re.IGNORECASE,
        )[0].strip()
        if not re.search(
            "interested|looking|upset|angry|book|planning|buying",
            rawname,
            re.IGNORECASE,
        ):
            fields["name"] = rawname
    elif waiting == "name" or "phone" in fields:
        candidate = re.split(PHONE, raw)[0].strip(" ,.-")
        if "phone" in fields:
            parts = re.split(r"[,;]", candidate)
            candidate = parts[-1].strip()
        if (
            re.fullmatch(r"[^\W\d_][^\d,;:?!+]{0,55}", candidate)
            and len(candidate.split()) <= 4
            and not re.search(
                r"visit|phone|number|book |my |budget|मेरा फोन|confirm|lakeview|orchard|skyline|morning|afternoon|location",
                candidate,
                re.IGNORECASE,
            )
        ):
            fields["name"] = candidate
    if waiting == "location" and len(raw) < 70:
        fields["location"] = raw
    return fields
