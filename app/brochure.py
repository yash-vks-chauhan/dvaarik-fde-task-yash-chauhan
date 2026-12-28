"""Page-level retrieval and exact fact projection from the brochure."""

import re
from pathlib import Path

from pypdf import PdfReader

PDF = Path(__file__).resolve().parents[1] / "output/pdf/sunrise.pdf"
KEYS = [
    "Project",
    "Location",
    "Home A",
    "Home B",
    "Amenities",
    "Possession",
    "Payment",
    "Visits",
    "Parking",
    "Pets",
    "Taxes",
]


class Brochure:
    def __init__(self, path=PDF):
        self.pages = {}
        for i, page in enumerate(PdfReader(path).pages, 1):
            lines = [x.strip() for x in page.extract_text().splitlines() if x.strip()]
            facts = {}
            for j, line in enumerate(lines):
                label, sep, value = line.partition(":")
                if sep and label in KEYS:
                    facts[label] = value.strip() or lines[j + 1]
            if not set(KEYS) <= facts.keys():
                raise ValueError(f"Incomplete fact table on page {i}")
            self.pages[facts["Project"]] = {**facts, "page": i}
        self.areas = {
            v["Location"].split(",")[0].casefold(): k for k, v in self.pages.items()
        }
        self.minimum = min(
            self.lower(p[h]) for p in self.pages.values() for h in ("Home A", "Home B")
        )

    @staticmethod
    def lower(value):
        return int(re.search(r"INR (\d+)", value)[1])

    def match(self, text):
        t = text.casefold()
        for name, variants in {
            "lakeview": (
                "lake view",
                "लेकव्यू",
                "लेक व्यू",
                "లేక్‌వ్యూ",
                "లేక్ వ్యూ",
                "లేక్‌వ్యూ",
                "లేక్‌వ్యు",
            ),
            "orchard": ("ऑर्चर्ड", "ऑर्चर्ड्", "ఆర్చర్డ్", "ఆర్చర్డు"),
            "skyline": ("sky line", "स्काईलाइन", "స్కైలైన్", "స్కై లైన్"),
            "kondapur": ("कोंडापुर", "కొండాపూర్"),
            "tellapur": ("तेल्लापुर", "తెల్లాపూర్"),
            "gachibowli": ("गाचीबौली", "గచ్చిబౌలి"),
        }.items():
            if any(v in t for v in variants):
                t += " " + name
        return [
            k
            for k, p in self.pages.items()
            if any(
                re.search(r"(?<![a-z])" + re.escape(x) + r"(?![a-z])", t)
                for x in (k.casefold(), p["Location"].split(",")[0].casefold())
            )
        ]

    def context(self, text, state):
        """Narrow the model's context by project before it chooses a fact or action."""
        matches = self.match(text)
        previous = state.get("fields", {}).get("project")
        if (
            not matches
            and previous in self.pages
            and not re.search(r"compare|all projects|other", text, re.IGNORECASE)
        ):
            matches = [previous]
        return {k: self.pages[k] for k in matches} if matches else self.pages

    def retrieve(self, project, topic, bhk=None, budget=None):
        """Select matching PDF pages, then only passages relevant to the question."""
        hits = []
        for k, p in self.pages.items():
            if project and k != project:
                continue
            if topic in ("Homes", "Overview"):
                values = [
                    p[h]
                    for h in ("Home A", "Home B")
                    if (not bhk or p[h].startswith(f"{bhk} BHK"))
                    and (budget is None or self.lower(p[h]) <= budget)
                ]
            else:
                values = [p[topic]] if topic in KEYS else []
            if values:
                hits.append(
                    {
                        "project": k,
                        "page": p["page"],
                        "location": p["Location"],
                        "passages": values,
                    }
                )
        return hits
