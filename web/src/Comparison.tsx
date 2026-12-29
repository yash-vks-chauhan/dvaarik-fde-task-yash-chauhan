import { useState } from "react";
import { ChartNoAxesColumn, Ruler } from "lucide-react";
import type { Language } from "./voice";
import "./comparison.css";

type Home = {
  project: string;
  area: string;
  bhk: number;
  sqft: number;
  min_lakh: number;
  max_lakh: number;
};

export type ComparisonData = { rows: Home[]; follow_up: string };

const labels = {
  en: ["Compare homes", "Price", "Size", "lakh", "sq ft", "Full text"],
  hi: ["घरों की तुलना", "कीमत", "क्षेत्रफल", "लाख", "वर्ग फुट", "पूरा जवाब"],
  mix: ["Ghar compare karein", "Price", "Size", "lakh", "sq ft", "Poora jawab"],
  te: ["ఇళ్ల పోలిక", "ధర", "విస్తీర్ణం", "లక్షలు", "చదరపు అడుగులు", "పూర్తి సమాధానం"],
};

const number = new Intl.NumberFormat("en-IN");

export function Comparison({
  data,
  language,
  reply,
}: {
  data: ComparisonData;
  language: Language;
  reply: string;
}) {
  const [size, setSize] = useState(false);
  const [title, priceLabel, sizeLabel, lakh, sqFt, full] = labels[language];
  const step = size ? 500 : 10;
  const max = Math.max(...data.rows.map((r) => (size ? r.sqft : r.max_lakh)));
  const limit = Math.ceil(max / step) * step;
  const pct = (n: number) => (100 * n) / limit + "%";
  const scale = (n: number) =>
    size ? number.format(n) + " " + sqFt : "₹" + n + " " + lakh;
  return (
    <figure
      className="comparison"
      lang={language === "mix" ? "hi-Latn" : language}
    >
      <figcaption>
        <strong>{title}</strong>
        <div role="group" aria-label={title}>
          <button
            type="button"
            aria-pressed={!size}
            onClick={() => setSize(false)}
          >
            <ChartNoAxesColumn aria-hidden />
            {priceLabel}
          </button>
          <button
            type="button"
            aria-pressed={size}
            onClick={() => setSize(true)}
          >
            <Ruler aria-hidden />
            {sizeLabel}
          </button>
        </div>
      </figcaption>
      <div className="comparison-scale" aria-hidden>
        <span>0</span>
        <span>{scale(limit / 2)}</span>
        <span>{scale(limit)}</span>
      </div>
      {data.rows.map((r) => {
        const price = "₹" + r.min_lakh + "–" + r.max_lakh + " " + lakh;
        const area = number.format(r.sqft) + " " + sqFt;
        return (
          <div className="comparison-row" key={r.project + "-" + r.bhk}>
            <div className="comparison-value">
              <strong>
                {r.project} <span>{r.bhk} BHK</span>
              </strong>
              <b>{size ? area : price}</b>
            </div>
            <div className="comparison-track" aria-hidden>
              {size ? (
                <i className="comparison-area" style={{ width: pct(r.sqft) }} />
              ) : (
                <i
                  className="comparison-range"
                  style={{
                    left: pct(r.min_lakh),
                    width: pct(r.max_lakh - r.min_lakh),
                  }}
                />
              )}
            </div>
            <div className="comparison-meta">
              <span>{r.area}</span>
              <span>{size ? price : area}</span>
            </div>
          </div>
        );
      })}
      <details>
        <summary>{full}</summary>
        <div className="bubble">{reply}</div>
      </details>
    </figure>
  );
}
