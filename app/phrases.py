"""Controlled replies keep unverified free-form model output away from buyers."""

LANGS = ["en", "hi", "mix", "te"]
LINES = """
parking|Is parking included?|पार्किंग मिलेगी?|Parking included hai?|పార్కింగ్ ఉందా?
book|Book a visit|साइट विज़िट बुक करें|Visit book karo|సైట్ సందర్శన
payment|What’s the payment plan?|भुगतान की योजना क्या है?|Payment plan kya hai?|చెల్లింపు విధానం ఏమిటి?
possession|When is possession?|कब्ज़ा कब मिलेगा?|Possession kab hai?|పొసెషన్ ఎప్పుడు?
amenities|Show amenities|सुविधाएँ दिखाएँ|Amenities dikhao|సౌకర్యాలు చూపండి
compare|Compare all projects|सभी प्रोजेक्ट की तुलना करें|Sab projects compare karo|అన్ని ప్రాజెక్టులను పోల్చండి
no_match|I couldn’t find a listed home that fits those preferences. Would you like to compare all projects?|इन शर्तों में कोई घर नहीं मिला। सभी प्रोजेक्ट की तुलना करें?|In preferences mein koi ghar nahi mila. Sab projects compare karein?|మీ అవసరాలకు సరిపోయే ఇల్లు కనిపించలేదు. అన్ని ప్రాజెక్టులను పోల్చాలా?
partial|Prices start within ₹{amount} lakh. Some options cost more.|शुरुआती कीमत ₹{amount} लाख के अंदर है। कुछ विकल्प महंगे हैं।|Starting price ₹{amount} lakh ke andar hai. Kuch options mehnge hain.|ప్రారంభ ధర ₹{amount} లక్షల లోపే ఉంది. కొన్ని ఇళ్ల ధరలు ఎక్కువ.
within|The full listed range fits your ₹{amount} lakh budget.|पूरी कीमत सीमा आपके ₹{amount} लाख के बजट में है।|Poori price range aapke ₹{amount} lakh ke budget mein hai.|మొత్తం ధరల శ్రేణి మీ ₹{amount} లక్షల బడ్జెట్‌లో ఉంది.
no_slots|No suggested times left for this day. Choose another date or type a different time.|इस दिन के सुझाए समय उपलब्ध नहीं हैं। दूसरी तारीख चुनें या अलग समय लिखें।|Is din ke suggested slots nahi bache. Doosri date chunein ya alag time likhein.|ఈ రోజు సూచించిన సమయాలు అందుబాటులో లేవు. మరో తేదీ ఎంచుకోండి లేదా వేరే సమయం రాయండి.
alternatives|Nearby times are {times} IST.|इनमें से कोई समय चुन सकते हैं – {times} IST।|Ye times bhi available hain – {times} IST.|ఈ సమయాలు అందుబాటులో ఉన్నాయి – {times} IST.
hello|Welcome! Which home would you like to explore?|नमस्ते! आप कौन सा प्रोजेक्ट देखना चाहते हैं?|Namaste! Aap kaunsa project dekhna chahenge?|నమస్కారం! మీరు ఏ ప్రాజెక్ట్ చూడాలనుకుంటున్నారు?
unknown|The brochure doesn’t list that information. Would you like to speak to a person?|ब्रोशर में यह जानकारी नहीं है। क्या आप हमारी टीम से बात करना चाहेंगे?|Brochure mein ye detail nahi hai. Team se baat karna chahenge?|బ్రోషర్‌లో ఆ వివరాలు లేవు. మా బృందంతో మాట్లాడాలనుకుంటున్నారా?
matches|Here’s what I found in the brochure.|ब्रोशर में ये विकल्प मिले।|Brochure mein ye options mile.|బ్రోషర్‌లో ఈ వివరాలు దొరికాయి.
ask|Would you like to plan a visit?|क्या आप साइट देखने आना चाहेंगे?|Kya aap site dekhna chahenge?|మీరు వచ్చి ఇల్లు చూడాలనుకుంటున్నారా?
project|Which project would you like to visit?|कौन सा प्रोजेक्ट देखना चाहेंगे?|Kaunsa project dekhna chahenge?|ఏ ప్రాజెక్ట్ చూడాలనుకుంటున్నారు?
date|Which date works for you? We’re open Monday to Saturday.|किस तारीख को आएँगे? हम सोमवार से शनिवार तक खुले हैं।|Kaunsi date? Hum Monday se Saturday tak khule hain.|ఏ తేదీ మీకు అనుకూలం? సోమవారం నుండి శనివారం వరకు రావచ్చు.
time|Pick a time below or type one between 10 AM and 6 PM IST.|नीचे समय चुनें या सुबह 10 से शाम 6 बजे के बीच का समय लिखें।|Neeche time chunein ya 10 AM se 6 PM IST ke beech ka time likhein.|కింద సమయాన్ని ఎంచుకోండి లేదా ఉదయం 10 నుంచి సాయంత్రం 6 లోపు మీకు అనుకూలమైన సమయం రాయండి.
name|What’s your name?|आपका नाम क्या है?|Aapka naam kya hai?|మీ పేరు ఏమిటి?
phone|What’s your 10-digit phone number? Use fictional details for this demo.|आपका 10 अंकों का फ़ोन नंबर क्या है? डेमो में काल्पनिक नंबर दें।|10 digit ka demo phone number bataiye.|డెమో కోసం ఊహాత్మక 10 అంకెల ఫోన్ నంబర్ ఇవ్వండి.
budget|What’s your budget in lakh rupees?|आपका बजट कितने लाख रुपये है?|Budget kitne lakh hai?|మీ బడ్జెట్ ఎన్ని లక్షలు?
location|Which location do you prefer?|किस इलाके में घर चाहिए?|Kaunsi location pasand hai?|ఏ ప్రాంతం ఇష్టం?
timeline|How many months until you plan to buy?|कितने महीनों में खरीदना चाहते हैं?|Kitne months mein lena hai?|ఎన్ని నెలల్లో కొనాలనుకుంటున్నారు?
review|Does everything look right? You can change any detail before confirming.|सब ठीक है? पुष्टि करने से पहले आप कोई भी जानकारी बदल सकते हैं।|Sab sahi lag raha hai? Confirm karne se pehle kuch bhi badal sakte hain.|అన్నీ సరిగ్గా ఉన్నాయా? ఖరారు చేసే ముందు వివరాలను మార్చుకోవచ్చు.
booked|Your site visit is confirmed.|आपकी साइट विज़िट तय हो गई है।|Aapki site visit confirm ho gayi hai.|మీ సైట్ సందర్శన ఖరారైంది.
saved|I’ve saved your preferences for the sales team.|मैंने आपकी पसंद सेल्स टीम के लिए दर्ज कर ली है।|Maine aapki preferences sales team ke liye save kar li hain.|మీ అభిరుచులను మా సేల్స్ బృందం కోసం నమోదు చేశాను.
closed|Visits are Monday–Saturday, 10 AM–6 PM IST. Please choose another slot.|सोमवार से शनिवार सुबह 10 से शाम 6 बजे तक आएँ। दूसरा समय चुनें।|Visits Monday–Saturday, 10 AM–6 PM IST hain. Dusra slot chuniye.|సోమవారం నుండి శనివారం వరకు ఉదయం 10 నుండి సాయంత్రం 6 లోపు మరో సమయం ఎంచుకోండి.
occupied|That slot has just been taken. Please choose another time.|यह समय बुक हो चुका है। दूसरा समय चुनें।|Ye slot book ho gaya hai. Dusra time chuniye.|ఆ సమయం బుక్ అయింది. మరో సమయం ఎంచుకోండి.
past|Please choose a future date and time.|आने वाली तारीख और समय चुनें।|Aage ki date aur time chuniye.|రాబోయే తేదీ, సమయం ఎంచుకోండి.
human|I’ve passed your request to our team for a person to review.|आपका अनुरोध हमारी टीम को भेज दिया है।|Maine aapki request team ko de di hai.|మీ అభ్యర్థనను మా బృందానికి పంపాను.
not_listed|The brochure doesn’t list that information.|ब्रोशर में यह जानकारी नहीं है।|Brochure mein ye detail nahi hai.|బ్రోషర్‌లో ఆ వివరాలు లేవు.
above|Prices start above your ₹{amount} lakh budget.|शुरुआती कीमत आपके ₹{amount} लाख के बजट से ज़्यादा है।|Starting price aapke ₹{amount} lakh ke budget se zyada hai.|ప్రారంభ ధర మీ ₹{amount} లక్షల బడ్జెట్ కంటే ఎక్కువ.
callback|What’s your name, so they can call you back?|वे आपको कॉल कर सकें, इसके लिए आपका नाम क्या है?|Wo aapko call kar sakein, iske liye aapka naam kya hai?|వారు మీకు కాల్ చేయడానికి, మీ పేరు ఏమిటి?
callback_saved|Thanks. Our team has your number and can call you back.|धन्यवाद। हमारी टीम के पास आपका नंबर है और वे आपको कॉल कर सकते हैं।|Thanks. Team ke paas aapka number hai aur wo aapko call kar sakte hain.|ధన్యవాదాలు. మా బృందం దగ్గర మీ నంబర్ ఉంది, వారు మీకు కాల్ చేయగలరు.
callback_skip|No problem. Our team still has your request.|कोई बात नहीं। आपका अनुरोध हमारी टीम के पास है।|Koi baat nahi. Aapki request team ke paas hai.|పర్వాలేదు. మీ అభ్యర్థన మా బృందం దగ్గర ఉంది.
cancel_booked|Your visit is still booked. I’ve asked our team to cancel it.|आपकी विज़िट अभी भी बुक है। मैंने हमारी टीम से इसे रद्द करने का अनुरोध किया है।|Aapki visit abhi bhi booked hai. Maine team ko ise cancel karne ki request di hai.|మీ సందర్శన ఇంకా బుక్ అయి ఉంది. దాన్ని రద్దు చేయమని మా బృందాన్ని కోరాను.
move_booked|Your visit is still booked for the original time. I’ve asked our team to reschedule it.|आपकी विज़िट अभी भी पहले वाले समय पर बुक है। मैंने हमारी टीम से समय बदलने का अनुरोध किया है।|Aapki visit abhi bhi pehle wale time par booked hai. Maine team ko reschedule ki request di hai.|మీ సందర్శన ఇంకా పాత సమయానికే బుక్ అయి ఉంది. సమయం మార్చమని మా బృందాన్ని కోరాను.
no_booking|I can’t see a confirmed visit in this chat. Would you like our team to help?|इस चैट में कोई पक्की विज़िट नहीं दिख रही। क्या हमारी टीम आपकी मदद करे?|Is chat mein koi confirmed visit nahi dikh rahi. Kya team aapki madad kare?|ఈ చాట్‌లో ఖరారైన సందర్శన కనిపించలేదు. మా బృందం సహాయం కావాలా?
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
