import { AnimatePresence, motion } from "motion/react";
import {
  ArrowDown, ArrowRight, Baby, ChefHat, ClipboardList, GraduationCap, Landmark, LayoutDashboard,
  Mic, Phone, Play, Scale, Send, ShieldCheck, Square, Utensils,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { HeroLive, RevealHeadline } from "../components/HeroLive";
import { BeforeAfterFlow, ScaleCounters } from "../components/ProblemFlow";
import { ProblemQuestions, ProofStrip, ServedVsNourished, WhyHard } from "../components/ProblemQuestions";
import { Check, Dots, EASE, Wave } from "../components/ui";
import { api, type Lang, type Role } from "../lib/api";
import { issueLabel } from "../lib/i18n";
import { speak, stopSpeaking, useVoice } from "../lib/speech";
import { startDemo } from "../components/DemoPlayer";
import { useStore, type Page } from "../lib/store";

type P = [string, string];
const L = (p: P, lang: Lang) => (lang === "hi" ? p[0] : p[1]);

const SECTIONS: { id: string; n: string; label: P }[] = [
  { id: "problem", n: "01", label: ["समस्या", "Problem"] },
  { id: "solution", n: "02", label: ["समाधान", "Solution"] },
  { id: "how", n: "03", label: ["कैसे काम करता है", "How it works"] },
  { id: "impact", n: "04", label: ["असर", "Impact"] },
  { id: "try", n: "05", label: ["आज़माएं", "Try it"] },
];

/* ------------------------------------------------------------------ shared bits */

function SectionHead({ id, title, sub, lang }: { id: string; title: ReactNode; sub: P; lang: Lang }) {
  const s = SECTIONS.find((x) => x.id === id)!;
  const hi = lang === "hi";
  return (
    <motion.div initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.8, ease: EASE }}>
      <div className="flex items-center gap-3">
        <span className="mono rounded-full bg-ink px-3 py-1 text-xs text-paper">{s.n}</span>
        <span className={`text-sm font-semibold uppercase tracking-[0.14em] text-blue ${hi ? "hindi !normal-case !tracking-normal text-base" : ""}`}>{L(s.label, lang)}</span>
      </div>
      <h2 className={`display mt-4 max-w-4xl text-4xl md:text-6xl ${hi ? "hindi leading-[1.2]" : ""}`}>{title}</h2>
      <p className={`mt-5 max-w-3xl text-ink-2 ${hi ? "hindi text-xl leading-relaxed" : "text-lg"}`}>{L(sub, lang)}</p>
    </motion.div>
  );
}

