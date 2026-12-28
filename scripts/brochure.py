"""Rebuild the fictional, self-contained Sunrise Homes brochure."""

from pathlib import Path

from reportlab.lib.colors import HexColor
from reportlab.pdfgen.canvas import Canvas

ROOT = Path(__file__).resolve().parents[1]
DATA = [
    (
        "Lakeview",
        "Kondapur",
        "2 BHK / 1,150 sq ft / INR 68-75 lakh",
        "3 BHK / 1,520 sq ft / INR 89-98 lakh",
        "Pool, lakeside garden, gym",
        "June 2028",
        "#437579",
    ),
    (
        "Orchard",
        "Tellapur",
        "2 BHK / 1,050 sq ft / INR 55-62 lakh",
        "3 BHK / 1,420 sq ft / INR 73-82 lakh",
        "Play area, orchard, jogging track",
        "December 2027",
        "#658460",
    ),
    (
        "Skyline",
        "Gachibowli",
        "3 BHK / 1,810 sq ft / INR 118-135 lakh",
        "4 BHK / 2,340 sq ft / INR 165-185 lakh",
        "Rooftop pool, gym, coworking lounge",
        "March 2029",
        "#766780",
    ),
]


def generate(target, data=DATA):
    c = Canvas(str(target), pagesize=(595, 842), invariant=True)
    c.setTitle("Sunrise Homes | Hyderabad residences")
    for page, (name, location, one, two, extras, date, ink) in enumerate(data, 1):

        def label(x, y, text, size=11, font="Helvetica", color="#182e30"):
            c.setFillColor(HexColor(color))
            c.setFont(font, size)
            c.drawString(x, y, text)

        def box(x, y, w, h, color):
            c.setFillColor(HexColor(color))
            c.rect(x, y, w, h, stroke=0, fill=1)

        box(0, 0, 595, 842, "#FAF7EF")
        label(42, 794, "SUNRISE   /   HOMES", 12, "Helvetica-Bold")
        label(416, 794, f"HYDERABAD    {page:02d} / 03", 10)
        box(42, 576, 511, 189, ink)
        c.setFillColor(HexColor("#F7C782"))
        c.circle(445, 690, 46, stroke=0, fill=1)
        for i, h in enumerate([64, 110, 85, 56]):
            x = 300 + i * 61
            box(x, 576, 58, h, "#183637")
            for j in range(h // 15):
                for col in range(4):
                    box(
                        x + 6 + col * 13,
                        580 + j * 15,
                        7,
                        8,
                        "#FDEBD0" if (col + j + page) % 5 == 0 else ink,
                    )
        label(62, 674, name, 45, "Times-Roman", "#FFFFFF")
        label(64, 638, location + "  /  Hyderabad", 14, "Helvetica", "#FFFFFF")
        label(42, 533, "Residence guide", 25, "Times-Roman")
        rows = [
            ("Project", name),
            ("Location", location + ", Hyderabad"),
            ("Home A", one),
            ("Home B", two),
            ("Amenities", extras),
            ("Possession", date),
            ("Payment", "10% on booking, 80% by stages, 10% at handover"),
            ("Visits", "Monday to Saturday, 10 AM to 6 PM IST"),
            ("Parking", "One covered space per flat"),
            ("Pets", "Pets are welcome in all apartments"),
            ("Taxes", "Prices exclude registration and taxes"),
        ]
        for i, (key, val) in enumerate(rows):
            y = 494 - i * 37
            box(42, y - 12, 511, 0.55, "#D9DAD1")
            label(42, y, key + ":", 11, "Helvetica-Bold", ink)
            label(166, y, val, 12)
        label(42, 47, "Fictional demonstration brochure  /  Dvaarik AI hiring task", 10)
        c.showPage()
    c.save()


if __name__ == "__main__":
    generate(ROOT / "output/pdf/sunrise.pdf")
