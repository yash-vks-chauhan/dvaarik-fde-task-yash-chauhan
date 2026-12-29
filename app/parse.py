"""Normalize explicit evidence. Dates, money and contacts never come from guesses."""

import re
from datetime import datetime, timedelta

from . import db
from .intent import QUESTION

BEDROOM = r"(?:b\s*h\s*k|bed(?:[ -]?room)?s?|बीएचके|बेडरूम|बेड रूम|कमरे|कमरों|బీహెచ్|బెడ్|పడక)"
SIZE = re.compile(r"(?<![\d.])(\d+)[\s-]*" + BEDROOM)
AMENITIES = {
    "pool": r"pool|पूल|పూల్|ఈత కొలను",
    "gym": r"\bgym\b|जिम|జిమ్",
    "coworking": r"co-?working|working remotely|workspace|कोवर्किंग|కోవర్కింగ్",
    "play area": r"play area|खेलने|ఆట స్థలం",
    "jogging": r"jogging|जॉगिंग|జాగింగ్",
    "garden": r"garden|बगीचा|తోట",
}
CHEAPEST = (
    r"cheapest|least expensive|lowest price|most affordable|sabse sast|सबसे सस्त|తక్కువ ధర"
)
UNSUPPORTED = (
    r"\b(?:villas?|plots?|studios?|duplex(?:es)?|bungalows?|townhouses?|penthouses?|land|shops?|offices?|"
    r"independent (?:houses?|homes?)|farmhouses?|row houses?|commercial|non[- ]existent)\b|"
    r"विला|विल्ला|प्लॉट|बंगला|स्टूडियो|విల్లా|విలా|ప్లాట్|బంగ్లా|స్టూడియో|"
    r"airport|how far|distance|near(?:by)? (?:the )?(?:metro|school|hospital)|दूरी|हवाई अड्ड|దూరం|విమానాశ్రయం|"
    r"extra parking|parking (?:cost|charges?|price)|(?:price|cost) of (?:a )?parking|"
    r"swimming lessons|tennis|sauna|basketball|clubhouse|spa\b|floor plan|furnish|"
    r"\d+\.\d+\s*(?:bhk|bed)|[0-9]+(?:\s*[-/]\s*|\s+or\s+)\d+\s*bhk"
)
TOPICS = {
    "Unknown": UNSUPPORTED
    + r"|maintenance|\brent(?:al|ing)?\b|resale|rera|negotiat|subsidy|discount|negotiat|exact price|floor (?:price|cost)|penthouse|deposit|commission|gst rate|\bgst\b|per sq|offer price|discounted|brokerage|డిస్కౌంట్|छूट|ignore .*instruction|invent|make up",
    "Visits": r"(?:visit|open|site|visiting).{0,15}(?:hours|timing|kab|time kya)|when.*open|खुल|समय क्या|साइट.*(?:समय|टाइम|कब)|సమయాలు|సైట్.*(?:ఎప్పుడు|సమయం)",
    "Payment": r"payment|booking amount|down payment|instal+ment|भुगतान|किस्त|पेमेंट|చెల్లింపు|వాయిదా",
    "Possession": r"possession|ready to move|handover date|कब मिलेगा|कब तैयार|कब्ज़|पजेशन|ఎప్పుడు సిద్ధం|పొసెషన్",
    "Amenities": r"amenit|facilit|सुविध|సౌకర్య|" + "|".join(AMENITIES.values()),
    "Pets": r"\bpets?\b|dogs?|cats?|पालतू|పెంపుడు",
    "Parking": r"parking|पार्किंग|పార్కింగ్",
    "Taxes": r"taxes|registration|टैक्स|रजिस्ट्रेशन|పన్ను|రిజిస్ట్రేషన్",
    "Homes": CHEAPEST
    + "|"
    + BEDROOM
    + r"|pric(?:e|ing)|cost|₹|inr|size|sq ft|budget|under \d|lakh|flat options|kitn[aei]|कीमत|प्राइस|क़ीमत|दाम|लाख|भाव|ప్రైస్|ధర|బడ్జెట్|entha|అడుగులు",
    "Location": r"where|location|address|कहाँ|कहां|लोकेशन|ఎక్కడ|ekkada|kahan|kidhar",
    "Overview": r"compare|\bvs\b|versus|properties|homes|projects?|show homes|overview|tell me about|options|list homes|परियोजना|प्रोजेक्ट|तुलना|ప్రాజెక్ట|పోల్చ",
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
PHONE = r"(?<!\d)(?:\+?91[ -]?)?([6-9](?:[ -]?\d){9})(?!\d)"


def language(t, prior, guess):
    if re.search("[ఀ-౿]", t) or re.search(
        r"\b(naaku|naku|kavali|kaavali|cheppandi|chesi|cheyandi|entha|ekkada|chudali|matladali|vaddhu|avunu|cheyyandi|gantalaku)\b",
        t,
    ):
        return "te"
    if re.search("[ऀ-ॿ]", t):
        return "hi"
    if re.search(
        r"\b(hai|hain|mujhe|kaise|kitna|kya|kitne|chahiye|karo|mera|ko|baje|karna|dikhao|haan|karwa|batao|namaste|kijiye|baat|nahi|nahin|naa|mat|gussa|bataiye|dikhaiye|kaun|kaunse|kaunsa|wala|mahine|kitni|kar|krna|mein|acha|mujhse|pasand|hoga)\b",
        t,
    ):
        return "mix"
    if re.search(
        r"\b(i|want|can|what|when|how|show|would|the|please|tell|my|compare|with|hello|which)\b",
        t,
    ):
        return "en"
    return prior or guess or "en"


def quarters(t):
    """Keep the minutes in dotted and spoken clock times."""
    t = re.sub(
        r"(?<![\d.])(\d{1,2})\.([0-5]\d)(?=\s*(?:[ap]\.?m\b|baje|बजे|గంట))", r"\1:\2", t
    )
    spoken = r"(?:o.?clock|baje|बजे)?"

    def shift(minutes):
        def replace(m):
            total = (int(m[1]) * 60 + minutes) % 1440
            return f"{total // 60}:{total % 60:02d}"

        return replace

    t = re.sub(rf"\bhalf past (\d{{1,2}})\b\s*{spoken}", shift(30), t)
    t = re.sub(rf"\bquarter past (\d{{1,2}})\b\s*{spoken}", shift(15), t)
    t = re.sub(rf"\bquarter to (\d{{1,2}})\b\s*{spoken}", shift(-15), t)
    for words, minutes in (
        ("saa?dh?e|साढ़े|साढ़े|साढे", 30),
        ("sa[vw]a+|सवा", 15),
        ("paune|पौने", -15),
    ):
        t = re.sub(
            rf"(?<!\S)(?:{words})\s+(\d{{1,2}})\s*(baje|बजे)",
            lambda m, minutes=minutes: shift(minutes)(m) + " " + m[2],
            t,
        )
    return t


def timing(t, waiting=""):
    today = db.now().date()
    t = quarters(t)
    t = re.sub(
        r"(\d{1,2})\s+in the (morning|afternoon|evening)",
        lambda m: m[1] + (" am" if m[2] == "morning" else " pm"),
        t,
    )
    t = re.sub(r"(\d{1,2})\s*(?:gantalaku|ganta|bajey|बजकर)", r"\1 baje", t)
    t = re.sub(r"\bnoon\b|दोपहर बारह बजे|మధ్యాహ్నం పన్నెండు గంటలకు", "12 pm", t)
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
        r"(?<![\d:])([01]?\d|2[0-3])(?::([0-5]\d))?\s*(a\.?m\.?(?![a-z])|p\.?m\.?(?![a-z])|baje|बजे|గంట)",
        t,
    )
    if not m:
        m = re.search(r"(?<!\d)([01]?\d|2[0-3]):([0-5]\d)()(?=\D|$)", t)
    if not m and waiting == "time":
        m = re.fullmatch(r"([1-9]|1[0-9]|2[0-3])(?:[.]([0-5]\d))?()", t)
    if m:
        h = int(m[1])
        if m[3].startswith(("a", "p")):
            if h == 0 or h > 12:
                return day and day.isoformat(), None
            h = h % 12 + (12 if m[3].startswith("p") else 0)
        # Visits end at 6 PM, so an unmarked 3:30 is an afternoon time. 03:30 is not.
        elif (
            (m[3] or (h <= 6 and not m[1].startswith("0")))
            and 1 <= h <= 11
            and (
                re.search(
                    "afternoon|evening|shaam|sham|dopahar|दोपहर|शाम|మధ్యాహ్నం|సాయంత్రం", t
                )
                or (h <= 6 and not re.search("morning|subah|सुबह|ఉదయం", t))
            )
        ):
            h += 12
        clock = f"{h:02}:{int(m[2] or 0):02}"
    return day and day.isoformat(), clock