function SectionNav({ lang }: { lang: Lang }) {
  const [active, setActive] = useState("");
  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: "-45% 0px -50% 0px" },
    );
    SECTIONS.forEach((s) => {
      const el = document.getElementById(s.id);
      if (el) obs.observe(el);
    });
    return () => obs.disconnect();
  }, []);
  return (
    <div className="sticky top-[61px] z-30 sm:top-[67px] border-b border-ink/10 bg-paper/85 backdrop-blur-xl">
      <nav className="scroll-thin mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 py-2">
        {SECTIONS.map((s) => (
          <a key={s.id} href={`#${s.id}`} className={`relative flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-sm transition ${active === s.id ? "text-paper" : "text-ink-2 hover:text-ink"}`}>
            {active === s.id && <motion.span layoutId="secnav" className="absolute inset-0 rounded-full bg-ink" transition={{ duration: 0.45, ease: EASE }} />}
            <span className="mono relative text-[11px] opacity-70">{s.n}</span>
            <span className={`relative ${lang === "hi" ? "hindi" : ""}`}>{L(s.label, lang)}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}

/* ------------------------------------------------------------------ 03 data: one school day */

const DAY: { t: string; who: P; icon: typeof Phone; tint: string; said: P; result: P; reply: P; critical?: boolean }[] = [
  { t: "09:40", who: ["शिक्षक", "Teacher"], icon: GraduationCap, tint: "bg-lav", said: ["“पहली 24, दूसरी 26, तीसरी 21…”", "“Class one 24, two 26, three 21…”"], result: ["हर संख्या दोहराकर पुष्टि। ‘हाँ’ पर हाजिरी सेव, SMS रिपोर्ट तैयार।", "Every number read back. Saved on ‘yes’; SMS report ready."], reply: ["कुल 198 बच्चे। सही है?", "Total 198 children. Is that right?"] },
  { t: "09:41", who: ["अपने आप", "Automatic"], icon: Scale, tint: "bg-peach", said: ["(किसी को कुछ बोलना नहीं पड़ता)", "(no one needs to say anything)"], result: ["198 बच्चे × सरकारी मानक = आज 23 किलो चावल। अंदाज़ा 30 किलो होता।", "198 children × government norms = 23 kg rice today. The usual guess was 30 kg."], reply: ["आज 198 बच्चों के लिए 23 किलो चावल।", "Today, 23 kilo rice for 198 children."] },
  { t: "10:15", who: ["रसोइया", "Cook"], icon: ChefHat, tint: "bg-peach", said: ["“आज क्या बनाना है?” … “ले लिया।”", "“What's today?” … “Taken.”"], result: ["एक-एक सामग्री बोलकर बताती है; स्टॉक रजिस्टर अपने आप भरता है।", "Guides each ingredient aloud; the stock register fills itself."], reply: ["चावल 23 किलो। निकालकर ले लिया बोलिए।", "Rice, 23 kilo. Take it out and say taken."] },
  { t: "12:20", who: ["शिक्षक", "Teacher"], icon: ShieldCheck, tint: "bg-lav", said: ["“खाना चखा, स्वाद ठीक है।”", "“Tasted the food, it's fine.”"], result: ["परोसने से पहले चखने का रजिस्टर दर्ज। कोई शिकायत हो तो वह खाना जांच तक रोका जाता है।", "The pre-serving tasting register is logged. If anything seems wrong, that dish is held for inspection."], reply: ["चखने की एंट्री हो गई। अब खाना परोस सकते हैं।", "Tasting logged. You can serve the food now."] },
  { t: "14:00", who: ["रसोइया", "Cook"], icon: Utensils, tint: "bg-peach", said: ["“आधा भगोना चावल बचा।”", "“Half a pot of rice left.”"], result: ["बच्चों ने 96% खाना खाया — हर बच्चे को लगभग 460 कैलोरी, मानक 450।", "Children ate 96% — about 460 kcal per child against a 450 norm."], reply: ["बच्चों ने 96 प्रतिशत खाना खाया।", "Children ate 96 percent of the food."] },
  { t: "18:30", who: ["माता-पिता", "Parent"], icon: Phone, tint: "bg-pink", said: ["“दाल नमकीन थी, पर पेट भर गया।”", "“The dal was salty, but he was full.”"], result: ["40 सेकंड की कॉल, बिना नाम। कल सुबह रसोइए को सीख: ‘नमक थोड़ा कम’।", "A 40-second anonymous call. Tomorrow's tip to the cook: ‘a little less salt’."], reply: ["समझ गई। कल रसोइए को बताऊंगी, नमक थोड़ा कम।", "Got it. I'll tell the cook: a little less salt."] },
  { t: "19:00", who: ["हेडमास्टर", "Head teacher"], icon: LayoutDashboard, tint: "bg-mint", said: ["“आज बच्चों ने कितना खाया?”", "“How much did children eat today?”"], result: ["फ़ूड ट्रुथ स्कोर 92: जो लिखा गया, जो खाया गया और जो घर पर सुना गया — तीनों का मिलान।", "Food Truth Score 92: what was recorded, eaten and heard at home — cross-checked."], reply: ["आज का फ़ूड ट्रुथ स्कोर 92 है।", "Today's Food Truth Score is 92."] },
];

/* ------------------------------------------------------------------ page */

export default function Home() {
  const { lang } = useStore();
  const hi = lang === "hi";
  const [touring, setTouring] = useState(false);
  const [step, setStep] = useState<number | null>(null);
  const token = useRef(0);

  const tour = async () => {
    if (touring) {
      token.current++;
      stopSpeaking();
      setTouring(false);
      setStep(null);
      return;
    }
    const me = ++token.current;
    setTouring(true);
    for (let i = 0; i < DAY.length; i++) {
      if (token.current !== me) return;
      setStep(i);
      document.getElementById(`step-${i}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      await new Promise((r) => setTimeout(r, 700));
      const t0 = Date.now();
      await speak(L(DAY[i].reply, lang), lang);
      const rest = 3000 - (Date.now() - t0);
      if (rest > 0) await new Promise((r) => setTimeout(r, rest));
    }
    if (token.current === me) {
      setTouring(false);
      setStep(null);
      document.getElementById("try")?.scrollIntoView({ behavior: "smooth" });
    }
  };
  useEffect(
    () => () => {
      token.current++;
      stopSpeaking();
    },
    [],
  );

  return (
    <div>
      {/* HERO ---------------------------------------------------------------- */}
      <section className="mx-auto flex min-h-[calc(100dvh-8rem)] max-w-7xl flex-col items-center justify-center px-4 pb-12 pt-6 text-center">
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1.1, ease: EASE }}>
          <HeroLive lang={lang} touring={touring} onOrb={tour} />
        </motion.div>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }} className="mt-3 flex flex-wrap justify-center gap-2">
          <span className="chip bg-ink text-paper">
            <span className="live-dot" /> PM POSHAN · {L(["मिड-डे मील", "Mid-day meal"], lang)}
          </span>
          <span className={`chip border border-line bg-white/60 ${hi ? "hindi" : ""}`}>{L(["आवाज़-पहले · हर भारतीय भाषा के लिए", "Voice-first · built for every Indian language"], lang)}</span>
        </motion.div>
        <RevealHeadline
          key={lang}
          lead={L(["हर बच्चे की थाली का हिसाब —", "Every child's plate, accounted for —"], lang)}
          em={L(["बोलकर।", "by voice."], lang)}
          className={`display mt-3 max-w-5xl text-[clamp(2.4rem,6.4vw,5.2rem)] ${hi ? "hindi leading-[1.18]" : ""}`}
        />
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.75, duration: 0.8, ease: EASE }} className="mt-6 flex flex-wrap justify-center gap-3">
          <button onClick={() => startDemo("watch")} className="btn btn-ink">
            <Play size={15} fill="currentColor" />
            {L(["पूरा डेमो देखें · 3 मिनट", "Watch the demo · 3 min"], lang)}
          </button>
          <button onClick={() => startDemo("voice")} className="btn btn-ghost">
            <Mic size={15} />
            {L(["अपनी आवाज़ से आज़माएँ", "Try it with your voice"], lang)}
          </button>
          <a href="#problem" className="btn btn-ghost">
            {L(["समस्या पढ़ें", "Read the problem"], lang)} <ArrowDown size={16} />
          </a>
        </motion.div>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.55, duration: 1 }} className={`mt-6 max-w-2xl text-ink-2 ${hi ? "hindi text-xl leading-relaxed" : "text-lg"}`}>
          {L(
            ["सरकार हर स्कूली बच्चे को रोज़ पौष्टिक भोजन का वादा करती है। अन्नपूर्णा वॉइस यह पक्का करती है कि वह वादा थाली तक पहुंचे — रसोइया और शिक्षक बस अपनी भाषा में बोलते हैं, बाकी हिसाब ऐप रखता है।", "India promises every government school child a nutritious meal, every day. Annapurna Voice makes sure that promise reaches the plate — cooks and teachers simply speak in their own language, and the app keeps every record."],
            lang,
          )}
        </motion.p>
      </section>

      <SectionNav lang={lang} />

      {/* 01 PROBLEM ----------------------------------------------------------- */}
      <section id="problem" className="scroll-mt-32 bg-white/40 py-20">
        <div className="mx-auto max-w-7xl space-y-12 px-4">
          <SectionHead
            id="problem"
            lang={lang}
            title={
              <>
                {L(["पैसा और अनाज पहुंचता है।", "Funds and grain reach every school."], lang)} <em className="text-coral">{L(["थाली तक क्या पहुंचा — कोई नहीं जानता।", "What reaches the plate, no one knows."], lang)}</em>
              </>
            }
            sub={["PM POSHAN दुनिया की सबसे बड़ी स्कूल भोजन योजना है। पर उसका सबसे अहम हिस्सा — रसोई से बच्चे की थाली तक — आज भी अंदाज़े, कागज़ और चुप्पी पर चलता है। जो नापा नहीं जाता, वह सुधरता भी नहीं।", "PM POSHAN is the world's largest school meal programme. Yet its most important stretch — from the kitchen to the child's plate — still runs on guesswork, paper and silence. What isn't measured can't be improved."]}
          />
          <ScaleCounters lang={lang} />
          <ProblemQuestions lang={lang} />
          <ServedVsNourished lang={lang} />
          <WhyHard lang={lang} />
          <p className="mono text-[10px] text-ink-2/70">{L(["स्रोत: PM POSHAN मानक (शिक्षा मंत्रालय); लोकसभा उत्तर 2025; 674 बच्चे — संसद में सरकारी उत्तर।", "Sources: PM POSHAN norms (Ministry of Education); Lok Sabha replies 2025; 674 children — Govt. reply in Parliament."], lang)}</p>
        </div>
      </section>

      {/* 02 SOLUTION ---------------------------------------------------------- */}
      <section id="solution" className="mx-auto max-w-7xl scroll-mt-32 px-4 py-20">
        <SectionHead
          id="solution"
          lang={lang}
          title={
            <>
              {L(["अन्नपूर्णा वॉइस:", "Annapurna Voice:"], lang)} <em className="text-green">{L(["बोलिए, और हर हिसाब अपने आप।", "speak, and every record keeps itself."], lang)}</em>
            </>
          }
          sub={["एक वॉइस असिस्टेंट जो शिक्षक, रसोइए और माता-पिता की बात उनकी अपनी भाषा में समझता है। यह हर संख्या दोहराकर पुष्टि करता है, सरकारी मानक से सही मात्रा निकालता है, और पहली बार बताता है कि बच्चों को असल में कितना पोषण मिला।", "A voice assistant that understands teachers, cooks and parents in their own language — Hindi in this demo, any Indian language through simple language packs. It confirms every number aloud, calculates exact quantities from government norms, and — for the first time — shows how much nutrition children actually received."]}
        />
        <div className="mt-12">
          <BeforeAfterFlow lang={lang} />
        </div>
        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { tint: "bg-peach", icon: Scale, t: ["सही मात्रा, पूरा पोषण", "Right quantity, full nutrition"], d: ["हाजिरी बोलते ही मानक से हर सामग्री की ठीक मात्रा — चावल ही नहीं, दाल, सब्ज़ी और तेल भी। कोई चीज़ कम निकली तो तुरंत चेतावनी: ‘प्रोटीन कम पड़ेगा’।", "The moment attendance is spoken: exact amounts of every ingredient — not just rice, but dal, vegetables and oil. If anything is short, an instant warning: ‘protein at risk’."], solves: "Q1" },
            { tint: "bg-lav", icon: ClipboardList, t: ["रजिस्टर अपने आप", "Registers that fill themselves"], d: ["हाजिरी, स्टॉक, चखना — सब बोलकर दर्ज। रोज़ की SMS रिपोर्ट और CSV डाउनलोड तैयार।", "Attendance, stock, tasting — all logged by voice. Daily SMS report and CSV exports, ready."], solves: "Q1–Q4" },
            { tint: "bg-mint", icon: Utensils, t: ["थाली और घर का सच", "Truth from the plate and home"], d: ["बचे खाने से % खाया और कैलोरी; शाम को माता-पिता की कॉल से स्वाद और भूख का पता।", "Leftovers give % eaten and calories; an evening parent call captures taste and hunger."], solves: "Q2 · Q4" },
            { tint: "bg-pink", icon: ShieldCheck, t: ["सुरक्षा जांच", "Safety inspection"], d: ["गुणवत्ता की शिकायत पर वह खाना जांच तक रोका जाता है, हेडमास्टर को सूचना जाती है, और जांच का नतीजा रजिस्टर में दर्ज होता है।", "A quality complaint holds that dish for inspection, informs the head teacher, and records the outcome in the register."], solves: "Q3" },
          ].map((c, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08, duration: 0.7, ease: EASE }} className={`flex flex-col rounded-[24px] ${c.tint} p-6`}>
              <div className="flex items-center justify-between">
                <c.icon size={24} />
                <span className="chip bg-white/70 !text-xs">
                  <Check className="h-3.5 w-3.5 text-green" /> {L(["जवाब:", "Answers"], lang)} {c.solves}
                </span>
              </div>
              <div className={`mt-6 text-xl font-semibold ${hi ? "hindi" : ""}`}>{L(c.t as P, lang)}</div>
              <p className={`mt-2 text-ink-2 ${hi ? "hindi text-lg leading-relaxed" : ""}`}>{L(c.d as P, lang)}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-20">
        <ProofStrip lang={lang} />
      </section>

      {/* 03 HOW IT WORKS ------------------------------------------------------- */}
      <section id="how" className="scroll-mt-32 bg-white/40 py-20">
        <div className="mx-auto max-w-7xl px-4">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <SectionHead
              id="how"
              lang={lang}
              title={
                <>
                  {L(["एक स्कूल, एक दिन —", "One school, one day —"], lang)} <em className="text-blue">{L(["पूरा लूप।", "the full loop."], lang)}</em>
                </>
              }
              sub={["सुबह की हाजिरी से शाम की कॉल तक — कौन क्या बोलता है, और अन्नपूर्णा क्या करती है।", "From morning attendance to the evening call — who says what, and what Annapurna does."]}
            />
            <button onClick={tour} className="btn btn-ink">
              {touring ? <Square size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
              {touring ? L(["रोकें", "Stop"], lang) : L(["सुनकर देखें", "Play with voice"], lang)}
            </button>
          </div>
          <ol className="relative mt-12 space-y-3">
            <span className="absolute bottom-6 left-[27px] top-6 hidden w-px bg-ink/15 md:block" />
            {DAY.map((d, i) => {
              const on = step === i;
              return (
                <motion.li
                  id={`step-${i}`}
                  key={d.t}
                  initial={{ opacity: 0, x: -14 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.05, duration: 0.6, ease: EASE }}
                  animate={on ? { scale: 1.015 } : { scale: 1 }}
                  className={`relative grid grid-cols-1 gap-4 rounded-[24px] border p-5 transition-colors md:grid-cols-[56px_150px_1fr_1.2fr] md:items-center ${on ? "border-blue bg-white shadow-lg" : "border-line bg-white/80"}`}
                >
                  <span className={`relative z-10 grid h-14 w-14 place-items-center rounded-full ${d.critical ? "bg-coral/15 text-coral" : d.tint}`}>
                    <d.icon size={22} />
                  </span>
                  <div>
                    <div className="mono text-sm">{d.t}</div>
                    <div className={`font-semibold ${hi ? "hindi" : ""}`}>{L(d.who, lang)}</div>
                  </div>
                  <div className={`flex items-center gap-2 ${hi ? "hindi text-lg" : ""}`}>
                    {on ? <Wave bars={4} className="shrink-0 text-blue" /> : <Mic size={14} className="shrink-0 opacity-40" />}
                    <span className="italic">{L(d.said, lang)}</span>
                  </div>
                  <div className={`flex items-start gap-2 text-ink-2 ${hi ? "hindi text-lg" : ""}`}>
                    <ArrowRight size={16} className="mt-1.5 shrink-0 text-blue" />
                    <span>{L(d.result, lang)}</span>
                  </div>
                </motion.li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* 04 IMPACT ----------------------------------------------------------- */}
      <section id="impact" className="mx-auto max-w-7xl scroll-mt-32 px-4 py-20">
        <SectionHead
          id="impact"
          lang={lang}
          title={
            <>
              {L(["हर किसी का काम आसान,", "Easier for everyone,"], lang)} <em className="text-green">{L(["बच्चे का पोषण पूरा।", "full nutrition for the child."], lang)}</em>
            </>
          }
          sub={["एक ही आवाज़ का लूप चार लोगों की मदद करता है — और पूरा सिस्टम पारदर्शी बनता है।", "One voice loop helps four groups of people — and makes the whole system transparent."]}
        />
        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Baby, tint: "bg-mint", t: ["बच्चे", "Children"], d: ["पूरा, सुरक्षित और बेहतर स्वाद वाला भोजन — मानक के हिसाब से।", "A full, safe and better-tasting meal — as per the norm."] },
            { icon: ChefHat, tint: "bg-peach", t: ["रसोइए", "Cooks"], d: ["कोई फ़ॉर्म नहीं, कोई अंदाज़ा नहीं। बोलिए और सुनिए।", "No forms, no guesswork. Just speak and listen."] },
            { icon: GraduationCap, tint: "bg-lav", t: ["शिक्षक व हेडमास्टर", "Teachers & heads"], d: ["रजिस्टर और रिपोर्ट समय पर, सटीक — पढ़ाने का समय बचता है।", "Registers and reports on time, accurate — more time to teach."] },
            { icon: Landmark, tint: "bg-sky", t: ["अधिकारी", "Officials"], d: ["पूरे ब्लॉक की असल तस्वीर, अलर्ट और स्कोर — एक नज़र में।", "The real picture of the whole block — alerts and scores at a glance."] },
          ].map((c, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08, duration: 0.7, ease: EASE }} className={`rounded-[24px] ${c.tint} p-6`}>
              <c.icon size={26} />
              <div className={`mt-8 text-2xl font-semibold ${hi ? "hindi" : ""}`}>{L(c.t as P, lang)}</div>
              <p className={`mt-2 text-ink-2 ${hi ? "hindi text-lg leading-relaxed" : ""}`}>{L(c.d as P, lang)}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* 05 TRY ---------------------------------------------------------------- */}
      <TrySection />
    </div>
  );
}

/* ------------------------------------------------------------------ 05 try it */

function TrySection() {
  const { lang, go } = useStore();
  const hi = lang === "hi";
  const doors: { page: Page; Icon: typeof Phone; color: string; title: P; fixes: P; say: P }[] = [
    { page: "teacher", Icon: GraduationCap, color: "#f0d7ff", title: ["शिक्षक स्क्रीन", "Teacher screen"], fixes: ["Q3 — सुरक्षा · हाजिरी और रजिस्टर", "Q3 — safety · attendance & registers"], say: ["“पहली 28, दूसरी 31”", "“Class 1 28, class 2 31”"] },
    { page: "kitchen", Icon: ChefHat, color: "#ffe2bf", title: ["रसोई स्क्रीन", "Kitchen screen"], fixes: ["Q1 · Q2 — मात्रा और थाली", "Q1 · Q2 — quantity & plate"], say: ["“आधा भगोना चावल बचा”", "“Half a pot of rice left”"] },
    { page: "parent", Icon: Phone, color: "#ffd6f4", title: ["माता-पिता कॉल", "Parent call"], fixes: ["Q4 — बच्चों की आवाज़", "Q4 — children's voice"], say: ["“दाल नमकीन थी”", "“The dal was salty”"] },
    { page: "dashboard", Icon: LayoutDashboard, color: "#d6f0e0", title: ["डैशबोर्ड", "Dashboard"], fixes: ["Q1–Q4 — सबका जवाब, एक जगह", "Q1–Q4 — every answer, one view"], say: ["“आज कितना खाया?”", "“How much was eaten today?”"] },
  ];
  return (
    <section id="try" className="scroll-mt-32 bg-white/40 py-20">
      <div className="mx-auto max-w-7xl px-4">
        <SectionHead
          id="try"
          lang={lang}
          title={
            <>
              {L(["अब", "Now"], lang)} <em className="text-blue">{L(["खुद बोलकर देखिए।", "try it by voice."], lang)}</em>
            </>
          }
          sub={["चारों स्क्रीन असली डेटा पर चलती हैं। माइक न हो तो हर स्क्रीन पर दिए वाक्य दबाइए।", "All four screens run on live data. No mic? Tap the sample phrases on each screen."]}
        />
        <div className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {doors.map((d, i) => (
            <motion.button
              key={d.page}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.08, duration: 0.7, ease: EASE }}
              whileHover={{ y: -6 }}
              onClick={() => go(d.page)}
              className="group flex h-full flex-col rounded-[24px] p-6 text-left"
              style={{ background: d.color }}
            >
              <d.Icon size={26} />
              <div className={`display mt-8 text-3xl ${hi ? "hindi" : ""}`}>{L(d.title, lang)}</div>
              <div className={`mt-2 text-sm font-semibold text-ink-2 ${hi ? "hindi text-base" : ""}`}>{L(d.fixes, lang)}</div>
              <div className={`mt-auto flex items-center justify-between pt-6 ${hi ? "hindi" : "text-sm"}`}>
                <span className="italic opacity-75">{L(d.say, lang)}</span>
                <ArrowRight className="h-5 w-5 shrink-0 transition group-hover:translate-x-1" />
              </div>
            </motion.button>
          ))}
        </div>
        <TryLive />
        <p className={`mt-10 text-center text-sm text-ink-2 ${hi ? "hindi text-base" : ""}`}>
          {L(["डेमो स्कूल काल्पनिक है · Scaler × Wispr ‘India Runs on Voice’ के लिए बनाया गया", "The demo school is fictional · Built for Scaler × Wispr ‘India Runs on Voice’"], lang)}
        </p>
      </div>
    </section>
  );
}

const INTENT: Record<string, P> = {
  attendance: ["हाजिरी", "attendance"], correction: ["सुधार", "correction"], confirm: ["हाँ", "yes"], deny: ["नहीं", "no"],
  stock_receive: ["स्टॉक आया", "stock in"], stock_issue: ["सामान निकाला", "stock out"], plan: ["आज का मेन्यू", "today's plan"],
  next_step: ["अगला स्टेप", "next step"], repeat: ["दोहराएं", "repeat"], tasting: ["चखना", "tasting"], leftover: ["बचा खाना", "leftover"],
  feedback: ["फ़ीडबैक", "feedback"], help: ["मदद", "help"], unknown: ["समझ नहीं आया", "not understood"],
};

function TryLive() {
  const { lang, provider } = useStore();
  const hi = lang === "hi";
  const [text, setText] = useState("");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [res, setRes] = useState<Record<string, any> | null>(null);
  const [busy, setBusy] = useState(false);
  const role: Role = "teacher";
  const run = async (t: string) => {
    if (!t.trim()) return;
    setText(t);
    setBusy(true);
    try {
      setRes(await api.parse(t, role));
    } finally {
      setBusy(false);
    }
  };
  const voice = useVoice({ lang, provider, onFinal: run });
  const chips: string[] = [];
  if (res) {
    Object.entries(res.classes ?? {}).forEach(([g, n]) => chips.push(`${g === "0" ? "BV" : `C${g}`} → ${n}`));
    Object.entries(res.stage_totals ?? {}).forEach(([k, n]) => chips.push(`${k} → ${n}`));
    if (res.item) chips.push(String(res.item));
    if (res.qty != null) chips.push(`${res.qty}${res.unit ? " " + res.unit : ""}`);
    if (res.dish) chips.push(String(res.dish));
    (res.danger ?? []).forEach((d: string) => chips.push(`⛔ ${issueLabel(d, lang)}`));
    (res.issues ?? []).forEach((d: string) => chips.push(issueLabel(d, lang)));
  }
  const examples = hi ? ["साढ़े सात किलो चावल आया", "पहली 28 दूसरी 31", "आधा भगोना चावल बचा"] : ["saadhe saat kilo chawal aaya", "pehli 28 dusri 31", "aadha bhagona chawal bacha"];
  const intent = String(res?.intent ?? "");
  return (
    <div className="mx-auto mt-10 max-w-2xl rounded-[24px] border border-line bg-white/80 p-5">
      <div className={`mb-3 text-center text-sm font-semibold ${hi ? "hindi text-base" : ""}`}>{L(["कुछ भी बोलिए — देखिए अन्नपूर्णा क्या समझती है", "Say anything — see what Annapurna understands"], lang)}</div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(text);
        }}
      >
        <button type="button" onClick={() => (voice.state === "listening" ? voice.stop() : voice.start())} className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${voice.state === "listening" ? "bg-blue text-white" : "bg-ink text-paper"}`} aria-label="speak">
          {voice.state === "listening" ? <Wave bars={3} /> : voice.state === "processing" ? <Dots /> : <Mic size={20} />}
        </button>
        <input value={voice.interim || text} onChange={(e) => setText(e.target.value)} placeholder={examples[0]} className={`min-w-0 flex-1 rounded-full border border-line bg-white px-5 outline-none placeholder:text-ink/35 focus:border-blue ${hi ? "hindi text-lg" : ""}`} />
        <button className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-line bg-white" aria-label="parse">
          <Send size={18} />
        </button>
      </form>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        {examples.map((e) => (
          <button key={e} onClick={() => run(e)} className={`rounded-full border border-line px-3 py-1 text-xs text-ink-2 hover:bg-white hover:text-ink ${hi ? "hindi text-sm" : ""}`}>
            “{e}”
          </button>
        ))}
      </div>
      <AnimatePresence>
        {(busy || res) && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {busy ? (
              <Dots />
            ) : (
              <>
                <span className={`chip ${intent === "unknown" ? "bg-ink/10" : res?.tasting === "hold" ? "bg-coral text-white" : "bg-mint"} ${hi ? "hindi" : ""}`}>↳ {L(INTENT[intent] ?? [intent, intent], lang)}</span>
                {chips.map((c) => (
                  <motion.span key={c} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className="chip mono border border-line bg-white !text-[12px]">
                    {c}
                  </motion.span>
                ))}
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      <p className="mono mt-3 text-center text-[10px] text-ink-2/70">{L(["यह असली पार्सर है — बिना AI, बिना इंटरनेट key।", "This is the real parser — no AI, no API key."], lang)}</p>
    </div>
  );
}
