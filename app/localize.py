"""Translate only exact brochure phrases. Changed PDF facts remain visible verbatim."""

import re

from .phrases import LANGS

# A language glossary, never a source for new answers.
TERMS = """
sq ft|वर्ग फुट|sq ft|చదరపు అడుగులు
lakh|लाख|lakh|లక్షలు
Monday to Saturday|सोमवार से शनिवार|Monday se Saturday|సోమవారం నుండి శనివారం
10 AM to 6 PM IST|सुबह 10 से शाम 6 बजे IST|10 AM se 6 PM IST|ఉదయం 10 నుండి సాయంత్రం 6 వరకు IST
One covered space per flat|हर फ्लैट के लिए एक ढकी हुई पार्किंग|Har flat ke saath ek covered parking|ప్రతి ఫ్లాట్‌కు ఒక కవర్డ్ పార్కింగ్
Pets are welcome in all apartments|सभी फ्लैट में पालतू जानवर रखने की अनुमति है|Sabhi flats mein pets allowed hain|అన్ని ఫ్లాట్లలో పెంపుడు జంతువులకు అనుమతి ఉంది
Prices exclude registration and taxes|रजिस्ट्रेशन और टैक्स कीमत में शामिल नहीं हैं|Registration aur taxes alag hain|రిజిస్ట్రేషన్, పన్నులు ధరలో లేవు
on booking|बुकिंग पर|booking par|బుకింగ్ సమయంలో
by stages|किस्तों में|stages mein|దశల వారీగా
at handover|कब्ज़ा मिलने पर|handover par|ఇల్లు అప్పగించేటప్పుడు
Rooftop pool|छत पर पूल|Rooftop pool|పైకప్పుపై పూల్
Pool|पूल|Pool|స్విమ్మింగ్ పూల్
gym|जिम|gym|జిమ్
coworking lounge|साझा कार्यस्थल|coworking lounge|కోవర్కింగ్ లాంజ్
lakeside garden|झील किनारे बगीचा|lake ke paas garden|సరస్సు పక్కన తోట
Play area|खेलने की जगह|Play area|ఆట స్థలం
orchard|फलों का बगीचा|phalon ka bagicha|పండ్ల తోట
jogging track|जॉगिंग ट्रैक|jogging track|జాగింగ్ ట్రాక్
March|मार्च|March|మార్చి
June|जून|June|జూన్
December|दिसंबर|December|డిసెంబర్
"""
INDEX = {
    english: variants
    for english, *variants in (line.split("|") for line in TERMS.strip().splitlines())
}
PATTERN = re.compile(
    "|".join(re.escape(term) for term in sorted(INDEX, key=len, reverse=True))
)


def passage(value, lang):
    if lang == "en":
        return value
    column = LANGS.index(lang) - 1
    return PATTERN.sub(lambda m: INDEX[m[0]][column], value).replace("INR ", "₹")
