"""Check proposed actions against the buyer's words before changing a record."""

import re

YES = re.compile(
    r"(?:yes(?: please)?|confirm(?: visit| karo| it)?|book it|ok|sure|haan|ha|hanji|हाँ|हां|पुष्टि करें|నిర్ధారించండి|అవును|avunu)[. !।]*"
)
NO = re.compile(
    r"(?:no(?: thanks)?|nope|stop|nah[iy]n?|नहीं|नही|కాదు|వద్దు|vaddu)[., !।]*"
)
CANCEL = re.compile(
    r"\b(?:cancel|stop (?:this|the) (?:request|booking)|never mind|nevermind|forget it|rehne do|radd karo)\b"
    r"|रद्द|कैंसिल|रहने दो|రద్దు|క్యాన్సిల్"
)
VISIT = re.compile(
    r"\b(?:visits?|tour|schedule|appointment|site dekh\w*|book (?:a |my |the )?(?:slot|site|lakeview|skyline|orchard))\b"
    r"|विजि|विज़ि|साइट|देखना|సైట్|సందర్శ|చూడా|chudali"
)
DECLINE_VISIT = re.compile(
    r"\b(?:do not|don't|dont|never|won't|no|not interested in|not looking to|not ready to)\b[^.!?]{0,40}\b(?:book\w*|visits?|tour|schedule|appointment)\b"
    r"|\b(?:book\w*|visit|tour|appointment)\b.{0,30}\b(?:mat|nahin?|nhi)\b"
    r"|\b(?:mat|nahin?|nhi)\b.{0,30}\b(?:visit|book)\b"
    r"|(?:साइट|विज़?िट|बुक|अपॉइंटमेंट).{0,30}(?:मत|नहीं|नही)|मत बुक"
    r"|(?:సైట్|బుక్|సందర్శన).{0,30}(?:వద్దు|చేయకు|చేయకండి|చెయ్యొద్దు|చేయొద్దు|వొద్దు|అక్కర్లేదు)"
)
LEAD = re.compile(
    r"save (?:my |a )?(?:lead|details|preferences)|my requirements|contact me|call me|callback|interested in buying"
    r"|(?:details|preferences|requirement|lead).{0,16}save|mujhe call|mujhse contact|खरीदना|संपर्क करें|कॉल करें|सेव कर|दर्ज कर"
    r"|సంప్రదించ|సేవ్ చేయ|కాల్ చేయ|save chey"
)
HUMAN = re.compile(
    r"\b(?:humans?|(?:real |sales |actual )?person|(?:sales |real |live |support )?(?:agent|executive|representative|manager|advisor|adviser)|sales team|someone|somebody|insaan|insan|aadmi|team se)\b"
    r"|इंसान|प्रतिनिधि|टीम से|एजेंट|व्यक्ति|मैनेजर|मनुष्य|మనిషి|ప్రతినిధి|వ్యక్తి|ఏజెంట్|మేనేజర్|టీమ్ తో|బృందం"
)
UPSET = re.compile(
    r"upset|angry|fed up|frustrat\w*|terrible|useless|annoy\w*|furious|disappointed|unhappy|irritated|ridiculous|"
    r"नाराज़?|गुस्सा|परेशान|बेकार|कोफ़्त|కోపం|విసుగు|చిరాకు|అసంతృప్తి|gussa|pareshan|naraz|bekaar"
)
NEGATIVE = re.compile(
    r"\b(?:no|not|never|don't|dont|isn't|wasn't|aren't|nahin?|nhi|mat|ledu)\b|नहीं|नही|मत |వద్దు|లేదు|కాదు"
)
PHONE_CHANGE = re.compile(
    r"phone|mobile|number|numb[ae]r|फ़?ोन|नंबर|मोबाइल|नम्बर|ఫోన్|మొబైల్|నంబ[రు]|నెంబర్"
)


def handover(t, guess, accepted):
    """Treat negation in one clause independently of escalation in another."""
    if accepted:
        return "requested"
    for clause in re.split(r"[.,!?।;]|\b(?:but|however|lekin)\b|लेकिन|కానీ", t):
        if re.search(r"\bnot (?:happy|satisfied|pleased)\b|खुश नहीं|సంతోషంగా లే", clause):
            return "upset"
        if NEGATIVE.search(clause):
            continue
        if UPSET.search(clause):
            return "upset"
        if HUMAN.search(clause) and not re.search(
            r"\bare you (?:an? )?(?:agent|human)", clause
        ):
            return "requested"
    # A provider can recognize indirect complaints or a request to be transferred.
    # A prediction alone must never escalate a property question.
    if (
        guess
        and guess.action == "handover_to_human"
        and not NEGATIVE.search(t)
        and re.search(
            r"\b(?:transfer|connect me|put me through|speak (?:to|with)|talk (?:to|with)|complaint|awful|outrageous)\b",
            t,
        )
    ):
        return "upset" if guess.upset else "requested"
    return None


def change_phone(text):
    """A bad correction must discard the old contact before the next confirmation."""
    return (
        PHONE_CHANGE.search(text)
        or re.search(r"(?<!\d)\d{5,}(?!\d)", text)
        or re.fullmatch(r"[\d +]{4,}", text)
    )
