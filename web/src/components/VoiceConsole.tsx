import { AnimatePresence, motion } from "motion/react";
import { Keyboard, Send, Sparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api, sessionId, type Role, type Turn } from "../lib/api";
import { PHRASES, tr } from "../lib/i18n";
import { browserSttSupported, micSupported, speak, stopSpeaking, useVoice } from "../lib/speech";
import { useStore } from "../lib/store";
import { demo, emitReply } from "../lib/demo";
import { CardView } from "./Cards";
import { MicOrb, type OrbState } from "./MicOrb";
import { Dots, EASE } from "./ui";

export interface Msg {
  id: number;
  who: "me" | "av";
  text: string;
  turn?: Turn;
  via?: "voice" | "typed" | "tap";
}

interface Props {
  role: Exclude<Role, "officer">;
  phrases: string[];
  dark?: boolean;
  accent?: string;
  handsFreeDefault?: boolean;
  /** A turn produced outside the console (e.g. the call greeting) — spoken, then listen. */
  external?: Turn | null;
  onTurn?: (t: Turn) => void;
  header?: ReactNode;
  disabled?: boolean;
  compact?: boolean;
  /** Card types not to show in the chat (e.g. the kitchen board already shows the plan). */
  hideCards?: string[];
}

let msgId = 0;

