"""Controlled replies keep unverified free-form model output away from buyers."""

LANGS = ["en", "hi", "mix", "te"]
LINES = """
hello|Welcome! Which home would you like to explore?|नमस्ते! आप कौन सा प्रोजेक्ट देखना चाहते हैं?|Namaste! Aap kaunsa project dekhna chahenge?|నమస్కారం! మీరు ఏ ప్రాజెక్ట్ చూడాలనుకుంటున్నారు?
unknown|The brochure doesn’t list that information. Would you like to speak to a person?|ब्रोशर में यह जानकारी नहीं है। क्या आप हमारी टीम से बात करना चाहेंगे?|Brochure mein ye detail nahi hai. Team se baat karna chahenge?|బ్రోషర్‌లో ఆ వివరాలు లేవు. మా బృందంతో మాట్లాడాలనుకుంటున్నారా?
matches|Here’s what the brochure lists.|ब्रोशर में ये विकल्प हैं।|Brochure mein ye options hain.|బ్రోషర్‌లో ఈ వివరాలు ఉన్నాయి.
ask|Would you like to visit?|क्या आप साइट देखना चाहेंगे?|Site visit karna chahenge?|సైట్ చూడాలనుకుంటున్నారా?
project|Which project would you like to visit?|कौन सा प्रोजेक्ट देखना चाहेंगे?|Kaunsa project dekhna chahenge?|ఏ ప్రాజెక్ట్ చూడాలనుకుంటున్నారు?
date|Which date works for you? We’re open Monday to Saturday.|किस तारीख को आएँगे? हम सोमवार से शनिवार तक खुले हैं।|Kaunsi date? Hum Monday se Saturday tak khule hain.|ఏ తేదీ మీకు అనుకూలం? సోమవారం నుండి శనివారం వరకు రావచ్చు.
time|What time between 10 AM and 6 PM IST? Please include AM or PM.|सुबह 10 से शाम 6 बजे के बीच कितने बजे? AM या PM लिखें।|10 AM se 6 PM IST ke beech kya time theek rahega? AM ya PM likhein.|ఉదయం 10 నుండి సాయంత్రం 6 వరకు ఏ సమయం? AM లేదా PM రాయండి.
name|What’s your name?|आपका नाम क्या है?|Aapka naam kya hai?|మీ పేరు ఏమిటి?
phone|What’s your 10-digit phone number? Use fictional details for this demo.|आपका 10 अंकों का फ़ोन नंबर क्या है? डेमो में काल्पनिक नंबर दें।|10 digit ka demo phone number bataiye.|డెమో కోసం ఊహాత్మక 10 అంకెల ఫోన్ నంబర్ ఇవ్వండి.
budget|What’s your budget in lakh rupees?|आपका बजट कितने लाख रुपये है?|Budget kitne lakh hai?|మీ బడ్జెట్ ఎన్ని లక్షలు?
location|Which location do you prefer?|किस इलाके में घर चाहिए?|Kaunsi location pasand hai?|ఏ ప్రాంతం ఇష్టం?
timeline|How many months until you plan to buy?|कितने महीनों में खरीदना चाहते हैं?|Kitne months mein lena hai?|ఎన్ని నెలల్లో కొనాలనుకుంటున్నారు?
review|Please check your visit details. Confirm or tell me what to change.|विवरण जाँच लें। पुष्टि करें या बदलाव बताएँ।|Details check karke confirm karein ya change batayein.|వివరాలు చూసి నిర్ధారించండి లేదా మార్పు చెప్పండి.
booked|Your site visit is confirmed.|आपकी साइट विज़िट तय हो गई है।|Aapki site visit confirm ho gayi hai.|మీ సైట్ సందర్శన ఖరారైంది.
saved|I’ve saved your home preferences for our team.|आपकी पसंद हमारी टीम के लिए दर्ज कर ली गई है।|Aapki preferences team ke liye save kar li hain.|మీ వివరాలను మా బృందం కోసం సేవ్ చేశాను.
closed|Visits are Monday–Saturday, 10 AM–6 PM IST. Please choose another slot.|सोमवार से शनिवार सुबह 10 से शाम 6 बजे तक आएँ। दूसरा समय चुनें।|Visits Monday–Saturday, 10 AM–6 PM IST hain. Dusra slot chuniye.|సోమవారం నుండి శనివారం వరకు ఉదయం 10 నుండి సాయంత్రం 6 లోపు మరో సమయం ఎంచుకోండి.
occupied|That slot has just been taken. Please choose another time.|यह समय बुक हो चुका है। दूसरा समय चुनें।|Ye slot book ho gaya hai. Dusra time chuniye.|ఆ సమయం బుక్ అయింది. మరో సమయం ఎంచుకోండి.
past|Please choose a future date and time.|आने वाली तारीख और समय चुनें।|Aage ki date aur time chuniye.|రాబోయే తేదీ, సమయం ఎంచుకోండి.
human|I’ve passed your request to our team for a person to review.|आपका अनुरोध हमारी टीम को भेज दिया है।|Maine aapki request team ko de di hai.|మీ అభ్యర్థనను మా బృందానికి పంపాను.
sorry|I’m sorry this has been frustrating.|आपको हुई परेशानी के लिए खेद है।|Sorry, aapko pareshani hui.|మీకు అసౌకర్యం కలిగినందుకు క్షమించండి.
cancel|I’ve stopped this request. No new visit was booked.|अनुरोध रोक दिया। कोई नई बुकिंग नहीं हुई।|Request rok di. Koi nayi booking nahi hui.|అభ్యర్థన ఆపేశాను. కొత్త బుకింగ్ జరగలేదు.
confirm|Confirm visit|पुष्टि करें|Confirm karo|నిర్ధారించండి
stop|Cancel|रद्द करें|Cancel karo|రద్దు చేయండి
"""
COPY = {
    key: values
    for key, *values in (row.split("|") for row in LINES.strip().splitlines())
}


def say(key, lang):
    return COPY[key][LANGS.index(lang)]
