import { useEffect, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import type { Language } from "./voice";
import "./calendar.css";

export type DatePicker = { earliest: string; time?: string | null };
type Props = {
  language: Language;
  picker?: DatePicker;
  disabled: boolean;
  onPick: (iso: string, label: string) => void;
};

// Tabs opened before the calendar release have no date_picker field yet.
const previousPrompts = new Set([
  "Which date works for you? We’re open Monday to Saturday.",
  "किस तारीख को आएँगे? हम सोमवार से शनिवार तक खुले हैं।",
  "Kaunsi date? Hum Monday se Saturday tak khule hain.",
  "ఏ తేదీ మీకు అనుకూలం? సోమవారం నుండి శనివారం వరకు రావచ్చు.",
]);
export function asksForDate(turn: {
  reply: string;
  mine?: boolean;
  date_picker?: DatePicker;
}) {
  return !turn.mine && (!!turn.date_picker || previousPrompts.has(turn.reply));
}

const copy = {
  en: [
    "en-IN",
    "Choose a visit date",
    "Previous month",
    "Next month",
    "Sundays closed",
  ],
  hi: [
    "hi-IN",
    "विज़िट की तारीख चुनें",
    "पिछला महीना",
    "अगला महीना",
    "रविवार को बंद",
  ],
  mix: [
    "en-IN",
    "Visit ki date chunein",
    "Pichhla mahina",
    "Agla mahina",
    "Sunday ko band",
  ],
  te: ["te-IN", "సందర్శన తేదీని ఎంచుకోండి", "మునుపటి నెల", "తదుపరి నెల", "ఆదివారం సెలవు"],
};

const ist = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const isoDay = (d: Date) => d.toISOString().slice(0, 10);
function bounds(picker?: DatePicker) {
  const parts = Object.fromEntries(
    ist.formatToParts(new Date()).map((p) => [p.type, p.value]),
  );
  const today = [parts.year, parts.month, parts.day].join("-");
  const first = new Date(today + "T00:00:00Z");
  const slot = picker?.time;
  const cutoff = slot && slot >= "10:00" && slot <= "18:00" ? slot : "18:00";
  if (parts.hour + ":" + parts.minute >= cutoff)
    first.setUTCDate(first.getUTCDate() + 1);
  if (first.getUTCDay() === 0) first.setUTCDate(first.getUTCDate() + 1);
  const local = isoDay(first);
  return {
    today,
    earliest: picker && picker.earliest > local ? picker.earliest : local,
  };
}

export function VisitCalendar({ language, picker, disabled, onPick }: Props) {
  const [locale, label, previous, next, closed] = copy[language];
  const [range, setRange] = useState(() => bounds(picker));
  useEffect(() => {
    const refresh = () => setRange(bounds(picker));
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [picker]);
  const first = new Date(range.earliest + "T00:00:00Z");
  const minMonth = first.getUTCFullYear() * 12 + first.getUTCMonth();
  const [selected, setMonth] = useState(minMonth);
  const month = Math.max(minMonth, selected);
  const date = (day: number) =>
    new Date(Date.UTC(Math.floor(month / 12), month % 12, day));
  const format = (opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...opts });
  const days = format({ weekday: "short" });
  const long = format({ dateStyle: "full" });
  const caption = format({ year: "numeric", month: "long" }).format(date(1));
  const offset = (date(1).getUTCDay() + 6) % 7;
  const length = new Date(
    Date.UTC(Math.floor(month / 12), (month % 12) + 1, 0),
  ).getUTCDate();
  return (
    <section
      aria-label={label}
      className="visit-calendar"
      lang={language === "mix" ? "hi-Latn" : language}
    >
      <div className="visit-nav">
        <button
          type="button"
          aria-label={previous}
          disabled={disabled || month === minMonth}
          onClick={() => setMonth(month - 1)}
        >
          <ChevronLeft aria-hidden />
        </button>
        <strong aria-live="polite">{caption}</strong>
        <button
          type="button"
          aria-label={next}
          disabled={disabled || month >= 9999 * 12 + 11}
          onClick={() => setMonth(month + 1)}
        >
          <ChevronRight aria-hidden />
        </button>
      </div>
      <div className="visit-month">
        {Array.from({ length: 7 }, (_, n) => (
          <span key={n} aria-hidden>
            {days.format(date(1 - offset + n))}
          </span>
        ))}
        {Array.from({ length }, (_, i) => {
          const day = date(i + 1),
            iso = isoDay(day),
            full = long.format(day);
          const sunday = day.getUTCDay() === 0;
          return (
            <button
              type="button"
              key={iso}
              aria-label={full}
              aria-current={range.today === iso ? "date" : undefined}
              style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
              disabled={disabled || sunday || iso < range.earliest}
              onClick={() => {
                const now = bounds(picker);
                if (iso < now.earliest) {
                  setRange(now);
                  return;
                }
                onPick(iso, full);
              }}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      <small>
        <CalendarDays aria-hidden />
        {closed} · IST
      </small>
    </section>
  );
}
