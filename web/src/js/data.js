// What Sunrise Homes sells, as the brochure lists it (the first home of each project), and the lines
// the landing page's sample answers use, in four languages. The chat itself answers from the server.
// Sunrise Homes is a fictional builder made up for this demo. Nothing here is a real offer.

export const LANGS = [
  { id: 'en', label: 'English', short: 'EN', tag: 'en' },
  { id: 'hi', label: 'हिन्दी', short: 'हिं', tag: 'hi' },
  { id: 'hing', label: 'Hinglish', short: 'Hing', tag: 'hi-Latn' },
  { id: 'te', label: 'తెలుగు', short: 'తె', tag: 'te' },
];

export const PROJECTS = {
  lakeview: {
    id: 'lakeview', min: 68, max: 75, size: 1150, type: '2 BHK', scene: 1, parking: true,
    name: { en: 'Lakeview', hi: 'लेकव्यू', hing: 'Lakeview', te: 'లేక్‌వ్యూ' },
    area: { en: 'Kondapur', hi: 'कोंडापुर', hing: 'Kondapur', te: 'కొండాపూర్' },
    amenities: {
      en: ['Pool', 'Lakeside garden', 'Gym'], hi: ['पूल', 'झील किनारे बगीचा', 'जिम'],
      hing: ['Pool', 'Lakeside garden', 'Gym'], te: ['పూల్', 'సరస్సు పక్కన తోట', 'జిమ్'],
    },
    possession: { y: 2028, m: 5 },
  },
  orchard: {
    id: 'orchard', min: 55, max: 62, size: 1050, type: '2 BHK', scene: 2, parking: true,
    name: { en: 'Orchard', hi: 'ऑर्चर्ड', hing: 'Orchard', te: 'ఆర్చర్డ్' },
    area: { en: 'Tellapur', hi: 'तेल्लापुर', hing: 'Tellapur', te: 'తెల్లాపూర్' },
    amenities: {
      en: ['Play area', 'Orchard', 'Jogging track'], hi: ['खेलने की जगह', 'फलों का बाग', 'जॉगिंग ट्रैक'],
      hing: ['Play area', 'Orchard', 'Jogging track'], te: ['ఆట స్థలం', 'పండ్ల తోట', 'జాగింగ్ ట్రాక్'],
    },
    possession: { y: 2027, m: 11 },
  },
  skyline: {
    id: 'skyline', min: 118, max: 135, size: 1810, type: '3 BHK', scene: 3, parking: true,
    name: { en: 'Skyline', hi: 'स्काईलाइन', hing: 'Skyline', te: 'స్కైలైన్' },
    area: { en: 'Gachibowli', hi: 'गच्चीबौली', hing: 'Gachibowli', te: 'గచ్చిబౌలి' },
    amenities: {
      en: ['Rooftop pool', 'Gym', 'Coworking lounge'], hi: ['रूफ़टॉप पूल', 'जिम', 'कोवर्किंग लाउंज'],
      hing: ['Rooftop pool', 'Gym', 'Coworking lounge'], te: ['రూఫ్‌టాప్ పూల్', 'జిమ్', 'కోవర్కింగ్ లాంజ్'],
    },
    possession: { y: 2029, m: 2 },
  },
};
export const ORDER = ['lakeview', 'orchard', 'skyline'];

export const SLOTS = ['10:30', '11:00', '11:30', '12:00', '15:00', '16:00'];

const MONTHS = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  hi: ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'],
  te: ['జనవరి', 'ఫిబ్రవరి', 'మార్చి', 'ఏప్రిల్', 'మే', 'జూన్', 'జూలై', 'ఆగస్టు', 'సెప్టెంబర్', 'అక్టోబర్', 'నవంబర్', 'డిసెంబర్'],
};
MONTHS.hing = MONTHS.en;
const DAYS = {
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  hi: ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'],
  te: ['ఆదివారం', 'సోమవారం', 'మంగళవారం', 'బుధవారం', 'గురువారం', 'శుక్రవారం', 'శనివారం'],
};
DAYS.hing = DAYS.en;

