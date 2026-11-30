import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import type { Lang } from "../lib/api";
import { MicOrb } from "./MicOrb";
import { EASE } from "./ui";

type P = [string, string];
const L = (p: P, lang: Lang) => (lang === "hi" ? p[0] : p[1]);

const LINES: { said: P; result: P }[] = [
  { said: ["पहली 28, दूसरी 31", "Class one 28, two 31"], result: ["हाजिरी: 59 बच्चे", "Attendance: 59 children"] },
  { said: ["चावल सवा 28 किलो ले लिया", "Took 28 and a quarter kilo rice"], result: ["स्टॉक −28.25 kg", "Stock −28.25 kg"] },
  { said: ["खाना चखा, स्वाद ठीक है", "Tasted the food, it's fine"], result: ["चखने का रजिस्टर ✓", "Tasting register ✓"] },
  { said: ["आधा भगोना चावल बचा", "Half a pot of rice left"], result: ["96% खाया", "96% eaten"] },
];

/** The mic "hears" a sentence: each word floats up out of the mic into a speech bubble,
 *  then the sentence turns into a record chip. Cycles through a school day. */
export function HeroLive({ lang, touring, onOrb }: { lang: Lang; touring: boolean; onOrb: () => void }) {
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(0);
  const [done, setDone] = useState(false);
  const [level, setLevel] = useState(0);
  const line = LINES[i];
  const words = line.said[0].split(" "); // what the user actually says (Hindi in this demo)
  const listening = !done && !touring;

  useEffect(() => {
    setShown(0);
    setDone(false);
    const timers: number[] = [];
    words.forEach((_, k) => timers.push(window.setTimeout(() => setShown(k + 1), 500 + k * 330)));
    const end = 500 + words.length * 330;
    timers.push(window.setTimeout(() => setDone(true), end + 300));
    timers.push(window.setTimeout(() => setI((x) => (x + 1) % LINES.length), end + 2700));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, lang]);

  useEffect(() => {
    if (!listening) {
      setLevel(0);
      return;
    }
    const id = setInterval(() => setLevel(0.15 + Math.random() * 0.55), 110);
    return () => clearInterval(id);
  }, [listening]);

  return (
    <div className="flex flex-col items-center">
      <MicOrb state={touring ? "speaking" : listening ? "listening" : "idle"} level={level} onClick={onOrb} size={96} label="demo" />
      {/* speech bubble with a tail pointing up at the mic */}
      <div className="relative -mt-3">
        <span className="absolute -top-[7px] left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 border-l border-t border-line bg-white" />
        <div className={`relative flex min-h-[52px] min-w-[220px] items-center justify-center gap-x-[0.35em] rounded-2xl border border-line bg-white px-5 py-2.5 shadow-[0_10px_30px_-12px_rgba(0,0,0,.25)] hindi text-xl`}>
          <AnimatePresence mode="popLayout">
            {words.slice(0, shown).map((w, k) => (
              <motion.span
                key={`${i}-${lang}-${k}`}
                initial={{ opacity: 0, y: -46, scale: 0.4, filter: "blur(4px)" }}
                animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.55, ease: EASE }}
                className="inline-block"
              >
                {w}
              </motion.span>
            ))}
          </AnimatePresence>
          {shown === 0 && <span className="caret text-ink-2/50" />}
        </div>
      </div>
      {lang === "en" && (
        <div className="mt-1.5 h-5 text-sm italic text-ink-2">
          <AnimatePresence mode="wait">
            {shown > 0 && (
              <motion.span key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
                “{line.said[1]}”
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      )}
      {/* the sentence becomes a record */}
      <div className="mt-2 h-9">
        <AnimatePresence mode="wait">
          {done && (
            <motion.span
              key={`${i}-${lang}`}
              initial={{ opacity: 0, y: -8, scale: 0.85 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.5, ease: EASE }}
              className={`chip !py-1.5 bg-mint font-semibold text-green ${lang === "hi" ? "hindi !text-base" : "!text-sm"}`}
            >
              ↳ {L(line.result, lang)}
            </motion.span>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/** Headline: words rise from behind a mask; the emphasised words get a hand-drawn sound-wave underline. */
export function RevealHeadline({ lead, em, className }: { lead: string; em: string; className: string }) {
  const words = lead.split(" ");
  return (
    <h1 className={className}>
      {words.map((w, k) => (
        <span key={k} className="-mt-[0.3em] inline-block overflow-hidden pb-[0.14em] pt-[0.3em] align-bottom">
          <motion.span className="inline-block" initial={{ y: "110%" }} animate={{ y: 0 }} transition={{ delay: 0.25 + k * 0.07, duration: 0.9, ease: EASE }}>
            {w}&nbsp;
          </motion.span>
        </span>
      ))}
      <span className="relative inline-block overflow-visible">
        <span className="-mt-[0.3em] inline-block overflow-hidden pb-[0.14em] pt-[0.3em] align-bottom">
          <motion.em className="inline-block text-blue" initial={{ y: "110%" }} animate={{ y: 0 }} transition={{ delay: 0.3 + words.length * 0.07, duration: 0.9, ease: EASE }}>
            {em}
          </motion.em>
        </span>
        <svg viewBox="0 0 300 24" preserveAspectRatio="none" className="pointer-events-none absolute -bottom-[0.12em] left-0 h-[0.28em] w-full" aria-hidden>
          <motion.path
            d="M2 12 C 20 2, 30 22, 48 12 S 78 2, 96 12 S 126 22, 144 12 S 174 2, 192 12 S 222 22, 240 12 S 270 2, 298 12"
            fill="none"
            stroke="#ffa946"
            strokeWidth="4"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ delay: 0.9 + words.length * 0.07, duration: 1.2, ease: EASE }}
          />
        </svg>
      </span>
    </h1>
  );
}
