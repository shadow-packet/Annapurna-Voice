import { AnimatePresence, motion } from "motion/react";
import { Hand, HelpCircle, Languages, ScrollText } from "lucide-react";
import { useEffect, useState } from "react";
import type { Lang } from "../lib/api";
import { Check, EASE } from "./ui";

type P = [string, string];
const L = (p: P, lang: Lang) => (lang === "hi" ? p[0] : p[1]);

/** The problem, framed as questions a head teacher cannot answer today. */
const QUESTIONS: { q: P; today: P; withA: P; stat: P }[] = [
  {
    q: ["आज 198 बच्चों के लिए कितना चावल पकाना है?", "How much rice should be cooked for today's 198 children?"],
    today: ["“जितना कल पका था।” हाजिरी रोज़ बदलती है, मात्रा नहीं — कभी बर्बादी, कभी अधूरी थाली।", "“Whatever we cooked yesterday.” Attendance changes daily; quantities don't — waste one day, short plates the next."],
    withA: ["23.05 किलो — सरकारी मानक से गणना, रसोइए को उसकी भाषा में बोलकर बताया गया।", "23.05 kg — calculated from government norms, read aloud to the cook in her own language."],
    stat: ["मानक: 100 ग्राम / बच्चा", "Norm: 100 g per child"],
  },
  {
    q: ["क्या बच्चों ने सच में खाना खाया?", "Did the children actually eat it?"],
    today: ["कोई नहीं जानता। सिस्टम ‘परोसी गई थालियां’ गिनता है, ‘खाया गया पोषण’ नहीं।", "Nobody knows. The system counts plates served — not nutrition eaten."],
    withA: ["96% खाया — रसोइया बोलती है ‘आधा भगोना बचा’, ऐप उसे हर बच्चे की कैलोरी में बदल देता है।", "96% eaten — the cook says ‘half a pot left’; the app turns it into calories per child."],
    stat: ["मानक: 450 कैलोरी / दिन", "Norm: 450 kcal a day"],
  },
  {
    q: ["क्या परोसने से पहले खाना सुरक्षित था?", "Was the food safe before it was served?"],
    today: ["चखने का रजिस्टर अक्सर बाद में भरा जाता है। गड़बड़ी तब पता चलती है जब बच्चे बीमार पड़ते हैं।", "The tasting register is often filled in later. Problems surface only when children fall ill."],
    withA: ["परोसने से पहले चखना बोलकर दर्ज; कोई शिकायत हो तो वह खाना जांच तक रोका जाता है।", "Tasting is logged by voice before serving; any complaint holds that dish for inspection."],
    stat: ["5 साल में 674 बच्चे बीमार", "674 children fell ill in 5 years"],
  },
  {
    q: ["बच्चों ने घर जाकर क्या कहा?", "What did the children say at home?"],
    today: ["कोई नहीं पूछता। बच्चे स्कूल में डर से चुप रहते हैं — सच सिर्फ़ घर पर बताते हैं।", "No one asks. Children stay quiet at school — they tell the truth only at home."],
    withA: ["शाम को 40 सेकंड की कॉल। ‘दाल नमकीन थी’ — अगली सुबह रसोइए तक सुधार पहुंच जाता है।", "A 40-second evening call. ‘The dal was salty’ becomes tomorrow morning's fix for the cook."],
    stat: ["0 सिस्टम आज यह सुनता है", "0 systems listen to this today"],
  },
];

