import { AnimatePresence, motion } from "motion/react";
import { ChefHat, GraduationCap, LayoutDashboard, Phone, Play, RotateCcw, Settings2, Sparkles, Sun, X } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "./lib/api";
import { tr } from "./lib/i18n";
import { browserSttSupported, type SttProvider } from "./lib/speech";
import { useStore, type Page } from "./lib/store";
import { EASE } from "./components/ui";
import Home from "./pages/Home";
import Teacher from "./pages/Teacher";
import Kitchen from "./pages/Kitchen";
import ParentCall from "./pages/ParentCall";
import Dashboard from "./pages/Dashboard";
import { DemoPlayer, startDemo } from "./components/DemoPlayer";

const NAV: { page: Page; key: "home" | "teacher" | "cook" | "parent" | "dashboard"; icon: typeof Sun; tint: string }[] = [
  { page: "home", key: "home", icon: Sun, tint: "bg-cream" },
  { page: "teacher", key: "teacher", icon: GraduationCap, tint: "bg-lav" },
  { page: "kitchen", key: "cook", icon: ChefHat, tint: "bg-peach" },
  { page: "parent", key: "parent", icon: Phone, tint: "bg-pink" },
  { page: "dashboard", key: "dashboard", icon: LayoutDashboard, tint: "bg-mint" },
];