export const fmt = {
  month(lang, m, y) { return `${MONTHS[lang][m]} ${y}`; },
  // a date key is 'YYYY-MM-DD', read as a plain calendar day
  parts(key) { const [y, m, d] = key.split('-').map(Number); return { y, m: m - 1, d, wd: new Date(Date.UTC(y, m - 1, d)).getUTCDay() }; },
  day(lang, key) { const p = fmt.parts(key); return `${DAYS[lang][p.wd]}, ${p.d} ${MONTHS[lang][p.m]} ${p.y}`; },
  dayShort(lang, key) { const p = fmt.parts(key); const cut = lang === 'en' || lang === 'hing' ? 3 : 99; return { wd: DAYS[lang][p.wd].replace(/వారం$|वार$/, '').slice(0, cut), d: p.d, mon: MONTHS[lang][p.m].slice(0, cut) }; },
  time(t) { const [h, m] = t.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; },
  num(n) { return n.toLocaleString('en-IN'); },
  range(lang, a, b) { return { en: `₹${a} to ${b} lakh`, hi: `₹${a} से ${b} लाख`, hing: `₹${a} se ${b} lakh`, te: `₹${a} నుండి ${b} లక్షలు` }[lang]; },
  from(lang, a) { return { en: `from ₹${a} lakh`, hi: `₹${a} लाख से शुरू`, hing: `₹${a} lakh se shuru`, te: `₹${a} లక్షల నుండి` }[lang]; },
  lakh(lang, a) { return { en: `₹${a} lakh`, hi: `₹${a} लाख`, hing: `₹${a} lakh`, te: `₹${a} లక్షలు` }[lang]; },
  sqft(lang, n) { return { en: `${fmt.num(n)} sq ft`, hi: `${fmt.num(n)} वर्ग फुट`, hing: `${fmt.num(n)} sq ft`, te: `${fmt.num(n)} చ.అ.` }[lang]; },
  list(lang, items) { if (items.length < 2) return items.join(''); const and = { en: ' and ', hi: ' और ', hing: ' aur ', te: ', ' }[lang]; return items.slice(0, -1).join(', ') + and + items[items.length - 1]; },
};