export function ProblemQuestions({ lang }: { lang: Lang }) {
  const hi = lang === "hi";
  const [answered, setAnswered] = useState<boolean[]>([false, false, false, false]);
  const [auto, setAuto] = useState(() => { try { return localStorage.getItem("av-silent") !== "1"; } catch { return true; } });

  // Reveal the answers one by one once, so the idea is clear without clicking.
  useEffect(() => {
    if (!auto) return;
    const timers = QUESTIONS.map((_, i) =>
      window.setTimeout(() => setAnswered((a) => a.map((v, k) => (k === i ? true : v))), 4200 + i * 1600),
    );
    return () => timers.forEach(clearTimeout);
  }, [auto]);

  const flip = (i: number) => {
    setAuto(false);
    setAnswered((a) => a.map((v, k) => (k === i ? !v : v)));
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className={`text-2xl font-semibold ${hi ? "hindi" : ""}`}>{L(["चार सवाल, जिनका आज किसी के पास जवाब नहीं।", "Four questions no one can answer today."], lang)}</div>
        <div className="mono text-xs text-ink-2">{L(["कार्ड पर क्लिक करें: आज ↔ अन्नपूर्णा के साथ", "Click a card: Today ↔ With Annapurna"], lang)}</div>
      </div>
      <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
        {QUESTIONS.map((c, i) => {
          const on = answered[i];
          return (
            <motion.button
              key={i}
              type="button"
              onClick={() => flip(i)}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.08, duration: 0.7, ease: EASE }}
              className={`relative flex flex-col overflow-hidden rounded-[24px] border p-6 text-left transition-colors duration-500 ${on ? "border-green/40 bg-mint/50" : "border-line bg-white/85"}`}
            >
              <div className="flex items-start gap-3">
                <span className="mono mt-1 rounded-full bg-ink px-2 py-0.5 text-[11px] text-paper">Q{i + 1}</span>
                <div className={`text-xl font-semibold leading-snug ${hi ? "hindi" : ""}`}>{L(c.q, lang)}</div>
              </div>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={String(on) + lang}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.45, ease: EASE }}
                  className="mt-4 flex items-start gap-3"
                >
                  <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full ${on ? "bg-green text-white" : "bg-coral/15 text-coral"}`}>
                    {on ? <Check className="h-4 w-4" /> : <HelpCircle size={16} />}
                  </span>
                  <div>
                    <div className={`mono text-[10px] uppercase tracking-wider ${on ? "text-green" : "text-coral"}`}>{on ? L(["अन्नपूर्णा के साथ", "With Annapurna"], lang) : L(["आज", "Today"], lang)}</div>
                    <p className={`mt-1 ${on ? "text-ink" : "text-ink-2"} ${hi ? "hindi text-lg leading-relaxed" : ""}`}>{L(on ? c.withA : c.today, lang)}</p>
                  </div>
                </motion.div>
              </AnimatePresence>
              <div className="mono mt-4 text-[11px] text-ink-2/80">{L(c.stat, lang)}</div>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

/** Why this has stayed unsolved — the need for a voice-first answer. */
export function WhyHard({ lang }: { lang: Lang }) {
  const hi = lang === "hi";
  const items: { icon: typeof Hand; n: string; t: P }[] = [
    { icon: Hand, n: "24 L+", t: ["रसोइए — 90% महिलाएं, हाथ हमेशा काम में", "cooks — 90% women, hands always busy"] },
    { icon: ScrollText, n: "3+", t: ["रजिस्टर रोज़, अक्सर कम पढ़े-लिखे हाथों से", "registers a day, often in low-literacy hands"] },
    { icon: Languages, n: "22", t: ["सरकारी भाषाएं — एक फ़ॉर्म सबके लिए नहीं बनता", "official languages — one form can't fit all"] },
  ];
  return (
    <div className="grid grid-cols-1 gap-6 rounded-[28px] bg-ink p-7 text-paper md:grid-cols-[1.1fr_2fr] md:items-center">
      <div>
        <div className="mono text-xs uppercase tracking-[0.14em] text-amber">{L(["यह अब तक हल क्यों नहीं हुआ", "Why this is still unsolved"], lang)}</div>
        <div className={`display mt-3 text-3xl md:text-4xl ${hi ? "hindi leading-tight" : ""}`}>
          {L(["फ़ॉर्म फ़ेल हुए।", "Forms failed."], lang)} <em className="text-amber">{L(["आवाज़ फ़िट बैठती है।", "Voice fits."], lang)}</em>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {items.map((it, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.1, duration: 0.6, ease: EASE }} className="rounded-2xl border border-paper/10 bg-paper/[0.05] p-4">
            <it.icon className="h-5 w-5 text-amber" />
            <div className="display mt-3 text-3xl">{it.n}</div>
            <div className={`text-sm text-paper/70 ${hi ? "hindi text-base" : ""}`}>{L(it.t, lang)}</div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

/** Effectiveness, shown with measured or calculated numbers — not adjectives. */
export function ProofStrip({ lang }: { lang: Lang }) {
  const hi = lang === "hi";
  const proofs: { n: string; t: P; d: P }[] = [
    { n: "95%", t: ["पहली बार सुने वाक्य समझे", "of never-seen sentences understood"], d: ["सिर्फ़ नियम, बिना AI — 20 नए वाक्यों पर पहली बार मापा", "rules only, no AI — measured on 20 unseen sentences, first run"] },
    { n: "0", t: ["संख्या बिना ‘हाँ’ के सेव", "numbers saved without a spoken ‘yes’"], d: ["हर संख्या दोहराई जाती है; ‘नहीं, 25’ से सुधार", "every number is read back; ‘no, 25’ corrects it"] },
    { n: "< ₹6.78", t: ["प्रति स्कूल प्रति दिन चलाने का खर्च", "running cost per school, per day"], d: ["अनुमान: AI आवाज़ ~₹4/दिन — एक बच्चे के एक दिन के भोजन-खर्च (₹6.78) से भी कम", "est. AI voice ~₹4/day — less than one child's daily meal budget (₹6.78)"] },
    { n: "0", t: ["API key ज़रूरी", "API keys required"], d: ["ब्राउज़र की आवाज़ और नियम-आधारित समझ से पूरा चलता है; AI सिर्फ़ बेहतर बनाता है", "runs fully on browser speech + rules; AI only makes it better"] },
  ];
  return (
    <div>
      <div className={`text-2xl font-semibold ${hi ? "hindi" : ""}`}>{L(["वादे नहीं, सबूत।", "Proof, not promises."], lang)}</div>
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {proofs.map((p, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08, duration: 0.6, ease: EASE }} className="rounded-[22px] border border-line bg-white/85 p-5">
            <div className="display text-4xl text-blue md:text-5xl">{p.n}</div>
            <div className={`mt-2 font-semibold ${hi ? "hindi" : "text-sm"}`}>{L(p.t, lang)}</div>
            <div className={`mt-1 text-xs text-ink-2 ${hi ? "hindi text-sm" : ""}`}>{L(p.d, lang)}</div>
          </motion.div>
        ))}
      </div>
      <p className="mono mt-3 text-[10px] text-ink-2/70">{L(["स्रोत: PM POSHAN सामग्री लागत ₹6.78/प्राथमिक बच्चा/दिन (PIB, अप्रैल 2025); खर्च अनुमान Groq Whisper + AI आवाज़ की सार्वजनिक दरों से।", "Sources: PM POSHAN material cost ₹6.78 per primary child per day (PIB, Apr 2025); cost estimate from public Groq Whisper + AI-voice rates."], lang)}</p>
    </div>
  );
}

/** Served ≠ nourished: the plate looks the same when dal is cut, but protein quietly falls below the norm.
 *  Numbers computed from PM POSHAN primary norms with the app's NIN/IFCT nutrient values. */
const PLATE = [
  { key: "grains", n: ["अनाज (चावल)", "Grains (rice)"] as P, g: 100, cut: 100, color: "#e9dcc3" },
  { key: "pulses", n: ["दाल — प्रोटीन", "Dal — protein"] as P, g: 20, cut: 10, color: "#ffa946" },
  { key: "veg", n: ["सब्ज़ी — विटामिन", "Vegetables — vitamins"] as P, g: 50, cut: 50, color: "#7fbf8f" },
  { key: "oil", n: ["तेल", "Oil"] as P, g: 5, cut: 5, color: "#f3c766" },
];

export function ServedVsNourished({ lang }: { lang: Lang }) {
  const hi = lang === "hi";
  const [cut, setCut] = useState(false);
  const [touched, setTouched] = useState(() => { try { return localStorage.getItem("av-silent") === "1"; } catch { return false; } });
  useEffect(() => {
    if (touched) return;
    const id = setInterval(() => setCut((c) => !c), 3800);
    return () => clearInterval(id);
  }, [touched]);
  const kcal = cut ? 444 : 477;
  const protein = cut ? 9.9 : 12.2;
  const choose = (v: boolean) => {
    setTouched(true);
    setCut(v);
  };
  const meter = (label: P, v: number, norm: number, max: number, unit: string, warn: boolean) => (
    <div>
      <div className={`mb-1.5 flex items-baseline justify-between ${hi ? "hindi" : "text-sm"}`}>
        <span className="font-semibold">{L(label, lang)}</span>
        <span className={`display text-3xl ${warn ? "text-coral" : ""}`}>
          {v}
          <span className="ml-1 text-sm opacity-60">{unit}</span>
        </span>
      </div>
      <div className="relative h-4 rounded-full bg-ink/10">
        <motion.div className="h-full rounded-full" animate={{ width: `${(v / max) * 100}%`, background: warn ? "#ff6c4c" : "#034f46" }} transition={{ duration: 0.8, ease: EASE }} />
        <span className="absolute -top-1.5 h-7 w-0.5 bg-ink" style={{ left: `${(norm / max) * 100}%` }} />
        <span className="mono absolute -bottom-5 -translate-x-1/2 text-[10px] text-ink-2" style={{ left: `${(norm / max) * 100}%` }}>
          {L(["मानक", "norm"], lang)} {norm}
        </span>
      </div>
    </div>
  );
  return (
    <div className="rounded-[28px] border border-line bg-white/85 p-6 md:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <div className="mono text-xs uppercase tracking-[0.14em] text-coral">{L(["परोसा गया ≠ पोषण मिला", "Served ≠ nourished"], lang)}</div>
          <div className={`display mt-2 text-3xl md:text-4xl ${hi ? "hindi leading-tight" : ""}`}>
            {L(["भरी थाली का मतलब", "A full plate isn't"], lang)} <em className="text-coral">{L(["पोषित बच्चा नहीं।", "a nourished child."], lang)}</em>
          </div>
          <p className={`mt-3 text-ink-2 ${hi ? "hindi text-lg leading-relaxed" : ""}`}>
            {L(
              ["दाल आधी कर दीजिए — थाली फिर भी भरी दिखेगी। कैलोरी सिर्फ़ 7% घटती है, पर प्रोटीन 18% गिरकर बढ़ते बच्चे के 12 ग्राम मानक से नीचे चला जाता है। इसलिए अन्नपूर्णा सिर्फ़ चावल नहीं, हर सामग्री को मानक से जांचती है।", "Halve the dal and the plate still looks full. Calories fall just 7% — but protein falls 18%, below the 12 g a growing child needs. That's why Annapurna checks every ingredient against the norm, not just the rice."],
              lang,
            )}
          </p>
        </div>
        <div className="flex rounded-full border border-line bg-paper p-1 text-sm">
          {[false, true].map((v) => (
            <button key={String(v)} onClick={() => choose(v)} className={`relative rounded-full px-3.5 py-1.5 font-semibold ${hi ? "hindi text-base" : ""}`}>
              {cut === v && <motion.span layoutId="plate-toggle" className={`absolute inset-0 rounded-full ${v ? "bg-coral" : "bg-green"}`} transition={{ duration: 0.45, ease: EASE }} />}
              <span className={`relative ${cut === v ? "text-white" : "text-ink-2"}`}>{v ? L(["दाल आधी", "Dal cut in half"], lang) : L(["मानक थाली", "Norm plate"], lang)}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 items-center gap-10 md:grid-cols-[auto_1fr]">
        {/* the plate: a donut of grams per child */}
        <div className="relative mx-auto h-44 w-44">
          <svg viewBox="0 0 42 42" className="h-full w-full -rotate-90">
            {(() => {
              const total = PLATE.reduce((a, x) => a + (cut ? x.cut : x.g), 0);
              let acc = 0;
              return PLATE.map((x) => {
                const v = cut ? x.cut : x.g;
                const len = (v / total) * 100;
                const el = (
                  <motion.circle
                    key={x.key}
                    cx="21"
                    cy="21"
                    r="15.915"
                    fill="none"
                    stroke={x.color}
                    strokeWidth="7"
                    animate={{ strokeDasharray: `${Math.max(0, len - 1)} ${100 - Math.max(0, len - 1)}`, strokeDashoffset: -acc }}
                    transition={{ duration: 0.8, ease: EASE }}
                  />
                );
                acc += len;
                return el;
              });
            })()}
          </svg>
          <div className="absolute inset-0 grid place-items-center text-center">
            <div>
              <div className="display text-3xl">{PLATE.reduce((a, x) => a + (cut ? x.cut : x.g), 0)} g</div>
              <div className="mono text-[10px] text-ink-2">{L(["प्रति बच्चा", "per child"], lang)}</div>
            </div>
          </div>
        </div>
        <div className="space-y-8">
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {PLATE.map((x) => (
              <span key={x.key} className={`flex items-center gap-2 text-sm ${hi ? "hindi text-base" : ""}`}>
                <span className="h-3 w-3 rounded-full" style={{ background: x.color }} />
                {L(x.n, lang)} <span className={`mono ${cut && x.cut !== x.g ? "font-bold text-coral" : "text-ink-2"}`}>{cut ? x.cut : x.g} g</span>
              </span>
            ))}
          </div>
          {meter(["कैलोरी", "Calories"], kcal, 450, 520, "kcal", false)}
          {meter(["प्रोटीन", "Protein"], protein, 12, 14, "g", protein < 12)}
        </div>
      </div>
      <p className="mono mt-8 text-[10px] text-ink-2/80">
        {L(
          ["CAG ऑडिट (रिपोर्ट 36/2015): कई जगह प्रति भोजन अनाज मानक 100/150 ग्राम से कम मिला; 9 राज्यों में तय पोषण नहीं दिया जा रहा था। भारत में 5 साल से कम उम्र के 35.5% बच्चे पहले से ही ठिगने (stunted) हैं (CNNS)। गणना: प्राथमिक मानक, NIN/IFCT मान।", "CAG audit (Report 36/2015): grain per meal below the 100/150 g norm in places; schools in 9 states not providing the prescribed nutrition. 35.5% of India's under-5 children are already stunted (CNNS). Calculation: primary norms, NIN/IFCT values."],
          lang,
        )}
      </p>
    </div>
  );
}