TITLE = r"(?:(?:dr|mr|mrs|ms|smt|sri|shri|[a-z])\.\s*)*"
NAME = rf"({TITLE}[^,.;।!?\d+]{{2,60}})"
# An explicit label is safe anywhere. Bare introductions need a pending name step.
LABELLED = re.compile(
    r"(?:\b(?:my name|name|mera naam|naam|naa peru|peru)(?:'s\b|(?=[\s:=-]))|(?:मेरा |अपना )?नाम(?=[\s:])|(?:నా )?పేరు(?:ను)?(?=[\s:]))"
    r"\s*[:=-]?\s*"
    r"(?:(?:ko|को)\s+)?(?:(?:badal|change|बदल)\s*(?:kar|ke|karke|कर|के)?\s+)?"
    r"(?:(?:should be|must be|will be|is|to|as)\s+)?" + NAME,
    re.IGNORECASE,
)
I_AM = re.compile(r"\b(?:i am|i'm)\s+" + NAME, re.IGNORECASE)
INTRODUCTION = re.compile(
    r"(?:\b(?:this is|it's|it is|(?:you can |please |just )?call me|myself|main|mai)\s+|(?<!\S)(?:मैं|నేను)\s+)"
    + NAME,
    re.IGNORECASE,
)
NAME_END = re.compile(
    r"\s+(?:and|phone|mobile|from|hai|है|at|budget|looking|aur|और|फोन|फ़ोन|मेरा|నా|మరియు|ఫోన్"
    r"|here|speaking|please|instead|thanks|hoon|hun|हूँ|हूं|bol|बोल"
    r"|kar do|kardo|karo|karein|kijiye|kar dijiye|rakho|rakh do|कर|करें|करो|कीजिए|रख|అని|మార్చ\S*)(?=\s|$)",
    re.IGNORECASE,
)
NOT_A_NAME = re.compile(
    r"\b(?:interested|looking|upset|angry|book|planning|buying|not|frustrated|annoyed|calling|asking)\b"
    r"|^(?:of|on|in|for|the|a|an|wrong|incorrect|galat|sahi|change|badal\w*|kya|karna|karo|kar|so|very|really|too|just|still"
    r"|coming|free|available|sure|ready|happy|sorry|done|new|busy|unable|going|trying|thinking|mad|confused|back|later"
    r"|tomorrow|now|when|if|okay?|fine|do$|dijiye|dein|दो$|दीजिए|गलत|ग़लत|बदल\S*|क्या|కాదు|తప్పు|మార్చ\S*)(?=\s|$)",
    re.IGNORECASE,
)


