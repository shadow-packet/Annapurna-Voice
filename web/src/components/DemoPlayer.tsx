import { AnimatePresence, motion } from "motion/react";
import { ChefHat, GraduationCap, LayoutDashboard, Mic, Pause, Phone, Play, RotateCcw, SkipForward, Volume2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Director, PARTS, type DemoState, type Mode, type Speaker } from "../demo/director";
import { useStore, type Page } from "../lib/store";
import { EASE } from "./ui";

/** Start the guided demo from anywhere: window.dispatchEvent(new CustomEvent("av-demo", { detail: "watch" | "voice" })). */
export const startDemo = (mode: Mode) => window.dispatchEvent(new CustomEvent("av-demo", { detail: mode }));

const WHO: Record<Speaker, { label: string; cls: string }> = {
  narrator: { label: "", cls: "" },
  teacher: { label: "Teacher", cls: "bg-lav text-ink" },
  cook: { label: "Cook", cls: "bg-peach text-ink" },
  parent: { label: "Parent", cls: "bg-pink text-ink" },
  annapurna: { label: "Annapurna", cls: "bg-amber text-ink" },
};

const EXPLORE: { page: Page; title: string; sub: string; icon: typeof Mic; tint: string }[] = [
  { page: "teacher", title: "Teacher", sub: "Speak the headcount", icon: GraduationCap, tint: "bg-lav" },
  { page: "kitchen", title: "Kitchen", sub: "Quantities, stock, leftovers", icon: ChefHat, tint: "bg-peach" },
  { page: "parent", title: "Parent call", sub: "Answer as a parent", icon: Phone, tint: "bg-pink" },
  { page: "dashboard", title: "Dashboard", sub: "Score, actions, Ask", icon: LayoutDashboard, tint: "bg-mint" },
];

export function DemoPlayer() {
  const { go, refresh, voiceLang, setVoiceLang } = useStore();
  const voiceRef = useRef(voiceLang);
  voiceRef.current = voiceLang;
  const original = useRef<"hi" | "en">("hi");
  const [st, setSt] = useState<DemoState | null>(null);
  const [mode, setMode] = useState<Mode>("watch");
  const dir = useRef<Director | null>(null);

  useEffect(() => {
    const on = (e: Event) => {
      const m = (e as CustomEvent<Mode>).detail ?? "watch";
      setMode(m);
      // remember the visitor's own voice language once; a replay keeps that original
      if (!dir.current) original.current = voiceRef.current === "en" ? "en" : "hi";
      dir.current?.stop();
      const d = new Director(m, go, refresh, (s) => setSt({ ...s }), setVoiceLang, original.current);
      dir.current = d;
      d.start();
    };
    window.addEventListener("av-demo", on);
    return () => window.removeEventListener("av-demo", on);
  }, [go, refresh, setVoiceLang]);

  const close = () => {
    dir.current?.stop();
    dir.current = null;
    setSt(null);
  };

  if (!st || (!st.running && !st.ended)) return null;

  return createPortal(
    <>
      {/* end card */}
      <AnimatePresence>
        {st.ended && (
          <motion.div key="end" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto bg-paper/85 p-4 backdrop-blur-md">
            <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.8, ease: EASE }} className="w-full max-w-3xl text-center">
              <div className="tc">That was one school day</div>
              <h2 className="display mt-3 text-[clamp(2.2rem,5vw,3.8rem)] leading-tight">
                Every child's plate, <em className="text-blue">accounted for</em> — by voice.
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-ink-2">Now try it yourself. Every screen is live: tap the mic and speak in Hindi, English or Hinglish, or tap a suggested phrase.</p>
              <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
                {EXPLORE.map((x) => (
                  <button
                    key={x.page}
                    onClick={() => {
                      close();
                      go(x.page);
                    }}
                    className={`group rounded-3xl ${x.tint} p-5 text-left transition-transform hover:-translate-y-1`}
                  >
                    <x.icon size={22} />
                    <div className="display mt-6 text-2xl">{x.title}</div>
                    <div className="text-sm text-ink-2">{x.sub}</div>
                  </button>
                ))}
              </div>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <button onClick={() => startDemo(mode)} className="btn btn-ghost">
                  <RotateCcw size={15} /> Replay demo
                </button>
                {mode === "watch" && (
                  <button onClick={() => startDemo("voice")} className="btn btn-ghost">
                    <Mic size={15} /> Replay with my voice
                  </button>
                )}
                <button onClick={close} className="btn btn-ink">
                  Explore the app
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* your turn */}
      <AnimatePresence>
        {st.running && st.turn && <TurnCard key={`${st.part}-${st.turn.role}`} st={st} onChoose={(c) => dir.current?.choose(c)} />}
      </AnimatePresence>

      {/* control bar */}
      {st.running && (
        <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.6, ease: EASE }} className="fixed inset-x-2 bottom-2 z-[65] mx-auto max-w-[1040px] rounded-3xl bg-ink/95 text-paper shadow-[0_30px_80px_-30px_rgba(0,0,0,.7)] backdrop-blur sm:bottom-4">
          {/* day progress */}
          <div className="grid grid-cols-6 gap-1 px-4 pt-3">
            {PARTS.map((p, i) => (
              <div key={p.id} className="min-w-0">
                <div className="h-1 overflow-hidden rounded-full bg-white/15">
                  <motion.div className="h-full bg-amber" initial={false} animate={{ width: i < st.part ? "100%" : i === st.part ? "55%" : "0%" }} transition={{ duration: 0.8, ease: EASE }} />
                </div>
                <div className={`mono mt-1.5 truncate text-[10px] uppercase tracking-wider ${i === st.part ? "text-amber" : "text-white/45"}`}>
                  <span className="hidden sm:inline">{p.time ? `${p.time} · ` : ""}</span>
                  {p.label}
                </div>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-3 px-4 pb-3 pt-2">
            <div className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3">
              <AnimatePresence mode="wait">
                {st.listening ? (
                  <motion.div key="listen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-2 text-amber">
                    <span className="live-dot !bg-amber" /> Listening… speak now
                  </motion.div>
                ) : st.caption ? (
                  <motion.div key={st.caption.text} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.35 }} className="flex min-w-0 items-center gap-3">
                    {WHO[st.caption.who].label && <span className={`chip shrink-0 font-semibold ${WHO[st.caption.who].cls}`}>{WHO[st.caption.who].label}</span>}
                    <p className={`line-clamp-2 leading-snug ${st.caption.who === "narrator" ? "italic text-white/90" : ""} ${st.caption.hindi ? "hindi text-lg" : "text-[15px] sm:text-base"}`}>{st.caption.text}</p>
                  </motion.div>
                ) : (
                  <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 0.6 }} className="flex items-center gap-2 text-sm">
                    <Volume2 size={16} /> Guided demo · sound on
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button onClick={() => dir.current?.pause(!st.paused)} className="grid h-10 w-10 place-items-center rounded-full bg-white/10 hover:bg-white/20" aria-label={st.paused ? "resume" : "pause"}>
                {st.paused ? <Play size={16} fill="currentColor" /> : <Pause size={16} fill="currentColor" />}
              </button>
              <button onClick={() => dir.current?.next()} disabled={st.part >= PARTS.length - 1} className="grid h-10 w-10 place-items-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30" aria-label="next part">
                <SkipForward size={16} />
              </button>
              <button onClick={close} className="grid h-10 w-10 place-items-center rounded-full bg-white/10 hover:bg-coral" aria-label="exit demo">
                <X size={16} />
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </>,
    document.body,
  );
}