export default function App() {
  const { page, go, lang, setLang, providers, offline, lastSync, toasts } = useStore();
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const ago = lastSync ? Math.max(0, Math.round((Date.now() - lastSync) / 1000)) : null;
  const [drawer, setDrawer] = useState(false);
  const dark = page === "kitchen";

  return (
    <div className={`min-h-dvh ${dark ? "kitchen" : ""}`}>
      <header className={`sticky top-0 z-40 border-b backdrop-blur-xl ${dark ? "border-white/10 bg-[#121210]/80" : "border-ink/10 bg-paper/80"}`}>
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
          <button onClick={() => go("home")} className="flex items-center gap-2" aria-label="Annapurna Voice home">
            <img src="/icon.svg" alt="" className="h-8 w-8" />
            <span className="display hidden text-2xl sm:inline">
              Annapurna <em className="text-amber">Voice</em>
            </span>
          </button>
          <span className={`display text-xl sm:hidden ${dark ? "" : ""}`}>
            Annapurna <em className="text-amber">Voice</em>
          </span>
          <nav className="mx-auto hidden items-center gap-1 rounded-full border border-current/10 p-1 sm:flex">
            {NAV.map((n) => {
              const active = page === n.page;
              return (
                <button
                  key={n.page}
                  onClick={() => go(n.page)}
                  className={`relative flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${active ? "text-ink" : "opacity-70 hover:opacity-100"}`}
                >
                  {active && <motion.span layoutId="navpill" className={`absolute inset-0 rounded-full ${n.tint}`} transition={{ duration: 0.6, ease: EASE }} />}
                  <n.icon size={15} className="relative" />
                  <span className={`relative hidden md:inline ${lang === "hi" ? "hindi" : ""}`}>{tr(n.key === "home" ? "home" : n.key, lang)}</span>
                </button>
              );
            })}
          </nav>
          <div className="ml-auto flex items-center gap-2 sm:ml-0">
            <span className={`mono hidden items-center gap-1.5 text-[11px] lg:flex ${dark ? "text-white/60" : "text-ink-2"}`} title="live sync">
              <span className={offline ? "h-2 w-2 rounded-full bg-coral" : "live-dot !bg-green"} />
              {offline ? "OFFLINE" : `LIVE · ${ago ?? "–"}s`}
            </span>
            <button onClick={() => startDemo("watch")} className={`hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold sm:flex ${dark ? "bg-amber text-ink" : "bg-ink text-paper"}`}>
              <Play size={13} fill="currentColor" /> Demo
            </button>
            <div className="flex rounded-full border border-current/15 p-0.5 text-sm">
              {(["hi", "en"] as const).map((l) => (
                <button key={l} onClick={() => setLang(l)} className={`rounded-full px-2.5 py-1 ${lang === l ? (dark ? "bg-white text-ink" : "bg-ink text-paper") : "opacity-60"}`}>
                  {l === "hi" ? "हि" : "EN"}
                </button>
              ))}
            </div>
            <button onClick={() => setDrawer(true)} className="grid h-9 w-9 place-items-center rounded-full border border-current/15" aria-label="demo settings">
              <Settings2 size={16} />
            </button>
          </div>
        </div>
        {offline && <div className="bg-coral py-1 text-center text-xs text-white">API offline — start the backend</div>}
        {providers && !providers.ai.groq && page !== "home" && (
          <div className={`py-1 text-center text-[11px] mono ${dark ? "bg-white/5 text-white/60" : "bg-ink/5 text-ink/60"}`}>{tr("keyNotSet", lang)}</div>
        )}
      </header>

      <AnimatePresence mode="wait">
        <motion.main
          key={page}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.55, ease: EASE }}
        >
          {page === "home" && <Home />}
          {page === "teacher" && <Teacher />}
          {page === "kitchen" && <Kitchen />}
          {page === "parent" && <ParentCall />}
          {page === "dashboard" && <Dashboard />}
          {page === "split" && (
            <div className="grid grid-cols-2 gap-0">
              <div className="max-h-[calc(100dvh-4rem)] overflow-hidden">
                <Teacher />
              </div>
              <div className="kitchen max-h-[calc(100dvh-4rem)] overflow-hidden">
                <Kitchen />
              </div>
            </div>
          )}
        </motion.main>
      </AnimatePresence>

      {/* mobile bottom tab bar */}
      <nav
        className={`fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur-xl sm:hidden ${dark ? "border-white/10 bg-[#121210]/90" : "border-ink/10 bg-paper/90"}`}
      >
        {NAV.map((n) => {
          const active = page === n.page;
          return (
            <button key={n.page} onClick={() => go(n.page)} className="relative flex flex-col items-center gap-0.5 py-2 text-[11px]">
              {active && <motion.span layoutId="tabpill" className={`absolute inset-x-2 inset-y-1 rounded-2xl ${n.tint}`} transition={{ duration: 0.5, ease: EASE }} />}
              <n.icon size={19} className={`relative ${active ? "text-ink" : "opacity-60"}`} />
              <span className={`relative ${active ? "font-semibold text-ink" : "opacity-60"} ${lang === "hi" ? "hindi" : ""}`}>{tr(n.key === "home" ? "home" : n.key, lang)}</span>
            </button>
          );
        })}
      </nav>
      <div className="h-20 sm:hidden" />

      <AnimatePresence>{drawer && <DemoDrawer onClose={() => setDrawer(false)} />}</AnimatePresence>

      {/* toasts */}
      <div className="pointer-events-none fixed inset-x-0 top-20 z-[60] flex flex-col items-center gap-2 px-4">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: -20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.95 }}
              transition={{ duration: 0.45, ease: EASE }}
              className={`rounded-full px-5 py-2.5 text-sm font-semibold shadow-xl ${t.kind === "critical" ? "bg-coral text-white" : t.kind === "info" ? "bg-sky text-ink" : "bg-ink text-paper"} ${lang === "hi" ? "hindi text-base" : ""}`}
            >
              {t.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <DemoPlayer />
    </div>
  );
}

