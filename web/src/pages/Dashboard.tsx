import { AnimatePresence, motion } from "motion/react";
import { AlertOctagon, AlertTriangle, Download, Info, Mic, Send, Sparkles, Volume2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Bar } from "../components/Cards";
import { TrendChart } from "../components/TrendChart";
import { CountUp, Dots, EASE, ScoreRing, Timecode, Wave } from "../components/ui";
import { api, type Block, type HistoryRow, type Registers } from "../lib/api";
import { ASK_PHRASES, CLASS_LABEL, issueLabel } from "../lib/i18n";
import { speak, stopSpeaking, useVoice } from "../lib/speech";
import { useStore } from "../lib/store";
import { demo } from "../lib/demo";

type MainTab = "today" | "history" | "registers" | "block";

export default function Dashboard() {
  const { lang, snap, providers, refresh } = useStore();
  const hi = lang === "hi";
  const [tab, setTab] = useState<MainTab>("today");
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [regs, setRegs] = useState<Registers | null>(null);
  const [block, setBlock] = useState<Block | null>(null);

  const load = useCallback(() => {
    api.history(30).then(setHistory).catch(() => {});
    api.registers().then(setRegs).catch(() => {});
    api.block().then(setBlock).catch(() => {});
  }, []);
  useEffect(() => {
    load();
    const id = setInterval(load, 6000);
    return () => clearInterval(id);
  }, [load]);

  if (!snap) return <div className="grid h-[60vh] place-items-center"><Dots /></div>;
  const fb = snap.feedback;
  const happy = fb.calls ? Math.round((fb.positive / fb.calls) * 100) : null;
  const sc = snap.score;
  const protein = snap.nutrition.eaten?.primary.protein ?? snap.nutrition.supplied?.primary.protein ?? null;
  const open = snap.alerts.filter((a) => !a.done);
  const tabs: [MainTab, string][] = [
    ["today", hi ? "आज" : "Today"],
    ["history", hi ? "इतिहास" : "History"],
    ["registers", hi ? "रजिस्टर" : "Registers"],
    ["block", hi ? "ब्लॉक" : "Block"],
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Timecode t="19:00" label={hi ? "हेडमास्टर · ब्लॉक अधिकारी" : "Head teacher · block officer"} />
          <h1 className={`display mt-3 text-5xl md:text-6xl ${hi ? "hindi" : ""}`}>
            {hi ? (
              <>
                आज का <em className="text-green">सच</em>
              </>
            ) : (
              <>
                Today's <em className="text-green">truth</em>
              </>
            )}
          </h1>
          <div className={`mt-1 text-ink-2 ${hi ? "hindi" : ""}`}>
            {snap.school.name} · UDISE {snap.school.udise} · {snap.date}
          </div>
        </div>
        <Briefing />
      </div>

      <div className="flex gap-1 rounded-full border border-line bg-white/70 p-1 sm:w-fit">
        {tabs.map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={`relative flex-1 rounded-full px-4 py-2 text-sm font-semibold sm:flex-none ${tab === k ? "text-paper" : "text-ink-2"}`}>
            {tab === k && <motion.span layoutId="dashtab" className="absolute inset-0 rounded-full bg-ink" transition={{ duration: 0.45, ease: EASE }} />}
            <span className={`relative ${hi ? "hindi" : ""}`}>
              {label}
              {k === "today" && open.length > 0 && <span className="ml-1.5 rounded-full bg-coral px-1.5 text-[10px] text-white">{open.length}</span>}
            </span>
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.4, ease: EASE }} className="space-y-6">
          {tab === "today" && (
            <>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.25fr_1fr]">
                <div data-focus="score" className="card flex flex-col items-center p-6 sm:flex-row sm:gap-6">
                  <ScoreRing value={sc.total} label={hi ? "फ़ूड ट्रुथ" : "Food Truth"} />
                  <div className="mt-4 w-full flex-1 space-y-2 sm:mt-0">
                    <Bar label={hi ? "बच्चों ने खाया (35)" : "Children ate (35)"} value={sc.consumption} max={35} />
                    <Bar label={hi ? "पोषण बनाम मानक (20)" : "Nutrition vs norm (20)"} value={sc.nutrition} max={20} />
                    <Bar label={hi ? "पालकों की आवाज़ (30)" : "Parent voice (30)"} value={sc.parents} max={30} />
                    <Bar label={hi ? "रजिस्टर व चखना (15)" : "Registers & tasting (15)"} value={sc.process} max={15} />
                    {sc.capped && <div className="mono text-[11px] font-semibold text-coral">⏸ {hi ? "जांच बाकी — स्कोर 40 तक सीमित" : "Open inspection — score capped at 40"}</div>}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  {[
                    { l: hi ? "बच्चों को खाना" : "Children fed", v: snap.attendance.at ? snap.attendance.total : null, s: `/ ${snap.school.enrolled_total}`, d: 0, tint: "bg-lav" },
                    { l: hi ? "खाया गया" : "Eaten", v: snap.eaten !== null ? Math.round(snap.eaten * 100) : null, s: "%", d: 0, tint: "bg-peach" },
                    { l: hi ? "प्रोटीन / बच्चा" : "Protein / child", v: protein, s: `g / ${snap.nutrition.norms.primary.protein}`, d: 1, tint: protein !== null && protein < snap.nutrition.norms.primary.protein ? "bg-coral/25" : "bg-mint" },
                    { l: hi ? "खुश पालक" : "Happy parents", v: happy, s: "%", d: 0, tint: "bg-pink" },
                  ].map((k) => (
                    <div key={k.l} className={`flex h-full flex-col justify-between rounded-[28px] ${k.tint} p-5`}>
                      <div className={`text-sm font-medium opacity-80 ${hi ? "hindi" : ""}`}>{k.l}</div>
                      <div className="mt-3">
                        {k.v === null ? <span className="display text-5xl opacity-30">—</span> : <CountUp value={k.v} decimals={k.d} className="display text-5xl" />}
                        <span className="mono ml-1 text-sm opacity-60">{k.s}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.6fr_1fr]">
                <ActionInbox onDone={async (id) => { await api.actionDone(id); await refresh(); }} />
                <RoutineTimeline />
              </div>

              <AskAnnapurna enabled={!!providers?.ai.groq} />
            </>
          )}

          {tab === "history" && (
            <>
              <div className="card p-5">
                <TrendChart rows={history} lang={lang} />
              </div>
              <div className="card p-5">
                <div className="tc mb-3">{hi ? "पिछले दिनों के फ़्लैग" : "Flags from recent days"}</div>
                <div className="scroll-thin max-h-[360px] overflow-auto">
                  <table className="w-full text-left text-sm">
                    <tbody>
                      {[...history].reverse().slice(0, 20).map((r) => (
                        <tr key={r.date} className="border-b border-line">
                          <td className="mono py-2 pr-3 text-xs">{r.date}</td>
                          <td className="py-2 pr-3">{r.dish}</td>
                          <td className="mono py-2 pr-3">{r.children}</td>
                          <td className="mono py-2 pr-3">{r.eaten != null ? `${Math.round(r.eaten * 100)}%` : "—"}</td>
                          <td className="py-2 pr-3">
                            <span className={`display text-lg ${r.score >= 75 ? "text-green" : r.score >= 50 ? "text-[#b8620a]" : "text-coral"}`}>{r.score}</span>
                          </td>
                          <td className="py-2">
                            {r.tasting === "replaced" || r.tasting === "hold" ? (
                              <span className="chip bg-coral !py-0.5 text-white">{hi ? "सुरक्षा जांच" : "Safety inspection"}</span>
                            ) : r.alerts ? (
                              <span className="chip bg-amber/40 !py-0.5">{r.alerts} {hi ? "फ़्लैग" : r.alerts > 1 ? "flags" : "flag"}</span>
                            ) : (
                              <span className="chip bg-mint !py-0.5">✓</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {tab === "registers" && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[2fr_1fr]">
              <RegisterTabs regs={regs} />
              <div className="card h-full p-5">
                <div className="tc mb-3">{hi ? "स्टॉक" : "Stock"}</div>
                <ul className="space-y-3">
                  {snap.stock.map((s) => (
                    <li key={s.key}>
                      <div className="mb-1 flex justify-between text-sm">
                        <span className={hi ? "hindi" : ""}>{hi ? s.hi : s.en}</span>
                        <span className="mono">{s.balance_kg.toFixed(1)} kg</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-ink/10">
                        <motion.div className="h-full rounded-full bg-green" initial={{ width: 0 }} animate={{ width: `${Math.min(100, (s.balance_kg / 200) * 100)}%` }} transition={{ duration: 1, ease: EASE }} />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {tab === "block" && block && <BlockView block={block} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function ActionInbox({ onDone }: { onDone: (id: string) => Promise<void> }) {
  const { lang, snap } = useStore();
  const hi = lang === "hi";
  const items = snap?.alerts ?? [];
  const openCount = items.filter((a) => !a.done).length;
  return (
    <div className="card p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className={`text-xl font-semibold ${hi ? "hindi" : ""}`}>{hi ? "कार्रवाई ज़रूरी" : "Action needed"}</div>
        <span className={`chip ${openCount ? "bg-coral text-white" : "bg-mint"}`}>{openCount ? `${openCount} ${hi ? "खुले" : "open"}` : hi ? "सब ठीक" : "All clear"}</span>
      </div>
      {items.length === 0 ? (
        <div className={`rounded-2xl bg-mint/60 p-4 ${hi ? "hindi" : ""}`}>✓ {hi ? "आज कोई फ़्लैग नहीं" : "No flags today"}</div>
      ) : (
        <ul className="space-y-3">
          <AnimatePresence initial={false}>
            {items.map((a) => {
              const Icon = a.severity === "critical" ? AlertOctagon : a.severity === "warning" ? AlertTriangle : Info;
              const tint = a.done ? "border-line bg-white/50 opacity-60" : a.severity === "critical" ? "border-coral bg-coral/10" : a.severity === "warning" ? "border-amber bg-amber/10" : "border-line bg-sky/50";
              const ic = a.severity === "critical" ? "text-coral" : a.severity === "warning" ? "text-[#b8620a]" : "text-blue";
              return (
                <motion.li key={a.id} layout initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5, ease: EASE }} className={`rounded-2xl border p-4 ${tint}`}>
                  <div className="flex items-start gap-3">
                    <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${ic}`} />
                    <div className="min-w-0 flex-1">
                      <div className={`font-semibold ${a.done ? "line-through" : ""} ${hi ? "hindi" : ""}`}>{hi ? a.hi : a.en}</div>
                      <div className={`mt-1.5 flex items-start gap-2 text-ink-2 ${hi ? "hindi" : "text-sm"}`}>
                        <span className="mt-0.5 text-blue">→</span>
                        <span>{hi ? a.action_hi : a.action_en}</span>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <span className="chip bg-white !py-0.5 !text-[11px]">{a.owner}</span>
                        <span className="mono text-[10px] uppercase opacity-60">{a.severity}</span>
                      </div>
                    </div>
                    {a.done ? (
                      <span className="chip bg-mint !text-xs">✓ {hi ? "हो गया" : "Done"}</span>
                    ) : (
                      <button onClick={() => onDone(a.id)} className="chip shrink-0 border border-line bg-white !text-xs hover:bg-mint">
                        {hi ? "हो गया" : "Mark done"}
                      </button>
                    )}
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}

function RoutineTimeline() {
  const { lang, snap } = useStore();
  const hi = lang === "hi";
  const steps = snap?.routine ?? [];
  return (
    <div className="card p-5">
      <div className={`mb-4 text-xl font-semibold ${hi ? "hindi" : ""}`}>{hi ? "आज की दिनचर्या" : "Today's routine"}</div>
      <ol className="relative space-y-4">
        <span className="absolute bottom-3 left-[13px] top-3 w-px bg-ink/15" />
        {steps.map((st) => (
          <li key={st.key} className="relative flex items-start gap-3">
            <span className={`relative z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs ${st.status === "done" ? "bg-green text-white" : st.status === "late" ? "bg-coral text-white" : "border border-ink/20 bg-white"}`}>
              {st.status === "done" ? "✓" : st.status === "late" ? "!" : ""}
            </span>
            <div className="flex-1">
              <div className={`font-medium ${hi ? "hindi" : ""}`}>{hi ? st.hi : st.en}</div>
              <div className="mono text-[11px] text-ink-2">
                {st.status === "done"
                  ? `${hi ? "हुआ" : "done"} ${st.at}${st.detail ? ` · ${st.detail} ${hi ? "कॉल" : "calls"}` : ""}`
                  : st.status === "late"
                    ? `${hi ? "देर — तय समय" : "late — due"} ${st.expected}`
                    : `${hi ? "तय समय" : "due"} ${st.expected}`}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Briefing() {
  const { lang } = useStore();
  const [state, setState] = useState<"idle" | "loading" | "speaking">("idle");
  const [text, setText] = useState<string | null>(null);
  const [src, setSrc] = useState("");
  const run = async () => {
    if (state === "speaking") {
      stopSpeaking();
      setState("idle");
      return;
    }
    setState("loading");
    try {
      const b = await api.briefing(lang);
      setText(b.text);
      setSrc(b.source);
      setState("speaking");
      await speak(b.text, lang);
    } finally {
      setState("idle");
    }
  };
  return (
    <div className="max-w-md">
      <button onClick={run} className="btn btn-ink">
        {state === "loading" ? <Dots /> : state === "speaking" ? <Wave bars={4} /> : <Volume2 size={18} />}
        {lang === "hi" ? "आज की ब्रीफ़िंग सुनें" : "Hear today's briefing"}
      </button>
      <AnimatePresence>
        {text && (
          <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={`mt-3 text-sm text-ink-2 ${lang === "hi" ? "hindi text-base" : ""}`}>
            {text} <span className="mono text-[10px] uppercase opacity-60">· {src === "ai" ? "AI" : "template"}</span>
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

function AskAnnapurna({ enabled }: { enabled: boolean }) {
  const { voiceLang: lang, provider } = useStore();
  const hi = lang === "hi";
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState<{ text: string; tools: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const ask = async (question: string) => {
    if (!question.trim()) return;
    setQ(question);
    setBusy(true);
    setAnswer(null);
    try {
      const r = await api.ask(question, lang);
      const text = r.answer ?? (r.error === "key_not_set" ? (hi ? "AI key सेट नहीं है। GROQ_API_KEY जोड़ें, फिर पूछें।" : "AI key not set. Add GROQ_API_KEY to ask questions.") : hi ? "अभी जवाब नहीं मिला, दोबारा पूछें।" : "No answer right now — try again.");
      setAnswer({ text, tools: r.tools });
      if (r.answer && !demo.mute) speak(r.answer, lang);
    } finally {
      setBusy(false);
    }
  };
  const voice = useVoice({ lang, provider, onFinal: ask });
  // guided demo: type the question, then show the recorded answer (the demo plays its voice)
  useEffect(() => {
    const on = (e: Event) => {
      const { q: question, answer: text, tools } = (e as CustomEvent<{ q: string; answer: string; tools: string[] }>).detail;
      setAnswer(null);
      let k = 0;
      const id = window.setInterval(() => {
        k += 1;
        setQ(question.slice(0, k));
        if (k >= question.length) {
          window.clearInterval(id);
          setBusy(true);
          window.setTimeout(() => {
            setBusy(false);
            setAnswer({ text, tools });
          }, 500);
        }
      }, 55);
    };
    window.addEventListener("av-ask", on);
    return () => window.removeEventListener("av-ask", on);
  }, []);
  return (
    <div data-focus="ask" className="card relative h-full overflow-hidden p-5">
      <div className="absolute -right-12 -top-12 h-40 w-40 rounded-full bg-blue/15 blur-3xl" />
      <div className="relative flex items-center justify-between">
        <div className="tc flex items-center gap-1.5">
          <Sparkles size={12} /> {hi ? "अन्नपूर्णा से पूछें" : "Ask Annapurna"}
        </div>
        <span className={`chip ${enabled ? "bg-mint" : "bg-ink/5"}`}>{enabled ? "AI · Groq" : hi ? "key सेट नहीं" : "key not set"}</span>
      </div>
      <form
        className="relative mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          ask(q);
        }}
      >
        <button type="button" onClick={() => (voice.state === "listening" ? voice.stop() : voice.start())} className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${voice.state === "listening" ? "bg-blue text-white" : "bg-ink text-paper"}`} aria-label="ask by voice">
          {voice.state === "listening" ? <Wave bars={3} /> : <Mic size={18} />}
        </button>
        <input value={voice.interim || q} onChange={(e) => setQ(e.target.value)} placeholder={hi ? "बोलकर या लिखकर पूछें…" : "Ask by voice or text…"} className={`flex-1 rounded-full border border-line bg-white px-4 outline-none focus:border-blue ${hi ? "hindi" : ""}`} />
        <button className="grid h-11 w-11 place-items-center rounded-full border border-line bg-white" aria-label="send">
          <Send size={16} />
        </button>
      </form>
      <div className="relative mt-3 flex flex-wrap gap-2">
        {ASK_PHRASES[lang].map((p) => (
          <button key={p} onClick={() => ask(p)} className={`rounded-full border border-line bg-white/70 px-3 py-1 text-xs hover:bg-white ${hi ? "hindi text-sm" : ""}`}>
            {p}
          </button>
        ))}
      </div>
      <div className="relative mt-4 min-h-[88px] rounded-2xl bg-paper-2/70 p-4">
        {busy ? (
          <Dots />
        ) : answer ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <p className={hi ? "hindi text-lg leading-relaxed" : ""}>{answer.text}</p>
            {answer.tools.length > 0 && <div className="mono mt-2 text-[10px] uppercase opacity-55">↳ {[...new Set(answer.tools)].join(" · ")}</div>}
          </motion.div>
        ) : (
          <p className={`text-ink-2 ${hi ? "hindi" : ""}`}>{hi ? "जवाब असली रजिस्टर डेटा से आता है — अंदाज़ा नहीं।" : "Answers come from the real register data — never guessed."}</p>
        )}
      </div>
    </div>
  );
}

const TABS = ["attendance", "stock", "tasting", "feedback", "voice"] as const;
type Tab = (typeof TABS)[number];

function RegisterTabs({ regs }: { regs: Registers | null }) {
  const { lang } = useStore();
  const hi = lang === "hi";
  const [tab, setTab] = useState<Tab>("voice");
  const label: Record<Tab, string> = hi
    ? { attendance: "हाजिरी", stock: "स्टॉक", tasting: "चखना", feedback: "पालक", voice: "आवाज़ लॉग" }
    : { attendance: "Attendance", stock: "Stock", tasting: "Tasting", feedback: "Parents", voice: "Voice log" };
  return (
    <div className="card h-full p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="tc">{hi ? "रजिस्टर — सब बोलकर भरे गए" : "Registers — all filled by voice"}</div>
          {tab !== "voice" && (
            <a href={api.exportUrl(tab)} className="chip border border-line bg-white hover:bg-paper-2" download>
              <Download size={12} /> CSV
            </a>
          )}
        </div>
        <div className="flex flex-wrap gap-1">
          {TABS.map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`relative rounded-full px-3 py-1 text-sm ${tab === t ? "text-paper" : "opacity-70"}`}>
              {tab === t && <motion.span layoutId="regtab" className="absolute inset-0 rounded-full bg-ink" transition={{ duration: 0.5, ease: EASE }} />}
              <span className="relative">{label[t]}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="scroll-thin max-h-[360px] overflow-auto">
        {!regs ? (
          <Dots />
        ) : (
          <table className="w-full text-left text-sm">
            <tbody>
              {tab === "attendance" &&
                regs.attendance.map((r) => (
                  <tr key={r.date} className="border-b border-line">
                    <td className="mono py-2 pr-3 text-xs">{r.date}</td>
                    <td className="py-2 pr-3">{r.dish}</td>
                    <td className="py-2 text-right font-semibold">{r.total}</td>
                    <td className="mono hidden py-2 pl-3 text-[11px] opacity-60 md:table-cell">
                      {Object.entries(r.counts)
                        .map(([g, n]) => `${CLASS_LABEL.en[Number(g)].replace("Class ", "C")}:${n}`)
                        .join(" ")}
                    </td>
                  </tr>
                ))}
              {tab === "stock" &&
                regs.stock.map((r, i) => (
                  <tr key={i} className="border-b border-line">
                    <td className="mono py-2 pr-3 text-xs">{r.date}</td>
                    <td className={`py-2 pr-3 ${hi ? "hindi" : ""}`}>{hi ? r.hi : r.en}</td>
                    <td className="py-2 pr-3">
                      <span className={`chip !py-0.5 ${r.kind === "receive" ? "bg-mint" : "bg-peach"}`}>{r.kind === "receive" ? (hi ? "आया" : "in") : hi ? "निकाला" : "out"}</span>
                    </td>
                    <td className="mono py-2 text-right">{r.qty_kg.toFixed(2)} kg</td>
                    <td className="mono py-2 pl-2 text-right text-[11px] opacity-50">{r.planned_kg ? `plan ${r.planned_kg}` : ""}</td>
                  </tr>
                ))}
              {tab === "tasting" &&
                regs.tasting.map((r) => (
                  <tr key={r.date} className="border-b border-line">
                    <td className="mono py-2 pr-3 text-xs">{r.date}</td>
                    <td className="py-2 pr-3">
                      <span className={`chip !py-0.5 ${r.status === "ok" ? "bg-mint" : r.status === "hold" ? "bg-coral text-white" : r.status === "replaced" ? "bg-sky" : "bg-amber/40"}`}>
                        {r.status === "ok" ? "✓ OK" : r.status === "hold" ? (hi ? "⏸ जांच बाकी" : "⏸ Inspecting") : r.status === "replaced" ? (hi ? "↻ खाना बदला" : "↻ Replaced") : "! issue"}
                      </span>
                    </td>
                    <td className="hindi py-2">{r.note}</td>
                  </tr>
                ))}
              {tab === "feedback" &&
                regs.feedback.map((r, i) => (
                  <tr key={i} className="border-b border-line">
                    <td className="mono py-2 pr-3 text-xs">{r.date}</td>
                    <td className="py-2 pr-2">{r.urgent ? "🚨" : r.sentiment > 0 ? "😊" : r.sentiment < 0 ? "☹️" : "😐"}</td>
                    <td className="hindi py-2 pr-3">{r.said}</td>
                    <td className="py-2 text-right">
                      {r.issues.map((x) => (
                        <span key={x} className="chip ml-1 !py-0.5 bg-pink">
                          {issueLabel(x, lang)}
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
              {tab === "voice" &&
                (regs.voice.length === 0 ? (
                  <tr>
                    <td className={`py-4 text-ink-2 ${hi ? "hindi" : ""}`}>{hi ? "आज अभी कुछ नहीं बोला गया।" : "Nothing spoken yet today."}</td>
                  </tr>
                ) : (
                  regs.voice.map((r, i) => (
                    <tr key={i} className="border-b border-line align-top">
                      <td className="mono py-2 pr-3 text-xs">{r.ts.slice(11, 16)}</td>
                      <td className="py-2 pr-3">
                        <span className="chip !py-0.5 bg-sky">{r.role}</span>
                      </td>
                      <td className="py-2">
                        <div className="hindi">“{r.said}”</div>
                        <div className="mono text-[10px] uppercase opacity-55">
                          ↳ {r.intent} · {r.source}
                        </div>
                      </td>
                    </tr>
                  ))
                ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function BlockView({ block }: { block: Block }) {
  const { lang } = useStore();
  const hi = lang === "hi";
  const t = block.totals;
  const tiles: [string, string, string][] = [
    [hi ? "स्कूल रिपोर्ट किए" : "Schools reported", `${t.reported}/${t.schools}`, "bg-lav"],
    [hi ? "बच्चों को खाना" : "Children fed", `${t.children.toLocaleString("en-IN")}`, "bg-peach"],
    [hi ? "औसत % खाया" : "Avg. eaten", t.avg_eaten != null ? `${Math.round(t.avg_eaten * 100)}%` : "—", "bg-mint"],
    [hi ? "गंभीर अलर्ट" : "Critical alerts", `${t.critical}`, t.critical ? "bg-coral text-white" : "bg-sky"],
  ];
  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="tc">{hi ? "ब्लॉक अधिकारी दृश्य" : "Block officer view"}</div>
          <div className={`display mt-1 text-3xl ${hi ? "hindi" : ""}`}>
            {hi ? "एक नज़र में" : "The whole block,"} <em className="text-blue">{hi ? "पूरा ब्लॉक" : "at a glance"}</em>
          </div>
        </div>
        <span className="mono text-[11px] text-ink-2">{hi ? "रामपुर लाइव · 9 पड़ोसी स्कूल सिम्युलेटेड" : "Rampur live · 9 neighbour schools simulated"}</span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(([l, v, tint], i) => (
          <motion.div key={l} initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.06, ease: EASE, duration: 0.6 }} className={`rounded-2xl ${tint} p-4`}>
            <div className={`text-xs opacity-75 ${hi ? "hindi text-sm" : ""}`}>{l}</div>
            <div className="display mt-2 text-4xl">{v}</div>
          </motion.div>
        ))}
      </div>
      <div className="scroll-thin mt-4 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="tc border-b border-line">
              <th className="py-2 pr-3 font-normal">{hi ? "स्कूल" : "School"}</th>
              <th className="py-2 pr-3 font-normal">{hi ? "बच्चे" : "Children"}</th>
              <th className="py-2 pr-3 font-normal">{hi ? "खाया" : "Eaten"}</th>
              <th className="py-2 pr-3 font-normal">{hi ? "स्कोर" : "Score"}</th>
              <th className="py-2 pr-3 font-normal">{hi ? "पालक कॉल" : "Calls"}</th>
              <th className="py-2 font-normal">{hi ? "स्थिति" : "Status"}</th>
            </tr>
          </thead>
          <tbody>
            {block.schools.map((r, i) => (
              <motion.tr key={r.en} initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: i * 0.04 }} className={`border-b border-line ${r.you ? "bg-amber/15" : ""}`}>
                <td className="py-2.5 pr-3">
                  <div className={`font-medium ${hi ? "hindi" : ""}`}>{hi ? r.hi : r.en}</div>
                  {r.you && <span className="mono text-[10px] text-blue">● {hi ? "लाइव — यह डेमो स्कूल" : "LIVE — this demo school"}</span>}
                </td>
                <td className="mono py-2.5 pr-3">{r.reported ? `${r.children}/${r.enrolled}` : "—"}</td>
                <td className="py-2.5 pr-3">
                  {r.eaten != null ? (
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-ink/10">
                        <div className="h-full rounded-full" style={{ width: `${r.eaten * 100}%`, background: r.eaten >= 0.85 ? "#034f46" : r.eaten >= 0.65 ? "#ffa946" : "#ff6c4c" }} />
                      </div>
                      <span className="mono text-xs">{Math.round(r.eaten * 100)}%</span>
                    </div>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="py-2.5 pr-3">
                  <span className={`display text-xl ${r.in_progress ? "opacity-30" : r.score >= 75 ? "text-green" : r.score >= 50 ? "text-[#b8620a]" : r.reported ? "text-coral" : "opacity-30"}`}>{r.reported && !r.in_progress ? r.score : "—"}</span>
                </td>
                <td className="mono py-2.5 pr-3">{r.calls || "—"}</td>
                <td className="py-2.5">
                  {r.in_progress ? (
                    <span className="chip bg-sky">
                      <span className="live-dot !bg-blue" /> {hi ? "दिन जारी" : "Day in progress"}
                    </span>
                  ) : !r.reported ? (
                    <span className="chip bg-ink/5">{hi ? "रिपोर्ट बाकी" : "Not reported"}</span>
                  ) : r.critical ? (
                    <span className="chip bg-coral text-white">⏸ {hi ? "जांच जारी" : "Inspection"}</span>
                  ) : r.warnings ? (
                    <span className="chip bg-amber/40">! {r.warnings} {hi ? "चेतावनी" : "warning"}</span>
                  ) : (
                    <span className="chip bg-mint">✓ OK</span>
                  )}
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