// Niva's lines. {name} style holes are filled by the engine.
export const SAY = {
  hello: {
    en: 'Hello, I’m Niva, your personal home advisor at Sunrise Homes. Ask me about prices, compare our projects, work out a budget or book a site visit.',
    hi: 'नमस्ते, मैं निवा हूँ, सनराइज़ होम्स में आपकी पर्सनल होम एडवाइज़र। आप कीमत पूछ सकते हैं, प्रोजेक्ट की तुलना कर सकते हैं, बजट देख सकते हैं या साइट विज़िट बुक कर सकते हैं।',
    hing: 'Namaste, main Niva hoon, Sunrise Homes mein aapki personal home advisor. Aap price pooch sakte hain, projects compare kar sakte hain, budget dekh sakte hain ya site visit book kar sakte hain.',
    te: 'నమస్తే, నేను నివా, సన్‌రైజ్ హోమ్స్‌లో మీ పర్సనల్ హోమ్ అడ్వైజర్‌ని. ధరలు అడగండి, ప్రాజెక్టులను పోల్చండి, బడ్జెట్ చూసుకోండి లేదా సైట్ విజిట్ బుక్ చేయండి.',
  },
  helloAgain: {
    en: 'Hello again. What would you like to know?', hi: 'नमस्ते। आप क्या जानना चाहेंगे?',
    hing: 'Namaste. Aap kya jaanna chahenge?', te: 'నమస్తే. మీకు ఏం తెలుసుకోవాలి?',
  },
  price: {
    en: 'A {type} at {name}, {area} is {range} for {size}. Possession is {when}.',
    hi: '{name}, {area} में {type} {range} का है, {size}। पज़ेशन {when} में है।',
    hing: '{name}, {area} mein {type} {range} ka hai, {size}. Possession {when} mein hai.',
    te: '{name}, {area}లో {type} ధర {range}, {size}. పొసెషన్ {when}.',
  },
  priceSky: {
    en: '{name}, {area} starts {from}. That is all I have on {name} in this demo. The Sunrise team can share the rest on a visit.',
    hi: '{name}, {area} {from}। इस डेमो में {name} की इतनी ही जानकारी है। बाकी जानकारी सनराइज़ टीम विज़िट पर देगी।',
    hing: '{name}, {area} {from}. Is demo mein {name} ki itni hi jaankari hai. Baaki details Sunrise team visit par degi.',
    te: '{name}, {area} ధర {from}. ఈ డెమోలో {name} గురించి ఇంతే సమాచారం ఉంది. మిగతా వివరాలు సన్‌రైజ్ టీమ్ విజిట్‌లో చెబుతారు.',
  },
  priceAll: {
    en: 'Here are the three Sunrise projects and what they cost.', hi: 'ये हैं सनराइज़ के तीनों प्रोजेक्ट और उनकी कीमत।',
    hing: 'Yeh hain Sunrise ke teeno projects aur unki price.', te: 'ఇవి సన్‌రైజ్ మూడు ప్రాజెక్టులు, వాటి ధరలు.',
  },
  about: {
    en: 'Here is {name} in {area}.', hi: 'यह है {area} में {name}।', hing: 'Yeh hai {area} mein {name}.', te: 'ఇది {area}లోని {name}.',
  },
  compare: {
    en: 'Here are {a} and {b} side by side. {b} starts ₹{gap} lakh lower and is ready {months} months sooner. {a} is {sq} sq ft larger.',
    hi: '{a} और {b} साथ-साथ देखिए। {b} ₹{gap} लाख कम से शुरू होता है और {months} महीने पहले तैयार होगा। {a} {sq} वर्ग फुट बड़ा है।',
    hing: '{a} aur {b} side by side dekhiye. {b} ₹{gap} lakh kam se shuru hota hai aur {months} mahine pehle ready hoga. {a} {sq} sq ft bada hai.',
    te: '{a}, {b} పక్కపక్కనే చూడండి. {b} ధర ₹{gap} లక్షలు తక్కువ నుండి మొదలవుతుంది, {months} నెలలు ముందే సిద్ధమవుతుంది. {a} {sq} చ.అ. పెద్దది.',
  },
  compareAll: {
    en: 'Here are all three projects side by side.', hi: 'तीनों प्रोजेक्ट साथ-साथ देखिए।',
    hing: 'Teeno projects side by side dekhiye.', te: 'మూడు ప్రాజెక్టులను పక్కపక్కనే చూడండి.',
  },
  budgetAsk: {
    en: 'Tell me your budget, or move the slider, and I’ll show what it covers.', hi: 'अपना बजट बताइए या स्लाइडर खिसकाइए, मैं दिखाती हूँ उसमें क्या मिलता है।',
    hing: 'Apna budget bataiye ya slider move kijiye, main dikhati hoon usmein kya milta hai.', te: 'మీ బడ్జెట్ చెప్పండి లేదా స్లైడర్ జరపండి, అందులో ఏమి వస్తాయో చూపిస్తాను.',
  },
  budget: {
    en: 'Here is what {b} covers at Sunrise Homes.', hi: '{b} में सनराइज़ होम्स में यह मिलता है।',
    hing: '{b} mein Sunrise Homes mein yeh milta hai.', te: '{b}లో సన్‌రైజ్ హోమ్స్‌లో ఇవి వస్తాయి.',
  },
  possession: {
    en: 'Possession at {name} is {when}.', hi: '{name} में पज़ेशन {when} में है।',
    hing: '{name} mein possession {when} mein hai.', te: '{name} పొసెషన్ {when}.',
  },
  possessionAll: {
    en: 'Orchard is ready first, in {o}. Lakeview follows in {l}. I don’t have a date for Skyline in this demo.',
    hi: 'ऑर्चर्ड पहले तैयार होगा, {o} में। लेकव्यू {l} में। स्काईलाइन की तारीख इस डेमो में नहीं है।',
    hing: 'Orchard pehle ready hoga, {o} mein. Lakeview {l} mein. Skyline ki date is demo mein nahi hai.',
    te: 'ఆర్చర్డ్ ముందు సిద్ధమవుతుంది, {o}. లేక్‌వ్యూ {l}. స్కైలైన్ తేదీ ఈ డెమోలో లేదు.',
  },
  amenities: {
    en: '{name} has {list}.', hi: '{name} में {list} हैं।', hing: '{name} mein {list} hain.', te: '{name}లో {list} ఉన్నాయి.',
  },
  parkingYes: {
    en: 'Yes. At Orchard every flat comes with one covered parking space.', hi: 'हाँ। ऑर्चर्ड में हर फ़्लैट के साथ एक कवर्ड पार्किंग मिलती है।',
    hing: 'Haan. Orchard mein har flat ke saath ek covered parking milti hai.', te: 'అవును. ఆర్చర్డ్‌లో ప్రతి ఫ్లాట్‌కు ఒక కవర్డ్ పార్కింగ్ ఉంటుంది.',
  },
  unknown: {
    en: 'I don’t have that detail for {name} in this demo. I can ask someone from the Sunrise team to call you about it.',
    hi: 'इस डेमो में {name} की यह जानकारी मेरे पास नहीं है। मैं सनराइज़ टीम से किसी को आपको कॉल करने के लिए कह सकती हूँ।',
    hing: 'Is demo mein {name} ki yeh detail mere paas nahi hai. Main Sunrise team se kisi ko aapko call karne ke liye keh sakti hoon.',
    te: 'ఈ డెమోలో {name} గురించి ఆ వివరం నా దగ్గర లేదు. సన్‌రైజ్ టీమ్ నుండి ఎవరైనా మీకు కాల్ చేసేలా చెప్పగలను.',
  },
  size: {
    en: 'A {type} at {name} is {size}.', hi: '{name} में {type} {size} का है।', hing: '{name} mein {type} {size} ka hai.', te: '{name}లో {type} విస్తీర్ణం {size}.',
  },
  where: {
    en: 'Lakeview is in Kondapur, Orchard is in Tellapur and Skyline is in Gachibowli. All three are in Hyderabad.',
    hi: 'लेकव्यू कोंडापुर में है, ऑर्चर्ड तेल्लापुर में और स्काईलाइन गच्चीबौली में। तीनों हैदराबाद में हैं।',
    hing: 'Lakeview Kondapur mein hai, Orchard Tellapur mein aur Skyline Gachibowli mein. Teeno Hyderabad mein hain.',
    te: 'లేక్‌వ్యూ కొండాపూర్‌లో, ఆర్చర్డ్ తెల్లాపూర్‌లో, స్కైలైన్ గచ్చిబౌలిలో ఉన్నాయి. మూడూ హైదరాబాద్‌లోనే.',
  },
  hours: {
    en: 'Site visits run Monday to Saturday. We are closed on Sundays.', hi: 'साइट विज़िट सोमवार से शनिवार तक होती हैं। रविवार को हम बंद रहते हैं।',
    hing: 'Site visits Monday se Saturday tak hoti hain. Sunday ko hum band rehte hain.', te: 'సైట్ విజిట్లు సోమవారం నుండి శనివారం వరకు ఉంటాయి. ఆదివారం సెలవు.',
  },
  human: {
    en: 'Of course. Leave a name and number and someone from the Sunrise team will call you back.',
    hi: 'ज़रूर। नाम और नंबर छोड़ दीजिए, सनराइज़ टीम से कोई आपको कॉल करेगा।',
    hing: 'Zaroor. Naam aur number chhod dijiye, Sunrise team se koi aapko call karega.',
    te: 'తప్పకుండా. పేరు, నంబర్ ఇవ్వండి, సన్‌రైజ్ టీమ్ నుండి ఒకరు మీకు కాల్ చేస్తారు.',
  },
  brochure: {
    en: 'This demo has no brochure file to send. I can give you the same details here, or book a visit so you can collect one.',
    hi: 'इस डेमो में भेजने के लिए ब्रोशर फ़ाइल नहीं है। वही जानकारी मैं यहीं दे सकती हूँ, या विज़िट बुक कर सकती हूँ।',
    hing: 'Is demo mein bhejne ke liye brochure file nahi hai. Wahi details main yahin de sakti hoon, ya visit book kar sakti hoon.',
    te: 'ఈ డెమోలో పంపడానికి బ్రోచర్ ఫైల్ లేదు. అవే వివరాలు ఇక్కడే చెప్పగలను, లేదా విజిట్ బుక్ చేయగలను.',
  },
  language: {
    en: 'I speak English, Hindi, Hinglish and Telugu. Write in any of them and I’ll follow.',
    hi: 'मैं अंग्रेज़ी, हिन्दी, हिंग्लिश और तेलुगु बोलती हूँ। किसी में भी लिखिए, मैं उसी में जवाब दूँगी।',
    hing: 'Main English, Hindi, Hinglish aur Telugu bolti hoon. Kisi mein bhi likhiye, main usi mein jawab doongi.',
    te: 'నేను ఇంగ్లీష్, హిందీ, హింగ్లిష్, తెలుగు మాట్లాడతాను. ఏ భాషలో రాసినా అదే భాషలో జవాబిస్తాను.',
  },
  thanks: {
    en: 'You’re welcome. I’m here whenever you have another question.', hi: 'आपका स्वागत है। कोई और सवाल हो तो मैं यहीं हूँ।',
    hing: 'Aapka swagat hai. Koi aur sawaal ho to main yahin hoon.', te: 'సంతోషం. ఇంకేమైనా అడగాలంటే నేను ఇక్కడే ఉన్నాను.',
  },
  fallback: {
    en: 'I can help with prices, comparing projects, budgets and site visits at Sunrise Homes. For anything else, I can ask someone from the team to call you.',
    hi: 'मैं सनराइज़ होम्स की कीमत, तुलना, बजट और साइट विज़िट में मदद कर सकती हूँ। बाकी किसी बात के लिए मैं टीम से किसी को कॉल करने के लिए कह सकती हूँ।',
    hing: 'Main Sunrise Homes ki price, comparison, budget aur site visit mein madad kar sakti hoon. Baaki kisi baat ke liye main team se kisi ko call karne ke liye keh sakti hoon.',
    te: 'సన్‌రైజ్ హోమ్స్ ధరలు, పోలిక, బడ్జెట్, సైట్ విజిట్ విషయాల్లో నేను సహాయం చేయగలను. మిగతా వాటికి టీమ్ నుండి ఒకరు మీకు కాల్ చేసేలా చెప్పగలను.',
  },
  callbackDone: {
    en: 'Done. The Sunrise team has your request and will call {phone}.', hi: 'हो गया। सनराइज़ टीम को आपका अनुरोध मिल गया है, वे {phone} पर कॉल करेंगे।',
    hing: 'Ho gaya. Sunrise team ko aapki request mil gayi hai, woh {phone} par call karenge.', te: 'అయింది. మీ అభ్యర్థన సన్‌రైజ్ టీమ్‌కు చేరింది, వారు {phone}కు కాల్ చేస్తారు.',
  },
  // booking a visit
  visitWhich: {
    en: 'Happy to book a site visit. Which project would you like to see?', hi: 'साइट विज़िट बुक कर देती हूँ। आप कौन सा प्रोजेक्ट देखना चाहेंगे?',
    hing: 'Site visit book kar deti hoon. Aap kaun sa project dekhna chahenge?', te: 'సైట్ విజిట్ బుక్ చేస్తాను. మీరు ఏ ప్రాజెక్ట్ చూడాలనుకుంటున్నారు?',
  },
  visitWhen: {
    en: 'When would you like to visit {name}? {day} at {time} is free.', hi: '{name} कब देखना चाहेंगे? {day} को {time} खाली है।',
    hing: '{name} kab dekhna chahenge? {day} ko {time} free hai.', te: '{name} ఎప్పుడు చూడాలనుకుంటున్నారు? {day} {time} ఖాళీగా ఉంది.',
  },
  visitWho: {
    en: '{day} at {time} it is. Who should we expect?', hi: '{day}, {time} तय। हम किसका इंतज़ार करें?',
    hing: '{day}, {time} pakka. Hum kiska intezaar karein?', te: '{day}, {time} సరే. ఎవరు వస్తున్నారు?',
  },
  visitCheck: {
    en: 'Please check the details before I book it.', hi: 'बुक करने से पहले एक बार जानकारी देख लीजिए।',
    hing: 'Book karne se pehle ek baar details dekh lijiye.', te: 'బుక్ చేసే ముందు వివరాలు ఒకసారి చూడండి.',
  },
  visitDone: {
    en: 'Your visit to {name} is booked. The Sunrise team will be expecting you.', hi: '{name} की आपकी विज़िट बुक हो गई। सनराइज़ टीम आपका इंतज़ार करेगी।',
    hing: '{name} ki aapki visit book ho gayi. Sunrise team aapka intezaar karegi.', te: 'మీ {name} విజిట్ బుక్ అయింది. సన్‌రైజ్ టీమ్ మీ కోసం ఎదురుచూస్తుంది.',
  },
  visitCancelled: {
    en: 'No problem, I have not booked anything.', hi: 'कोई बात नहीं, मैंने कुछ बुक नहीं किया।',
    hing: 'Koi baat nahi, maine kuch book nahi kiya.', te: 'పర్వాలేదు, నేను ఏమీ బుక్ చేయలేదు.',
  },
  slotTaken: {
    en: '{time} on {day} is already booked. {alt} is free.', hi: '{day} को {time} पहले से बुक है। {alt} खाली है।',
    hing: '{day} ko {time} pehle se book hai. {alt} free hai.', te: '{day} {time} ఇప్పటికే బుక్ అయింది. {alt} ఖాళీగా ఉంది.',
  },
};

