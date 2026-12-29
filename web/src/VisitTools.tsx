import { useEffect, useState } from "react";
import { CalendarPlus, Pencil, CheckCircle, Clock } from "lucide-react";
import type { Language } from "./voice";
import "./features.css";

const fields = ["project", "date", "time", "name", "phone"] as const;
export type EditField = (typeof fields)[number];
type Booking = Record<EditField, string> & { location: string };
type Picker = {
  project: string;
  date: string;
  slots: { time: string; status: "available" | "booked" | "past" }[];
  alternatives: string[];
};
type Property = {
  project: string;
  location: string;
  amenities: string;
  possession: string;
  fit: string;
  page: number;
};
export type Tools = {
  time_picker?: Picker;
  visit?: Booking;
  calendar?: string;
  properties?: Property[];
  suggestions?: string[];
};
const ui = {
  en: [
    "Project",
    "Date",
    "Time",
    "Name",
    "Phone",
    "Edit",
    "Booked",
    "Past",
    "Available",
    "Change date",
    "Add to calendar",
    "Possession",
    "Visit",
    "Other times",
    "en-IN",
    "Confirmed",
  ],
  hi: [
    "प्रोजेक्ट",
    "तारीख",
    "समय",
    "नाम",
    "फ़ोन",
    "बदलें",
    "बुक है",
    "बीत गया",
    "खाली",
    "तारीख बदलें",
    "कैलेंडर में जोड़ें",
    "कब्ज़ा",
    "साइट विज़िट",
    "अन्य समय",
    "hi-IN",
    "पुष्टि हो गई",
  ],
  mix: [
    "Project",
    "Date",
    "Time",
    "Naam",
    "Phone",
    "Badlein",
    "Booked",
    "Beet gaya",
    "Available",
    "Date badlein",
    "Calendar mein jodein",
    "Possession",
    "Visit karo",
    "Doosre times",
    "en-IN",
    "Visit confirm hai",
  ],
  te: [
    "ప్రాజెక్ట్",
    "తేదీ",
    "సమయం",
    "పేరు",
    "ఫోన్",
    "మార్చండి",
    "బుక్ అయింది",
    "గడిచింది",
    "అందుబాటులో ఉంది",
    "తేదీ మార్చండి",
    "క్యాలెండర్‌లో చేర్చండి",
    "స్వాధీనం",
    "సైట్ సందర్శన",
    "ఇతర సమయాలు",
    "te-IN",
    "ఖరారైంది",
  ],
};
function localDay(date: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(date + "T00:00:00Z"));
}
function clock(time: string) {
  const [h, m] = time.split(":");
  return (+h % 12 || 12) + ":" + m + (+h >= 12 ? " PM" : " AM");
}
function TimePicker({
  picker,
  lang,
  disabled,
  choose,
}: {
  picker: Picker;
  lang: Language;
  disabled: boolean;
  choose: (s: string, edit?: EditField) => void;
}) {
  const t = ui[lang];
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  return (
    <section className="times" aria-label={t[2]}>
      <div className="slot-title">
        <Clock aria-hidden />
        <strong>
          {picker.project} · {localDay(picker.date, t[14])} IST
        </strong>
      </div>
      <div className="slot-grid">
        {picker.slots.map((slot) => {
          const past =
            Date.parse(picker.date + "T" + slot.time + ":00+05:30") <= now;
          const status =
            slot.status === "booked"
              ? t[6]
              : past || slot.status === "past"
                ? t[7]
                : "";
          const suggested = picker.alternatives.includes(slot.time);
          return (
            <button
              key={slot.time}
              disabled={disabled || !!status}
              className={suggested ? "alternate" : ""}
              aria-label={clock(slot.time) + " · " + (status || t[8])}
              onClick={() => choose(clock(slot.time))}
            >
              {clock(slot.time)}
              {status && <small>{status}</small>}
            </button>
          );
        })}
      </div>
      <button
        className="chip"
        disabled={disabled}
        onClick={() => choose(t[9], "date")}
      >
        {t[9]}
      </button>
    </section>
  );
}
function Invite({ file, label }: { file: string; label: string }) {
  const [href, set] = useState("");
  useEffect(() => {
    const url = URL.createObjectURL(
      new Blob([file], { type: "text/calendar;charset=utf-8" }),
    );
    set(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <a className="download" href={href} download="Sunrise-visit.ics">
      <CalendarPlus aria-hidden />
      {label}
    </a>
  );
}
export function VisitTools({
  turn,
  lang,
  active,
  disabled,
  choose,
}: {
  turn: Tools;
  lang: Language;
  active: boolean;
  disabled: boolean;
  choose: (s: string, edit?: EditField) => void;
}) {
  const t = ui[lang],
    b = turn.visit;
  return (
    <>
      {active && turn.time_picker && (
        <TimePicker
          picker={turn.time_picker}
          lang={lang}
          disabled={disabled}
          choose={choose}
        />
      )}
      {b && (
        <section className="visit-card">
          {turn.calendar && (
            <strong>
              <CheckCircle aria-hidden /> {t[15]}
            </strong>
          )}
          {fields.map((f, i) => (
            <div key={f} className="visit-field">
              <small>{t[i]}</small>
              <span>
                {f === "date"
                  ? localDay(b.date, t[14])
                  : f === "time"
                    ? clock(b.time) + " IST"
                    : b[f]}
              </span>
              {active && !turn.calendar && (
                <button
                  aria-label={t[5] + " " + t[i]}
                  disabled={disabled}
                  onClick={() => choose(t[5] + " " + t[i], f)}
                >
                  <Pencil aria-hidden />
                </button>
              )}
            </div>
          ))}
          {turn.calendar && <Invite file={turn.calendar} label={t[10]} />}
        </section>
      )}
      {turn.properties && (
        <div className="properties">
          {turn.properties.map((p) => (
            <section key={p.project}>
              <strong>{p.project}</strong>
              <small>{p.location}</small>
              <div>{p.amenities}</div>
              <div>
                {t[11]} · {p.possession}
              </div>
              {p.fit && turn.properties && turn.properties.length > 1 && (
                <div className="fit">{p.fit}</div>
              )}
              {active && turn.suggestions?.length ? (
                <button
                  disabled={disabled}
                  onClick={() => choose(t[12] + " · " + p.project)}
                >
                  {t[12]} · {p.project}
                </button>
              ) : null}
            </section>
          ))}
        </div>
      )}
      {active &&
        turn.suggestions?.map((s) => (
          <button
            key={s}
            className="chip"
            disabled={disabled}
            onClick={() => choose(s)}
          >
            {s}
          </button>
        ))}
    </>
  );
}