export function VoiceConsole({ role, phrases: _phrases, dark = false, accent = "#0041ca", handsFreeDefault = false, external, onTurn, header, disabled, compact, hideCards = [] }: Props) {
  const { voiceLang: vl } = useStore();
  const phrases = PHRASES[role][vl] ?? _phrases;
  const { lang: uiLang, voiceLang: lang, provider, refresh, notify } = useStore();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  busyRef.current = busy;
  const [speaking, setSpeaking] = useState(false);
  const [handsFree, setHandsFree] = useState(handsFreeDefault);
  const [typed, setTyped] = useState("");
  const [showType, setShowType] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const sid = useRef(sessionId(role));
  const handsFreeRef = useRef(handsFree);
  handsFreeRef.current = handsFree;

  const listenRef = useRef<() => void>(() => {});

  const respond = useCallback(
    async (turn: Turn) => {
      setMsgs((m) => [...m, { id: ++msgId, who: "av", text: turn.reply, turn }]);
      onTurn?.(turn);
      if (turn.severity === "critical") notify(lang === "hi" ? "⏸ खाना जांच के लिए रोका — हेडमास्टर को सूचना" : "⏸ Dish on hold for inspection — head teacher informed", "critical");
      else if (turn.done) notify(lang === "hi" ? "✓ रजिस्टर में सेव" : "✓ Saved to register", "ok");
      refresh();
      if (!demo.mute) {
        setSpeaking(true);
        await speak(turn.reply, lang);
        setSpeaking(false);
      }
      emitReply(role, turn);
      const callOver = role === "parent" && turn.done;
      let recording = false;
      try {
        recording = localStorage.getItem("av-silent") === "1";
      } catch {
        /* ignore */
      }
      if (!recording && !demo.active && !callOver && (handsFreeRef.current || turn.pending || role === "parent")) {
        setTimeout(() => listenRef.current(), 250);
      }
    },
    [lang, onTurn, refresh, role, notify],
  );

  const send = useCallback(
    async (text: string, via: Msg["via"]) => {
      const t = text.trim();
      if (!t || busy) return;
      stopSpeaking();
      setMsgs((m) => [...m, { id: ++msgId, who: "me", text: t, via }]);
      setBusy(true);
      try {
        const turn = await api.converse(sid.current, role, t, lang);
        setBusy(false);
        await respond(turn);
      } catch (e) {
        setBusy(false);
        setMsgs((m) => [...m, { id: ++msgId, who: "av", text: e instanceof Error ? e.message : "error" }]);
      }
    },
    [busy, lang, respond, role],
  );

  const voice = useVoice({ lang, provider, onFinal: (t) => send(t, "voice") });
  listenRef.current = () => {
    if (!disabled && (micSupported || browserSttSupported)) voice.start();
  };

  // externally injected turn (call greeting)
  const lastExternal = useRef<Turn | null>(null);
  useEffect(() => {
    if (external && external !== lastExternal.current) {
      lastExternal.current = external;
      if (external.intent === "call_start") setMsgs([]);
      respond(external);
    }
  }, [external, respond]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [msgs, voice.interim, busy]);

  useEffect(() => () => stopSpeaking(), []);

  // Demo director hook: window.dispatchEvent(new CustomEvent("av-say", { detail: { role, text } }))
  // types the line into the live transcript like real speech, then sends it through the real pipeline.
  const [fakeInterim, setFakeInterim] = useState("");
  useEffect(() => {
    const onSay = (e: Event) => {
      const { role: r, text, ms } = (e as CustomEvent<{ role: string; text: string; ms?: number }>).detail;
      if (r !== role) return;
      const words = text.split(" ");
      let k = 0;
      const id = window.setInterval(() => {
        k += 1;
        setFakeInterim(words.slice(0, k).join(" "));
        if (k >= words.length) {
          window.clearInterval(id);
          const trySend = () => {
            if (busyRef.current) window.setTimeout(trySend, 300);
            else {
              setFakeInterim("");
              send(text, "voice");
            }
          };
          window.setTimeout(trySend, 250);
        }
      }, ms ? Math.max(60, ms / Math.max(1, words.length)) : 170);
    };
    window.addEventListener("av-say", onSay);
    // guided demo "Your turn": open the mic on this console
    const onMic = (e: Event) => {
      if ((e as CustomEvent<{ role: string }>).detail.role === role) listenRef.current();
    };
    window.addEventListener("av-mic", onMic);
    return () => {
      window.removeEventListener("av-say", onSay);
      window.removeEventListener("av-mic", onMic);
    };
  }, [role, send]);

  const orbState: OrbState = voice.state === "listening" || fakeInterim ? "listening" : busy || voice.state === "processing" ? "processing" : speaking ? "speaking" : "idle";

  const onOrb = () => {
    if (orbState === "listening") voice.stop();
    else if (orbState === "speaking") {
      stopSpeaking();
      setSpeaking(false);
      voice.start();
    } else if (orbState === "idle") voice.start();
  };

  const status =
    orbState === "listening" ? tr("listening", uiLang) : orbState === "processing" ? tr("thinking", uiLang) : orbState === "speaking" ? tr("speaking", uiLang) : tr("tapToSpeak", uiLang);
  const noVoice = !micSupported && !browserSttSupported;

  return (
    <div className={`flex h-full flex-col ${dark ? "text-[#f6f5ef]" : ""}`}>
      {header}
      {/* conversation */}
      <div ref={scroller} data-focus={`convo-${role}`} className={`scroll-thin flex-1 space-y-4 overflow-y-auto px-1 py-4 ${compact ? "max-h-[46vh]" : "max-h-[58vh] min-h-[220px]"}`}>
        <AnimatePresence initial={false}>
          {msgs.map((m) => (
            <motion.div
              key={m.id}
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.55, ease: EASE }}
              className={m.who === "me" ? "flex justify-end" : "flex justify-start"}
            >
              {m.who === "me" ? (
                <div className={`max-w-[85%] rounded-3xl rounded-br-md px-4 py-2.5 ${dark ? "bg-white text-ink" : "bg-ink text-paper"}`}>
                  <div className={lang === "hi" ? "hindi text-[17px]" : ""}>{m.text}</div>
                  <div className="mono mt-0.5 text-[10px] opacity-50">{m.via === "voice" ? "🎙 voice" : m.via === "tap" ? "tap" : "typed"}</div>
                </div>
              ) : (
                <div className="w-full max-w-[92%] space-y-2">
                  <div className={`rounded-3xl rounded-bl-md border px-4 py-3 ${m.turn?.severity === "critical" ? "border-coral bg-coral/10" : dark ? "border-white/10 bg-white/5" : "border-line bg-white/85"}`}>
                    <div className={`${lang === "hi" ? "hindi text-[18px] leading-relaxed" : "text-[15px]"}`}>{m.text}</div>
                    {m.turn && (
                      <div className="mono mt-1.5 flex flex-wrap items-center gap-2 text-[10px] uppercase opacity-55">
                        <span>↳ {m.turn.intent}</span>
                        {m.turn.source === "ai" ? (
                          <span className="inline-flex items-center gap-1 text-blue">
                            <Sparkles size={10} /> AI
                          </span>
                        ) : (
                          <span>rules</span>
                        )}
                        {m.turn.pending && <span className="text-amber">● {lang === "hi" ? "पुष्टि बाकी" : "awaiting yes/no"}</span>}
                      </div>
                    )}
                  </div>
                  {m.turn?.card && !hideCards.includes(m.turn.card.type) && <CardView card={m.turn.card} lang={uiLang} dark={dark} />}
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
        {(voice.interim || fakeInterim) && (
          <div className="flex justify-end">
            <div className={`caret max-w-[85%] rounded-3xl rounded-br-md border border-dashed px-4 py-2.5 ${dark ? "border-white/30" : "border-ink/30"} ${lang === "hi" ? "hindi text-[17px]" : ""}`}>
              {voice.interim || fakeInterim}
            </div>
          </div>
        )}
        {busy && (
          <div className={`inline-flex rounded-3xl border px-4 py-3 ${dark ? "border-white/10" : "border-line bg-white/80"}`}>
            <Dots />
          </div>
        )}
      </div>

      {/* controls */}
      <div className="mt-2 flex flex-col items-center">
        <MicOrb state={orbState} level={voice.level} onClick={onOrb} accent={accent} dark={dark} size={compact ? 96 : 112} />
        <div className="mono -mt-3 text-xs uppercase tracking-[0.14em] opacity-70" aria-live="polite">
          {noVoice ? tr("noMic", lang) : status}
        </div>
        {voice.error && <div className="mt-1 text-xs text-coral">{voice.error === "mic-denied" ? (lang === "hi" ? "माइक की अनुमति दें" : "Allow microphone access") : voice.error}</div>}

        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <label className={`chip cursor-pointer border ${dark ? "border-white/15" : "border-line bg-white/70"}`}>
            <input type="checkbox" className="accent-[#0041ca]" checked={handsFree} onChange={(e) => setHandsFree(e.target.checked)} />
            {tr("handsFree", lang)}
          </label>
          <button type="button" className={`chip border ${dark ? "border-white/15" : "border-line bg-white/70"}`} onClick={() => setShowType((v) => !v)}>
            <Keyboard size={14} /> {lang === "hi" ? "लिखें" : "Type"}
          </button>
        </div>

        <AnimatePresence>
          {showType && (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-3 flex w-full max-w-xl gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                send(typed, "typed");
                setTyped("");
              }}
            >
              <input
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder={tr("typeInstead", lang)}
                className={`flex-1 rounded-full border px-4 py-2.5 outline-none focus:border-blue ${dark ? "border-white/15 bg-white/5" : "border-line bg-white"}`}
              />
              <button className="btn btn-ink !px-4" aria-label="send">
                <Send size={16} />
              </button>
            </motion.form>
          )}
        </AnimatePresence>

        <div className="mt-4 w-full">
          <div className="tc mb-2 text-center">{tr("tryPhrases", lang)}</div>
          <div className={compact ? "scroll-thin -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" : "flex flex-wrap justify-center gap-2"}>
            {phrases.map((p, i) => (
              <motion.button
                key={p}
                type="button"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.04 * i, duration: 0.5, ease: EASE }}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.96 }}
                disabled={busy || disabled}
                onClick={() => send(p, "tap")}
                className={`${compact ? "shrink-0" : "max-w-full truncate"} rounded-full border px-3.5 py-1.5 text-left text-sm disabled:opacity-40 ${
                  dark ? "border-white/15 bg-white/5 hover:bg-white/10" : "border-line bg-white/75 hover:bg-white"
                } ${lang === "hi" ? "hindi" : ""}`}
                title={p}
              >
                “{p.length > 60 ? p.slice(0, 58) + "…" : p}”
              </motion.button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