// short labels for buttons, chips and cards
export const UI = {
  placeholder: { en: 'Ask about a home', hi: 'घर के बारे में पूछिए', hing: 'Ghar ke baare mein poochiye', te: 'ఇంటి గురించి అడగండి' },
  send: { en: 'Send', hi: 'भेजें', hing: 'Bhejein', te: 'పంపండి' },
  tagline: { en: 'Your personal home advisor at Sunrise Homes', hi: 'सनराइज़ होम्स में आपकी पर्सनल होम एडवाइज़र', hing: 'Sunrise Homes mein aapki personal home advisor', te: 'సన్‌రైజ్ హోమ్స్‌లో మీ పర్సనల్ హోమ్ అడ్వైజర్' },
  newChat: { en: 'New chat', hi: 'नई बातचीत', hing: 'Nayi chat', te: 'కొత్త చాట్' },
  back: { en: 'Sunrise Homes', hi: 'सनराइज़ होम्स', hing: 'Sunrise Homes', te: 'సన్‌రైజ్ హోమ్స్' },
  demo: { en: 'Fictional demo. Please use made-up contact details.', hi: 'यह काल्पनिक डेमो है। कृपया बनावटी संपर्क जानकारी भरें।', hing: 'Yeh fictional demo hai. Please made-up contact details bharein.', te: 'ఇది కల్పిత డెమో. దయచేసి కల్పిత వివరాలే ఇవ్వండి.' },
  qPrices: { en: 'What do the homes cost?', hi: 'घरों की कीमत क्या है?', hing: 'Gharon ki price kya hai?', te: 'ఇళ్ల ధరలు ఎంత?' },
  qCompare: { en: 'Compare Lakeview and Orchard', hi: 'लेकव्यू और ऑर्चर्ड की तुलना करें', hing: 'Lakeview aur Orchard compare karo', te: 'లేక్‌వ్యూ, ఆర్చర్డ్ పోల్చండి' },
  qBudget: { en: 'What fits ₹65 lakh?', hi: '₹65 लाख में क्या मिलेगा?', hing: '₹65 lakh mein kya milega?', te: '₹65 లక్షల్లో ఏమి వస్తుంది?' },
  qVisit: { en: 'Book a site visit', hi: 'साइट विज़िट बुक करें', hing: 'Site visit book karo', te: 'సైట్ విజిట్ బుక్ చేయండి' },
  qPossession: { en: 'When is possession?', hi: 'पज़ेशन कब मिलेगा?', hing: 'Possession kab hai?', te: 'పొసెషన్ ఎప్పుడు?' },
  qParking: { en: 'Is there parking at Orchard?', hi: 'ऑर्चर्ड में पार्किंग मिलेगी?', hing: 'Orchard mein parking milegi?', te: 'ఆర్చర్డ్‌లో పార్కింగ్ ఉందా?' },
  qAmenities: { en: 'What are the amenities?', hi: 'क्या-क्या सुविधाएँ हैं?', hing: 'Amenities kya hain?', te: 'సౌకర్యాలు ఏమిటి?' },
  qPerson: { en: 'Talk to a person', hi: 'किसी व्यक्ति से बात करनी है', hing: 'Kisi person se baat karni hai', te: 'మనిషితో మాట్లాడాలి' },
  visitThis: { en: 'Book a visit to {name}', hi: '{name} की विज़िट बुक करें', hing: '{name} ki visit book karo', te: '{name} విజిట్ బుక్ చేయండి' },
  askAbout: { en: 'Tell me about {name}', hi: '{name} के बारे में बताइए', hing: '{name} ke baare mein batao', te: '{name} గురించి చెప్పండి' },
  price: { en: 'Price', hi: 'कीमत', hing: 'Price', te: 'ధర' },
  size: { en: 'Size', hi: 'साइज़', hing: 'Size', te: 'విస్తీర్ణం' },
  home: { en: 'Home', hi: 'घर', hing: 'Home', te: 'ఇల్లు' },
  amenities: { en: 'Amenities', hi: 'सुविधाएँ', hing: 'Amenities', te: 'సౌకర్యాలు' },
  parking: { en: 'Parking', hi: 'पार्किंग', hing: 'Parking', te: 'పార్కింగ్' },
  parkingOne: { en: 'One covered space per flat', hi: 'हर फ़्लैट के साथ एक कवर्ड पार्किंग', hing: 'Har flat ke saath ek covered parking', te: 'ప్రతి ఫ్లాట్‌కు ఒక కవర్డ్ పార్కింగ్' },
  possession: { en: 'Possession', hi: 'पज़ेशन', hing: 'Possession', te: 'పొసెషన్' },
  ask: { en: 'Ask the team', hi: 'टीम से पूछें', hing: 'Team se poochein', te: 'టీమ్‌ను అడగండి' },
  yourBudget: { en: 'Your budget', hi: 'आपका बजट', hing: 'Aapka budget', te: 'మీ బడ్జెట్' },
  fits: { en: 'Within budget', hi: 'बजट में', hing: 'Budget mein', te: 'బడ్జెట్‌లో ఉంది' },
  fitsSome: { en: 'Some homes within budget', hi: 'कुछ घर बजट में', hing: 'Kuch ghar budget mein', te: 'కొన్ని ఇళ్లు బడ్జెట్‌లో' },
  above: { en: 'Starts ₹{n} lakh above', hi: '₹{n} लाख ऊपर से शुरू', hing: '₹{n} lakh upar se shuru', te: '₹{n} లక్షలు ఎక్కువ నుండి' },
  pickDay: { en: 'Pick a day', hi: 'दिन चुनिए', hing: 'Din chuniye', te: 'రోజు ఎంచుకోండి' },
  pickTime: { en: 'Pick a time', hi: 'समय चुनिए', hing: 'Time chuniye', te: 'సమయం ఎంచుకోండి' },
  closed: { en: 'Closed', hi: 'बंद', hing: 'Band', te: 'సెలవు' },
  booked: { en: 'Booked', hi: 'बुक है', hing: 'Booked', te: 'బుక్ అయింది' },
  next: { en: 'Continue', hi: 'आगे बढ़ें', hing: 'Aage badhein', te: 'కొనసాగించండి' },
  name: { en: 'Your name', hi: 'आपका नाम', hing: 'Aapka naam', te: 'మీ పేరు' },
  phone: { en: 'Phone number', hi: 'फ़ोन नंबर', hing: 'Phone number', te: 'ఫోన్ నంబర్' },
  namePh: { en: 'Priya Menon', hi: 'प्रिया मेनन', hing: 'Priya Menon', te: 'ప్రియా మేనన్' },
  phonePh: { en: '90000 00023', hi: '90000 00023', hing: '90000 00023', te: '90000 00023' },
  needName: { en: 'Please add a name.', hi: 'कृपया नाम लिखिए।', hing: 'Please naam likhiye.', te: 'దయచేసి పేరు రాయండి.' },
  needPhone: { en: 'Please add a phone number with at least 8 digits.', hi: 'कृपया कम से कम 8 अंकों का फ़ोन नंबर लिखिए।', hing: 'Please kam se kam 8 digits ka phone number likhiye.', te: 'దయచేసి కనీసం 8 అంకెల ఫోన్ నంబర్ రాయండి.' },
  review: { en: 'Review visit', hi: 'विज़िट देखें', hing: 'Visit review karein', te: 'విజిట్ సరిచూడండి' },
  confirm: { en: 'Book this visit', hi: 'यह विज़िट बुक करें', hing: 'Yeh visit book karein', te: 'ఈ విజిట్ బుక్ చేయండి' },
  change: { en: 'Change', hi: 'बदलें', hing: 'Change karein', te: 'మార్చండి' },
  cancel: { en: 'Not now', hi: 'अभी नहीं', hing: 'Abhi nahi', te: 'ఇప్పుడు వద్దు' },
  project: { en: 'Project', hi: 'प्रोजेक्ट', hing: 'Project', te: 'ప్రాజెక్ట్' },
  when: { en: 'When', hi: 'कब', hing: 'Kab', te: 'ఎప్పుడు' },
  visitor: { en: 'Visitor', hi: 'विज़िटर', hing: 'Visitor', te: 'సందర్శకులు' },
  callMe: { en: 'Ask for a call back', hi: 'कॉल बैक माँगें', hing: 'Call back maangein', te: 'కాల్ బ్యాక్ అడగండి' },
  callAsked: { en: 'Call back requested', hi: 'कॉल बैक का अनुरोध भेजा गया', hing: 'Call back request bhej di', te: 'కాల్ బ్యాక్ అభ్యర్థన పంపబడింది' },
  visitBooked: { en: 'Visit booked', hi: 'विज़िट बुक हो गई', hing: 'Visit book ho gayi', te: 'విజిట్ బుక్ అయింది' },
  ref: { en: 'Reference', hi: 'रेफ़रेंस', hing: 'Reference', te: 'రిఫరెన్స్' },
  seeDesk: { en: 'See it at the front desk', hi: 'फ़्रंट डेस्क पर देखें', hing: 'Front desk par dekhein', te: 'ఫ్రంట్ డెస్క్‌లో చూడండి' },
  listen: { en: 'Read aloud', hi: 'पढ़कर सुनाएँ', hing: 'Padhkar sunao', te: 'చదివి వినిపించు' },
  stop: { en: 'Stop', hi: 'रोकें', hing: 'Stop', te: 'ఆపు' },
  typing: { en: 'Niva is writing', hi: 'निवा लिख रही है', hing: 'Niva likh rahi hai', te: 'నివా రాస్తోంది' },
  starter: { en: 'Try asking', hi: 'यह पूछकर देखिए', hing: 'Yeh pooch kar dekhiye', te: 'ఇవి అడిగి చూడండి' },
  lit: { en: 'Lit as Hyderabad is now', hi: 'हैदराबाद की अभी की रोशनी में', hing: 'Hyderabad ki abhi ki roshni mein', te: 'హైదరాబాద్‌లో ఇప్పటి వెలుతురులో' },
};

export function t(table, key, lang, vars) {
  const row = table[key]; let s = (row && (row[lang] || row.en)) || key;
  if (vars) for (const k in vars) s = s.split(`{${k}}`).join(vars[k]);
  return s;
}
