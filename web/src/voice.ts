import { captureLocal } from "./localVoice";
import { useRef, useState, useEffect } from "react";
export type Language = "en" | "hi" | "mix" | "te";
export const codes = { en: "en-IN", hi: "hi-IN", mix: "hi-IN", te: "te-IN" };
export const languages = {
  en: "English",
  hi: "हिन्दी",
  mix: "Hinglish",
  te: "తెలుగు",
};
type Recognition = {
  onspeechend?: () => void;
  lang: string;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: (e: {
    results: ArrayLike<ArrayLike<{ transcript: string }>>;
  }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
};
declare global {
  interface Window {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  }
}
const messages = {
  en: [
    "Listening…",
    "Transcribing…",
    "Working on your reply…",
    "Speaking…",
    "Review the transcript, then send.",
    "No clear speech detected. Try again or type your message.",
    "Microphone blocked. Allow access or type here.",
    "Speech service unavailable. Check your connection or type here.",
    "Voice unavailable. The full reply is in chat.",
    "Speech input isn’t available here. Type or try Chrome.",
    "Microphone unavailable. Please type.",
  ],
  hi: [
    "सुन रहा हूँ…",
    "आवाज़ को लिख रहा हूँ…",
    "जवाब तैयार हो रहा है…",
    "जवाब पढ़ रहा हूँ…",
    "भेजने से पहले संदेश जाँच लें।",
    "आवाज़ साफ़ नहीं आई। फिर से बोलें या लिखें।",
    "माइक्रोफ़ोन की अनुमति दें या लिखें।",
    "आवाज़ की सेवा उपलब्ध नहीं है। कनेक्शन जाँचें या लिखें।",
    "आवाज़ उपलब्ध नहीं है। जवाब चैट में है।",
    "बोलने की सुविधा के लिए Chrome आज़माएँ या लिखें।",
    "माइक्रोफ़ोन उपलब्ध नहीं है। कृपया लिखें।",
  ],
  mix: [
    "Sun raha hoon…",
    "Aapki baat likh raha hoon…",
    "Jawab taiyaar ho raha hai…",
    "Jawab padh raha hoon…",
    "Bhejne se pehle message check karein.",
    "Aawaaz clear nahi thi. Phir se bolein ya type karein.",
    "Mic ki permission dein ya type karein.",
    "Speech service nahi chal rahi. Connection check karein ya type karein.",
    "Aawaaz available nahi hai. Jawab chat mein hai.",
    "Chrome mein try karein ya type karein.",
    "Mic available nahi hai. Type karein.",
  ],
  te: [
    "వింటున్నాను…",
    "మాటలను రాస్తున్నాను…",
    "సమాధానం సిద్ధం చేస్తున్నాను…",
    "సమాధానం చదువుతున్నాను…",
    "పంపే ముందు సందేశాన్ని సరిచూడండి.",
    "మాటలు స్పష్టంగా వినిపించలేదు. మళ్లీ చెప్పండి లేదా టైప్ చేయండి.",
    "మైక్‌కు అనుమతి ఇవ్వండి లేదా టైప్ చేయండి.",
    "వాయిస్ సేవ అందుబాటులో లేదు. కనెక్షన్ చూడండి లేదా టైప్ చేయండి.",
    "వాయిస్ అందుబాటులో లేదు. సమాధానం చాట్‌లో ఉంది.",
    "Chromeలో ప్రయత్నించండి లేదా టైప్ చేయండి.",
    "మైక్ అందుబాటులో లేదు. టైప్ చేయండి.",
  ],
};

export function useVoice(
  lang: Language,
  setText: (s: string) => void,
  local = false,
) {
  const [listening, setListening] = useState(false),
    [enabled, enable] = useState(false);
  const [warning, warn] = useState(""),
    [processing, setProcessing] = useState(false);
  const active = useRef<{ stop: () => void; abort: () => void } | null>(null);
  const synth = window.speechSynthesis;
  const [speaking, setSpeaking] = useState(false);
  const [partial, preview] = useState("");
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  const words = messages[lang],
    retry = words[5],
    blocked = words[6];
  function silence() {
    utterance.current = null;
    setSpeaking(false);
    synth?.cancel();
  }
  useEffect(
    () => () => {
      active.current?.abort();
      synth?.cancel();
    },
    [],
  );
  function review(text: string) {
    if (!text) {
      warn(retry);
      return;
    }
    setText(text);
    warn(words[4]);
  }
  function toggle() {
    if (active.current) {
      active.current.stop();
      return;
    }
    silence();
    preview("");
    warn("");
    if (local) {
      const controller = new AbortController();
      const session = {
        stop: () => controller.abort(),
        abort: () => controller.abort(),
      };
      active.current = session;
      setListening(true);
      enable(true);
      const timer = window.setTimeout(session.abort, 50000);
      captureLocal(
        lang,
        controller.signal,
        (stop) => {
          session.stop = stop;
        },
        () => setProcessing(true),
      )
        .then(review)
        .catch((error) =>
          warn(error?.name === "NotAllowedError" ? blocked : retry),
        )
        .finally(() => {
          window.clearTimeout(timer);
          if (active.current === session) active.current = null;
          setListening(false);
          setProcessing(false);
        });
      return;
    }
    const Engine = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Engine) {
      warn(words[9]);
      return;
    }
    const r = new Engine();
    let text = "";
    let timer: number;
    function finish(error?: string) {
      if (active.current !== r) return;
      active.current = null;
      window.clearTimeout(timer);
      setListening(false);
      preview("");
      setProcessing(false);
      if (error) warn(error);
      else review(text);
    }
    function timeout() {
      finish();
      r.abort();
    }
    r.lang = codes[lang];
    r.interimResults = true;
    r.onspeechend = () => {
      if (active.current === r) setProcessing(true);
    };
    r.onresult = (e) => {
      text = Array.from(e.results, (row) => row[0]?.transcript || "")
        .join(" ")
        .trim();
      if (active.current === r) preview(text);
    };
    r.onerror = (e) =>
      finish(
        ["not-allowed", "service-not-allowed"].includes(e.error)
          ? blocked
          : e.error === "network"
            ? words[7]
            : retry,
      );
    r.onend = () => finish();
    active.current = r;
    setListening(true);
    enable(true);
    timer = window.setTimeout(timeout, 16000);
    try {
      r.start();
    } catch {
      finish(words[10]);
    }
  }
  function speak(text: string, language: Language) {
    if (!synth) {
      warn(words[8]);
      return;
    }
    silence();
    const voice = new SpeechSynthesisUtterance(text);
    utterance.current = voice;
    voice.onstart = () => {
      if (utterance.current === voice) setSpeaking(true);
    };
    voice.onend = () => {
      if (utterance.current === voice) {
        utterance.current = null;
        setSpeaking(false);
      }
    };
    voice.lang = codes[language];
    const voices = synth.getVoices();
    const v =
      voices.find((x) => x.lang === voice.lang) ||
      voices.find((x) => x.lang.startsWith(voice.lang.slice(0, 2)));
    if (v) voice.voice = v;
    voice.onerror = (e) => {
      if (utterance.current !== voice) return;
      setSpeaking(false);
      utterance.current = null;
      if (!["canceled", "interrupted"].includes(e.error))
        warn(messages[language][8]);
    };
    synth.speak(voice);
  }
  return {
    silence,
    speaking,
    status: processing
      ? words[1]
      : listening
        ? words[0] + (partial ? " " + partial : "")
        : speaking
          ? words[3]
          : "",
    thinking: words[2],
    unavailable: words[8],
    listening,
    processing,
    enabled,
    warning,
    warn,
    toggle,
    speak,
    mute: () => {
      silence();
      enable(!enabled);
    },
  };
}
