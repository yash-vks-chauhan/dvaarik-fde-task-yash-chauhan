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
    r"pathetic|\bhorribl[ey]\b|\bawful\b|rubbish|nonsense|\bstupid\b|\bworst\b(?! case)|what a joke|\b(?:so|really|very) mad\b|"
    r"\b(?:sick|tired) of (?:this|you|waiting)\b|\bhate (?:this|you|your|it|talking|dealing)\b|\bbakwa+s\b|\bghatiya\b|"
    r"बकवास|घटिया|చెత్త|పనికిరాని|దారుణ|"
    r"नाराज़?|गुस्सा|परेशान|बेकार|कोफ़्त|కోపం|విసుగు|చిరాకు|అసంతృప్తి|gussa|pareshan|naraz|bekaar"
)
NEGATIVE = re.compile(
    r"\b(?:no|not|never|don't|dont|isn't|wasn't|aren't|nahin?|nhi|mat|ledu)\b|नहीं|नही|मत |వద్దు|లేదు|కాదు"
)
# These complaints often contain a negative, for example "don't waste my time".
IGNORED = re.compile(
    r"\bwast(?:e|ing) (?:of )?(?:my|our) time\b|\bnot (?:happy|satisfied|pleased|helpful|helping)\b"
    r"|\b(?:nobody|no one|no-one)\b.{0,25}\b(?:answer|repl|respond|help|listen|call)"
    r"|\b(?:time|samay|waqt) (?:waste|barba+d)\b|(?:समय|टाइम|वक्त) (?:बर्बाद|वेस्ट|खराब)"
    r"|(?:సమయం|టైమ్|టైం) (?:వృథా|వేస్ట్)|खुश नहीं|సంతోషంగా లే"
)
QUESTION = re.compile(
    r"\?|\b(?:how|what|which|when|where|who|why)\b|\b(?:tell|show) (?:me|us|the|all|prices?)\b"
    r"|^(?:is|are|does|do|did|can|could|will|would) (?:the|there|it|this|that|i|you|we|they|any|pets?|cats?|dogs?|lakeview|orchard|skyline)\b"
    r"|\b(?:kya|kitn[aei]|kab|kahan|kaise|kaun(?:s[aei])?|batao|bataiye|dikhao)\b"
    r"|क्या|कितन|कैसे|(?<!\S)(?:कब|कहाँ|कहां|कौन|बताओ|बताइए|बताइये|दिखाओ|दिखाइए)(?!\S)"
    r"|ఎంత|ఏమిటి|ఎప్పుడు|ఎక్కడ|(?<!\S)ఏ(?!\S)|చెప్పండి|చూపండి|ఉందా"
)
CHANGE = re.compile(
    r"\b(?:change|switch|instead|move|shift|update|correct|edit|make it|prefer|badal\w*)\b"
    r"|\bcan (?:i|we) (?:do|go|see|come|pick|choose)\b|बदल|మార్చ"
)
CHOOSE = re.compile(r"\b(?:what|how) about\b|\bok(?:ay)?\b|\bpossible\b")
BOOK = re.compile(
    r"\bbook\b|\bschedule\b|\b(?:want|like|love|need) to (?:visit|see|come)\b"
    r"|\bcan (?:i|we) (?:visit|see|come)\b|\b(?:visit|dekhna) (?:karn[aei]|chaht|hai)|बुक|(?:विज़िट|विजिट) कर|చూడాలి"
)
CANCEL_VISIT = re.compile(r"\bcancel\b|\bradd\b|रद्द|कैंसिल|రద్దు|క్యాన్సిల్")
KEEP_VISIT = re.compile(
    r"\b(?:do not|don't|dont|never|not)\b.{0,12}\b(?:cancel|re-?schedule)|\bcancel (?:mat|nahi|na)\b"
    r"|(?:रद्द|कैंसिल) (?:मत|न |नहीं)|(?:రద్దు|క్యాన్సిల్) (?:చేయకండి|చేయకు|చేయొద్దు|చెయ్యొద్దు|వద్దు)"
)
MOVE_VISIT = re.compile(
    r"\bre-?schedul\w*|\bpostpone\b|\bprepone\b"
    r"|\b(?:change|move|shift)\b.{0,12}\b(?:visit|booking|appointment|slot)\b"
    r"|\b(?:visit|booking|appointment|slot)\b.{0,25}\b(?:badal\w*|shift|postpone|change)\b"
    r"|रीशेड्यूल|(?:विज़िट|विजिट|बुकिंग).{0,20}बदल|రీషెడ్యూల్|(?:సందర్శన|బుకింగ్|విజిట్).{0,20}మార్చ"
)
MY_VISIT = re.compile(
    r"\b(?:visits?|booking|appointment|slot)\b|विज़िट|विजिट|बुकिंग|సందర్శన|బుకింగ్|విజిట్"
)
PHONE_CHANGE = re.compile(
    r"phone|mobile|number|numb[ae]r|फ़?ोन|नंबर|मोबाइल|नम्बर|ఫోన్|మొబైల్|నంబ[రు]|నెంబర్"
)


def side_question(t, waiting):
    """A question or request for facts, rather than an answer to the pending step."""
    if CHANGE.search(t):
        return False
    if waiting in ("project", "location") and CHOOSE.search(t):
        return False
    return bool(QUESTION.search(t))


def visit_change(t):
    """Changes to an already confirmed visit. Negated requests change nothing."""
    if KEEP_VISIT.search(t):
        return "keep"
    if MOVE_VISIT.search(t):
        return "reschedule visit"
    return "cancel visit" if CANCEL_VISIT.search(t) else None


def handover(t, guess, accepted, factual=True):
    """Treat negation in one clause independently of escalation in another."""
    if accepted:
        return "requested"
    for clause in re.split(r"[.,!?।;]|\b(?:but|however|lekin)\b|लेकिन|కానీ", t):
        if IGNORED.search(clause):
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
        and (guess.upset and not factual)
    ):
        return "upset"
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


def change_name(text):
    """Ask again when a buyer rejects the name without giving another one."""
    return re.search(r"\b(?:name|naam)\b|नाम|పేరు", text) and re.search(
        r"\b(?:change|wrong|incorrect|badal\w*|galat|edit)\b|बदल|गलत|ग़लत|మార్చ|తప్పు",
        text,
    )


def change_phone(text):
    """A bad correction must discard the old contact before the next confirmation."""
    return (
        PHONE_CHANGE.search(text)
        or re.search(r"(?<!\d)\d{5,}(?!\d)", text)
        or re.fullmatch(r"[\d +]{4,}", text)
    )
