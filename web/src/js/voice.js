// Speaking to Niva and hearing her answer. Dictation uses the browser's own speech recognition, or the
// optional recogniser on a local development server. What was heard is put on the line for review first.
import { captureLocal } from './localVoice.js';

export const CODES = { en: 'en-IN', hi: 'hi-IN', hing: 'hi-IN', te: 'te-IN' };
const WORDS = {
  en: ['Listening…', 'Transcribing…', 'Speaking…', 'Review the transcript, then send.', 'No clear speech detected. Try again or type your message.', 'Microphone blocked. Allow access or type here.', 'Speech service unavailable. Check your connection or type here.', 'Voice unavailable. The full reply is in chat.', 'Speech input isn’t available here. Type or try Chrome.', 'Microphone unavailable. Please type.', 'Speak', 'Stop listening'],
  hi: ['सुन रही हूँ…', 'आवाज़ को लिख रही हूँ…', 'जवाब पढ़ रही हूँ…', 'भेजने से पहले संदेश जाँच लें।', 'आवाज़ साफ़ नहीं आई। फिर से बोलें या लिखें।', 'माइक्रोफ़ोन की अनुमति दें या लिखें।', 'आवाज़ की सेवा उपलब्ध नहीं है। कनेक्शन जाँचें या लिखें।', 'आवाज़ उपलब्ध नहीं है। जवाब चैट में है।', 'बोलने की सुविधा के लिए Chrome आज़माएँ या लिखें।', 'माइक्रोफ़ोन उपलब्ध नहीं है। कृपया लिखें।', 'बोलें', 'सुनना बंद करें'],
  hing: ['Sun rahi hoon…', 'Aapki baat likh rahi hoon…', 'Jawab padh rahi hoon…', 'Bhejne se pehle message check karein.', 'Aawaaz clear nahi thi. Phir se bolein ya type karein.', 'Mic ki permission dein ya type karein.', 'Speech service nahi chal rahi. Connection check karein ya type karein.', 'Aawaaz available nahi hai. Jawab chat mein hai.', 'Chrome mein try karein ya type karein.', 'Mic available nahi hai. Type karein.', 'Bolein', 'Sunna band karein'],
  te: ['వింటున్నాను…', 'మాటలను రాస్తున్నాను…', 'సమాధానం చదువుతున్నాను…', 'పంపే ముందు సందేశాన్ని సరిచూడండి.', 'మాటలు స్పష్టంగా వినిపించలేదు. మళ్లీ చెప్పండి లేదా టైప్ చేయండి.', 'మైక్‌కు అనుమతి ఇవ్వండి లేదా టైప్ చేయండి.', 'వాయిస్ సేవ అందుబాటులో లేదు. కనెక్షన్ చూడండి లేదా టైప్ చేయండి.', 'వాయిస్ అందుబాటులో లేదు. సమాధానం చాట్‌లో ఉంది.', 'Chromeలో ప్రయత్నించండి లేదా టైప్ చేయండి.', 'మైక్ అందుబాటులో లేదు. టైప్ చేయండి.', 'మాట్లాడండి', 'వినడం ఆపండి'],
};
const [LISTEN, WRITE, SPEAK, REVIEW, RETRY, BLOCKED, NETWORK, NOVOICE, NOINPUT, NOMIC, TALK, STOP] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

// o: { lang(): id, heard(text), change(), local(): boolean }
export function createVoice(o) {
  const synth = window.speechSynthesis;
  let active = null, listening = false, processing = false, speaking = false, partial = '', note = '', utterance = null;
  const w = (i) => (WORDS[o.lang()] || WORDS.en)[i];
  const tell = () => { try { o.change(); } catch (e) { /* the screen's own error */ } };
  const warn = (text) => { note = text || ''; tell(); };

  function silence() { utterance = null; speaking = false; try { synth && synth.cancel(); } catch (e) { /* no voice here */ } tell(); }
  function review(text) { if (!text) { warn(w(RETRY)); return; } o.heard(text); warn(w(REVIEW)); }

  function toggle() {
    if (active) { active.stop(); return; }
    silence(); partial = ''; note = '';
    if (o.local()) {
      const controller = new AbortController();
      const session = { stop: () => controller.abort(), abort: () => controller.abort() };
      active = session; listening = true; tell();
      const timer = setTimeout(session.abort, 50000);
      captureLocal(o.lang() === 'hing' ? 'mix' : o.lang(), controller.signal, (stop) => { session.stop = stop; }, () => { processing = true; tell(); })
        .then(review)
        .catch((error) => warn(error && error.name === 'NotAllowedError' ? w(BLOCKED) : w(RETRY)))
        .finally(() => { clearTimeout(timer); if (active === session) active = null; listening = false; processing = false; tell(); });
      return;
    }
    const Engine = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Engine) { warn(w(NOINPUT)); return; }
    const r = new Engine();
    let text = '', timer = 0;
    function finish(error) {
      if (active !== r) return;
      active = null; clearTimeout(timer); listening = false; processing = false; partial = '';
      if (error) warn(error); else review(text);
    }
    r.lang = CODES[o.lang()] || 'en-IN'; r.interimResults = true;
    r.onspeechend = () => { if (active === r) { processing = true; tell(); } };
    r.onresult = (e) => { text = Array.from(e.results, (row) => (row[0] && row[0].transcript) || '').join(' ').trim(); if (active === r) { partial = text; tell(); } };
    r.onerror = (e) => finish(['not-allowed', 'service-not-allowed'].includes(e.error) ? w(BLOCKED) : e.error === 'network' ? w(NETWORK) : w(RETRY));
    r.onend = () => finish();
    active = r; listening = true; tell();
    timer = setTimeout(() => { finish(); try { r.abort(); } catch (e) { /* already over */ } }, 16000);
    try { r.start(); } catch (e) { finish(w(NOMIC)); }
  }

  // reads one answer aloud. done() is called when it ends, however it ends
  function speak(text, lang, done) {
    if (!synth || typeof SpeechSynthesisUtterance !== 'function') { warn(w(NOVOICE)); done && done(); return; }
    silence();
    const voice = new SpeechSynthesisUtterance(text); utterance = voice; voice.lang = CODES[lang] || 'en-IN';
    const voices = synth.getVoices();
    const v = voices.find((x) => x.lang === voice.lang) || voices.find((x) => x.lang.startsWith(voice.lang.slice(0, 2)));
    if (v) voice.voice = v;
    const over = () => { if (utterance === voice) { utterance = null; speaking = false; tell(); } done && done(); };
    voice.onstart = () => { if (utterance === voice) { speaking = true; tell(); } };
    voice.onend = over;
    voice.onerror = (e) => { const mine = utterance === voice; over(); if (mine && !['canceled', 'interrupted'].includes(e.error)) warn(w(NOVOICE)); };
    synth.speak(voice);
  }

  return {
    toggle, speak, silence,
    stop() { if (active) active.abort(); silence(); },
    clear() { note = ''; tell(); },
    get listening() { return listening; },
    get busy() { return listening || processing; },
    get status() { return processing ? w(WRITE) : listening ? w(LISTEN) + (partial ? ' ' + partial : '') : speaking ? w(SPEAK) : note; },
    get label() { return listening ? w(STOP) : w(TALK); },
  };
}
