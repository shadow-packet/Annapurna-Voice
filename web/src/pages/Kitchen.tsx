import { AnimatePresence, motion } from "motion/react";
import { BellRing, Lightbulb, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Bar } from "../components/Cards";
import { Check, CountUp, EASE, Timecode } from "../components/ui";
import { VoiceConsole } from "../components/VoiceConsole";
import type { PlanItem, Turn } from "../lib/api";
import { PHRASES } from "../lib/i18n";
import { useStore } from "../lib/store";

/** PM POSHAN grams per child (primary, upper) for each ingredient — shown so the cook sees the maths. */
const GRAMS: Record<string, [number, number]> = {
  rice: [100, 150], wheat: [100, 150], turdal: [20, 30], mungdal: [20, 30], chana: [20, 30],
  veg: [50, 75], oil: [5, 7.5], salt: [2, 3],
};

interface Change {
  from: number;
  to: number;
  at: number;
}

export default function Kitchen() {
  const { lang, snap, go } = useStore();
  const hi = lang === "hi";
  const [step, setStep] = useState<string | null>(null);
  const plan = snap?.plan ?? [];
  const current = plan.find((p) => !p.issued);
  const issued = plan.filter((p) => p.issued).length;
  const p = snap?.attendance.primary ?? 0;
  const u = snap?.attendance.upper ?? 0;

  // Detect attendance arriving / changing → show a live "recalculated" banner with deltas.
  const prevTotal = useRef<number | null>(null);
  const prevPlan = useRef<Record<string, number>>({});
  const [change, setChange] = useState<Change | null>(null);
  const [deltas, setDeltas] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!snap) return;
    const total = snap.attendance.at ? snap.attendance.total : 0;
    if (prevTotal.current !== null && total !== prevTotal.current) {
      setChange({ from: prevTotal.current, to: total, at: Date.now() });
      const d: Record<string, number> = {};
      for (const it of snap.plan) if (prevPlan.current[it.key] !== undefined) d[it.key] = +(it.kg - prevPlan.current[it.key]).toFixed(2);
      setDeltas(d);
      const id = window.setTimeout(() => {
        setChange(null);
        setDeltas({});
      }, 6000);
      prevTotal.current = total;
      prevPlan.current = Object.fromEntries(snap.plan.map((it) => [it.key, it.kg]));
      return () => window.clearTimeout(id);
    }
    prevTotal.current = total;
    prevPlan.current = Object.fromEntries(snap.plan.map((it) => [it.key, it.kg]));
  }, [snap]);

  const onTurn = (t: Turn) => {
    if (t.card?.type === "steps") {
      const c = t.card as unknown as { steps: string[]; current: number };
      setStep(c.steps[c.current] ?? null);
    }
  };

  const supplied = snap?.nutrition.supplied?.primary;
  const norm = snap?.nutrition.norms.primary;
  const shortKeys = new Set((snap?.alerts ?? []).filter((a) => a.kind === "nutrient_short").map((a) => String(a.meta?.key ?? "")));

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      {/* live banners */}
      <div className="space-y-3">
        <AnimatePresence>
          {change && (
            <motion.div
              key={change.at}
              initial={{ opacity: 0, y: -16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.6, ease: EASE }}
              className="flex items-center gap-3 rounded-3xl bg-blue px-5 py-4 text-white shadow-[0_20px_50px_-20px_#0041ca]"
            >
              <BellRing className="h-6 w-6 shrink-0" />
              <div className={hi ? "hindi text-lg" : ""}>
                <div className="mono text-[11px] uppercase opacity-75">{hi ? "लाइव अपडेट · शिक्षक से" : "Live update · from the teacher"}</div>
                <div className="font-semibold">
                  {change.from === 0
                    ? hi
                      ? `हाजिरी आ गई — ${change.to} बच्चे। मात्रा तैयार।`
                      : `Attendance received — ${change.to} children. Quantities ready.`
                    : hi
                      ? `बच्चे ${change.from} → ${change.to}। मात्रा दोबारा गिनी गई।`
                      : `Children ${change.from} → ${change.to}. Quantities recalculated.`}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {snap?.tip && (
          <div data-focus="tip" className="flex items-start gap-3 rounded-3xl bg-amber px-5 py-4 text-ink">
            <Lightbulb className="mt-0.5 h-6 w-6 shrink-0" />
            <div>
              <div className={`tc !text-ink/70 ${hi ? "" : ""}`}>{hi ? "कल के पालक फ़ीडबैक से सीख" : "Learned from yesterday's parent calls"}</div>
              <div className={`font-semibold ${hi ? "hindi text-lg" : ""}`}>{hi ? snap.tip.hi : snap.tip.en}</div>
            </div>
          </div>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1.25fr_1fr]">
        {/* LEFT: the live recipe board */}
        <section className="card p-5 md:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Timecode t="10:15" label={hi ? "रसोई · अपने आप गिनी गई मात्रा" : "Kitchen · quantities calculated for you"} />
            {snap?.attendance.at && (
              <span className="mono text-xs opacity-70">
                {issued}/{plan.length} {hi ? "निकाला" : "taken"}
              </span>
            )}
          </div>

          {!snap?.attendance.at ? (
            <div className="py-16">
              <div className={`display text-5xl ${hi ? "hindi" : ""}`}>{hi ? "हाजिरी का इंतज़ार…" : "Waiting for attendance…"}</div>
              <p className={`mt-3 opacity-70 ${hi ? "hindi text-lg" : ""}`}>{hi ? "शिक्षक के ‘हाँ’ बोलते ही यहाँ हर सामग्री की मात्रा अपने आप आ जाएगी।" : "The moment the teacher says ‘yes’, every ingredient's quantity appears here automatically."}</p>
              <button className="btn mt-6 bg-white text-ink" onClick={() => go("teacher")}>
                {hi ? "शिक्षक स्क्रीन →" : "Teacher screen →"}
              </button>
            </div>
          ) : (
            <>
              <div className="mt-4 flex flex-wrap items-baseline gap-x-3">
                <span className={`display text-3xl md:text-4xl ${hi ? "hindi" : ""}`}>
                  {snap.dish.emoji} {hi ? snap.dish.hi : snap.dish.en}
                </span>
                <span className={`opacity-70 ${hi ? "hindi" : ""}`}>
                  · <CountUp value={snap.attendance.total} /> {hi ? "बच्चे" : "children"} ({p} {hi ? "प्राइमरी" : "primary"} + {u} {hi ? "अपर" : "upper"})
                </span>
              </div>

              {/* NOW */}
              <AnimatePresence mode="wait">
                {current ? (
                  <motion.div data-focus="now" key={current.key} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} transition={{ duration: 0.6, ease: EASE }} className="mt-5 rounded-3xl bg-white/5 p-5">
                    <div className="tc">{hi ? "अभी निकालें" : "Take out now"}</div>
                    <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
                      <div className={`display text-5xl text-amber md:text-6xl ${hi ? "hindi" : ""}`}>{hi ? current.hi : current.en}</div>
                      <div className="text-right">
                        <div className={`display text-4xl ${hi ? "hindi" : ""}`}>{hi ? current.say_hi : current.say_en}</div>
                        <div className="mono text-xs opacity-60">{formula(current, p, u)}</div>
                      </div>
                    </div>
                  </motion.div>
                ) : step ? (
                  <motion.div key={step} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-5 rounded-3xl bg-white/5 p-5">
                    <div className="tc">{hi ? "अभी करें" : "Do now"}</div>
                    <div className={`display mt-1 text-3xl leading-tight ${hi ? "hindi" : ""}`}>{step}</div>
                  </motion.div>
                ) : (
                  <motion.div key="done" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-5 rounded-3xl bg-white/5 p-5">
                    <div className={`display text-3xl text-amber ${hi ? "hindi" : ""}`}>{hi ? "सारा सामान निकल गया ✓" : "Everything taken out ✓"}</div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* full list with maths */}
              <ul className="mt-5 space-y-2">
                {plan.map((it, i) => {
                  const isCur = it.key === current?.key;
                  const short = shortKeys.has(it.key);
                  const d = deltas[it.key];
                  return (
                    <motion.li
                      key={it.key}
                      data-focus={`row-${it.key}`}
                      layout
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.05, duration: 0.5, ease: EASE }}
                      className={`grid grid-cols-[28px_1fr_auto] items-center gap-3 rounded-2xl border px-4 py-3 ${
                        short ? "border-coral/60 bg-coral/10" : isCur ? "border-amber bg-amber/15" : it.issued ? "border-white/5 bg-white/[.03]" : "border-white/10"
                      }`}
                    >
                      <span className={`grid h-7 w-7 place-items-center rounded-full text-xs ${short ? "bg-coral text-white" : it.issued ? "bg-green text-white" : isCur ? "bg-amber text-ink" : "bg-white/10"}`}>
                        {short ? <TriangleAlert size={14} /> : it.issued ? <Check className="h-4 w-4" /> : i + 1}
                      </span>
                      <div className="min-w-0">
                        <div className={`font-semibold ${hi ? "hindi text-lg" : ""}`}>{hi ? it.hi : it.en}</div>
                        <div className="mono truncate text-[11px] opacity-55">{formula(it, p, u)}</div>
                      </div>
                      <div className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <AnimatePresence>
                            {d !== undefined && d !== 0 && (
                              <motion.span initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={`mono rounded-full px-2 py-0.5 text-[11px] ${d < 0 ? "bg-sky text-blue" : "bg-amber text-ink"}`}>
                                {d > 0 ? "+" : ""}
                                {d} kg
                              </motion.span>
                            )}
                          </AnimatePresence>
                          <CountUp value={it.kg} decimals={2} suffix=" kg" className="display text-xl" />
                        </div>
                        {it.issued && (
                          <div className={`mono text-[11px] ${short ? "font-bold text-coral" : "opacity-60"}`}>
                            {hi ? "निकाला" : "taken"} {it.issued_kg} kg
                          </div>
                        )}
                      </div>
                    </motion.li>
                  );
                })}
              </ul>
            </>
          )}
        </section>

        {/* RIGHT: voice + live nutrition */}
        <section className="space-y-6">
          {supplied && norm && (
            <div data-focus="nutri" className="card p-5">
              <div className="tc mb-4">{hi ? "हर बच्चे का पोषण — अब तक निकाले सामान से" : "Nutrition per child — from what's taken out so far"}</div>
              <div className="space-y-5">
                <Meter label={hi ? "कैलोरी (प्राइमरी)" : "Calories (primary)"} value={supplied.kcal} norm={norm.kcal} unit="kcal" />
                <Meter label={hi ? "प्रोटीन (प्राइमरी)" : "Protein (primary)"} value={supplied.protein} norm={norm.protein} unit="g" warn={issued === plan.length && supplied.protein < norm.protein} />
              </div>
            </div>
          )}
          <div className="card p-5">
            <VoiceConsole role="cook" phrases={PHRASES.cook[lang]} dark accent="#ffa946" handsFreeDefault onTurn={onTurn} compact hideCards={["plan"]} />
          </div>
          {snap?.eaten != null && snap.nutrition.eaten && (
            <div data-focus="eaten" className="card grid grid-cols-[auto_1fr] items-center gap-6 p-5">
              <div>
                <div className="tc">{hi ? "खाया गया" : "Eaten"}</div>
                <CountUp value={Math.round(snap.eaten * 100)} suffix="%" className="display text-6xl text-amber" />
              </div>
              <div className="space-y-2">
                <Bar label={hi ? "कैलोरी / बच्चा" : "kcal / child"} value={snap.nutrition.eaten.primary.kcal} max={snap.nutrition.norms.primary.kcal} />
                <Bar label={hi ? "प्रोटीन / बच्चा" : "protein / child"} value={snap.nutrition.eaten.primary.protein} max={snap.nutrition.norms.primary.protein} />
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function formula(it: PlanItem, p: number, u: number): string {
  const g = GRAMS[it.key];
  if (!g) return "";
  return `${g[0]} g × ${p} + ${g[1]} g × ${u}`;
}

function Meter({ label, value, norm, unit, warn = false }: { label: string; value: number; norm: number; unit: string; warn?: boolean }) {
  const max = norm * 1.2;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-sm opacity-80">{label}</span>
        <span className={`display text-2xl ${warn ? "text-coral" : ""}`}>
          {value}
          <span className="ml-1 text-sm opacity-60">
            {unit} / {norm}
          </span>
        </span>
      </div>
      <div className="relative h-3 rounded-full bg-white/10">
        <motion.div className="h-full rounded-full" animate={{ width: `${Math.min(100, (value / max) * 100)}%`, background: warn ? "#ff6c4c" : value >= norm ? "#2fbf8f" : "#ffa946" }} transition={{ duration: 0.9, ease: EASE }} />
        <span className="absolute -top-1 h-5 w-0.5 bg-white/70" style={{ left: `${(norm / max) * 100}%` }} />
      </div>
    </div>
  );
}
