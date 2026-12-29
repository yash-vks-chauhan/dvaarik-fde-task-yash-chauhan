"""Normalize spoken quantities only where the unit or pending field is clear."""

import re
import unicodedata

# Keep words like "do" and names like "One" intact in ordinary conversation.
SMALL = (
    "zero शून्य సున్నా sunya",
    "one ek एक ఒక ఒకటి okati",
    "two do दो రెండు rendu",
    "three teen तीन మూడు moodu",
    "four char chaar चार నాలుగు nalugu",
    "five paanch panch पाँच पांच ఐదు aidu",
    "six chhe che छह छः ఆరు aaru",
    "seven saat सात ఏడు edu",
    "eight aath आठ ఎనిమిది enimidi",
    "nine nau नौ తొమ్మిది tommidi",
    "ten das दस పది padi",
    "eleven gyarah gyaarah ग्यारह పదకొండు padakondu",
    "twelve barah baarah बारह పన్నెండు pannendu",
    "thirteen तेरह పదమూడు",
    "fourteen चौदह పద్నాలుగు",
    "fifteen पंद्रह పదిహేను",
    "sixteen सोलह పదహారు",
    "seventeen सत्रह పదిహేడు",
    "eighteen अठारह పద్దెనిమిది",
    "nineteen उन्नीस పంతొమ్మిది",
)
TENS = (
    "twenty बीस ఇరవై bees",
    "thirty तीस ముప్పై tees",
    "forty चालीस నలభై chalis",
    "fifty पचास యాభై pachas",
    "sixty साठ అరవై అరవై saath",
    "seventy सत्तर డెబ్బై sattar",
    "eighty अस्सी ఎనభై assi",
    "ninety नब्बे తొంభై nabbe",
)
VALUES = {word: n for n, names in enumerate(SMALL) for word in names.split()}
VALUES.update(
    {word: n * 10 for n, names in enumerate(TENS, 2) for word in names.split()}
)
DIGITS = "|".join(w for w, n in VALUES.items() if n < 10)
NUMBER = "|".join(sorted(VALUES, key=len, reverse=True))
UNIT = (
    r"months?|mo\b|mahine|mahin[ao]|years?|saal|मही|साल|నెల|సంవత్స|"
    r"lakhs?|lacs?|crores?|cr\b|लाख|करोड़|లక్ష|కోటి|"
    r"b\s*h\s*k|bed|बीएच|बेड|कमरे|कमरों|బీహెచ్|బెడ్|పడక|"
    r"[ap]\.?m\.?\b|baje|बजे|గంట|ganta|o.clock|in the (?:morning|afternoon|evening)"
)
QUANTITY = re.compile(
    rf"(?<!\w)({NUMBER})(?:[ -]({DIGITS}))?(?=[\s-]+(?:{UNIT}))",
    re.IGNORECASE,
)
CLOCK_WORD = re.compile(
    rf"(?<!\w)((?:half|quarter) (?:past|to) )({NUMBER})(?!\w)", re.IGNORECASE
)
PHONE_WORDS = re.compile(
    rf"(?<!\w)(?:{DIGITS})(?:[ ,.-]+(?:{DIGITS})){{9}}(?!\w)", re.IGNORECASE
)


def normalize(raw, waiting=""):
    text = "".join(str(unicodedata.decimal(c)) if c.isdecimal() else c for c in raw)
    text = PHONE_WORDS.sub(
        lambda m: "".join(
            str(VALUES[w]) for w in re.split(r"[ ,.-]+", m[0].casefold())
        ),
        text,
    )

    def amount(m):
        n = VALUES[m[1].casefold()]
        if m[2]:
            if n < 20:
                return m[0]
            n += VALUES[m[2].casefold()]
        return str(n)

    text = QUANTITY.sub(amount, text)
    text = CLOCK_WORD.sub(lambda m: m[1] + str(VALUES[m[2].casefold()]), text)
    if waiting in ("time", "budget", "timeline") and text.casefold() in VALUES:
        text = str(VALUES[text.casefold()])
    return text
