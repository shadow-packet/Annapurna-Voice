import { AnimatePresence, motion, useInView } from "motion/react";
import { Check, CookingPot, Landmark, School, Smile, Soup } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Lang } from "../lib/api";
import { CountUp, EASE } from "./ui";

type P = [string, string];
const L = (p: P, lang: Lang) => (lang === "hi" ? p[0] : p[1]);

const SCALE: { n: number; d?: number; pre?: string; unit: P; label: P }[] = [
  { n: 11, unit: ["करोड़", "crore"], label: ["बच्चे, हर स्कूल दिन", "children, every school day"] },
  { n: 10.35, d: 2, unit: ["लाख", "lakh"], label: ["सरकारी स्कूल", "government schools"] },
  { n: 24, unit: ["लाख+", "lakh+"], label: ["रसोइए — 90% महिलाएं", "cooks — 90% women"] },
  { n: 12500, pre: "₹", unit: ["करोड़", "crore"], label: ["केंद्र का बजट, 2025-26", "central budget, 2025-26"] },
];

interface Node {
  icon: typeof Landmark;
  title: P;
  before: P;
  after: P;
  gap: boolean;
}

const NODES: Node[] = [
  { icon: Landmark, title: ["सरकार", "Government"], before: ["पैसा + अनाज भेजती है", "sends funds + grain"], after: ["पैसा + अनाज भेजती है", "sends funds + grain"], gap: false },
  { icon: School, title: ["स्कूल", "School"], before: ["अनाज पहुंचता है", "grain arrives"], after: ["स्टॉक बोलकर दर्ज", "stock logged by voice"], gap: false },
  { icon: CookingPot, title: ["रसोई", "Kitchen"], before: ["अंदाज़े से पकता है", "cooked by guesswork"], after: ["मानक से ठीक मात्रा", "exact quantity by norm"], gap: true },
  { icon: Soup, title: ["थाली", "Plate"], before: ["कितना खाया? कोई नहीं जानता", "how much eaten? nobody knows"], after: ["% खाया, कैलोरी मापी", "% eaten & calories measured"], gap: true },
  { icon: Smile, title: ["बच्चा", "Child"], before: ["शिकायत? चुप्पी", "complaints? silence"], after: ["पालक की आवाज़ सुनी गई", "parents' voice heard"], gap: true },
];

function ViewCount({ n, d = 0 }: { n: number; d?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  return <span ref={ref}>{inView ? <CountUp value={n} decimals={d} /> : "0"}</span>;
}

export function ScaleCounters({ lang }: { lang: Lang }) {
  const hi = lang === "hi";
  return (
    <div>
      {/* SCALE */}
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {SCALE.map((s, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.08, duration: 0.7, ease: EASE }}
            className="rounded-[24px] border border-line bg-white/70 p-5"
          >
            <div className="display text-4xl md:text-5xl">
              {s.pre}
              <ViewCount n={s.n} d={s.d} />
              <span className="ml-1 text-xl opacity-60 md:text-2xl">{L(s.unit, lang)}</span>
            </div>
            <div className={`mt-1 text-sm text-ink-2 ${hi ? "hindi text-base" : ""}`}>{L(s.label, lang)}</div>
          </motion.div>
        ))}
      </div>
      <p className="mono mt-2 text-[10px] text-ink-2/70">{L(["स्रोत: लोकसभा उत्तर 2025 (शिक्षा मंत्रालय)", "Source: Lok Sabha replies 2025 (Ministry of Education)"], lang)}</p>

    </div>
  );
}

