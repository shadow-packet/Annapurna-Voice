import { AnimatePresence, motion } from "motion/react";
import { PhoneCall, PhoneOff, Play, ShieldCheck, Shuffle } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { EASE, Timecode } from "../components/ui";
import { VoiceConsole } from "../components/VoiceConsole";
import { api, type CallTarget, type Turn } from "../lib/api";
import { CLASS_LABEL, PHRASES, issueLabel } from "../lib/i18n";
import { stopSpeaking } from "../lib/speech";
import { useStore } from "../lib/store";

type Status = "queued" | "dialing" | "live" | "done";
interface Outcome {
  sentiment?: number;
  issues?: string[];
  hungry?: boolean | null;
  danger?: string[];
  dish?: string | null;
}

const DISH: Record<string, [string, string]> = {
  rice: ["चावल", "rice"], pulse: ["दाल/सांभर", "dal/sambar"], main: ["खिचड़ी/पुलाव", "khichdi/pulao"], veg: ["सब्ज़ी", "sabzi"], roti: ["रोटी", "roti"], food: ["खाना", "food"],
};

export default function ParentCall() {
  const { lang, snap, refresh } = useStore();
  const hi = lang === "hi";
  const [targets, setTargets] = useState<CallTarget[]>([]);
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [active, setActive] = useState<number>(-1);
  const [greeting, setGreeting] = useState<Turn | null>(null);
  const [running, setRunning] = useState(false);
  const [secs, setSecs] = useState(0);
  const runningRef = useRef(false);
  runningRef.current = running;

  useEffect(() => {
    api.callsPlan(5).then(setTargets).catch(() => {});
  }, []);

  const current = active >= 0 ? targets[active] : null;
  const phase: Status | null = current ? status[current.id] : null;

  useEffect(() => {
    if (phase !== "live") return;
    setSecs(0);
    const id = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [phase, active]);

  const dial = useCallback(
    async (i: number) => {
      const t = targets[i];
      if (!t) return;
      setActive(i);
      setStatus((s) => ({ ...s, [t.id]: "dialing" }));
      const [turn] = await Promise.all([api.startCall(`call-${t.id}-${Date.now()}`, "hi"), new Promise((r) => setTimeout(r, 2200))]);
      setStatus((s) => ({ ...s, [t.id]: "live" }));
      setGreeting(turn);
    },
    [targets],
  );

  const start = () => {
    setRunning(true);
    const next = targets.findIndex((t) => status[t.id] !== "done");
    dial(next >= 0 ? next : 0);
  };

  const onTurn = (t: Turn) => {
    if (!current) return;
    const c = t.card as { summary?: Outcome } | null;
    if (c?.summary) setOutcomes((o) => ({ ...o, [current.id]: c.summary! }));
    if (t.done) {
      setTimeout(() => {
        setStatus((s) => ({ ...s, [current.id]: "done" }));
        refresh();
        const next = targets.findIndex((x, k) => k > active && status[x.id] !== "done");
        if (runningRef.current && next >= 0) setTimeout(() => dial(next), 1200);
        else setRunning(false);
      }, 3500);
    }
  };

  const hangUp = () => {
    stopSpeaking();
    if (current) setStatus((s) => ({ ...s, [current.id]: "done" }));
    setRunning(false);
  };

  const done = targets.filter((t) => status[t.id] === "done");
  const happy = done.filter((t) => (outcomes[t.id]?.sentiment ?? 0) > 0).length;
  const issues = done.filter((t) => (outcomes[t.id]?.issues ?? []).length || (outcomes[t.id]?.danger ?? []).length).length;
  const mmss = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
  const dishName = snap ? (hi ? snap.dish.hi : snap.dish.en) : "";

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 items-start gap-8 px-4 py-8 lg:grid-cols-[1.15fr_auto]">
      {/* CAMPAIGN */}
      <section>
        <Timecode t="18:30" label={hi ? "शाम · पालकों से कॉल" : "Evening · parent calls"} />
        <h1 className={`display mt-3 text-4xl md:text-5xl ${hi ? "hindi" : ""}`}>
          {hi ? (
            <>
              बच्चे <em className="text-coral">घर पर</em> सच बताते हैं
            </>
          ) : (
            <>
              Children tell the truth <em className="text-coral">at home</em>
            </>
          )}
        </h1>
        <p className={`mt-3 max-w-xl text-ink-2 ${hi ? "hindi text-lg" : ""}`}>
          {hi
            ? `हर शाम अन्नपूर्णा कुछ पालकों को रैंडम चुनकर कॉल करती है और आज के खाने (${dishName}) के बारे में पूछती है — 40 सेकंड, बिना नाम।`
            : `Every evening Annapurna calls a few parents picked at random and asks about today's meal (${dishName}) — 40 seconds, no names.`}
        </p>

        <div className="card mt-6 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Shuffle size={16} className="text-blue" />
              <span className={`font-semibold ${hi ? "hindi" : ""}`}>{hi ? `आज की कॉल सूची — ${targets.length} पालक, रैंडम` : `Tonight's call list — ${targets.length} parents, random`}</span>
            </div>
            <button onClick={start} disabled={running || done.length === targets.length} className="btn btn-ink disabled:opacity-40">
              <Play size={15} fill="currentColor" /> {hi ? "कॉल शुरू करें" : "Start calls"}
            </button>
          </div>
          <ul className="mt-4 space-y-2">
            {targets.map((t, i) => {
              const st = status[t.id] ?? "queued";
              const o = outcomes[t.id];
              return (
                <motion.li
                  key={t.id}
                  layout
                  className={`flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 transition-colors ${i === active && st !== "done" ? "border-blue bg-sky/60" : "border-line bg-white/70"}`}
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-pink font-semibold">{t.grade === 0 ? "BV" : t.grade}</span>
                  <div className="min-w-0 flex-1">
                    <div className={`font-semibold ${hi ? "hindi" : "text-sm"}`}>
                      {hi ? `${CLASS_LABEL.hi[t.grade]} के बच्चे के पालक` : `Parent of a ${CLASS_LABEL.en[t.grade]} child`}
                    </div>
                    <div className="mono flex items-center gap-2 text-[11px] text-ink-2">
                      {t.phone}
                      <span className="inline-flex items-center gap-1 text-green">
                        <ShieldCheck size={11} /> {hi ? "सहमति" : "consented"}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {st === "queued" && <span className="chip bg-ink/5 !text-xs">{hi ? "कतार में" : "Queued"}</span>}
                    {st === "dialing" && (
                      <span className="chip bg-amber/30 !text-xs">
                        <PhoneCall size={12} className="animate-pulse" /> {hi ? "कॉल हो रही है" : "Dialing…"}
                      </span>
                    )}
                    {st === "live" && (
                      <span className="chip bg-green !text-xs text-white">
                        <span className="live-dot !bg-white" /> {hi ? "बात हो रही है" : "On call"}
                      </span>
                    )}
                    {st === "done" && (
                      <>
                        <span className="text-lg">{o?.danger?.length ? "🚨" : (o?.sentiment ?? 0) > 0 ? "😊" : (o?.sentiment ?? 0) < 0 ? "☹️" : "😐"}</span>
                        {o?.dish && <span className={`chip bg-white !text-xs ${hi ? "hindi" : ""}`}>{(DISH[o.dish] ?? [o.dish, o.dish])[hi ? 0 : 1]}</span>}
                        {(o?.issues ?? []).map((x) => (
                          <span key={x} className={`chip bg-pink !text-xs ${hi ? "hindi" : ""}`}>
                            {issueLabel(x, lang)}
                          </span>
                        ))}
                        {o?.hungry === false && <span className="chip bg-mint !text-xs">{hi ? "पेट भरा" : "full"}</span>}
                      </>
                    )}
                  </div>
                </motion.li>
              );
            })}
          </ul>
          <div className="mt-4 grid grid-cols-3 gap-3">
            {[
              [hi ? "कॉल पूरी" : "Calls done", `${done.length}/${targets.length}`],
              [hi ? "खुश" : "Happy", String(happy)],
              [hi ? "शिकायत" : "Issues", String(issues)],
            ].map(([l, v]) => (
              <div key={l} className="rounded-2xl bg-paper-2/70 p-3">
                <div className="tc">{l}</div>
                <div className="display text-3xl">{v}</div>
              </div>
            ))}
          </div>
          {done.length === targets.length && targets.length > 0 && (
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={`mt-4 rounded-2xl bg-mint p-3 text-sm ${hi ? "hindi text-base" : ""}`}>
              {hi ? "सभी कॉल पूरी। शिकायतें कल सुबह कुक तक सीख बनकर पहुंचेंगी और डैशबोर्ड पर दिख रही हैं।" : "All calls done. Complaints reach the cook as tomorrow morning's tip, and show on the dashboard now."}
            </motion.p>
          )}
        </div>
        <p className="mono mt-3 text-[11px] text-ink-2">
          {hi ? "राउंड 2: कॉल ब्राउज़र में सिम्युलेट होती हैं। पायलट में असली फ़ोन कॉल (Exotel/Bolna)। नाम या ऑडियो सेव नहीं।" : "Round 2: calls are simulated in the browser. Real phone calls (Exotel/Bolna) in the pilot. No names or audio stored."}
        </p>
      </section>

      {/* PHONE */}
      <div data-focus="phone" className="relative mx-auto w-[360px] max-w-full rounded-[48px] bg-ink p-3 shadow-[0_40px_90px_-30px_rgba(0,0,0,.6)] lg:sticky lg:top-24">
        <div className="absolute left-1/2 top-3 z-10 h-6 w-28 -translate-x-1/2 rounded-b-2xl bg-ink" />
        <div className="relative flex h-[660px] flex-col overflow-hidden rounded-[38px] bg-paper">
          <div className="flex items-center gap-3 border-b border-line bg-white/70 px-5 pb-3 pt-9">
            <div className="grid h-10 w-10 place-items-center rounded-full bg-amber text-lg">🍲</div>
            <div className="flex-1">
              <div className="font-semibold">{hi ? "अन्नपूर्णा · स्कूल भोजन" : "Annapurna · School meal"}</div>
              <div className="mono text-[11px] opacity-60">
                {current ? `${current.phone} · ${phase === "live" ? mmss : phase === "dialing" ? (hi ? "रिंग हो रही है…" : "ringing…") : hi ? "कॉल खत्म" : "ended"}` : hi ? "कॉल शुरू नहीं हुई" : "No active call"}
              </div>
            </div>
            {phase === "live" && (
              <button onClick={hangUp} className="grid h-9 w-9 place-items-center rounded-full bg-coral text-white" aria-label="hang up">
                <PhoneOff size={16} />
              </button>
            )}
          </div>
          <div className="relative flex-1 overflow-hidden px-3">
            <AnimatePresence mode="wait">
              {phase === "live" ? (
                <motion.div key={`live-${active}`} className="h-full" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.5, ease: EASE }}>
                  <VoiceConsole role="parent" phrases={PHRASES.parent[lang]} accent="#ff6c4c" external={greeting} onTurn={onTurn} compact />
                </motion.div>
              ) : (
                <motion.div key={`idle-${active}-${phase}`} className="flex h-full flex-col items-center justify-center text-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <div className="relative grid place-items-center">
                    {phase === "dialing" &&
                      [0, 1, 2].map((k) => (
                        <motion.span key={k} className="absolute h-24 w-24 rounded-full border-2 border-green" animate={{ scale: [1, 2.2], opacity: [0.7, 0] }} transition={{ duration: 1.6, repeat: Infinity, delay: k * 0.5, ease: "easeOut" }} />
                      ))}
                    <motion.div
                      animate={phase === "dialing" ? { rotate: [0, -12, 12, -12, 0] } : {}}
                      transition={{ duration: 0.6, repeat: phase === "dialing" ? Infinity : 0 }}
                      className={`relative grid h-24 w-24 place-items-center rounded-full text-white shadow-lg ${phase === "dialing" ? "bg-green" : "bg-ink/80"}`}
                    >
                      <PhoneCall size={34} />
                    </motion.div>
                  </div>
                  <div className={`display mt-8 text-2xl ${hi ? "hindi" : ""}`}>
                    {phase === "dialing"
                      ? hi
                        ? `${CLASS_LABEL.hi[current!.grade]} के पालक को कॉल…`
                        : `Calling a ${CLASS_LABEL.en[current!.grade]} parent…`
                      : done.length === targets.length && targets.length
                        ? hi
                          ? "आज की सभी कॉल पूरी"
                          : "All of tonight's calls done"
                        : hi
                          ? "‘कॉल शुरू करें’ दबाइए"
                          : "Press ‘Start calls’"}
                  </div>
                  <p className={`mt-2 px-6 text-sm text-ink-2 ${hi ? "hindi" : ""}`}>{hi ? "पालक बनकर जवाब दीजिए — बोलकर या वाक्य दबाकर।" : "Answer as the parent — by voice or by tapping a phrase."}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
