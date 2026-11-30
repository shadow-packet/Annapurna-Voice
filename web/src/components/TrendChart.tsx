import { motion } from "motion/react";
import { useMemo, useRef, useState } from "react";
import type { HistoryRow, Lang } from "../lib/api";
import { EASE } from "./ui";

type Metric = "score" | "eaten";

/** Single-series trend with crosshair + tooltip. One axis only; metric toggles. */
export function TrendChart({ rows, lang }: { rows: HistoryRow[]; lang: Lang }) {
  const [metric, setMetric] = useState<Metric>("score");
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<SVGSVGElement>(null);
  const W = 720;
  const H = 220;
  const pad = { l: 34, r: 12, t: 14, b: 26 };
  const hi = lang === "hi";

  const pts = useMemo(
    () =>
      rows.map((r, i) => {
        const v = metric === "score" ? r.score : r.eaten !== null ? Math.round(r.eaten * 100) : 0;
        const x = pad.l + (i * (W - pad.l - pad.r)) / Math.max(1, rows.length - 1);
        const y = pad.t + (1 - v / 100) * (H - pad.t - pad.b);
        return { x, y, v, r };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, metric],
  );

  if (!rows.length) return null;
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const area = `${line} L${pts[pts.length - 1].x},${H - pad.b} L${pts[0].x},${H - pad.b} Z`;
  const avg = Math.round(pts.reduce((s, p) => s + p.v, 0) / pts.length);
  const h = hover !== null ? pts[hover] : null;

  const onMove = (e: React.MouseEvent | React.TouchEvent) => {
    const svg = box.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const cx = "touches" in e ? e.touches[0].clientX : e.clientX;
    const x = ((cx - rect.left) / rect.width) * W;
    let best = 0;
    pts.forEach((p, i) => {
      if (Math.abs(p.x - x) < Math.abs(pts[best].x - x)) best = i;
    });
    setHover(best);
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="tc">{hi ? `पिछले ${rows.length} स्कूल दिन` : `Last ${rows.length} school days`}</div>
          <div className="text-sm text-ink-2">
            {hi ? "औसत" : "Average"} <span className="mono font-semibold text-ink">{avg}{metric === "eaten" ? "%" : ""}</span>
          </div>
        </div>
        <div className="flex rounded-full border border-line bg-white/70 p-0.5 text-sm" role="tablist">
          {(["score", "eaten"] as Metric[]).map((m) => (
            <button key={m} role="tab" aria-selected={metric === m} onClick={() => setMetric(m)} className={`rounded-full px-3 py-1 ${metric === m ? "bg-ink text-paper" : "opacity-70"}`}>
              {m === "score" ? (hi ? "फ़ूड ट्रुथ स्कोर" : "Food Truth Score") : hi ? "% खाया" : "% eaten"}
            </button>
          ))}
        </div>
      </div>
      <div className="relative">
        <svg
          ref={box}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full touch-none"
          onMouseMove={onMove}
          onTouchMove={onMove}
          onMouseLeave={() => setHover(null)}
          role="img"
          aria-label={hi ? "रुझान चार्ट" : "Trend chart"}
        >
          {[0, 25, 50, 75, 100].map((g) => {
            const y = pad.t + (1 - g / 100) * (H - pad.t - pad.b);
            return (
              <g key={g}>
                <line x1={pad.l} x2={W - pad.r} y1={y} y2={y} stroke="#1a1a1a" strokeOpacity={g === 0 ? 0.25 : 0.07} />
                <text x={pad.l - 8} y={y + 4} textAnchor="end" className="mono" fontSize="10" fill="#4a4a45">
                  {g}
                </text>
              </g>
            );
          })}
          {pts.map((p, i) =>
            i % Math.ceil(pts.length / 6) === 0 ? (
              <text key={i} x={p.x} y={H - 8} textAnchor="middle" className="mono" fontSize="10" fill="#4a4a45">
                {p.r.date.slice(8)}/{p.r.date.slice(5, 7)}
              </text>
            ) : null,
          )}
          <motion.path key={`a-${metric}`} d={area} fill="#0041ca" fillOpacity={0.08} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1 }} />
          <motion.path
            key={`l-${metric}`}
            d={line}
            fill="none"
            stroke="#0041ca"
            strokeWidth={2}
            strokeLinejoin="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.4, ease: EASE }}
          />
          {pts.map((p, i) =>
            p.r.tasting === "replaced" || p.r.tasting === "hold" ? <circle key={i} cx={p.x} cy={p.y} r={5} fill="#ff6c4c" stroke="#f1f0ec" strokeWidth={2} /> : null,
          )}
          <circle cx={pts[pts.length - 1].x} cy={pts[pts.length - 1].y} r={4.5} fill="#0041ca" stroke="#f1f0ec" strokeWidth={2} />
          {h && (
            <g>
              <line x1={h.x} x2={h.x} y1={pad.t} y2={H - pad.b} stroke="#1a1a1a" strokeOpacity={0.3} strokeDasharray="3 3" />
              <circle cx={h.x} cy={h.y} r={5} fill="#0041ca" stroke="#fff" strokeWidth={2} />
            </g>
          )}
        </svg>
        {h && (
          <div
            className="pointer-events-none absolute top-0 z-10 w-44 -translate-x-1/2 rounded-2xl border border-line bg-white p-3 text-sm shadow-lg"
            style={{ left: `${Math.min(85, Math.max(15, (h.x / W) * 100))}%` }}
          >
            <div className="mono text-[11px] opacity-60">{h.r.date}</div>
            <div className="mt-1 flex justify-between">
              <span>{hi ? "स्कोर" : "Score"}</span>
              <b>{h.r.score}</b>
            </div>
            <div className="flex justify-between">
              <span>{hi ? "खाया" : "Eaten"}</span>
              <b>{h.r.eaten !== null ? `${Math.round(h.r.eaten * 100)}%` : "—"}</b>
            </div>
            <div className="flex justify-between">
              <span>{hi ? "बच्चे" : "Children"}</span>
              <b>{h.r.children}</b>
            </div>
            {(h.r.tasting === "replaced" || h.r.tasting === "hold") && <div className="mt-1 text-xs font-semibold text-coral">⏸ {hi ? "सुरक्षा जांच हुई" : "Safety inspection"}</div>}
          </div>
        )}
      </div>
      <div className="mono mt-1 flex items-center gap-2 text-[11px] text-ink-2">
        <span className="inline-block h-2.5 w-2.5 rounded-full bg-coral" /> {hi ? "= सुरक्षा जांच वाला दिन" : "= day with a safety inspection"}
      </div>
    </div>
  );
}