function TurnCard({ st, onChoose }: { st: DemoState; onChoose: (c: "tap" | "mic" | "auto") => void }) {
  const t = st.turn!;
  const [left, setLeft] = useState(t.seconds);
  const [armed, setArmed] = useState(true);
  useEffect(() => {
    if (!armed || st.paused) return;
    if (left <= 0) {
      onChoose("auto");
      return;
    }
    const id = setTimeout(() => setLeft((x) => x - 1), 1000);
    return () => clearTimeout(id);
  }, [left, armed, st.paused, onChoose]);

  return (
    <motion.div
      initial={{ y: 30, opacity: 0, scale: 0.98 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      exit={{ y: 20, opacity: 0 }}
      transition={{ duration: 0.55, ease: EASE }}
      className="fixed inset-x-2 bottom-[118px] z-[66] mx-auto max-w-[620px] rounded-3xl border border-line bg-white p-5 shadow-[0_30px_80px_-30px_rgba(0,0,0,.45)] sm:bottom-[130px]"
    >
      <div className="flex items-center justify-between">
        <span className="chip bg-amber font-semibold text-ink">
          <Mic size={13} /> Your turn
        </span>
        {armed && <span className="mono text-xs text-ink-2">plays for you in {left}s</span>}
      </div>
      <p className="display mt-3 text-2xl leading-snug">{t.prompt}</p>
      <button
        onClick={() => {
          setArmed(false);
          onChoose("tap");
        }}
        className="mt-4 w-full rounded-2xl border border-dashed border-ink/25 bg-paper px-4 py-3 text-left hover:border-ink/50"
      >
        <div className="hindi text-xl">“{t.suggestion.hi}”</div>
        <div className="mt-0.5 text-sm text-ink-2">{t.suggestion.en} · tap to say this</div>
      </button>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          onClick={() => {
            setArmed(false);
            onChoose("mic");
          }}
          className="btn btn-ink flex-1 justify-center"
        >
          <Mic size={16} /> Speak it yourself
        </button>
        <button onClick={() => onChoose("auto")} className="btn btn-ghost">
          <Play size={15} /> Play for me
        </button>
      </div>
      <p className="mt-3 text-xs text-ink-2">Hindi, English or Hinglish. Annapurna understands what you say — the reply on screen is the app's own.</p>
    </motion.div>
  );
}