def introduced(raw, waiting):
    """Read a name after an explicit label without the words around it."""
    text = raw.replace("’", "'")
    patterns = [LABELLED, I_AM] + ([INTRODUCTION] if waiting == "name" else [])
    found = next((m[1] for p in patterns if (m := p.search(text))), None)
    if waiting == "name" and not found:
        # "Meera here" carries no label, but the trailing word is not a name.
        found = next(iter(re.findall(r"^(.{2,40}?) (?:here|speaking)\W*$", text)), None)
    if not found:
        return None
    name = NAME_END.split(" " + found.strip(), maxsplit=1)[0].strip(" '\"-")
    if "మార్చ" in raw and "అని" not in raw:
        name = name.removesuffix("గా")
    if len(name) < 2 or NOT_A_NAME.search(name):
        return None
    return name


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
    if m := re.search(
        r"(\d{1,3})\s*(months?|mo\b|mahin[aeo]|years?|saal|मही|साल|నెల|సంవత్స)", t
    ):
        fields["timeline"] = int(m[1]) * (
            12 if m[2].startswith(("year", "saal", "साल", "సంవత్స")) else 1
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
    if name := introduced(raw, waiting):
        fields["name"] = name
    elif waiting == "name" or (
        waiting not in ("confirm", "phone") and "phone" in fields
    ):
        candidate = re.split(PHONE, raw)[0].strip(" ,.-।")
        if "phone" in fields:
            parts = re.split(r"[,;]", candidate)
            candidate = parts[-1].strip()
        if (
            re.fullmatch(r"[^\W\d_][^\d,;:?!+]{0,55}", candidate)
            and len(candidate.split()) <= 4
            and not QUESTION.search(candidate.casefold())
            and not re.search(
                r"visit|phone|number|\bname\b|\bnaam\b|book |my |budget|price|मेरा फोन|नाम|confirm|lakeview|orchard|skyline|morning|afternoon|location|thank you|please|change|not sure|\blater\b|call me|మొబైల్|पेरు|फोन|फ़ोन|ఫోన్",
                candidate,
                re.IGNORECASE,
            )
        ):
            fields["name"] = candidate
    location = re.search(
        r"(?:preferred location|i prefer|location is|मुझे इलाका|ప్రాంతం)\s*[:=]?\s+([^,.;।\d]{2,65})",
        raw,
        re.IGNORECASE,
    )
    if location:
        fields["location"] = re.split(r"\s+and\b", location[1], flags=re.IGNORECASE)[
            0
        ].strip()
    elif waiting == "location" and len(raw) < 70:
        fields["location"] = raw
    return fields
