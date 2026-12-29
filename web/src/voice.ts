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
const retry = "No clear speech detected. Try again or type your message.";
const blocked = "Microphone blocked. Allow access or type here.";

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
    warn("Review the transcript, then send.");
  }
  function toggle() {
    if (active.current) {
      active.current.stop();
      return;
    }
    synth?.cancel();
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
      warn("Speech input isn’t available here. Type or try Chrome.");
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
      if (error) warn(error);
      else review(text);
    }
    function timeout() {
      finish();
      r.abort();
    }
    r.lang = codes[lang];
    r.interimResults = true;
    r.onresult = (e) => {
      text = Array.from(e.results, (row) => row[0]?.transcript || "")
        .join(" ")
        .trim();
    };
    r.onerror = (e) =>
      finish(
        ["not-allowed", "service-not-allowed"].includes(e.error)
          ? blocked
          : e.error === "network"
            ? "Speech service unavailable. Check your connection or type here."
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
      finish("Microphone unavailable. Please type.");
    }
  }
  function speak(text: string, language: Language) {
    if (!synth) {
      warn("Spoken replies aren’t available here.");
      return;
    }
    synth.cancel();
    const voice = new SpeechSynthesisUtterance(text);
    voice.lang = codes[language];
    const voices = synth.getVoices();
    const v =
      voices.find((x) => x.lang === voice.lang) ||
      voices.find((x) => x.lang.startsWith(voice.lang.slice(0, 2)));
    if (v) voice.voice = v;
    voice.onerror = (e) => {
      if (!["canceled", "interrupted"].includes(e.error))
        warn("Voice unavailable. The full reply is in chat.");
    };
    synth.speak(voice);
  }
  return {
    listening,
    processing,
    enabled,
    warning,
    warn,
    toggle,
    speak,
    mute: () => {
      synth?.cancel();
      enable(!enabled);
    },
  };
}