function DemoDrawer({ onClose }: { onClose: () => void }) {
  const { lang, provider, setProvider, providers, refresh, setVoiceLang } = useStore();
  const voicePick = (() => {
    try {
      return localStorage.getItem("av-voice-lang") ?? "auto";
    } catch {
      return "auto";
    }
  })();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (k: string, f: () => Promise<unknown>) => {
    setBusy(k);
    try {
      await f();
      await refresh();
    } finally {
      setBusy(null);
    }
  };
  const engines: { id: SttProvider; label: string; ok: boolean; note: string }[] = [
    { id: "groq", label: "Groq Whisper", ok: !!providers?.stt.groq, note: providers?.stt.groq_model ?? "" },
    { id: "browser", label: lang === "hi" ? "ब्राउज़र (Chrome)" : "Browser (Chrome)", ok: browserSttSupported, note: "Web Speech API" },
    { id: "wispr", label: "Wispr Flow API", ok: !!providers?.stt.wispr, note: "WISPR_API_KEY" },
  ];
  return (
    <>
      <motion.div className="fixed inset-0 z-50 bg-ink/30 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.aside
        className="fixed right-0 top-0 z-50 h-full w-full max-w-sm overflow-y-auto bg-paper p-6 text-ink shadow-2xl"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ duration: 0.6, ease: EASE }}
      >
        <div className="mb-6 flex items-center justify-between">
          <div className="display text-3xl">
            {tr("demo", lang)} <em>controls</em>
          </div>
          <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full border border-line" aria-label="close">
            <X size={16} />
          </button>
        </div>

        <div className="tc mb-2">{lang === "hi" ? "आवाज़ पहचान इंजन" : "Speech engine"}</div>
        <div className="space-y-2">
          {engines.map((e) => (
            <button
              key={e.id}
              disabled={!e.ok}
              onClick={() => setProvider(e.id)}
              className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left disabled:opacity-45 ${provider === e.id ? "border-blue bg-sky" : "border-line bg-white/70"}`}
            >
              <span>
                <span className="font-semibold">{e.label}</span>
                <span className="mono block text-[11px] opacity-60">{e.ok ? e.note : lang === "hi" ? "key सेट नहीं / समर्थित नहीं" : "key not set / not supported"}</span>
              </span>
              {provider === e.id && <span className="live-dot" />}
            </button>
          ))}
        </div>

        <div className="tc mb-2 mt-6">{lang === "hi" ? "बातचीत की भाषा" : "Conversation language"}</div>
        <div className="flex gap-2">
          {(["auto", "hi", "en"] as const).map((l) => (
            <button key={l} onClick={() => setVoiceLang(l)} className={`chip border ${voicePick === l ? "border-blue bg-sky" : "border-line bg-white/70"}`}>
              {l === "auto" ? (lang === "hi" ? "UI जैसी" : "Same as UI") : l === "hi" ? "हिंदी" : "English"}
            </button>
          ))}
        </div>

        <div className="tc mb-2 mt-6">AI</div>
        <div className={`flex items-center gap-2 rounded-2xl border px-4 py-3 ${providers?.ai.groq ? "border-green bg-mint" : "border-line bg-white/70"}`}>
          <Sparkles size={16} />
          <span className="text-sm">{providers?.ai.groq ? `${tr("aiOn", lang)} · ${providers.ai.model}` : tr("keyNotSet", lang)}</span>
        </div>

        <div className="tc mb-2 mt-6">{lang === "hi" ? "डेमो" : "Demo data"}</div>
        <div className="space-y-2">
          <button className="btn btn-ghost w-full justify-center" disabled={!!busy} onClick={() => run("reset", api.reset)}>
            <RotateCcw size={16} className={busy === "reset" ? "animate-spin" : ""} /> {tr("resetDay", lang)}
          </button>
          <button className="btn btn-ghost w-full justify-center" disabled={!!busy} onClick={() => run("sim", () => api.simulateCalls(6))}>
            <Phone size={16} /> {tr("simulate", lang)}
          </button>
        </div>
        <p className="mono mt-6 text-[11px] leading-relaxed opacity-60">
          {lang === "hi"
            ? "डेमो स्कूल काल्पनिक है। ऑडियो और बच्चों के नाम कभी सेव नहीं होते।"
            : "The demo school is fictional. Audio and children's names are never stored."}
        </p>
      </motion.aside>
    </>
  );
}
