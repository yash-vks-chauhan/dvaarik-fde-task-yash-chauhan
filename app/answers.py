"""Filter retrieved passages against the buyer's actual question."""

import re

from .parse import AMENITIES, CHEAPEST, SIZE


def lowest_prices(book, hits):
    if not hits:
        return []
    minimum = min(book.lower(x) for h in hits for x in h["passages"])
    for hit in hits:
        hit["passages"] = [x for x in hit["passages"] if book.lower(x) == minimum]
    return [h for h in hits if h["passages"]]


def select_facts(book, state, t, topic, matches, broad, budget):
    """Return only PDF facts for an explicitly requested unit, project and area."""
    size = SIZE.search(t)
    bhk = int(size[1]) if size else None
    if (word := re.search(r"\b(single|double|triple)[ -]bed", t)) and not size:
        bhk = {"single": 1, "double": 2, "triple": 3}[word[1]]
    if (
        not size
        and bhk is None
        and re.search(r"\w+[ -](?:bedroom|bed room|bhk)", t)
        and not re.search(
            r"\b(?:a|the|all|any|your|what|which|available|different|what are the) (?:bedroom|bed room|bhk)",
            t,
        )
    ):
        return None, []
    # A broad question ignores the prior project but leaves a pending form alone.
    target = matches[0] if len(matches) == 1 else None
    if not matches and not broad:
        target = state.get("fields", {}).get("project")
    if (
        not matches
        and topic in ("Homes", "Overview", "Location", "Amenities")
        and re.search(
            r"\b(?:at|in|for|of|about) (?!a |the |all |your |these |our |hyderabad|a$|this |each |my |[0-9]|sale|detail|these|rupees|lakhs|crores|inr|available |flats?|homes?|prices?|two |three |four |them|those |any |both |every |buying|rent|people|customers|under |residents|sunrise homes)[a-z]{3,}",
            t,
        )
    ):
        return None, []
    cheapest = topic == "Homes" and re.search(CHEAPEST, t)
    follow_up = re.search(r"what about|how about|same|and |price there|वहाँ|అక్కడ", t)
    if bhk is None and topic == "Homes" and (follow_up or cheapest):
        bhk = state.get("bhk")
    hits = book.retrieve(target, topic, bhk, budget if topic == "Homes" else None)
    if len(matches) > 1:
        hits = [h for h in hits if h["project"] in matches]
    if topic == "Amenities":
        for term, pattern in AMENITIES.items():
            if re.search(pattern, t):
                hits = [
                    h for h in hits if any(term in x.casefold() for x in h["passages"])
                ]
    if cheapest:
        if not matches and not broad and state.get("options"):
            hits = [h for h in hits if h["project"] in state["options"]]
        hits = lowest_prices(book, hits)
    return bhk, hits