export function BeforeAfterFlow({ lang }: { lang: Lang }) {
  const hi = lang === "hi";
  const [fixed, setFixed] = useState(false);
  const [userTouched, setUserTouched] = useState(() => { try { return localStorage.getItem("av-silent") === "1"; } catch { return false; } });

  // Auto-flip between "today" and "with Annapurna" until the visitor takes control.
  useEffect(() => {
    if (userTouched) return;
    const id = setInterval(() => setFixed((f) => !f), 5200);
    return () => clearInterval(id);
  }, [userTouched]);

  const choose = (v: boolean) => {
    setUserTouched(true);
    setFixed(v);
  };

  return (
    <div>

      {/* HEADLINE */}
      <div className="flex flex-wrap items-end justify-between gap-6">
        <h2 className={`display max-w-3xl text-4xl md:text-6xl ${hi ? "hindi leading-[1.2]" : ""}`}>
          <AnimatePresence mode="wait">
            <motion.span key={String(fixed) + lang} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.5, ease: EASE }} className="block">
              {fixed ? (
                <>
                  {L(["हर दाना,", "Every grain,"], lang)} <em className="text-green">{L(["बच्चे तक — और दिखता हुआ।", "reaches the child — and it shows."], lang)}</em>
                </>
              ) : (
                <>
                  {L(["पैसा और अनाज पहुंचता है।", "Funds and grain arrive."], lang)} <em className="text-coral">{L(["पर रसोई से थाली तक — अंधेरा।", "From kitchen to plate — darkness."], lang)}</em>
                </>
              )}
            </motion.span>
          </AnimatePresence>
        </h2>
        <div className="flex rounded-full border border-line bg-white/70 p-1">
          {[false, true].map((v) => (
            <button key={String(v)} onClick={() => choose(v)} className={`relative rounded-full px-4 py-2 text-sm font-semibold ${hi ? "hindi text-base" : ""}`}>
              {fixed === v && <motion.span layoutId="pf-toggle" className={`absolute inset-0 rounded-full ${v ? "bg-green" : "bg-coral"}`} transition={{ duration: 0.5, ease: EASE }} />}
              <span className={`relative ${fixed === v ? "text-white" : "text-ink-2"}`}>{v ? L(["अन्नपूर्णा के साथ", "With Annapurna"], lang) : L(["आज की हकीकत", "Today"], lang)}</span>
            </button>
          ))}
        </div>
      </div>

      {/* FLOW */}
      <div className="relative mt-10 rounded-[32px] border border-line bg-white/60 p-6 md:p-10">
        {/* flowing grains (desktop) */}
        <div className="pointer-events-none absolute left-[10%] right-[10%] top-[78px] hidden h-0 md:block">
          <div className="absolute inset-x-0 top-0 h-[3px] rounded-full bg-ink/10" />
          <motion.div className="absolute left-0 top-0 h-[3px] rounded-full" animate={{ width: fixed ? "100%" : "38%", background: fixed ? "#034f46" : "#ff6c4c" }} transition={{ duration: 1, ease: EASE }} />
          {Array.from({ length: 9 }, (_, i) => {
            const drop = [52, 74, 96][i % 3];
            return (
              <motion.span
                key={`${i}-${fixed}`}
                className="absolute -top-[5px] h-3 w-3 rounded-full"
                style={{ background: fixed ? "#034f46" : "#ffa946" }}
                initial={{ left: "0%", opacity: 0 }}
                animate={
                  fixed
                    ? { left: ["0%", "100%"], opacity: [0, 1, 1, 0] }
                    : { left: ["0%", `${drop}%`, `${drop}%`], top: [-5, -5, 46], opacity: [0, 1, 1, 0] }
                }
                transition={{ duration: 3.2, repeat: Infinity, delay: i * 0.36, ease: "easeInOut", times: fixed ? undefined : [0, 0.65, 1] }}
              />
            );
          })}
        </div>

        <div className="relative grid grid-cols-1 gap-4 md:grid-cols-5">
          {NODES.map((n, i) => {
            const broken = n.gap && !fixed;
            return (
              <div key={i} className="relative flex items-center gap-4 md:flex-col md:items-center md:text-center">
                <motion.div
                  className="relative grid h-[72px] w-[72px] shrink-0 place-items-center rounded-full border-2 bg-paper"
                  animate={{ borderColor: n.gap ? (fixed ? "#034f46" : "#ff6c4c") : "#1a1a1a" }}
                  transition={{ duration: 0.6 }}
                >
                  <n.icon className="h-8 w-8" />
                  <AnimatePresence mode="wait">
                    {n.gap && (
                      <motion.span
                        key={String(fixed)}
                        initial={{ scale: 0, rotate: -40 }}
                        animate={{ scale: 1, rotate: 0 }}
                        exit={{ scale: 0 }}
                        transition={{ duration: 0.45, ease: EASE, delay: 0.15 * (i - 1) }}
                        className={`absolute -right-1 -top-1 grid h-7 w-7 place-items-center rounded-full text-sm font-bold text-white ${fixed ? "bg-green" : "bg-coral"}`}
                      >
                        {fixed ? <Check size={15} strokeWidth={3} /> : "?"}
                      </motion.span>
                    )}
                  </AnimatePresence>
                  {broken && <motion.span className="absolute inset-0 rounded-full border-2 border-coral" animate={{ scale: [1, 1.35], opacity: [0.6, 0] }} transition={{ duration: 1.6, repeat: Infinity }} />}
                </motion.div>
                <div className="md:mt-4">
                  <div className={`text-lg font-semibold ${hi ? "hindi" : ""}`}>{L(n.title, lang)}</div>
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={String(fixed) + lang}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.4, delay: 0.1 * i }}
                      className={`${n.gap ? (fixed ? "text-green" : "text-coral") : "text-ink-2"} ${hi ? "hindi" : "text-sm"} font-medium`}
                    >
                      {L(fixed ? n.after : n.before, lang)}
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          <motion.p
            key={String(fixed) + lang}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className={`mt-8 border-t border-line pt-5 text-center text-ink-2 ${hi ? "hindi text-lg" : ""}`}
          >
            {fixed
              ? L(["रसोइया बोलती है, शिक्षक बोलते हैं, पालक बोलते हैं — और हर थाली का हिसाब बन जाता है। कोई फ़ॉर्म नहीं।", "The cook speaks, the teacher speaks, the parent speaks — and every plate is accounted for. No forms."], lang)
              : L(["अगर हर रसोई का अंदाज़ा सिर्फ़ 10% भी गलत हो — तो ~₹1,250 करोड़ की योजना हर साल बिना हिसाब। (उदाहरण)", "If every kitchen's guess is off by just 10% — that's ~₹1,250 crore of the scheme unaccounted, every year. (illustration)"], lang)}
          </motion.p>
        </AnimatePresence>
      </div>
    </div>
  );
}
