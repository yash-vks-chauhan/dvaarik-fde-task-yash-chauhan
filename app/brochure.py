"""Page-level retrieval and exact fact projection from the brochure."""

from pathlib import Path
import re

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
        return [
            k
            for k, p in self.pages.items()
            if any(
                x in t for x in (k.casefold(), p["Location"].split(",")[0].casefold())
            )
        ]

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
